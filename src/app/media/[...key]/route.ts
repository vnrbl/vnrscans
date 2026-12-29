import { NextRequest } from "next/server";
import {
  SAFE_SERVED_MEDIA_MIME_TYPES,
  getMediaCacheControl,
  inferContentTypeFromKey,
  validateMediaKey,
} from "@/lib/media";
import { getCloudflareMediaRuntime } from "@/lib/r2-server";

export const dynamic = "force-dynamic";

const NOT_FOUND_CACHE = "public, max-age=60";

function encodeKeyPath(key: string): string {
  return key.split("/").map((part) => encodeURIComponent(part)).join("/");
}

function buildHeaders(opts: {
  keyWithQuery: string;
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
  headers.set("Cache-Control", getMediaCacheControl(opts.keyWithQuery));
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

  const keyWithQuery = `${key}${request.nextUrl.search || ""}`;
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

  const reqHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.hostname ||
    ""
  )
    .split(",")[0]
    .trim()
    .split(":")[0]
    .toLowerCase();
  const isProductionVnrHost =
    reqHost === "vnrscans.com" || reqHost.endsWith(".vnrscans.com");

  let response: Response | null = null;

  if (cf.bucket) {
    try {
      const object = await cf.bucket.get(key);
      if (object) {
        const etag = object.httpEtag || undefined;
        const contentType =
          object.httpMetadata?.contentType || inferContentTypeFromKey(key);
        const headers = buildHeaders({
          keyWithQuery,
          contentType,
          etag,
          size: object.size,
        });

        const ifNoneMatch = request.headers.get("if-none-match");
        if (ifNoneMatch && etag && ifNoneMatch.split(",").some((v) => v.trim() === etag)) {
          return new Response(null, { status: 304, headers });
        }

        response = new Response(object.body, { status: 200, headers });
      } else if (isProductionVnrHost) {
        return new Response("Not found", {
          status: 404,
          headers: { "Cache-Control": NOT_FOUND_CACHE },
        });
      }
    } catch (err) {
      if (isProductionVnrHost) {
        console.error("[media] R2 get failed:", err);
        return new Response("Media storage error", {
          status: 500,
          headers: { "Cache-Control": "no-store" },
        });
      }
    }
  }

  if (!response) {
    // Local/dev (where Miniflare R2 is empty) & *.vercel.app preview fallback.
    const workerUrl = (process.env.WORKER_URL || process.env.CLOUDFLARE_WORKER_URL || "").replace(/\/$/, "");

    let customWorkerBase = "";
    if (workerUrl) {
      try {
        const wHost = new URL(workerUrl).hostname.toLowerCase();
        if (wHost !== "vnrscans.com" && !wHost.endsWith(".vnrscans.com")) {
          customWorkerBase = workerUrl;
        }
      } catch {
        // ignore invalid WORKER_URL
      }
    }

    const candidates: string[] = [];
    if (customWorkerBase) {
      candidates.push(`${customWorkerBase}/media/${encodeKeyPath(key)}`);
    }
    if (!isProductionVnrHost) {
      candidates.push(`https://www.vnrscans.com/media/${encodeKeyPath(key)}`);
    }

    if (candidates.length === 0) {
      return new Response("Media storage is not configured", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
    try {
      let upstream: Response | null = null;
      for (const candidateUrl of candidates) {
        const attempt = await fetch(candidateUrl, {
          method: isHead ? "HEAD" : "GET",
          signal: AbortSignal.timeout(20_000),
        });
        upstream = attempt;
        if (attempt.ok) break;
      }
      if (!upstream || !upstream.ok) {
        return new Response("Not found", {
          status: upstream?.status === 404 ? 404 : 502,
          headers: { "Cache-Control": NOT_FOUND_CACHE },
        });
      }
      const headers = buildHeaders({
        keyWithQuery,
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
