"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { isReaderLayoutPath } from "@/lib/layout";

/**
 * SmoothScrollProvider — powered by Lenis (lenis.dev)
 *
 * Respects user `smoothScroll`, `reducedMotion`, and OS `prefers-reduced-motion`,
 * and automatically disables wheel interception on reader/auth views so chapter
 * scrolling stays strictly native and zero-latency.
 */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { settings } = useReaderSettings();
  const isBareRoute = isReaderLayoutPath(pathname) || pathname.startsWith("/auth");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isBareRoute || !settings.smoothScroll || settings.reducedMotion) return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      lerp: 0.095,
      smoothWheel: true,
      wheelMultiplier: 1.0,
      touchMultiplier: 1.2,
      autoRaf: true,
    });

    return () => {
      lenis.destroy();
    };
  }, [isBareRoute, settings.smoothScroll, settings.reducedMotion]);

  return (
    <>
      {!isBareRoute && !settings.reducedMotion && (
        <div className="scroll-progress-rail" aria-hidden="true" />
      )}
      {children}
    </>
  );
}
