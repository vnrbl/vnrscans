"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { isReaderLayoutPath } from "@/lib/layout";

/**
 * SmoothScrollProvider — powered by Lenis (lenis.dev)
 *
 * Desktop pointer devices get responsive wheel smoothing (snappy lerp, 1:1
 * wheel step). Touch devices keep native momentum scrolling, and reader/auth
 * routes stay native so the chapter engine keeps precise scroll control.
 */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { settings } = useReaderSettings();
  const isAuthRoute = pathname.startsWith("/auth");
  const isReaderRoute = isReaderLayoutPath(pathname);
  const lenisRef = useRef<{
    destroy: () => void;
    resize: () => void;
    scrollTo: (target: number, opts?: { immediate?: boolean }) => void;
  } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isAuthRoute || isReaderRoute || !settings.smoothScroll || settings.reducedMotion) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Phones/tablets already have hardware-accelerated native momentum scroll.
    // Lenis only smooths wheel input (syncTouch is off), so skip it entirely
    // on coarse pointers to avoid adding another main-thread loop.
    if (window.matchMedia("(hover: none), (pointer: coarse)").matches) return;

    let cancelled = false;

    import("lenis")
      .then(({ default: Lenis }) => {
        if (cancelled) return;
        const instance = new Lenis({
          // Higher lerp = catches up faster, matching native scroll feel
          // instead of lagging behind the wheel.
          lerp: 0.18,
          smoothWheel: true,
          wheelMultiplier: 1,
          syncTouch: false,
          autoResize: true,
          autoRaf: true,
        });
        lenisRef.current = instance;
      })
      .catch(() => {
        // Fallback to native scrolling if dynamic import fails
      });

    return () => {
      cancelled = true;
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };
  }, [isAuthRoute, isReaderRoute, settings.smoothScroll, settings.reducedMotion]);

  // Recalculate & reset cleanly on route navigation (preserving #hash anchor jumps)
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    const hash = window.location.hash;
    if (hash && hash.length > 1) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        const y = target.getBoundingClientRect().top + window.scrollY - 72;
        lenis.scrollTo(Math.max(0, y), { immediate: false });
        return;
      }
    }
    lenis.scrollTo(0, { immediate: true });
    const t = window.setTimeout(() => lenis.resize(), 180);
    return () => window.clearTimeout(t);
  }, [pathname]);

  return (
    <>
      {!isAuthRoute && !isReaderRoute && !settings.reducedMotion && (
        <div className="scroll-progress-rail" aria-hidden="true" />
      )}
      {children}
    </>
  );
}
