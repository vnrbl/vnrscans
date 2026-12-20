"use client";

import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";

const MAX_RAW_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Center-crops an uploaded image into a crisp 256×256 square WebP Data URL
 * (~15–35 KB) so it saves instantaneously in localStorage (Demo Mode) and
 * uploads super fast to object storage when configured.
 */
export function processAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Please select an image file (JPG, PNG, WebP, or GIF)."));
      return;
    }
    if (file.size > MAX_RAW_BYTES) {
      reject(new Error("Image is too large (max 10 MB)."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported or corrupted image."));
      img.onload = () => {
        try {
          const size = 256;
          const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
          const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - minSide) / 2));
          const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - minSide) / 2));

          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas unavailable."));
            return;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

          let dataUrl = canvas.toDataURL("image/webp", 0.86);
          if (!dataUrl.startsWith("data:image/webp")) {
            dataUrl = canvas.toDataURL("image/jpeg", 0.86);
          }
          resolve(dataUrl);
        } catch {
          reject(new Error("Failed to resize avatar image."));
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Processes the avatar and, when Supabase Storage is configured with an
 * authenticated user, uploads to the `avatars` bucket (falling back gracefully
 * to the compact base64 WebP Data URL if bucket upload fails).
 */
export async function uploadReaderAvatar(
  file: File,
  userId?: string | null
): Promise<string> {
  const dataUrl = await processAvatarFile(file);

  if (isSupabaseConfigured() && userId) {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const ext = blob.type === "image/webp" ? "webp" : "jpg";
      const filePath = `${userId}/avatar-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("avatars")
        .upload(filePath, blob, { upsert: true, contentType: blob.type });
      if (!error) {
        const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
        if (data?.publicUrl) {
          return data.publicUrl;
        }
      }
    } catch {
      // Gracefully fall back to processed Data URL
    }
  }

  return dataUrl;
}
