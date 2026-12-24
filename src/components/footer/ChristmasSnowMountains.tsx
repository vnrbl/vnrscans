"use client";

import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { migrateThemeKey } from "@/config/themes";
import { useLiveSiteSettings } from "@/lib/site-settings-store";

/**
 * Hand-crafted vector winter manga-library skyline:
 * - Snow-covered pitched library & village rooftops with brick chimneys & icicles
 * - Decorated evergreen Christmas trees with champagne-gold star toppers
 * - Softly glowing warm candlelit windows (gentle asynchronous flicker)
 * - Layered pillowed snowbanks, crystalline ice clusters & frozen mirror-ice pond on the footer ground
 * - Restrained editorial winter greeting
 */
export function ChristmasSnowMountains({
  variant = "markopolo",
}: {
  variant?: "markopolo" | "selemen";
}) {
  const { settings } = useReaderSettings();
  const liveSettings = useLiveSiteSettings();
  const effectiveTheme = migrateThemeKey(settings.colorTheme);
  const isChristmas =
    settings.themeMode !== "system" && effectiveTheme.startsWith("christmas-");

  if (!isChristmas) return null;

  const isIvory = effectiveTheme === "christmas-ivory";
  const wallA = isIvory ? "#1C4B3B" : "#0D271F";
  const wallB = isIvory ? "#153D30" : "#091D17";
  const roofSnow = isIvory ? "#FFFFFF" : "#F3F7F9";
  const roofEdge = isIvory ? "#C7D8E2" : "#B8D0DC";
  const pineNear = isIvory ? "#103C2F" : "#124234";
  const pineMid = isIvory ? "#1B5644" : "#0D3227";

  const snowBack = isIvory ? "#D6E6EE" : "#BDD4DF";
  const snowMid = isIvory ? "#EAF4F8" : "#D9EBF2";
  const snowFront = isIvory ? "#FFFFFF" : "#EFF7FA";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none w-full overflow-hidden ${
        variant === "markopolo"
          ? "relative h-[195px] sm:h-[225px] md:h-[250px] z-10"
          : "absolute inset-x-0 bottom-0 h-[170px] sm:h-[210px] md:h-[240px] z-[1]"
      }`}
    >
      {/* Restrained festive greeting tucked quietly above the snow-draped rooftops */}
      <div className="relative z-10 flex justify-center pt-1 sm:pt-2 px-4">
        <span
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 type-meta font-semibold tracking-wide"
          style={{
            fontFamily: "var(--font-theme-display), Georgia, serif",
            color: isIvory ? "#103C2F" : "#F7F0E2",
            backgroundColor: isIvory
              ? "rgba(252, 248, 239, 0.86)"
              : "rgba(11, 32, 26, 0.78)",
            border: isIvory
              ? "1px solid rgba(16, 60, 47, 0.10)"
              : "1px solid rgba(217, 182, 116, 0.12)",
          }}
        >
          <span style={{ color: "#D9B674" }}>✦</span>
          <span>
            Warm winter reading from the {liveSettings.siteName || "MommyScans"} archive
          </span>
          <span style={{ color: "#D9B674" }}>✦</span>
        </span>
      </div>

      <svg
        viewBox="0 0 1440 270"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 bottom-0 w-full h-[90%]"
        fill="none"
      >
        <defs>
          <radialGradient id="xmasWindowGlow" cx="50%" cy="50%" r="65%">
            <stop offset="0%" stopColor="#FFF4C8" />
            <stop offset="55%" stopColor="#E6B86A" />
            <stop offset="100%" stopColor="#B97B28" />
          </radialGradient>
          <linearGradient id="xmasFrozenIce" x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0%" stopColor="#77C3DF" />
            <stop offset="45%" stopColor="#DCF4FF" />
            <stop offset="78%" stopColor="#9BD6EC" />
            <stop offset="100%" stopColor="#CBEBFB" />
          </linearGradient>
          <linearGradient id="xmasIceShard" x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="52%" stopColor="#AEDFF2" />
            <stop offset="100%" stopColor="#5AA9C9" />
          </linearGradient>
        </defs>

        {/* Distant rolling snow hills */}
        <path
          d="M0 218 Q220 192 470 212 T960 206 T1440 215 L1440 270 L0 270 Z"
          fill={snowBack}
          opacity={isIvory ? "0.75" : "0.28"}
        />

        {/* ── Left Evergreen Tree Cluster ── */}
        <g transform="translate(52 100)">
          <path d="M36 0 L38.5 8 L47 10.5 L38.5 13 L36 21 L33.5 13 L25 10.5 L33.5 8 Z" fill="#D9B674" />
          <polygon points="36,16 12,62 60,62" fill={pineNear} />
          <polygon points="36,44 5,98 67,98" fill={pineNear} />
          <polygon points="36,76 -2,138 74,138" fill={pineNear} />
          <path d="M15 60 Q36 54 57 60 M8 96 Q36 89 64 96 M2 135 Q36 128 70 135" stroke={roofSnow} strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="28" cy="52" r="2.3" fill="#A52639" />
          <circle cx="44" cy="82" r="2.5" fill="#D9B674" />
          <circle cx="22" cy="116" r="2.6" fill="#A52639" />
          <circle cx="48" cy="120" r="2.3" fill="#FFF3C4" />
        </g>

        {/* ── Gables & Bookstore Left-Center ── */}
        <g transform="translate(150 112)">
          <rect x="86" y="6" width="14" height="30" fill="#5B2D29" />
          <rect x="84" y="4" width="18" height="5" rx="2" fill={roofSnow} />
          <polygon points="10,46 62,8 114,46" fill={wallA} />
          <rect x="18" y="46" width="88" height="86" fill={wallA} />
          <path d="M6 47 L62 6 L118 47" stroke={roofSnow} strokeWidth="6.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M6 49 L62 8 L118 49" stroke={roofEdge} strokeWidth="1.2" strokeLinecap="round" />
          {/* Hanging roof-eave icicles */}
          <polygon points="12,49 15,49 13.5,58" fill="url(#xmasIceShard)" />
          <polygon points="17,49 19.5,49 18.2,55" fill="url(#xmasIceShard)" />
          <polygon points="105,49 108,49 106.5,57" fill="url(#xmasIceShard)" />
          <polygon points="110,49 112.5,49 111.2,60" fill="url(#xmasIceShard)" />
          {/* Glowing library windows */}
          <rect x="31" y="58" width="16" height="22" rx="8" fill="url(#xmasWindowGlow)" className="xmas-window-flicker" />
          <rect x="77" y="58" width="16" height="22" rx="8" fill="url(#xmasWindowGlow)" />
          <rect x="31" y="90" width="22" height="24" rx="2" fill="url(#xmasWindowGlow)" />
          <rect x="71" y="90" width="22" height="24" rx="2" fill="url(#xmasWindowGlow)" className="xmas-window-flicker" />
          <path d="M39 58 V80 M31 69 H47 M85 58 V80 M77 69 H93" stroke={wallB} strokeWidth="1.3" />
        </g>

        {/* ── Tall Decorated Pine Between Buildings ── */}
        <g transform="translate(292 88)">
          <path d="M40 2 L43 11 L52 14 L43 17 L40 26 L37 17 L28 14 L37 11 Z" fill="#D9B674" />
          <polygon points="40,20 15,68 65,68" fill={pineMid} />
          <polygon points="40,50 7,108 73,108" fill={pineNear} />
          <polygon points="40,86 0,152 80,152" fill={pineNear} />
          <path d="M18 66 Q40 60 62 66 M10 106 Q40 99 70 106 M3 149 Q40 141 77 149" stroke={roofSnow} strokeWidth="3" strokeLinecap="round" />
          <path d="M22 58 Q40 68 58 58 M14 96 Q40 110 66 96 M7 136 Q40 150 73 136" stroke="#D9B674" strokeWidth="1.1" strokeDasharray="3 3" />
          <circle cx="32" cy="55" r="2.5" fill="#D9B674" />
          <circle cx="49" cy="88" r="2.8" fill="#A52639" />
          <circle cx="26" cy="126" r="2.8" fill="#FFF3C4" />
          <circle cx="55" cy="130" r="2.6" fill="#A52639" />
        </g>

        {/* ── Grand Central Archive Hall with Arched Windows, Icicles & Wreath ── */}
        <g transform="translate(410 96)">
          <rect x="40" y="10" width="16" height="32" fill="#4D2926" />
          <rect x="38" y="8" width="20" height="5" rx="2.5" fill={roofSnow} />
          <rect x="194" y="10" width="16" height="32" fill="#4D2926" />
          <rect x="192" y="8" width="20" height="5" rx="2.5" fill={roofSnow} />
          <polygon points="12,52 125,6 238,52" fill={wallB} />
          <rect x="22" y="52" width="206" height="96" fill={wallB} />
          <path d="M8 53 L125 4 L242 53" stroke={roofSnow} strokeWidth="6.8" strokeLinecap="round" strokeLinejoin="round" />
          {/* Eave icicles */}
          <polygon points="16,54 20,54 18,65" fill="url(#xmasIceShard)" />
          <polygon points="23,54 26,54 24.5,61" fill="url(#xmasIceShard)" />
          <polygon points="224,54 227,54 225.5,62" fill="url(#xmasIceShard)" />
          <polygon points="230,54 234,54 232,66" fill="url(#xmasIceShard)" />
          {/* Central wreath */}
          <circle cx="125" cy="34" r="9" stroke="#1F6E56" strokeWidth="3.5" fill="none" />
          <circle cx="125" cy="25" r="2.2" fill="#A52639" />
          <circle cx="125" cy="34" r="2" fill="#FFF3C4" />
          {/* Tall arched library windows */}
          {[46, 86, 142, 182].map((wx, idx) => (
            <g key={wx} transform={`translate(${wx} 64)`}>
              <rect
                x="0"
                y="0"
                width="22"
                height="46"
                rx="11"
                fill="url(#xmasWindowGlow)"
                className={idx % 2 === 0 ? "xmas-window-flicker" : undefined}
              />
              <path d="M11 0 V46 M0 20 H22 M0 33 H22" stroke={wallB} strokeWidth="1.4" />
              <rect x="-2" y="45" width="26" height="4.5" rx="2.2" fill={roofSnow} />
            </g>
          ))}
          {/* Warm arched doorway */}
          <path d="M114 146 V116 A11 11 0 0 1 136 116 V146 Z" fill="#63222D" stroke="#D9B674" strokeWidth="1.2" />
          <circle cx="125" cy="124" r="4" stroke="#1F6E56" strokeWidth="2.2" fill="none" />
        </g>

        {/* ── Center-Right Grand Christmas Tree ── */}
        <g transform="translate(694 70)">
          <path d="M52 0 L56 13 L69 17 L56 21 L52 34 L48 21 L35 17 L48 13 Z" fill="#D9B674" />
          <circle cx="52" cy="17" r="3" fill="#FFF9E6" />
          <polygon points="52,26 22,80 82,80" fill={pineNear} />
          <polygon points="52,62 12,126 92,126" fill={pineNear} />
          <polygon points="52,102 0,176 104,176" fill={pineNear} />
          <path d="M25 78 Q52 70 79 78 M16 124 Q52 115 88 124 M4 173 Q52 163 100 173" stroke={roofSnow} strokeWidth="3.4" strokeLinecap="round" />
          <path d="M30 66 Q52 80 74 66 M20 110 Q52 126 84 110 M10 156 Q52 174 94 156" stroke="#D9B674" strokeWidth="1.25" strokeDasharray="3.5 3" />
          <circle cx="40" cy="62" r="2.8" fill="#A52639" />
          <circle cx="63" cy="64" r="2.6" fill="#FFF3C4" />
          <circle cx="34" cy="106" r="3" fill="#D9B674" />
          <circle cx="54" cy="112" r="3.2" fill="#A52639" />
          <circle cx="72" cy="104" r="2.6" fill="#FFF3C4" />
          <circle cx="24" cy="152" r="3.2" fill="#A52639" />
          <circle cx="50" cy="158" r="3" fill="#D9B674" />
          <circle cx="78" cy="150" r="3.2" fill="#A52639" />
        </g>

        {/* ── Right Twin Stepped Townhouses ── */}
        <g transform="translate(836 108)">
          <polygon points="8,44 54,10 100,44" fill={wallA} />
          <rect x="14" y="44" width="80" height="90" fill={wallA} />
          <path d="M4 45 L54 8 L104 45" stroke={roofSnow} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <polygon points="10,47 13,47 11.5,56" fill="url(#xmasIceShard)" />
          <polygon points="94,47 97,47 95.5,55" fill="url(#xmasIceShard)" />
          <rect x="28" y="56" width="16" height="22" rx="2" fill="url(#xmasWindowGlow)" />
          <rect x="64" y="56" width="16" height="22" rx="2" fill="url(#xmasWindowGlow)" className="xmas-window-flicker" />
          <rect x="28" y="88" width="52" height="24" rx="3" fill="url(#xmasWindowGlow)" />
          <path d="M45 88 V112 M63 88 V112" stroke={wallA} strokeWidth="1.5" />

          <g transform="translate(102 10)">
            <rect x="68" y="2" width="12" height="24" fill="#5B2D29" />
            <rect x="66" y="0" width="16" height="4.5" rx="2" fill={roofSnow} />
            <polygon points="4,38 48,6 92,38" fill={wallB} />
            <rect x="10" y="38" width="76" height="86" fill={wallB} />
            <path d="M0 39 L48 4 L96 39" stroke={roofSnow} strokeWidth="5.8" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="24" y="50" width="16" height="20" rx="8" fill="url(#xmasWindowGlow)" className="xmas-window-flicker" />
            <rect x="56" y="50" width="16" height="20" rx="8" fill="url(#xmasWindowGlow)" />
            <rect x="26" y="80" width="44" height="20" rx="2" fill="url(#xmasWindowGlow)" />
          </g>
        </g>

        {/* ── Far-Right Evergreen Grove & Cottage ── */}
        <g transform="translate(1086 94)">
          <path d="M38 2 L40.8 10 L49 12.8 L40.8 15.6 L38 24 L35.2 15.6 L27 12.8 L35.2 10 Z" fill="#D9B674" />
          <polygon points="38,18 14,66 62,66" fill={pineMid} />
          <polygon points="38,48 6,106 70,106" fill={pineNear} />
          <polygon points="38,84 -2,148 78,148" fill={pineNear} />
          <path d="M16 64 Q38 58 60 64 M9 104 Q38 97 67 104 M2 145 Q38 138 74 145" stroke={roofSnow} strokeWidth="2.9" strokeLinecap="round" />
          <circle cx="30" cy="56" r="2.4" fill="#FFF3C4" />
          <circle cx="47" cy="92" r="2.7" fill="#A52639" />
          <circle cx="25" cy="128" r="2.7" fill="#D9B674" />
        </g>

        <g transform="translate(1196 116)">
          <polygon points="6,40 52,8 98,40" fill={wallA} />
          <rect x="14" y="40" width="76" height="84" fill={wallA} />
          <path d="M2 41 L52 6 L102 41" stroke={roofSnow} strokeWidth="5.8" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="28" y="54" width="16" height="22" rx="8" fill="url(#xmasWindowGlow)" />
          <rect x="60" y="54" width="16" height="22" rx="8" fill="url(#xmasWindowGlow)" className="xmas-window-flicker" />
        </g>

        <g transform="translate(1324 102)">
          <polygon points="34,14 12,58 56,58" fill={pineNear} />
          <polygon points="34,42 4,94 64,94" fill={pineNear} />
          <polygon points="34,74 -2,134 70,134" fill={pineNear} />
          <path d="M14 56 Q34 51 54 56 M7 92 Q34 86 61 92 M1 131 Q34 124 67 131" stroke={roofSnow} strokeWidth="2.7" strokeLinecap="round" />
          <circle cx="34" cy="12" r="3" fill="#D9B674" />
          <circle cx="24" cy="82" r="2.4" fill="#A52639" />
          <circle cx="44" cy="114" r="2.5" fill="#FFF3C4" />
        </g>

        {/* ═══════════════════════════════════════════════════════════════════════
         *  PILLOWED SNOWDRIFTS, FROZEN ICE POND & CRYSTALLINE ICE ON FOOTER GROUND
         * ═══════════════════════════════════════════════════════════════════════ */}
        {/* Mid-ground snowbankblanketing building foundations */}
        <path
          d="M0 240 Q120 228 250 238 T520 235 T800 239 T1100 234 T1440 238 L1440 270 L0 270 Z"
          fill={snowMid}
          opacity={isIvory ? "0.96" : "0.84"}
        />

        {/* Pillowed foreground snowdrifts */}
        <path
          d="M0 249 Q160 238 330 248 T680 246 T1040 250 T1440 244 L1440 270 L0 270 Z"
          fill={snowFront}
          opacity={isIvory ? "1" : "0.94"}
        />
        {/* Crisp white snowdrift crest highlight */}
        <path
          d="M0 249 Q160 238 330 248 T680 246 T1040 250 T1440 244"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          fill="none"
        />

        {/* Left Frozen Glacier-Ice Patch */}
        <g transform="translate(105 247)">
          <ellipse cx="78" cy="11" rx="74" ry="8.5" fill="url(#xmasFrozenIce)" stroke="#FFFFFF" strokeWidth="1" />
          <path d="M32 10 L68 7 M76 13 L122 9 M54 15 L92 14" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" opacity="0.9" />
        </g>

        {/* Center-Right Frozen Mirror-Ice Pond with Specular Frost Streaks */}
        <g transform="translate(565 246)">
          <ellipse cx="145" cy="12" rx="138" ry="10.5" fill="url(#xmasFrozenIce)" stroke="#FFFFFF" strokeWidth="1.1" />
          <path
            d="M48 10 L118 6 M136 13 L228 8 M84 16 L168 15 M188 15 L246 12"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.92"
          />
        </g>

        {/* Right Frozen Ice Patch */}
        <g transform="translate(1110 248)">
          <ellipse cx="92" cy="10" rx="86" ry="8" fill="url(#xmasFrozenIce)" stroke="#FFFFFF" strokeWidth="1" />
          <path d="M36 9 L88 6 M102 12 L152 9" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" opacity="0.9" />
        </g>

        {/* Faceted Crystalline Ice Formations jutting along the snowbanks */}
        {[
          { x: 44, y: 246, s: 1 },
          { x: 378, y: 245, s: 0.92 },
          { x: 798, y: 246, s: 1.05 },
          { x: 1068, y: 245, s: 0.95 },
          { x: 1384, y: 244, s: 1 },
        ].map((ice, idx) => (
          <g key={idx} transform={`translate(${ice.x} ${ice.y}) scale(${ice.s})`}>
            <polygon points="0,12 5,-4 10,12" fill="url(#xmasIceShard)" stroke="#FFFFFF" strokeWidth="0.7" />
            <polygon points="7,13 13,-9 19,13" fill="url(#xmasIceShard)" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="16,12 21,-2 25,12" fill="url(#xmasIceShard)" stroke="#FFFFFF" strokeWidth="0.7" />
          </g>
        ))}
      </svg>

      <style jsx>{`
        @media (prefers-reduced-motion: no-preference) {
          :global(html:not([data-reduced-motion="true"])) .xmas-window-flicker {
            animation: xmasCandleWindow 4.2s ease-in-out infinite alternate;
          }
        }
        @keyframes xmasCandleWindow {
          0% {
            opacity: 0.78;
          }
          55% {
            opacity: 0.98;
          }
          100% {
            opacity: 0.85;
          }
        }
      `}</style>
    </div>
  );
}
