/**
 * Shared media storage helpers for Cloudflare R2 + CDN delivery.
 *
 * Keys are always `<prefix>/<path...>.<ext>` where the first prefix is one of
 * MEDIA_PREFIXES. Keeping validation in one place lets the upload API, the
 * public media route, and the migration script agree on safe keys.
 */

export const MEDIA_PREFIXES = [
  "covers",
  "chapters",
  "chapter-pages",
  "avatars",
  "comments",
  "banners",
  "moments",
] as const;

export type MediaPrefix = (typeof MEDIA_PREFIXES)[number];

const SEGMENT_RE = /^[a-zA-Z0-9._-]{1,80}$/;

export const MAX_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB per file

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/pjpeg": "jpg",
  "image/jfif": "jpg",
  "image/png": "png",
  "image/x-png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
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

const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/jfif",
  "image/png",
  "image/x-png",
  "image/webp",
  "image/avif",
  "image/gif",
]);

const VIDEO_MIME_TYPES = new Set(["video/mp4", "video/webm"]);

export function sanitizeMediaSegment(input: string, fallback = "file"): string {
  const cleaned = String(input || "")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80);
  return cleaned || fallback;
}

/**
 * Validates a prefix such as `covers/solo-leveling` or `chapter-pages/slug/ch-1`.
 * Returns the normalized prefix or null when invalid.
 */
export function sanitizeMediaPrefix(prefix: string, maxDepth = 3): string | null {
  if (!prefix || typeof prefix !== "string") return null;
  const parts = prefix.split("/").filter(Boolean);
  if (parts.length === 0 || parts.length > maxDepth) return null;
  if (!MEDIA_PREFIXES.includes(parts[0] as MediaPrefix)) return null;

  const out: string[] = [];
  for (const part of parts) {
    if (!SEGMENT_RE.test(part) || part === "." || part === "..") return null;
    out.push(part);
  }
  return out.join("/");
}

export function isStaffOnlyPrefix(prefix: string): boolean {
  const top = prefix.split("/")[0];
  return top === "covers" || top === "chapters" || top === "chapter-pages" || top === "banners";
}

export function validateMediaKey(key: string): string | null {
  if (!key || key.length > 512) return null;
  if (key.startsWith("/") || key.includes("\\") || key.includes("\0")) return null;

  const parts = key.split("/");
  if (parts.length < 2 || parts.length > 6) return null;
  if (!MEDIA_PREFIXES.includes(parts[0] as MediaPrefix)) return null;

  for (const part of parts) {
    if (!SEGMENT_RE.test(part) || part === "." || part === "..") return null;
  }
  return parts.join("/");
}

export function detectMediaMime(
  fileName: string,
  rawMime: string,
  bytes?: Uint8Array
): string {
  let normalized = (rawMime || "").split(";")[0].trim().toLowerCase();
  if (normalized === "image/pjpeg" || normalized === "image/jfif" || normalized === "image/jpg") {
    return "image/jpeg";
  }
  if (normalized === "image/x-png") {
    return "image/png";
  }
  if (normalized && normalized !== "application/octet-stream" && MIME_EXT[normalized]) {
    return normalized;
  }

  // Magic-byte sniffing for Pinterest .jfif / stripped browser MIME uploads
  if (bytes && bytes.length >= 12) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return "image/jpeg";
    }
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      return "image/png";
    }
    if (
      bytes[0] === 0x47 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x38
    ) {
      return "image/gif";
    }
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return "image/webp";
    }
    if (
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70
    ) {
      const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
      if (brand === "avif" || brand === "avis") return "image/avif";
    }
  }

  const ext = (fileName || "").split(".").pop()?.toLowerCase() || "";
  if (ext && EXT_MIME[ext]) return EXT_MIME[ext];
  return normalized;
}

export function extensionForMime(mime: string): string | null {
  const normalized = (mime || "").split(";")[0].trim().toLowerCase();
  return MIME_EXT[normalized] ?? null;
}

export function isAllowedMediaMime(mime: string, prefix: string): boolean {
  const normalized = (mime || "").split(";")[0].trim().toLowerCase();
  if (IMAGE_MIME_TYPES.has(normalized)) return true;
  const top = prefix.split("/")[0];
  if ((top === "avatars" || top === "banners" || top === "comments") && VIDEO_MIME_TYPES.has(normalized)) {
    return true;
  }
  return false;
}

export function inferContentTypeFromKey(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase() || "";
  return EXT_MIME[ext] || "application/octet-stream";
}

/**
 * Public origin for media files. Set NEXT_PUBLIC_MEDIA_URL to an R2 custom
 * domain (e.g. https://media.vnrscans.com) to serve directly from R2/CDN.
 * When unset, media is served by the app worker at /media/<key>.
 */
export function getMediaBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_MEDIA_URL || process.env.MEDIA_PUBLIC_URL || "";
  return raw.replace(/\/+$/, "");
}

export function mediaPublicUrl(key: string): string {
  const cleanKey = key.replace(/^\/+/, "");
  const base = getMediaBaseUrl();
  if (base) return `${base}/${cleanKey}`;
  return `/media/${cleanKey}`;
}
