"use client";

import React from "react";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import { cn } from "@/lib/utils";

type LogoSize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_CLASSES: Record<LogoSize, string> = {
  xs: "h-6 w-6",
  sm: "h-8 w-8",
  md: "h-9 w-9",
  lg: "h-12 w-12",
  xl: "h-14 w-14 sm:h-16 sm:w-16",
};

export const DEFAULT_LOGO_CREST_URL = "/brand/logo-crest.png?v=crimson1";

interface BrandLogoProps {
  size?: LogoSize;
  withWordmark?: boolean;
  wordmarkClassName?: string;
  className?: string;
  imgClassName?: string;
}

export function BrandLogo({
  size = "md",
  withWordmark = false,
  wordmarkClassName,
  className,
  imgClassName,
}: BrandLogoProps) {
  const liveSettings = useLiveSiteSettings();
  const src = liveSettings.logoUrl?.trim() || DEFAULT_LOGO_CREST_URL;
  const name = liveSettings.siteName || "MommyScans";

  // Split "MommyScans" into white "MOMMY" + violet "SCANS" when matching default branding
  const isMommyScans = /^mommy\s*scans$/i.test(name.trim());

  return (
    <span className={cn("inline-flex items-center gap-2.5 shrink-0", className)}>
      <img
        src={src}
        alt={`${name} crest logo`}
        className={cn(
          SIZE_CLASSES[size],
          "rounded-full object-cover select-none ring-1 ring-primary/40",
          imgClassName
        )}
        style={{ filter: "drop-shadow(0 0 12px var(--accent-glow))" }}
      />
      {withWordmark && (
        <span
          className={cn(
            "font-black tracking-wider uppercase font-sans leading-none text-sm sm:text-base",
            wordmarkClassName
          )}
        >
          {isMommyScans ? (
            <>
              <span className="text-foreground">MOMMY</span>
              <span className="text-primary">SCANS</span>
            </>
          ) : (
            <span className="text-foreground">{name}</span>
          )}
        </span>
      )}
    </span>
  );
}
