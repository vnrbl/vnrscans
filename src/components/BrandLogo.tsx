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
  xs: "w-4.5 h-4.5 -top-2 -left-1.5",
  sm: "w-5.5 h-5.5 -top-2.5 -left-1.5",
  md: "w-6.5 h-6.5 -top-3 -left-2",
  lg: "w-8 h-8 -top-3.5 -left-2.5",
  xl: "w-10 h-10 -top-4 -left-3",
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

export function LogoSantaCapSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 44 38"
      fill="none"
      aria-hidden="true"
      data-testid="brand-christmas-cap"
      className={cn(
        "christmas-logo-hat pointer-events-none select-none",
        className
      )}
    >
      <defs>
        <linearGradient id="msSantaVelvet" x1="6" y1="5" x2="34" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#DF344B" />
          <stop offset="0.52" stopColor="#B41F35" />
          <stop offset="1" stopColor="#7A1121" />
        </linearGradient>
        <linearGradient id="msSantaFur" x1="3" y1="21" x2="31" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFDF9" />
          <stop offset="0.65" stopColor="#F5ECDC" />
          <stop offset="1" stopColor="#E4D3B5" />
        </linearGradient>
      </defs>
      {/* Subtle drop shadow onto logo crown */}
      <ellipse cx="17" cy="27.5" rx="13" ry="3.2" fill="rgba(0,0,0,0.28)" />
      {/* Draped cranberry-velvet Santa cone curving right with natural fold */}
      <path
        d="M5.8 25.2 C7.2 11.8, 16.8 3.6, 28.4 6.2 C34.6 7.6, 38.5 12.8, 37.2 18.8 C34.1 15.6, 29.8 14.8, 26.2 17.6 L30.2 24.4 Z"
        fill="url(#msSantaVelvet)"
        stroke="#5E0D19"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      {/* Crease shadow & silk sheen */}
      <path
        d="M18.5 15.4 C22.5 13.4, 26.4 13.6, 29.6 15.8"
        stroke="#5E0D19"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M10.5 21.2 C12.6 13.2, 18.6 8.2, 26.5 8.5"
        stroke="#FF9AA8"
        strokeWidth="1.35"
        strokeLinecap="round"
        opacity="0.62"
      />
      {/* Champagne-gold piping along brim top */}
      <path
        d="M4.8 23.4 Q17.2 19.6 29.8 21.8"
        stroke="#D9B674"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      {/* Plush scalloped ermine-fur brim perched at -10deg */}
      <path
        d="M3.6 25.4 C3.2 22.8, 5.6 21.2, 8.4 21.5 C10.6 20.4, 13.8 20.3, 16.4 21.1 C19.2 20.1, 22.6 20.2, 25.1 21.2 C27.8 20.8, 30.6 22.2, 30.5 24.8 C30.4 27.3, 27.8 28.6, 24.8 28.2 C22.0 29.0, 18.6 29.0, 15.8 28.3 C12.9 29.1, 9.6 29.1, 7.1 28.3 C4.8 28.4, 3.8 27.1, 3.6 25.4 Z"
        transform="rotate(-9 17 24.5)"
        fill="url(#msSantaFur)"
        stroke="#D9B674"
        strokeWidth="0.85"
      />
      {/* Fluffy snow-white pom-pom tassel */}
      <circle
        cx="37.4"
        cy="19.4"
        r="4.3"
        fill="url(#msSantaFur)"
        stroke="#D9B674"
        strokeWidth="0.85"
      />
      <circle cx="36.1" cy="18.1" r="1.2" fill="#FFFFFF" opacity="0.9" />
    </svg>
  );
}

interface BrandLogoProps {
  size?: LogoSize;
  withWordmark?: boolean;
  wordmarkClassName?: string;
  className?: string;
  imgClassName?: string;
  showChristmasCap?: boolean;
}

export function BrandLogo({
  size = "md",
  withWordmark = false,
  wordmarkClassName,
  className,
  imgClassName,
  showChristmasCap,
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
  const wearCap =
    showChristmasCap !== undefined
      ? showChristmasCap
      : liveSettings.enableChristmasLogoCap !== false;

  const isMommyScans = /^mommy\s*scans$/i.test(name.trim());

  return (
    <span className={cn("group/brand inline-flex items-center gap-2.5 shrink-0 overflow-visible", className)}>
      <span className="relative inline-flex shrink-0 overflow-visible">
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
        {wearCap && (
          <LogoSantaCapSvg
            className={cn(
              "absolute z-10 block transition-transform duration-200 ease-out group-hover/brand:-rotate-6",
              HAT_SIZE_CLASSES[size]
            )}
          />
        )}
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
