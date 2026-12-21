"use client";

import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";

export class MediaUploadError extends Error {
  code?: string;
  status?: number;

  constructor(message: string, opts?: { code?: string; status?: number }) {
    super(message);
    this.name = "MediaUploadError";
    this.code = opts?.code;
    this.status = opts?.status;
  }
}

/**
 * Uploads an image/video file to Cloudflare R2 through /api/media/upload.
 * Staff-only prefixes: covers, chapter-pages, banners.
 * User media: avatars, comments, moments (automatically scoped to the signed-in user).
 */
export async function uploadMediaFile(
  file: File | Blob,
  options: {
    prefix: string;
    filename?: string;
    accessToken?: string;
  }
): Promise<{ key: string; url: string }> {
  if (!isSupabaseConfigured()) {
    throw new MediaUploadError(
      "Media upload requires Supabase authentication — demo mode is active.",
      { code: "DEMO_MODE", status: 503 }
    );
  }

  let token = options.accessToken;
  if (!token) {
    const { data } = await supabase.auth.getSession();
    token = data.session?.access_token;
  }
  if (!token) {
    throw new MediaUploadError("Please sign in as staff to upload media.", {
      status: 401,
    });
  }

  const filename =
    options.filename || (file instanceof File ? file.name : "upload.bin");
  const form = new FormData();
  form.append("file", file, filename);

  const params = new URLSearchParams({
    prefix: options.prefix,
    filename,
  });

  const res = await fetch(`/api/media/upload?${params.toString()}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    key?: string;
    url?: string;
  };

  if (!res.ok || !payload.url || !payload.key) {
    throw new MediaUploadError(payload.error || `Upload failed (${res.status})`, {
      code: payload.code,
      status: res.status,
    });
  }

  return { key: payload.key, url: payload.url };
}
