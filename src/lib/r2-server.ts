/**
 * Server-only access to the Cloudflare R2 bucket bound as `MEDIA` in
 * wrangler.jsonc. Falls back gracefully (returns null) outside the Workers
 * runtime, e.g. during `next build` or plain `next start`.
 */

export interface MediaR2Object {
  body: ReadableStream;
  size?: number;
  httpEtag?: string;
  httpMetadata?: { contentType?: string };
}

export interface MediaR2Bucket {
  get(key: string): Promise<MediaR2Object | null>;
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | ReadableStream,
    options?: {
      httpMetadata?: { contentType?: string };
      customMetadata?: Record<string, string>;
    }
  ): Promise<unknown>;
  delete?(keys: string | string[]): Promise<void>;
}

export interface CloudflareMediaRuntime {
  bucket: MediaR2Bucket | null;
  ctx: { waitUntil?: (promise: Promise<unknown>) => void } | null;
}

let cachedPromise: Promise<CloudflareMediaRuntime> | null = null;

async function resolveRuntime(): Promise<CloudflareMediaRuntime> {
  try {
    const mod = await import("@opennextjs/cloudflare");
    const cf = await mod.getCloudflareContext({ async: true });
    const bucket = (cf?.env as { MEDIA?: MediaR2Bucket } | undefined)?.MEDIA;
    if (bucket && typeof bucket.get === "function" && typeof bucket.put === "function") {
      return { bucket, ctx: (cf?.ctx as CloudflareMediaRuntime["ctx"]) ?? null };
    }
  } catch {
    // Not running inside the Cloudflare Worker runtime.
  }
  return { bucket: null, ctx: null };
}

export async function getCloudflareMediaRuntime(): Promise<CloudflareMediaRuntime> {
  if (!cachedPromise) {
    cachedPromise = resolveRuntime().catch(() => ({ bucket: null, ctx: null }));
  }
  return cachedPromise;
}

export async function getMediaBucket(): Promise<MediaR2Bucket | null> {
  return (await getCloudflareMediaRuntime()).bucket;
}
