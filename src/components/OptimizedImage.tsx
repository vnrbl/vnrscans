"use client";

import { useState, useEffect, useRef } from "react";
import { BookOpen } from "lucide-react";

interface OptimizedImageProps {
  src: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  priority?: boolean;
  sizes?: string;
  onLoad?: () => void;
  seriesId?: string;
  fit?: "cover" | "contain";
  imageClassName?: string;
}

// Shared singleton IntersectionObserver for all cards sitewide
type ImageObserverCallback = (isIntersecting: boolean) => void;
let sharedImageObserver: IntersectionObserver | null = null;
const observerCallbacks = new WeakMap<Element, ImageObserverCallback>();

function getSharedObserver(): IntersectionObserver | null {
  if (typeof window === "undefined" || !("IntersectionObserver" in window)) return null;
  if (!sharedImageObserver) {
    sharedImageObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const cb = observerCallbacks.get(entry.target);
          if (cb) cb(entry.isIntersecting);
        }
      },
      { rootMargin: "300px" }
    );
  }
  return sharedImageObserver;
}

const favCoverCache = new Map<string, string | null>();

export function OptimizedImage({
  src,
  alt,
  className = "",
  fallbackClassName = "",
  priority = false,
  sizes = "(max-width: 640px) 48vw, (max-width: 1024px) 25vw, 220px",
  onLoad,
  seriesId,
  fit = "cover",
  imageClassName,
}: OptimizedImageProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [isInView, setIsInView] = useState(priority);
  const [isIntersecting, setIsIntersecting] = useState(priority);
  const [displaySrc, setDisplaySrc] = useState<string | null>(() => {
    if (seriesId && typeof window !== "undefined") {
      if (favCoverCache.has(seriesId)) return favCoverCache.get(seriesId) ?? src;
      try {
        const fav = localStorage.getItem(`fav-cover-${seriesId}`);
        favCoverCache.set(seriesId, fav);
        if (fav) return fav;
      } catch {
        // Storage unavailable
      }
    }
    return src;
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isVideo = displaySrc ? displaySrc.toLowerCase().split("?")[0].endsWith(".mp4") : false;

  // Single shared observer eliminates 50-100 separate C++ observer instances per page
  useEffect(() => {
    if (priority || !containerRef.current) {
      setIsInView(true);
      setIsIntersecting(true);
      return;
    }

    const el = containerRef.current;
    const observer = getSharedObserver();

    if (!observer) {
      setIsInView(true);
      setIsIntersecting(true);
      return;
    }

    observerCallbacks.set(el, (intersecting) => {
      setIsIntersecting(intersecting);
      if (intersecting) {
        setIsInView(true);
        if (!isVideo) {
          observer.unobserve(el);
          observerCallbacks.delete(el);
        }
      }
    });

    observer.observe(el);

    return () => {
      observer.unobserve(el);
      observerCallbacks.delete(el);
    };
  }, [priority, isVideo]);

  // Update displaySrc and clear previous error if src or seriesId prop changes
  useEffect(() => {
    setError(false);
    let nextSrc = src;
    if (seriesId && typeof window !== "undefined") {
      if (favCoverCache.has(seriesId)) {
        nextSrc = favCoverCache.get(seriesId) ?? src;
      } else {
        try {
          const fav = localStorage.getItem(`fav-cover-${seriesId}`);
          favCoverCache.set(seriesId, fav);
          if (fav) nextSrc = fav;
        } catch {
          // Storage unavailable
        }
      }
    }
    setDisplaySrc((prev) => {
      if (prev !== nextSrc) {
        setIsLoaded(false);
      }
      return nextSrc;
    });
  }, [src, seriesId]);

  // Immediately reveal browser-cached covers if `onLoad` already fired before React attached listeners
  useEffect(() => {
    const img = imgRef.current;
    if (isInView && img && img.complete && img.naturalWidth > 0) {
      setIsLoaded(true);
    }
  }, [displaySrc, isInView]);

  // Control video playback based on viewport intersection
  useEffect(() => {
    if (!isVideo || !videoRef.current) return;

    if (isIntersecting) {
      videoRef.current.play().catch(() => {
        // Handle autoplay blocking gracefully
      });
    } else {
      videoRef.current.pause();
    }
  }, [isIntersecting, isVideo]);

  const handleLoad = () => {
    setIsLoaded(true);
    onLoad?.();
  };

  const handleError = () => {
    setError(true);
  };

  if (!displaySrc || error) {
    return (
      <div
        ref={containerRef}
        role="img"
        aria-label={alt || "Artwork unavailable"}
        className={`flex flex-col items-center justify-center gap-2 bg-[var(--surface-2)] text-[var(--muted-foreground)] px-3 text-center ${fallbackClassName || className}`}
      >
        <BookOpen className="h-7 w-7 opacity-45" aria-hidden="true" />
        {alt && (
          <span className="line-clamp-2 text-[11px] font-medium leading-tight opacity-65">
            {alt}
          </span>
        )}
      </div>
    );
  }

  if (isVideo) {
    return (
      <div ref={containerRef} className={`relative overflow-hidden ${className}`}>
        {isInView ? (
          <video
            ref={videoRef}
            src={displaySrc}
            loop
            muted
            playsInline
            className={`h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"} transition-opacity duration-300 opacity-100`}
            draggable={false}
          />
        ) : (
          <div className="absolute inset-0 bg-secondary animate-pulse" />
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${className}`} ref={containerRef}>
      {!isLoaded && !priority && (
        <div className="absolute inset-0 animate-pulse bg-secondary" />
      )}
      {isInView && (
        <img
          ref={imgRef}
          src={displaySrc}
          alt={alt}
          width={300}
          height={450}
          sizes={sizes}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding={priority ? "sync" : "async"}
          referrerPolicy="no-referrer"
          onLoad={handleLoad}
          onError={handleError}
          className={`h-full ${
            imageClassName || (fit === "contain" ? "w-full object-contain" : "w-full object-cover")
          } ${
            priority
              ? "opacity-100"
              : `transition-opacity duration-200 ${isLoaded ? "opacity-100" : "opacity-0"}`
          }`}
          draggable={false}
        />
      )}
    </div>
  );
}
