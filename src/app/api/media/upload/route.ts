import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  MAX_MEDIA_BYTES,
  detectMediaMime,
  extensionForMime,
  isAllowedMediaMime,
  isStaffOnlyPrefix,
  mediaPublicUrl,
  sanitizeMediaPrefix,
  sniffImageDimensions,
} from "@/lib/media";
import { computeContentSha256 } from "@/lib/chapter-integrity";
import { getMediaBucket } from "@/lib/r2-server";
import { NO_STORE_HEADERS } from "@/lib/security";

export const dynamic = "force-dynamic";

type AuthResult =
  | { ok: true; userId: string }
  | { ok: false; status: number; error: string; code?: string };

function getSupabaseServerConfig() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return { url, anonKey, serviceKey };
}

async function authenticate(request: NextRequest, requireStaff: boolean): Promise<AuthResult> {
  const { url, anonKey, serviceKey } = getSupabaseServerConfig();
  if (!url || !anonKey) {
    return {
      ok: false,
      status: 503,
      error: "Supabase auth is not configured on this deployment",
      code: "MEDIA_STORAGE_UNAVAILABLE",
    };
  }

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { ok: false, status: 401, error: "Sign in required to upload media" };
  }

  const authClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data?.user) {
    return { ok: false, status: 401, error: "Invalid or expired session" };
  }
  const user = data.user;

  if (!requireStaff) return { ok: true, userId: user.id };

  const roleClient = serviceKey
    ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : authClient;
  const { data: roles, error: rolesError } = await roleClient
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  if (rolesError) {
    return { ok: false, status: 403, error: "Could not verify staff permissions" };
  }
  const allowed = (roles ?? []).some((r: { role?: string }) =>
    r.role === "admin" || r.role === "moderator" || r.role === "uploader"
  );
  if (!allowed) {
    return { ok: false, status: 403, error: "Admin, moderator, or uploader role required" };
  }
  return { ok: true, userId: user.id };
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Legacy fallback for local dev / non-Workers deployments: forward to the
 * standalone Cloudflare Worker endpoint configured via WORKER_URL.
 */
async function uploadViaWorker(
  key: string,
  buffer: ArrayBuffer,
  contentType: string
): Promise<boolean> {
  const workerUrl = (process.env.WORKER_URL || process.env.CLOUDFLARE_WORKER_URL || "").replace(/\/$/, "");
  if (!workerUrl) return false;
  const secret = process.env.WORKER_UPLOAD_SECRET;
  try {
    const res = await fetch(`${workerUrl}/assets/upload`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(secret ? { "x-worker-secret": secret } : {}),
      },
      body: JSON.stringify({ key, data: toBase64(buffer), contentType }),
      signal: AbortSignal.timeout(30_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  const rawPrefix = request.nextUrl.searchParams.get("prefix") || "";
  const prefix = sanitizeMediaPrefix(rawPrefix);
  if (!prefix) {
    return NextResponse.json(
      { error: "Invalid or missing media prefix" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const staffOnly = isStaffOnlyPrefix(prefix);
  const auth = await authenticate(request, staffOnly);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, ...(auth.code ? { code: auth.code } : {}) },
      { status: auth.status, headers: NO_STORE_HEADERS }
    );
  }

  // Users uploading their own profile/comment/moment media are confined to
  // their own user-scoped folder ("avatars/<userId>", "comments/<userId>",
  // "moments/<userId>").
  const top = prefix.split("/")[0];
  const finalPrefix =
    top === "avatars" || top === "comments" || top === "moments"
      ? `${top}/${auth.userId}`
      : prefix;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const file = form.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "Missing `file` field" }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const blob = file as File;
  if (blob.size <= 0) {
    return NextResponse.json({ error: "Empty file" }, { status: 400, headers: NO_STORE_HEADERS });
  }
  if (blob.size > MAX_MEDIA_BYTES) {
    return NextResponse.json(
      { error: `File too large (max ${Math.round(MAX_MEDIA_BYTES / (1024 * 1024))} MB)` },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const mime = detectMediaMime(blob.name || "", blob.type || "", bytes);
  if (!mime || !isAllowedMediaMime(mime, finalPrefix)) {
    return NextResponse.json(
      { error: "Unsupported media type. Allowed: JPEG, JFIF, PNG, WebP, AVIF, GIF (and MP4/WebM for profile media)." },
      { status: 415, headers: NO_STORE_HEADERS }
    );
  }
  const ext = extensionForMime(mime);
  if (!ext) {
    return NextResponse.json({ error: "Unsupported media type" }, { status: 415, headers: NO_STORE_HEADERS });
  }

  const dims = sniffImageDimensions(bytes);
  const contentSha256 = await computeContentSha256(bytes);

  const key = `${finalPrefix}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const canonicalMime =
    mime === "image/jpg" || mime === "image/pjpeg" || mime === "image/jfif"
      ? "image/jpeg"
      : mime === "image/x-png"
        ? "image/png"
        : mime;

  const bucket = await getMediaBucket();
  if (bucket) {
    try {
      await bucket.put(key, buffer, {
        httpMetadata: { contentType: canonicalMime },
        customMetadata: {
          uploadedBy: auth.userId,
          originalName: (blob.name || "upload").slice(0, 120),
          sha256: contentSha256,
          ...(dims ? { width: String(dims.width), height: String(dims.height) } : {}),
        },
      });
    } catch (err) {
      console.error("[media/upload] R2 put failed:", err);
      return NextResponse.json({ error: "Failed to store media in R2" }, { status: 500, headers: NO_STORE_HEADERS });
    }
  } else if (!(await uploadViaWorker(key, buffer, canonicalMime))) {
    return NextResponse.json(
      {
        error: "Media storage is not configured (missing R2 MEDIA binding)",
        code: "MEDIA_STORAGE_UNAVAILABLE",
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      success: true,
      key,
      url: mediaPublicUrl(key),
      contentType: canonicalMime,
      size: blob.size,
      width: dims?.width ?? null,
      height: dims?.height ?? null,
      contentSha256,
    },
    { headers: NO_STORE_HEADERS }
  );
}
