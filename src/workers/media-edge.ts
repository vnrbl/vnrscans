/**
 * Dedicated Cloudflare Edge Worker for VNRScans / MommyScans R2 Media Delivery & Uploads.
 *
 * When Next.js runs on Vercel behind Cloudflare Orange-Cloud Proxy:
 *  - `GET/HEAD /media/<key>` (and `/assets/<key>`) serves chapter panels, covers, and avatars
 *    straight from Cloudflare Edge Cache + R2 (`vnrscans-media`) with $0 egress and 0 Vercel bandwidth.
 *  - `POST /api/media/upload` authenticates the caller's Supabase JWT + staff role at the edge and
 *    streams up to 25 MB directly into R2, bypassing Vercel's 4.5 MB Function body limit.
 */

/// <reference types="@cloudflare/workers-types" />

export interface MediaEdgeEnv {
  MEDIA: R2Bucket;
  SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: string;
  WORKER_UPLOAD_SECRET?: string;
}

const MEDIA_PREFIXES = new Set([
  "covers",
  "chapters",
  "chapter-pages",
  "avatars",
  "comments",
  "banners",
  "moments",
]);

const SEGMENT_RE = /^[a-zA-Z0-9._-]{1,80}$/;
const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
const REVALIDATING_CACHE = "public, max-age=3600, stale-while-revalidate=86400";
const NOT_FOUND_CACHE = "public, max-age=60";

function isVersionedMediaAsset(keyWithQuery: string): boolean {
  const [pathPart, queryPart = ""] = keyWithQuery.split("?");
  if (/(?:^|&)(?:v|ver|version|hash|rev)=[a-zA-Z0-9._-]{1,64}(?:&|$)/i.test(queryPart)) {
    return true;
  }
  const filename = pathPart.split("/").pop() || "";
  return (
    /^\d{13}-[a-f0-9]{8,}\.[a-z0-9]{2,5}$/i.test(filename) ||
    /(?:\.[a-f0-9]{8,}|-[a-f0-9]{16,})\.[a-z0-9]{2,5}$/i.test(filename)
  );
}
const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
  "X-Content-Type-Options": "nosniff",
};

const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
};

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

const IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);
const VIDEO_MIMES = new Set(["video/mp4", "video/webm"]);
const SAFE_SERVED_MIMES = new Set([...IMAGE_MIMES, ...VIDEO_MIMES]);

function sanitizeMediaPrefix(prefix: string, maxDepth = 3): string | null {
  if (!prefix) return null;
  const parts = prefix.split("/").filter(Boolean);
  if (parts.length === 0 || parts.length > maxDepth) return null;
  if (!MEDIA_PREFIXES.has(parts[0])) return null;
  for (const part of parts) {
    if (!SEGMENT_RE.test(part) || part === "." || part === "..") return null;
  }
  return parts.join("/");
}

function validateMediaKey(key: string): string | null {
  if (!key || key.length > 512 || key.startsWith("/") || key.includes("\\") || key.includes("\0")) {
    return null;
  }
  const parts = key.split("/");
  if (parts.length < 2 || parts.length > 6 || !MEDIA_PREFIXES.has(parts[0])) return null;
  for (const part of parts) {
    if (!SEGMENT_RE.test(part) || part === "." || part === "..") return null;
  }
  return parts.join("/");
}

function isStaffOnlyPrefix(prefix: string): boolean {
  const top = prefix.split("/")[0];
  return top === "covers" || top === "chapters" || top === "chapter-pages" || top === "banners";
}

function sniffMagicMime(bytes: Uint8Array): string {
  if (!bytes || bytes.length < 12) return "";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return "image/png";
  if (
    bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61
  ) return "image/gif";
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "image/webp";
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return "video/webm";
  }
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === "avif" || brand === "avis" || brand === "mif1") return "image/avif";
    if (["isom", "iso2", "mp41", "mp42", "avc1", "M4V ", "qt  ", "dash"].includes(brand)) {
      return "video/mp4";
    }
  }
  return "";
}

function isAllowedMime(mime: string, prefix: string): boolean {
  if (IMAGE_MIMES.has(mime)) return true;
  const top = prefix.split("/")[0];
  return (top === "avatars" || top === "banners" || top === "comments") && VIDEO_MIMES.has(mime);
}

function buildMediaHeaders(opts: { keyWithQuery: string; contentType: string; etag?: string; size?: number }): Headers {
  const normalized = (opts.contentType || "").split(";")[0].trim().toLowerCase();
  const safeType = SAFE_SERVED_MIMES.has(normalized) ? normalized : "application/octet-stream";
  const headers = new Headers();
  headers.set("Content-Type", safeType);
  headers.set(
    "Cache-Control",
    isVersionedMediaAsset(opts.keyWithQuery) ? IMMUTABLE_CACHE : REVALIDATING_CACHE
  );
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Cross-Origin-Resource-Policy", "cross-origin");
  if (safeType === "application/octet-stream") {
    headers.set("Content-Disposition", "attachment");
  }
  if (opts.etag) headers.set("ETag", opts.etag);
  if (typeof opts.size === "number" && opts.size >= 0) {
    headers.set("Content-Length", String(opts.size));
  }
  return headers;
}

async function verifySecret(received: string | null, expected: string | undefined): Promise<boolean> {
  if (!received || !expected) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(received)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const sc = crypto.subtle as SubtleCrypto & {
    timingSafeEqual(first: ArrayBuffer, second: ArrayBuffer): boolean;
  };
  return sc.timingSafeEqual(a, b);
}

async function authenticateSupabaseUpload(
  request: Request,
  env: MediaEdgeEnv,
  requireStaff: boolean
): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false, status: 401, error: "Sign in required to upload media" };

  const userRes = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!userRes.ok) return { ok: false, status: 401, error: "Invalid or expired session" };
  const user = (await userRes.json()) as { id?: string };
  if (!user?.id) return { ok: false, status: 401, error: "Invalid or expired session" };

  if (!requireStaff) return { ok: true, userId: user.id };

  // Query user_roles with the caller's own JWT (RLS allows users to read their own roles)
  const rolesUrl = new URL("/rest/v1/user_roles", env.SUPABASE_URL);
  rolesUrl.searchParams.set("select", "role");
  rolesUrl.searchParams.set("user_id", `eq.${user.id}`);
  const rolesRes = await fetch(rolesUrl.toString(), {
    headers: {
      apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!rolesRes.ok) return { ok: false, status: 403, error: "Could not verify staff permissions" };
  const roles = (await rolesRes.json()) as Array<{ role?: string }>;
  const allowed = Array.isArray(roles) && roles.some((r) => r.role === "admin" || r.role === "moderator" || r.role === "uploader");
  if (!allowed) return { ok: false, status: 403, error: "Admin, moderator, or uploader role required" };
  return { ok: true, userId: user.id };
}

export default {
  async fetch(request: Request, env: MediaEdgeEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    if (method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
          "Access-Control-Max-Age": "86400",
        },
      });
    }

    // 1. Serve media from R2 + Cloudflare Edge Cache (/media/<key> or /assets/<key>)
    if ((pathname.startsWith("/media/") || pathname.startsWith("/assets/")) && (method === "GET" || method === "HEAD")) {
      const rawKey = pathname
        .replace(/^\/(media|assets)\//, "")
        .split("/")
        .map((p) => {
          try {
            return decodeURIComponent(p);
          } catch {
            return "";
          }
        })
        .join("/");
      const key = validateMediaKey(rawKey);
      if (!key) {
        return new Response("Not found", { status: 404, headers: { "Cache-Control": NOT_FOUND_CACHE } });
      }

      const isHead = method === "HEAD";
      const encodedPath = key.split("/").map(encodeURIComponent).join("/");
      const cacheKeyReq = new Request(`${url.origin}/media/${encodedPath}`, { method: "GET" });
      const edgeCache = (caches as unknown as { default?: Cache }).default ?? null;

      if (!isHead && edgeCache) {
        const hit = await edgeCache.match(cacheKeyReq);
        if (hit) return hit;
      }

      const obj = await env.MEDIA.get(key);
      if (!obj) {
        return new Response("Not found", { status: 404, headers: { "Cache-Control": NOT_FOUND_CACHE } });
      }

      const ext = key.split(".").pop()?.toLowerCase() || "";
      const contentType = obj.httpMetadata?.contentType || EXT_MIME[ext] || "application/octet-stream";
      const etag = obj.httpEtag || undefined;
      const headers = buildMediaHeaders({
        keyWithQuery: `${key}${url.search || ""}`,
        contentType,
        etag,
        size: obj.size,
      });

      const inm = request.headers.get("if-none-match");
      if (inm && etag && inm.split(",").some((v) => v.trim() === etag)) {
        return new Response(null, { status: 304, headers });
      }

      if (isHead) {
        return new Response(null, { status: 200, headers });
      }

      const response = new Response(obj.body, { status: 200, headers });
      if (edgeCache) {
        ctx.waitUntil(edgeCache.put(cacheKeyReq, response.clone()));
      }
      return response;
    }

    // 2. Direct Browser / Admin Studio Upload (/api/media/upload?prefix=...)
    if (pathname === "/api/media/upload" && method === "POST") {
      const prefix = sanitizeMediaPrefix(url.searchParams.get("prefix") || "");
      if (!prefix) {
        return Response.json({ error: "Invalid or missing media prefix" }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const auth = await authenticateSupabaseUpload(request, env, isStaffOnlyPrefix(prefix));
      if (!auth.ok) {
        return Response.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS });
      }

      const top = prefix.split("/")[0];
      const finalPrefix = top === "avatars" || top === "comments" || top === "moments" ? `${top}/${auth.userId}` : prefix;

      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return Response.json({ error: "Expected multipart/form-data" }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const file = form.get("file");
      if (!file || typeof file === "string") {
        return Response.json({ error: "Missing `file` field" }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const blob = file as File;
      if (blob.size <= 0) {
        return Response.json({ error: "Empty file" }, { status: 400, headers: NO_STORE_HEADERS });
      }
      if (blob.size > MAX_MEDIA_BYTES) {
        return Response.json({ error: "File too large (max 25 MB)" }, { status: 413, headers: NO_STORE_HEADERS });
      }

      const buffer = await blob.arrayBuffer();
      const mime = sniffMagicMime(new Uint8Array(buffer));
      if (!mime || !isAllowedMime(mime, finalPrefix)) {
        return Response.json(
          { error: "Unsupported media type. Allowed: JPEG, JFIF, PNG, WebP, AVIF, GIF (and MP4/WebM for profile media)." },
          { status: 415, headers: NO_STORE_HEADERS }
        );
      }
      const ext = MIME_EXT[mime];
      if (!ext) {
        return Response.json({ error: "Unsupported media type" }, { status: 415, headers: NO_STORE_HEADERS });
      }

      const key = `${finalPrefix}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
      await env.MEDIA.put(key, buffer, {
        httpMetadata: { contentType: mime },
        customMetadata: {
          uploadedBy: auth.userId,
          originalName: (blob.name || "upload").slice(0, 120),
        },
      });

      return Response.json(
        {
          success: true,
          key,
          url: `/media/${key}`,
          contentType: mime,
          size: blob.size,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // 3. Server-to-Worker Fallback Upload (POST /assets/upload with x-worker-secret)
    if (pathname === "/assets/upload" && method === "POST") {
      if (!(await verifySecret(request.headers.get("x-worker-secret"), env.WORKER_UPLOAD_SECRET))) {
        return Response.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
      }
      const body = (await request.json().catch(() => null)) as {
        key?: string;
        data?: string;
        contentType?: string;
      } | null;
      const key = validateMediaKey(body?.key || "");
      if (!key || !body?.data) {
        return Response.json({ error: "Invalid key or payload" }, { status: 400, headers: NO_STORE_HEADERS });
      }
      const bytes = Uint8Array.from(atob(body.data), (c) => c.charCodeAt(0));
      const mime = sniffMagicMime(bytes);
      if (!mime) {
        return Response.json({ error: "Unsupported media bytes" }, { status: 415, headers: NO_STORE_HEADERS });
      }
      await env.MEDIA.put(key, bytes, {
        httpMetadata: { contentType: mime },
      });
      return Response.json({ success: true, key, url: `/media/${key}` }, { headers: NO_STORE_HEADERS });
    }

    if (pathname === "/health") {
      return Response.json({ ok: true, service: "vnrscans-media-edge" });
    }

    return new Response("Not Found", { status: 404 });
  },
};
