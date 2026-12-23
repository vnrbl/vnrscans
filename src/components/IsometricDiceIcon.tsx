import React from "react";

/**
 * Isometric two-dice icon SVG extracted into a tiny standalone module so
 * HiveEditorialHero does not pull DiceRollOverlay + DEMO_SERIES into /home's initial bundle.
 */
export function IsometricDiceIcon({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      {/* Back die */}
      <rect
        x="24"
        y="6"
        width="32"
        height="32"
        rx="7"
        fill="#E7E0D3"
        stroke="#23262C"
        strokeWidth="2.5"
        transform="rotate(8 40 22)"
      />
      <circle cx="34" cy="15" r="2.6" fill="#3A3F4A" />
      <circle cx="46" cy="28" r="2.6" fill="#3A3F4A" />
      <circle cx="46" cy="16" r="2.6" fill="#3A3F4A" />
      <circle cx="33" cy="27" r="2.6" fill="#3A3F4A" />
      {/* Front die */}
      <rect
        x="7"
        y="22"
        width="36"
        height="36"
        rx="8"
        fill="#F4EFE6"
        stroke="#23262C"
        strokeWidth="2.5"
        transform="rotate(-7 25 40)"
      />
      {/* Open-book centerpiece pip in accent emerald/violet */}
      <path
        d="M19 37c2.4-1.2 4.6-.4 6 .9 1.4-1.3 3.6-2.1 6-.9v7.5c-2.4-1.1-4.6-.3-6 1-1.4-1.3-3.6-2.1-6-1V37z"
        fill="var(--accent-hex, #10b981)"
      />
      <circle cx="15.5" cy="31.5" r="2.3" fill="#23262C" />
      <circle cx="34.5" cy="49.5" r="2.3" fill="#23262C" />
    </svg>
  );
}
