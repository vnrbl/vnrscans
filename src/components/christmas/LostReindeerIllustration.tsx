import React from "react";

/**
 * Original hand-crafted vector illustration of a lost winter reindeer wearing a
 * cranberry reading scarf, holding a warm brass lantern beside a stack of manga volumes.
 * Used on the 404 screen and seasonal empty states.
 */
export function LostReindeerIllustration({ className = "w-56 h-44" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 260 190"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id="reindeerLanternGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF4C4" stopOpacity="0.85" />
          <stop offset="52%" stopColor="#D9B674" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#D9B674" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft snowdrift base */}
      <ellipse cx="130" cy="166" rx="108" ry="14" fill="var(--surface-2)" />
      <path
        d="M34 165 Q82 154 134 163 T228 164"
        stroke="#D9B674"
        strokeOpacity="0.28"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Small snow-dusted evergreen sapling on left */}
      <g transform="translate(36 102)">
        <polygon points="18,8 4,34 32,34" fill="#103C2F" />
        <polygon points="18,24 0,56 36,56" fill="#103C2F" />
        <path d="M6 33 Q18 29 30 33 M2 55 Q18 50 34 55" stroke="#F7F0E2" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="15" y="56" width="6" height="9" fill="#4A3222" />
      </g>

      {/* Stack of bound manga volumes on right */}
      <g transform="translate(172 126)">
        <rect x="0" y="24" width="46" height="11" rx="2" fill="#103C2F" stroke="#D9B674" strokeWidth="0.9" />
        <line x1="6" y1="29.5" x2="40" y2="29.5" stroke="#F7F0E2" strokeWidth="1.4" opacity="0.7" />
        <rect x="3" y="13" width="42" height="10" rx="2" fill="#A52639" stroke="#D9B674" strokeWidth="0.9" />
        <line x1="8" y1="18" x2="39" y2="18" stroke="#F7F0E2" strokeWidth="1.3" opacity="0.75" />
        <rect x="1" y="3" width="40" height="9.5" rx="2" fill="#274038" stroke="#D9B674" strokeWidth="0.85" />
        {/* Tiny snow cap on top manga volume */}
        <path d="M3 3 Q14 0 24 2.5 T39 2.5" stroke="#F7F0E2" strokeWidth="2.4" strokeLinecap="round" />
        {/* Question mark bookmark ribbon */}
        <path d="M32 13 V23 L35 20.5 L38 23 V13" fill="#D9B674" />
      </g>

      {/* Reindeer body & legs */}
      <g transform="translate(76 40)">
        {/* Antlers */}
        <path
          d="M36 32 C28 18, 18 14, 14 4 M24 19 L14 18 M30 24 L27 12"
          stroke="#C7A36B"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M52 32 C60 18, 70 14, 74 4 M64 19 L74 18 M58 24 L61 12"
          stroke="#C7A36B"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Ears */}
        <ellipse cx="29" cy="36" rx="6" ry="3.2" transform="rotate(-22 29 36)" fill="#8C5E3C" />
        <ellipse cx="59" cy="36" rx="6" ry="3.2" transform="rotate(22 59 36)" fill="#8C5E3C" />

        {/* Torso & tucked legs */}
        <rect x="22" y="76" width="42" height="30" rx="14" fill="#8C5E3C" />
        <line x1="30" y1="102" x2="28" y2="125" stroke="#734B2E" strokeWidth="4.5" strokeLinecap="round" />
        <line x1="40" y1="103" x2="40" y2="125" stroke="#8C5E3C" strokeWidth="4.5" strokeLinecap="round" />
        <line x1="52" y1="103" x2="54" y2="125" stroke="#734B2E" strokeWidth="4.5" strokeLinecap="round" />
        <line x1="59" y1="101" x2="65" y2="124" stroke="#8C5E3C" strokeWidth="4.5" strokeLinecap="round" />
        {/* Fluffy tail */}
        <path d="M19 82 C12 77, 11 86, 18 89 Z" fill="#F7F0E2" />

        {/* Neck & Head */}
        <path d="M35 58 L32 82 L52 82 L49 58 Z" fill="#8C5E3C" />
        <ellipse cx="45" cy="46" rx="16" ry="14" fill="#9C6B46" />
        <ellipse cx="54" cy="49" rx="9" ry="7" fill="#C49A76" />

        {/* Gentle searching eyes & warm cranberry nose */}
        <circle cx="43" cy="43" r="2.1" fill="#0B201A" />
        <circle cx="43.7" cy="42.3" r="0.7" fill="#FFFFFF" />
        {/* Little reading spectacles */}
        <circle cx="43" cy="43" r="4.6" stroke="#D9B674" strokeWidth="1.1" />
        <line x1="38.4" y1="42.5" x2="33" y2="40.5" stroke="#D9B674" strokeWidth="1" />
        <circle cx="62" cy="48" r="3.1" fill="#A52639" />
        <circle cx="61.2" cy="47.1" r="0.9" fill="#F7F0E2" opacity="0.8" />

        {/* Cranberry & gold knitted winter scarf */}
        <path
          d="M31 67 Q44 73 54 66 L52 75 Q43 80 30 74 Z"
          fill="#A52639"
          stroke="#D9B674"
          strokeWidth="0.9"
        />
        <path
          d="M34 73 L28 92 L36 94 L40 75 Z"
          fill="#A52639"
          stroke="#D9B674"
          strokeWidth="0.8"
        />

        {/* Brass library lantern held forward */}
        <circle cx="84" cy="76" r="26" fill="url(#reindeerLanternGlow)" />
        <path d="M56 52 Q70 50 84 56" stroke="#734B2E" strokeWidth="2.2" strokeLinecap="round" />
        <g transform="translate(76 55)">
          <path d="M4 3 A4 4 0 0 1 12 3" stroke="#D9B674" strokeWidth="1.3" />
          <polygon points="2,6 14,6 16,24 0,24" fill="#103C2F" stroke="#D9B674" strokeWidth="1.2" />
          <rect x="4" y="9" width="8" height="12" rx="2" fill="#FFF2BF" />
          <rect x="0" y="24" width="16" height="3" rx="1" fill="#D9B674" />
        </g>
      </g>

      {/* Floating gentle snowflakes */}
      <circle cx="58" cy="34" r="2" fill="#D9B674" opacity="0.7" />
      <circle cx="196" cy="42" r="2.2" fill="#F7F0E2" opacity="0.75" />
      <circle cx="218" cy="78" r="1.6" fill="#D9B674" opacity="0.65" />
    </svg>
  );
}
