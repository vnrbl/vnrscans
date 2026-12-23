"use client";

import { cn } from "@/lib/utils";

/**
 * Festive loading state:
 * - On Christmas themes (`html[data-color-theme^="christmas-"]`): displays a
 *   miniature rotating champagne-gold crystalline snowflake ornament.
 * - On all other themes: displays a clean minimal arc spinner.
 */
export function ChristmasOrnamentLoader({
  label = "Opening the archive…",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("inline-flex flex-col items-center justify-center gap-3", className)}
    >
      {/* Standard spinner (hidden on Christmas themes via CSS) */}
      <span
        aria-hidden="true"
        className="xmas-hide-default-loader h-8 w-8 rounded-full border-2 border-[var(--border)] border-t-primary animate-spin"
      />

      {/* Festive brass ornament + rotating snowflake (shown on Christmas themes via CSS) */}
      <svg
        viewBox="0 0 48 54"
        width="44"
        height="50"
        fill="none"
        aria-hidden="true"
        className="xmas-ornament-loader hidden"
      >
        <line x1="24" y1="0" x2="24" y2="9" stroke="#D9B674" strokeWidth="1.4" />
        <rect x="20" y="8" width="8" height="4" rx="1" fill="#D9B674" />
        <circle
          cx="24"
          cy="30"
          r="18"
          fill="#103C2F"
          stroke="#D9B674"
          strokeWidth="1.4"
        />
        <g className="xmas-ornament-snowflake" style={{ transformOrigin: "24px 30px" }}>
          <g stroke="#F7F0E2" strokeWidth="1.35" strokeLinecap="round">
            <line x1="24" y1="18" x2="24" y2="42" />
            <line x1="13.6" y1="24" x2="34.4" y2="36" />
            <line x1="34.4" y1="24" x2="13.6" y2="36" />
          </g>
          <circle cx="24" cy="30" r="2.2" fill="#D9B674" />
        </g>
      </svg>

      {label && (
        <span className="text-xs font-medium text-[var(--muted-foreground)]">{label}</span>
      )}
    </div>
  );
}
