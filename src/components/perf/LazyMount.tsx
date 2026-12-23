"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface LazyMountProps {
  children: ReactNode;
  minHeight?: number;
  rootMargin?: string;
  className?: string;
}

/**
 * Defers mounting heavy below-the-fold sections until they approach the viewport,
 * reserving a matching minHeight box to keep CLS at 0.
 */
export function LazyMount({
  children,
  minHeight = 320,
  rootMargin = "400px 0px",
  className,
}: LazyMountProps) {
  const [mounted, setMounted] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mounted) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setMounted(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setMounted(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [mounted, rootMargin]);

  if (mounted) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      ref={ref}
      className={className}
      style={{
        minHeight: `${minHeight}px`,
        contentVisibility: "auto",
        containIntrinsicSize: `auto ${minHeight}px`,
      }}
      aria-busy="true"
    />
  );
}
