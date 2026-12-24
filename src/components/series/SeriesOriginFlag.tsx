"use client";

import React from "react";

export type OriginCountryCode = "KR" | "CN" | "JP";

export function resolveSeriesOriginCountry(
  type?: string | null,
  alternativeTitles?: string | null
): { code: OriginCountryCode; countryName: string } {
  const normalizedType = String(type || "").toLowerCase().trim();

  if (normalizedType === "manhwa") {
    return { code: "KR", countryName: "South Korea" };
  }
  if (normalizedType === "manhua") {
    return { code: "CN", countryName: "China" };
  }
  if (normalizedType === "manga") {
    return { code: "JP", countryName: "Japan" };
  }

  // For novels or unspecified format, infer origin from native script in alternative titles
  const alt = String(alternativeTitles || "");
  if (/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(alt)) {
    return { code: "KR", countryName: "South Korea" };
  }
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(alt)) {
    return { code: "JP", countryName: "Japan" };
  }
  if (/[\u4E00-\u9FFF]/.test(alt)) {
    return { code: "CN", countryName: "China" };
  }

  return { code: "KR", countryName: "South Korea" };
}

interface SeriesOriginFlagProps {
  type?: string | null;
  alternativeTitles?: string | null;
  size?: "xs" | "sm" | "md";
  className?: string;
}

export function SeriesOriginFlag({
  type,
  alternativeTitles,
  size = "sm",
  className = "",
}: SeriesOriginFlagProps) {
  const { code, countryName } = resolveSeriesOriginCountry(type, alternativeTitles);

  const dims =
    size === "md"
      ? "h-[20px] w-[29px] rounded-[4px]"
      : size === "xs"
        ? "h-[13px] w-[19px] rounded-[2.5px]"
        : "h-[16px] w-[24px] rounded-[3px]";

  return (
    <span
      role="img"
      aria-label={`Origin: ${countryName}`}
      title={`Origin: ${countryName}`}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-white/20 shadow-sm select-none align-middle ${dims} ${className}`}
    >
      {code === "KR" && (
        <svg viewBox="0 0 36 24" className="h-full w-full block" aria-hidden="true">
          <rect width="36" height="24" fill="#FFFFFF" />
          {/* Taeguk (Red top, Blue bottom rotated subtly) */}
          <g transform="translate(18 12) rotate(-33.69)">
            <circle r="6" fill="#CD2E3A" />
            <path d="M -6,0 A 6,6 0 0,0 6,0 A 3,3 0 0,1 0,0 A 3,3 0 0,0 -6,0 Z" fill="#0047A0" />
          </g>
          {/* Four corner trigrams (Geon, Gon, Gam, Ri) */}
          <g fill="#111318">
            {/* Top-left: Geon (3 solid bars) */}
            <g transform="translate(7.4 5.5) rotate(-56.31)">
              <rect x="-2.8" y="-1.7" width="5.6" height="0.85" rx="0.2" />
              <rect x="-2.8" y="-0.42" width="5.6" height="0.85" rx="0.2" />
              <rect x="-2.8" y="0.85" width="5.6" height="0.85" rx="0.2" />
            </g>
            {/* Bottom-right: Gon (3 broken bars) */}
            <g transform="translate(28.6 18.5) rotate(-56.31)">
              <rect x="-2.8" y="-1.7" width="2.45" height="0.85" rx="0.2" />
              <rect x="0.35" y="-1.7" width="2.45" height="0.85" rx="0.2" />
              <rect x="-2.8" y="-0.42" width="2.45" height="0.85" rx="0.2" />
              <rect x="0.35" y="-0.42" width="2.45" height="0.85" rx="0.2" />
              <rect x="-2.8" y="0.85" width="2.45" height="0.85" rx="0.2" />
              <rect x="0.35" y="0.85" width="2.45" height="0.85" rx="0.2" />
            </g>
            {/* Top-right: Gam (broken, solid, broken) */}
            <g transform="translate(28.6 5.5) rotate(56.31)">
              <rect x="-2.8" y="-1.7" width="2.45" height="0.85" rx="0.2" />
              <rect x="0.35" y="-1.7" width="2.45" height="0.85" rx="0.2" />
              <rect x="-2.8" y="-0.42" width="5.6" height="0.85" rx="0.2" />
              <rect x="-2.8" y="0.85" width="2.45" height="0.85" rx="0.2" />
              <rect x="0.35" y="0.85" width="2.45" height="0.85" rx="0.2" />
            </g>
            {/* Bottom-left: Ri (solid, broken, solid) */}
            <g transform="translate(7.4 18.5) rotate(56.31)">
              <rect x="-2.8" y="-1.7" width="5.6" height="0.85" rx="0.2" />
              <rect x="-2.8" y="-0.42" width="2.45" height="0.85" rx="0.2" />
              <rect x="0.35" y="-0.42" width="2.45" height="0.85" rx="0.2" />
              <rect x="-2.8" y="0.85" width="5.6" height="0.85" rx="0.2" />
            </g>
          </g>
        </svg>
      )}

      {code === "CN" && (
        <svg viewBox="0 0 36 24" className="h-full w-full block" aria-hidden="true">
          <rect width="36" height="24" fill="#DE2910" />
          {/* Main Five-Pointed Star */}
          <polygon
            fill="#FFDE00"
            points="6.5,2.6 7.45,5.5 10.5,5.5 8.03,7.3 8.97,10.2 6.5,8.4 4.03,10.2 4.97,7.3 2.5,5.5 5.55,5.5"
          />
          {/* Four Arc Stars */}
          <circle cx="12.6" cy="3.0" r="1.05" fill="#FFDE00" />
          <circle cx="14.7" cy="5.4" r="1.05" fill="#FFDE00" />
          <circle cx="14.7" cy="8.7" r="1.05" fill="#FFDE00" />
          <circle cx="12.6" cy="11.1" r="1.05" fill="#FFDE00" />
        </svg>
      )}

      {code === "JP" && (
        <svg viewBox="0 0 36 24" className="h-full w-full block" aria-hidden="true">
          <rect width="36" height="24" fill="#FFFFFF" />
          <circle cx="18" cy="12" r="7" fill="#BC002D" />
        </svg>
      )}
    </span>
  );
}
