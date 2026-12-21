"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { isReaderLayoutPath } from "@/lib/layout";

/**
 * SmoothScrollProvider — powered by Lenis (lenis.dev)
 *
 * Mounts immediately with exponential glide physics across Home, Series, Profile,
 * and vertical Chapter Reader pages so scrolling always feels velvety and responsive.
 * Skips only /auth, explicit user disable, or reduced-motion preferences.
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
    if (isAuthRoute || !settings.smoothScroll || settings.reducedMotion) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let resizeTimer: number | null = null;

    import("lenis")
      .then(({ default: Lenis }) => {
        if (cancelled) return;
        const instance = new Lenis({
          lerp: 0.14,
          smoothWheel: true,
          wheelMultiplier: 1.35,
          touchMultiplier: 1.5,
          autoRaf: true,
        });
        lenisRef.current = instance;

        // Keep scroll bounds synced as lazy chapter panels & cards load
        if (typeof ResizeObserver !== "undefined" && document.body) {
          resizeObserver = new ResizeObserver(() => {
            if (resizeTimer) window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(() => {
              instance.resize();
            }, 120);
          });
          resizeObserver.observe(document.body);
        }
      })
      .catch(() => {
        // Fallback to native scrolling if dynamic import fails
      });

    return () => {
      cancelled = true;
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };
  }, [isAuthRoute, settings.smoothScroll, settings.reducedMotion]);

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
