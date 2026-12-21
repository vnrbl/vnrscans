"use client";

import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";

export const AVATAR_IDB_SENTINEL = "idb://mommyscans-profile-avatar";
const IDB_DB_NAME = "mommyscans_profile_media_v1";
const IDB_VERSION = 2;
const IDB_AVATAR_STORE = "avatars";
const IDB_BANNER_STORE = "banners";
const IDB_AVATAR_KEY = "primary";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 8 * 1024 * 1024; // 8 MB short video avatars
const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);

export function isVideoAvatarUrl(url?: string | null, mimeType?: string): boolean {
  if (mimeType && mimeType.startsWith("video/")) return true;
  if (!url) return false;
  const clean = url.toLowerCase().split("?")[0].split("#")[0];
  return (
    clean.startsWith("data:video/") ||
    clean.endsWith(".mp4") ||
    clean.endsWith(".webm")
  );
}

export function isGifAvatarUrl(url?: string | null, mimeType?: string): boolean {
  if (mimeType === "image/gif") return true;
  if (!url) return false;
  const clean = url.toLowerCase().split("?")[0].split("#")[0];
  return clean.startsWith("data:image/gif") || clean.endsWith(".gif");
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = window.indexedDB.open(IDB_DB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_BANNER_STORE)) {
        db.createObjectStore(IDB_BANNER_STORE);
      }
      if (!db.objectStoreNames.contains(IDB_AVATAR_STORE)) {
        db.createObjectStore(IDB_AVATAR_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Could not open media database"));
  });
}

async function saveAvatarBlob(blob: Blob, mimeType: string): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_AVATAR_STORE, "readwrite");
    tx.objectStore(IDB_AVATAR_STORE).put(
      { blob, mimeType, savedAt: Date.now() },
      IDB_AVATAR_KEY
    );
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error("Failed saving avatar media"));
    };
  });
}

async function readAvatarBlob(): Promise<{ blob: Blob; mimeType: string } | null> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_AVATAR_STORE, "readonly");
    const req = tx.objectStore(IDB_AVATAR_STORE).get(IDB_AVATAR_KEY);
    req.onsuccess = () => {
      db.close();
      resolve(req.result || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error("Failed loading avatar media"));
    };
  });
}

export async function clearStoredAvatarBlob(): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_AVATAR_STORE, "readwrite");
      tx.objectStore(IDB_AVATAR_STORE).delete(IDB_AVATAR_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore cleanup errors
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
}

/**
 * Center-crops static images into a crisp 256×256 square WebP Data URL.
 * Animated GIFs bypass canvas so frames stay animated.
 */
export function processAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Please select an image (JPG, PNG, WebP, GIF) or short video (MP4/WebM)."));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      reject(new Error("Image is too large (max 10 MB)."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      if (file.type === "image/gif") {
        resolve(String(reader.result || ""));
        return;
      }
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
 * Supports static images (JPG/PNG/WebP), animated GIFs, AND looping short videos (MP4/WebM).
 */
export async function uploadReaderAvatar(
  file: File,
  userId?: string | null
): Promise<string> {
  const isVideo = ALLOWED_VIDEO_TYPES.has(file.type);
  const isGif = file.type === "image/gif";
  const isImage = file.type.startsWith("image/");

  if (!isImage && !isVideo) {
    throw new Error("Please select JPG, PNG, WebP, animated GIF, or MP4/WebM video.");
  }
  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    throw new Error("Short avatar video must be 8 MB or smaller.");
  }

  // Try Supabase Storage when configured & authenticated
  if (isSupabaseConfigured() && userId) {
    try {
      const uploadBlob: Blob = isVideo || isGif
        ? file
        : await (await fetch(await processAvatarFile(file))).blob();
      const ext =
        file.type === "video/webm"
          ? "webm"
          : file.type === "video/mp4"
            ? "mp4"
            : isGif
              ? "gif"
              : uploadBlob.type === "image/webp"
                ? "webp"
                : "jpg";
      const filePath = `${userId}/avatar-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("avatars")
        .upload(filePath, uploadBlob, { upsert: true, contentType: file.type || uploadBlob.type });
      if (!error) {
        const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
        if (data?.publicUrl) {
          return data.publicUrl;
        }
      }
    } catch {
      // Gracefully fall back to local storage / IndexedDB
    }
  }

  // Short videos or large animated GIFs persist cleanly in IndexedDB
  if (isVideo || (isGif && file.size > 2 * 1024 * 1024)) {
    await saveAvatarBlob(file, file.type);
    return AVATAR_IDB_SENTINEL;
  }

  await clearStoredAvatarBlob();
  if (isGif) {
    return await fileToDataUrl(file);
  }
  return await processAvatarFile(file);
}

export async function resolveProfileAvatarMedia(avatarUrl?: string | null): Promise<{
  src: string;
  isVideo: boolean;
  isGif: boolean;
  revoke?: () => void;
}> {
  if (!avatarUrl) {
    return { src: "", isVideo: false, isGif: false };
  }

  if (avatarUrl === AVATAR_IDB_SENTINEL) {
    try {
      const stored = await readAvatarBlob();
      if (stored?.blob) {
        const objectUrl = URL.createObjectURL(stored.blob);
        return {
          src: objectUrl,
          isVideo: isVideoAvatarUrl("", stored.mimeType),
          isGif: isGifAvatarUrl("", stored.mimeType),
          revoke: () => URL.revokeObjectURL(objectUrl),
        };
      }
    } catch {
      return { src: "", isVideo: false, isGif: false };
    }
    return { src: "", isVideo: false, isGif: false };
  }

  return {
    src: avatarUrl,
    isVideo: isVideoAvatarUrl(avatarUrl),
    isGif: isGifAvatarUrl(avatarUrl),
  };
}
