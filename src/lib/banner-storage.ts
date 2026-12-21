"use client";

import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";

export const BANNER_IDB_SENTINEL = "idb://mommyscans-profile-banner";
const IDB_DB_NAME = "mommyscans_profile_media_v1";
const IDB_STORE_NAME = "banners";
const IDB_KEY = "primary";
const MAX_BANNER_BYTES = 12 * 1024 * 1024; // 12 MB for mini videos / GIFs / HD covers

const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);

export function isVideoBannerUrl(url: string, mimeType?: string): boolean {
  if (mimeType && mimeType.startsWith("video/")) return true;
  if (!url) return false;
  const clean = url.toLowerCase().split("?")[0].split("#")[0];
  return (
    clean.startsWith("data:video/") ||
    clean.endsWith(".mp4") ||
    clean.endsWith(".webm")
  );
}

export function isGifBannerUrl(url: string, mimeType?: string): boolean {
  if (mimeType === "image/gif") return true;
  if (!url) return false;
  const clean = url.toLowerCase().split("?")[0].split("#")[0];
  return clean.startsWith("data:image/gif") || clean.endsWith(".gif");
}

function openBannerDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = window.indexedDB.open(IDB_DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
        db.createObjectStore(IDB_STORE_NAME);
      }
      if (!db.objectStoreNames.contains("avatars")) {
        db.createObjectStore("avatars");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Could not open media database"));
  });
}

async function saveBannerBlob(blob: Blob, mimeType: string): Promise<void> {
  const db = await openBannerDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_NAME, "readwrite");
    tx.objectStore(IDB_STORE_NAME).put({ blob, mimeType, savedAt: Date.now() }, IDB_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error("Failed saving cover media"));
    };
  });
}

async function readBannerBlob(): Promise<{ blob: Blob; mimeType: string } | null> {
  const db = await openBannerDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_NAME, "readonly");
    const req = tx.objectStore(IDB_STORE_NAME).get(IDB_KEY);
    req.onsuccess = () => {
      db.close();
      resolve(req.result || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error("Failed loading cover media"));
    };
  });
}

export async function clearStoredBannerBlob(): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await openBannerDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE_NAME, "readwrite");
      tx.objectStore(IDB_STORE_NAME).delete(IDB_KEY);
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

export async function uploadProfileBanner(
  file: File,
  userId?: string | null
): Promise<{ url: string; mediaType: "image" | "video" | "gif" }> {
  const isImage = file.type.startsWith("image/");
  const isVideo = ALLOWED_VIDEO_TYPES.has(file.type);
  const isGif = file.type === "image/gif";

  if (!isImage && !isVideo) {
    throw new Error("Please select an image (JPG/PNG/WebP), animated GIF, or mini video (MP4/WebM).");
  }
  if (file.size > MAX_BANNER_BYTES) {
    throw new Error("Cover media must be 12 MB or smaller.");
  }

  const mediaType: "image" | "video" | "gif" = isVideo ? "video" : isGif ? "gif" : "image";

  // Try Supabase Storage when configured & authenticated
  if (isSupabaseConfigured() && userId) {
    try {
      const ext =
        file.type === "video/webm"
          ? "webm"
          : file.type === "video/mp4"
            ? "mp4"
            : isGif
              ? "gif"
              : file.type === "image/png"
                ? "png"
                : "webp";
      const filePath = `${userId}/banner-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, { upsert: true, contentType: file.type });
      if (!error) {
        const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
        if (data?.publicUrl) {
          return { url: data.publicUrl, mediaType };
        }
      }
    } catch {
      // Gracefully fall through to local storage / IndexedDB
    }
  }

  // Local/Demo Mode: store videos or large GIFs/images safely in IndexedDB
  if (isVideo || (isGif && file.size > 2.5 * 1024 * 1024) || file.size > 2 * 1024 * 1024) {
    await saveBannerBlob(file, file.type);
    return { url: BANNER_IDB_SENTINEL, mediaType };
  }

  // Compact images & small GIFs store instantly as Data URLs
  await clearStoredBannerBlob();
  const dataUrl = await fileToDataUrl(file);
  return { url: dataUrl, mediaType };
}

export async function resolveProfileBannerMedia(bannerUrl: string): Promise<{
  src: string;
  isVideo: boolean;
  isGif: boolean;
  revoke?: () => void;
}> {
  if (!bannerUrl) {
    return { src: "", isVideo: false, isGif: false };
  }

  if (bannerUrl === BANNER_IDB_SENTINEL) {
    try {
      const stored = await readBannerBlob();
      if (stored?.blob) {
        const objectUrl = URL.createObjectURL(stored.blob);
        return {
          src: objectUrl,
          isVideo: isVideoBannerUrl("", stored.mimeType),
          isGif: isGifBannerUrl("", stored.mimeType),
          revoke: () => URL.revokeObjectURL(objectUrl),
        };
      }
    } catch {
      return { src: "", isVideo: false, isGif: false };
    }
    return { src: "", isVideo: false, isGif: false };
  }

  return {
    src: bannerUrl,
    isVideo: isVideoBannerUrl(bannerUrl),
    isGif: isGifBannerUrl(bannerUrl),
  };
}
