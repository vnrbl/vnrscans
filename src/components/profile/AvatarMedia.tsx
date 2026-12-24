"use client";

import React, { useEffect, useState } from "react";
import { resolveProfileAvatarMedia } from "@/lib/avatar-upload";
import type { MediaFraming } from "@/lib/roles-store";

interface AvatarMediaProps {
  src?: string | null;
  alt: string;
  fallback?: React.ReactNode;
  className?: string;
  framing?: Pick<MediaFraming, "x" | "y" | "zoom">;
  staticOnly?: boolean;
  onMediaType?: (info: { isVideo: boolean; isGif: boolean }) => void;
}

/**
 * Renders a user avatar supporting static images, animated GIFs,
 * looping short videos (.mp4 / .webm, including IndexedDB clips),
 * and non-destructive live pan/zoom framing.
 */
export function AvatarMedia({
  src,
  alt,
  fallback = null,
  className = "h-full w-full object-cover",
  framing,
  staticOnly = false,
  onMediaType,
}: AvatarMediaProps) {
  const [resolved, setResolved] = useState<{
    src: string;
    isVideo: boolean;
    isGif: boolean;
  }>({ src: "", isVideo: false, isGif: false });

  const [failed,setFailed]=useState("");
  useEffect(() => {
    setFailed("");
    let cancelled = false;
    let revokeFn: (() => void) | undefined;

    if (!src) {
      setResolved({ src: "", isVideo: false, isGif: false });
      onMediaType?.({ isVideo: false, isGif: false });
      return;
    }

    resolveProfileAvatarMedia(src).then((res) => {
      if (cancelled) {
        res.revoke?.();
        return;
      }
      revokeFn = res.revoke;
      setResolved({ src: res.src, isVideo: res.isVideo, isGif: res.isGif });
      onMediaType?.({ isVideo: res.isVideo, isGif: res.isGif });
    });

    return () => {
      cancelled = true;
      revokeFn?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  if (!resolved.src || failed === resolved.src) {
    return <>{fallback}</>;
  }

  const mediaStyle: React.CSSProperties | undefined = framing
    ? {
        objectPosition: `${framing.x}% ${framing.y}%`,
        transform: framing.zoom && framing.zoom !== 1 ? `scale(${framing.zoom})` : undefined,
        transformOrigin: `${framing.x}% ${framing.y}%`,
      }
    : undefined;

  if (resolved.isVideo) {
    return (
      <video
        key={resolved.src}
        src={resolved.src}
        onError={() => setFailed(resolved.src)}
        preload={staticOnly ? "metadata" : "auto"}
        autoPlay={!staticOnly}
        loop={!staticOnly}
        muted
        playsInline
        className={className}
        style={mediaStyle}
      />
    );
  }

  return <img onError={() => setFailed(resolved.src)} src={resolved.src} alt={alt} className={className} style={mediaStyle} />;
}
