"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * SmoothScrollProvider — Zero-Jank Native GPU Compositor Scrolling
 *
 * Uses the browser's hardware-accelerated native compositor thread (60/120/144Hz)
 * with zero non-passive `wheel` event interception and zero permanent main-thread
 * `requestAnimationFrame` loops, ensuring instant, silky-smooth scrolling across
 * image-heavy feeds and animated seasonal themes.
 */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const prevPathRef = useRef<string>(pathname);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;

    const hash = window.location.hash;
    if (hash && hash.length > 1) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: "auto", block: "start" });
        return;
      }
    }
  }, [pathname]);

  return <>{children}</>;
}
