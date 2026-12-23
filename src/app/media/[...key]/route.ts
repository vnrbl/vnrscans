import { NextRequest } from "next/server";
import {
  SAFE_SERVED_MEDIA_MIME_TYPES,
  inferContentTypeFromKey,
  validateMediaKey,
} from "@/lib/media";
import { getCloudflareMediaRuntime } from "@/lib/r2-server";

export const dynamic = "force-dynamic";

const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
const NOT_FOUND_CACHE = "public, max-age=60";

function encodeKeyPath(key: string): string {
  return key.split("/").map((part) => encodeURIComponent(part)).join("/");
}

function buildHeaders(opts: {
  contentType: string;
  etag?: string;
  size?: number;
}): Headers {
  const normalizedType = (opts.contentType || "").split(";")[0].trim().toLowerCase();
  const safeContentType = SAFE_SERVED_MEDIA_MIME_TYPES.has(normalizedType)
    ? normalizedType
    : "application/octet-stream";

  const headers = new Headers();
  headers.set("Content-Type", safeContentType);
  headers.set("Cache-Control", IMMUTABLE_CACHE);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Cross-Origin-Resource-Policy", "cross-origin");
  if (safeContentType === "application/octet-stream") {
    headers.set("Content-Disposition", "attachment");
  }
  if (opts.etag) headers.set("ETag", opts.etag);
  if (typeof opts.size === "number" && opts.size >= 0) {
    headers.set("Content-Length", String(opts.size));
  }
  return headers;
}

async function handleRequest(
  request: NextRequest,
  params: Promise<{ key: string[] }>
): Promise<Response> {
  const { key: keyParts } = await params;
  const rawKey = (keyParts || []).join("/");
  const key = validateMediaKey(rawKey);
  if (!key) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": NOT_FOUND_CACHE },
    });
  }

  const method = request.method.toUpperCase();
  const isHead = method === "HEAD";
  const origin = request.nextUrl.origin;
  const cacheKeyUrl = `${origin}/media/${encodeKeyPath(key)}`;
  const cf = await getCloudflareMediaRuntime();
  const edgeCache = ((globalThis as { caches?: { default?: Cache } }).caches?.default) ?? null;

  if (edgeCache && !isHead) {
    try {
      const cached = await edgeCache.match(new Request(cacheKeyUrl, { method: "GET" }));
      if (cached) return cached;
    } catch {
      // Cache API unavailable in this runtime; continue to origin.
    }
  }

  let response: Response | null = null;

  if (cf.bucket) {
    try {
      const object = await cf.bucket.get(key);
      if (!object) {
        return new Response("Not found", {
          status: 404,
          headers: { "Cache-Control": NOT_FOUND_CACHE },
        });
      }

      const etag = object.httpEtag || undefined;
      const contentType =
        object.httpMetadata?.contentType || inferContentTypeFromKey(key);
      const headers = buildHeaders({
        contentType,
        etag,
        size: object.size,
      });

      const ifNoneMatch = request.headers.get("if-none-match");
      if (ifNoneMatch && etag && ifNoneMatch.split(",").some((v) => v.trim() === etag)) {
        return new Response(null, { status: 304, headers });
      }

      response = new Response(object.body, { status: 200, headers });
    } catch (err) {
      console.error("[media] R2 get failed:", err);
      return new Response("Media storage error", {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      });
    }
  } else {
    // Local/dev fallback when the R2 binding is not available (e.g. next start).
    const workerUrl = (process.env.WORKER_URL || process.env.CLOUDFLARE_WORKER_URL || "").replace(/\/$/, "");
    if (!workerUrl) {
      return new Response("Media storage is not configured", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
    try {
      const upstream = await fetch(`${workerUrl}/assets/${encodeKeyPath(key)}`, {
        method: isHead ? "HEAD" : "GET",
        signal: AbortSignal.timeout(20_000),
      });
      if (!upstream.ok) {
        return new Response("Not found", {
          status: upstream.status === 404 ? 404 : 502,
          headers: { "Cache-Control": NOT_FOUND_CACHE },
        });
      }
      const headers = buildHeaders({
        contentType:
          upstream.headers.get("content-type") || inferContentTypeFromKey(key),
        etag: upstream.headers.get("etag") || undefined,
      });
      response = new Response(isHead ? null : upstream.body, {
        status: 200,
        headers,
      });
    } catch {
      return new Response("Media storage error", {
        status: 502,
        headers: { "Cache-Control": "no-store" },
      });
    }
  }

  if (isHead) {
    return new Response(null, { status: response.status, headers: response.headers });
  }

  if (edgeCache) {
    try {
      const put = edgeCache.put(new Request(cacheKeyUrl, { method: "GET" }), response.clone());
      if (cf.ctx?.waitUntil) cf.ctx.waitUntil(put);
      else void put.catch(() => {});
    } catch {
      // Ignore cache write failures.
    }
  }

  return response;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ key: string[] }> }
) {
  return handleRequest(request, context.params);
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ key: string[] }> }
) {
  return handleRequest(request, context.params);
}
