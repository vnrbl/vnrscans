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

const HAT_SIZE_CLASSES: Record<LogoSize, string> = {
  xs: "w-4 h-4 -top-1.5 -left-1",
  sm: "w-5 h-5 -top-2 -left-1.5",
  md: "w-6 h-6 -top-2.5 -left-1.5",
  lg: "w-7 h-7 -top-3 -left-2",
  xl: "w-8 h-8 -top-3.5 -left-2",
};

export const DEFAULT_LOGO_CREST_URL = "/brand/opt/logo-crest-192.webp";
const DEFAULT_LOGO_SRCSET =
  "/brand/opt/logo-crest-96.webp 96w, /brand/opt/logo-crest-192.webp 192w, /brand/opt/logo-crest-384.webp 384w";

const SIZE_PX: Record<LogoSize, number> = {
  xs: 24,
  sm: 32,
  md: 36,
  lg: 48,
  xl: 64,
};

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
  const rawLogo = liveSettings.logoUrl?.trim();
  const isDefaultLogo =
    !rawLogo ||
    rawLogo.startsWith("/brand/logo-crest.png") ||
    rawLogo.startsWith("/brand/opt/logo-crest-");
  const src = isDefaultLogo ? DEFAULT_LOGO_CREST_URL : rawLogo;
  const px = SIZE_PX[size];
  const name = liveSettings.siteName || "MommyScans";

  const isMommyScans = /^mommy\s*scans$/i.test(name.trim());

  return (
    <span className={cn("group/brand inline-flex items-center gap-2.5 shrink-0", className)}>
      <span className="relative inline-flex shrink-0">
        <img
          src={src}
          srcSet={isDefaultLogo ? DEFAULT_LOGO_SRCSET : undefined}
          sizes={isDefaultLogo ? `${px}px` : undefined}
          width={px}
          height={px}
          decoding="async"
          alt={`${name} crest logo`}
          className={cn(
            SIZE_CLASSES[size],
            "rounded-full object-cover select-none ring-1 ring-primary/30",
            imgClassName
          )}
        />
        {/* Hand-crafted Santa hat perched on the existing logo ONLY in Christmas themes */}
        <svg
          viewBox="0 0 36 32"
          fill="none"
          aria-hidden="true"
          className={cn(
            "christmas-logo-hat pointer-events-none absolute z-10 hidden transition-transform duration-200 ease-out group-hover/brand:-rotate-6",
            HAT_SIZE_CLASSES[size]
          )}
        >
          {/* Cranberry velvet folded cone */}
          <path
            d="M6 22 C8 10, 17 3, 27 6 C31 7.5, 33 12, 31 16 C28 13, 24 12, 21 15 L27 22 Z"
            fill="#A52639"
            stroke="#6E1523"
            strokeWidth="0.9"
          />
          {/* Velvet highlight fold */}
          <path
            d="M11 19 C13 12, 18 7.5, 25 8"
            stroke="#D96B7C"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.65"
          />
          {/* Warm ivory fur brim */}
          <rect
            x="4"
            y="20"
            width="24"
            height="6.2"
            rx="3.1"
            transform="rotate(-8 4 20)"
            fill="#F7F0E2"
            stroke="#D9B674"
            strokeWidth="0.8"
          />
          {/* Fluffy pom-pom */}
          <circle
            cx="31.2"
            cy="15.8"
            r="3.6"
            fill="#F7F0E2"
            stroke="#D9B674"
            strokeWidth="0.75"
          />
        </svg>
      </span>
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
