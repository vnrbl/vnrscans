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

export const RASTER_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);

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

export const SAFE_SERVED_MEDIA_MIME_TYPES = new Set([
  ...RASTER_IMAGE_MIME_TYPES,
  ...VIDEO_MIME_TYPES,
]);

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

/**
 * Sniffs binary magic bytes strictly. Returns "" when bytes do not match a
 * known allowed raster image or video container signature.
 */
export function sniffMagicMime(bytes: Uint8Array): string {
  if (!bytes || bytes.length < 12) return "";

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }

  // WebP: RIFF....WEBP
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

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return "video/webm";
  }

  // ISO BMFF (AVIF / MP4): ....ftyp<brand>
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === "avif" || brand === "avis" || brand === "mif1") {
      return "image/avif";
    }
    if (
      brand === "isom" ||
      brand === "iso2" ||
      brand === "mp41" ||
      brand === "mp42" ||
      brand === "avc1" ||
      brand === "M4V " ||
      brand === "qt  " ||
      brand === "dash"
    ) {
      return "video/mp4";
    }
  }

  return "";
}

/**
 * Detects media MIME type.
 * SECURITY: Whenever `bytes` are provided (all server uploads and proxy fetches),
 * ONLY binary magic-byte detection is trusted — client MIME headers and file
 * extensions are completely ignored so HTML/SVG/JS polyglots cannot bypass checks.
 */
export function detectMediaMime(
  fileName: string,
  rawMime: string,
  bytes?: Uint8Array
): string {
  if (bytes !== undefined) {
    return sniffMagicMime(bytes);
  }

  const normalized = (rawMime || "").split(";")[0].trim().toLowerCase();
  if (normalized === "image/pjpeg" || normalized === "image/jfif" || normalized === "image/jpg") {
    return "image/jpeg";
  }
  if (normalized === "image/x-png") {
    return "image/png";
  }
  if (normalized && normalized !== "application/octet-stream" && MIME_EXT[normalized]) {
    return normalized;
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
