"use client";

import React from "react";
import { cn } from "@/lib/utils";

export type KnitSurfaceVariant = "panel" | "patch-primary" | "patch-secondary" | "rib";

export interface KnitSurfaceProps extends React.HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "aside" | "header";
  variant?: KnitSurfaceVariant;
  withTopTrim?: boolean;
}

/**
 * Reusable KnitSurface textile container.
 * On non-knit themes it behaves as a clean semantic surface (`bg-[var(--surface-1)] border-[var(--border)]`);
 * on the 5 Winter Knit themes it activates fine V-stitch wool grain, outer fabric fold,
 * and inset embroidered running-stitch seams via CSS custom properties.
 */
export function KnitSurface({
  as: Tag = "div",
  variant = "panel",
  withTopTrim = false,
  className,
  children,
  ...props
}: KnitSurfaceProps) {
  const variantClass =
    variant === "patch-primary"
      ? "knit-patch-btn-primary"
      : variant === "patch-secondary"
        ? "knit-patch-btn-secondary"
        : "knit-surface";

  return (
    <Tag
      className={cn(
        "rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] overflow-hidden",
        variantClass,
        className
      )}
      {...props}
    >
      {withTopTrim && <div aria-hidden="true" className="knit-woven-trim" />}
      {children}
    </Tag>
  );
}

/**
 * Continuous horizontal woven chain-stitch trim bar rendered on the 5 Winter Knit themes
 * (auto-hidden via CSS on non-knit themes and on admin.vnrscans.com).
 */
export function KnitWovenTrim({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("knit-woven-trim", className)} />;
}
