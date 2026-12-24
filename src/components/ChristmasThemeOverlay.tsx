"use client";
import "./cosmetics/holiday.css";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { migrateThemeKey } from "@/config/themes";
import { isReaderLayoutPath } from "@/lib/layout";
import { emitFestiveSnowBurst } from "@/lib/festive-snow-burst";

type FlakeKind = "dendrite" | "star" | "mote";
type DriftPath = "a" | "b" | "c" | "d";

interface SnowflakeSpec {
  id: number;
  kind: FlakeKind;
  path: DriftPath;
  tier: "near" | "mid" | "far";
  goldTint: boolean;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
}

const DRIFT_PATHS: DriftPath[] = ["a", "b", "c", "d"];

const SNOWFLAKES: SnowflakeSpec[] = Array.from({ length: 36 }, (_, i) => {
  const tier: "near" | "mid" | "far" =
    i % 3 === 0 ? "near" : i % 3 === 1 ? "mid" : "far";
  const kind: FlakeKind =
    tier === "near" ? "dendrite" : tier === "mid" ? "star" : "mote";
  const path = DRIFT_PATHS[(i * 3 + Math.floor(i / 4)) % DRIFT_PATHS.length];
  const leftPct = Number((1.8 + ((i * 29 + (i % 5) * 7) % 96) + (i % 3) * 0.4).toFixed(1));
  const sizePx =
    tier === "near"
      ? 18 + (i % 4) * 2.4
      : tier === "mid"
        ? 12 + (i % 4) * 1.5
        : 5 + (i % 4) * 1.1;
  const durationSec =
    tier === "near"
      ? 12 + (i % 5) * 1.15
      : tier === "mid"
        ? 15.6 + (i % 5) * 1.4
        : 21 + (i % 5) * 1.65;
  const delaySec = -Number((((i * 7.3) % durationSec) + 0.35).toFixed(2));

  return {
    id: i,
    kind,
    path,
    tier,
    goldTint: i % 6 === 4,
    leftPct: Math.min(98, leftPct),
    sizePx,
    durationSec,
    delaySec,
  };
});

const HANGING_BELLS = [
  { id: 0, left: "7%", cord: 10, scale: 0.92, delay: "-0.4s", dur: "5.2s", mobileHide: true },
  { id: 1, left: "20%", cord: 16, scale: 1.0, delay: "-1.9s", dur: "6.1s", mobileHide: false },
  { id: 2, left: "35%", cord: 11, scale: 0.88, delay: "-3.1s", dur: "5.6s", mobileHide: true },
  { id: 3, left: "50%", cord: 18, scale: 1.06, delay: "-1.1s", dur: "6.4s", mobileHide: false },
  { id: 4, left: "65%", cord: 11, scale: 0.88, delay: "-2.6s", dur: "5.5s", mobileHide: true },
  { id: 5, left: "80%", cord: 16, scale: 1.0, delay: "-0.8s", dur: "6.0s", mobileHide: false },
  { id: 6, left: "93%", cord: 10, scale: 0.92, delay: "-2.2s", dur: "5.3s", mobileHide: true },
];

const FAIRY_LIGHTS = Array.from({ length: 18 }, (_, i) => {
  const tones = ["#FFE8A3", "#F7F0E2", "#E05A6D", "#D9B674", "#BCE3F5"];
  return {
    id: i,
    left: `${3 + i * 5.5}%`,
    top: `${4 + (i % 3) * 3}px`,
    color: tones[i % tones.length],
    duration: `${2.8 + (i % 5) * 0.72}s`,
    delay: `-${((i * 1.17) % 4.5).toFixed(2)}s`,
  };
});

function DendriteCrystalSvg() {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className="christmas-flake-svg">
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <line x1="16" y1="2.2" x2="16" y2="29.8" strokeWidth="1.35" />
        <line x1="4.05" y1="9.1" x2="27.95" y2="22.9" strokeWidth="1.35" />
        <line x1="27.95" y1="9.1" x2="4.05" y2="22.9" strokeWidth="1.35" />
        <path d="M13.3 5.8L16 8.4L18.7 5.8 M13.3 26.2L16 23.6L18.7 26.2" strokeWidth="1.15" />
        <path d="M6.3 12.6L9.9 12.5L8.9 9.0 M25.7 19.4L22.1 19.5L23.1 23.0" strokeWidth="1.15" />
        <path d="M23.1 9.0L22.1 12.5L25.7 12.6 M8.9 23.0L9.9 19.5L6.3 19.4" strokeWidth="1.15" />
        <polygon
          points="16,11.6 19.8,13.8 19.8,18.2 16,20.4 12.2,18.2 12.2,13.8"
          strokeWidth="1.05"
          fill="currentColor"
          fillOpacity="0.16"
        />
      </g>
      <circle cx="16" cy="16" r="1.6" fill="var(--snow-core, #ffffff)" />
    </svg>
  );
}

function StarCrystalSvg() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="christmas-flake-svg">
      <g stroke="currentColor" strokeLinecap="round">
        <line x1="12" y1="2.2" x2="12" y2="21.8" strokeWidth="1.35" />
        <line x1="3.5" y1="7.1" x2="20.5" y2="16.9" strokeWidth="1.35" />
        <line x1="20.5" y1="7.1" x2="3.5" y2="16.9" strokeWidth="1.35" />
        <path d="M9.8 5.2L12 7.3L14.2 5.2 M9.8 18.8L12 16.7L14.2 18.8" strokeWidth="1.05" />
        <path d="M5.6 10.1L8.4 9.9L7.6 7.2 M18.4 13.9L15.6 14.1L16.4 16.8" strokeWidth="1.05" />
        <path d="M16.4 7.2L15.6 9.9L18.4 10.1 M7.6 16.8L8.4 14.1L5.6 13.9" strokeWidth="1.05" />
      </g>
      <circle cx="12" cy="12" r="1.8" fill="var(--snow-core, #ffffff)" />
    </svg>
  );
}

function HangingBellSvg({ cordHeight }: { cordHeight: number }) {
  const totalH = cordHeight + 30;
  return (
    <svg
      viewBox={`0 0 36 ${totalH}`}
      width="32"
      height={totalH}
      fill="none"
      aria-hidden="true"
      className="christmas-bell-svg"
    >
      <defs>
        <linearGradient id="xmasBellBrass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF3CE" />
          <stop offset="38%" stopColor="#D9B674" />
          <stop offset="75%" stopColor="#9E7632" />
          <stop offset="100%" stopColor="#E7C98B" />
        </linearGradient>
      </defs>
      {/* Golden hanging ribbon cord */}
      <line
        x1="18"
        y1="0"
        x2="18"
        y2={cordHeight + 4}
        stroke="#D9B674"
        strokeWidth="1.3"
        strokeDasharray="2 1"
      />
      <g transform={`translate(18 ${cordHeight + 5})`}>
        {/* Holly leaves behind bow */}
        <path
          d="M-2 -1 C-8 -6 -13 -3 -11 2 C-7 3 -4 1 -2 -1 Z"
          fill="#103C2F"
          stroke="#4F8A73"
          strokeWidth="0.6"
        />
        <path
          d="M2 -1 C8 -6 13 -3 11 2 C7 3 4 1 2 -1 Z"
          fill="#103C2F"
          stroke="#4F8A73"
          strokeWidth="0.6"
        />
        {/* Cranberry satin bow */}
        <path
          d="M0 0 C-5 -5 -9 -2 -7 2 C-5 4 -2 2 0 1 C2 2 5 4 7 2 C9 -2 5 -5 0 0 Z"
          fill="#A52639"
          stroke="#F7F0E2"
          strokeOpacity="0.45"
          strokeWidth="0.55"
        />
        <path d="M-1.5 1 L-4.5 6.5 M1.5 1 L4.5 6.5" stroke="#A52639" strokeWidth="1.5" strokeLinecap="round" />
        {/* Sculpted antique brass bell body */}
        <path
          d="M-4.5 4.5 C-5.5 4.5 -7 7.5 -7.5 12.5 C-8 16 -10.5 18.2 -11 19.5 L11 19.5 C10.5 18.2 8 16 7.5 12.5 C7 7.5 5.5 4.5 4.5 4.5 Z"
          fill="url(#xmasBellBrass)"
          stroke="#6E4F1D"
          strokeWidth="0.75"
        />
        {/* Specular highlight line on bell */}
        <path
          d="M-3.5 6.5 C-4.2 9.5 -4.8 13.5 -6.4 17.2"
          stroke="#FFF9E6"
          strokeWidth="1.1"
          strokeLinecap="round"
          opacity="0.78"
        />
        {/* Engraved bell rim band */}
        <line x1="-9.2" y1="17.4" x2="9.2" y2="17.4" stroke="#7A5820" strokeWidth="0.8" />
        {/* Brass clapper */}
        <circle cx="0" cy="20.6" r="2.3" fill="#FFF1C2" stroke="#7A5820" strokeWidth="0.7" />
        <path className="snow-trace" d="M-11-3Q-8-6-4-4L0-3Q7-7 11-3L9-1Q5-3 1-1Q-5-3-10-1Z" fill="#f5fbff"/>
        <g className="bough-flurries" fill="white"><circle cx="-10" cy="3" r=".85"/><circle cx="11" cy="7" r="1"/></g>
        {/* Tiny holly berry */}
        <circle cx="0" cy="0.4" r="1.6" fill="#D4384E" />
      </g>
    </svg>
  );
}

function AmbientBackgroundTreesSvg({ side }: { side: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 220 340"
      fill="none"
      aria-hidden="true"
      className={`christmas-bg-tree christmas-bg-tree-${side}`}
    >
      {/* Distant tall pine */}
      <g opacity="0.55" transform={side === "left" ? "translate(18 48)" : "translate(88 48)"}>
        <polygon points="56,14 16,86 96,86" fill="var(--xmas-tree-far)" />
        <polygon points="56,58 8,148 104,148" fill="var(--xmas-tree-far)" />
        <polygon points="56,112 0,224 112,224" fill="var(--xmas-tree-far)" />
        <rect x="49" y="224" width="14" height="36" fill="#3B2A1E" opacity="0.6" />
      </g>

      {/* Foreground decorated library evergreen tree */}
      <g transform={side === "left" ? "translate(62 24)" : "translate(24 24)"}>
        {/* 4-point champagne-gold North Star topper */}
        <path
          d="M68 2 L71.2 13.8 L83 17 L71.2 20.2 L68 32 L64.8 20.2 L53 17 L64.8 13.8 Z"
          fill="#D9B674"
        />
        <circle cx="68" cy="17" r="2.6" fill="#FFF8E3" />

        {/* Tier 1 */}
        <path
          d="M68 27 L34 92 Q51 86 68 93 Q85 86 102 92 Z"
          fill="var(--xmas-tree-near)"
          stroke="var(--xmas-tree-trim)"
          strokeWidth="0.9"
        />
        {/* Snow tips tier 1 */}
        <path className="snow-trace" d="M40 88 Q52 82 68 89 Q84 82 96 88" stroke="var(--xmas-tree-snow)" strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />

        {/* Tier 2 */}
        <path
          d="M68 74 L20 162 Q44 153 68 163 Q92 153 116 162 Z"
          fill="var(--xmas-tree-near)"
          stroke="var(--xmas-tree-trim)"
          strokeWidth="0.9"
        />
        <path d="M26 157 Q46 149 68 158 Q90 149 110 157" stroke="var(--xmas-tree-snow)" strokeWidth="2.4" strokeLinecap="round" opacity="0.5" />

        {/* Tier 3 */}
        <path
          d="M68 136 L6 248 Q37 238 68 249 Q99 238 130 248 Z"
          fill="var(--xmas-tree-near)"
          stroke="var(--xmas-tree-trim)"
          strokeWidth="0.9"
        />
        <path d="M14 243 Q40 233 68 244 Q96 233 122 243" stroke="var(--xmas-tree-snow)" strokeWidth="2.6" strokeLinecap="round" opacity="0.5" />

        <g className="bough-flurries" fill="#f5fcff">
          <circle cx="38" cy="91" r="2"/><circle cx="98" cy="96" r="2.2"/>
          <circle cx="27" cy="157" r="2.6"/><circle cx="102" cy="150" r="1.8"/>
          <circle cx="18" cy="241" r="1.8"/><circle cx="122" cy="243" r="2.3"/>
        </g>
        {/* Champagne gold draped garland threads */}
        <path d="M45 78 Q68 94 91 80" stroke="#D9B674" strokeWidth="1.1" strokeDasharray="3 3" opacity="0.7" />
        <path d="M32 140 Q68 164 103 142" stroke="#D9B674" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.7" />
        <path d="M19 214 Q68 242 116 216" stroke="#D9B674" strokeWidth="1.25" strokeDasharray="3 3" opacity="0.7" />

        {/* Ornaments & warm candlelights */}
        <circle cx="56" cy="70" r="3" fill="#A52639" />
        <circle cx="79" cy="74" r="2.6" fill="#D9B674" />
        <circle cx="46" cy="126" r="3.2" fill="#D9B674" />
        <circle cx="72" cy="134" r="3.4" fill="#A52639" />
        <circle cx="92" cy="124" r="2.5" fill="#FFF3C4" />
        <circle cx="34" cy="202" r="3.5" fill="#A52639" />
        <circle cx="62" cy="212" r="3.2" fill="#D9B674" />
        <circle cx="88" cy="204" r="3.5" fill="#A52639" />
        <circle cx="104" cy="222" r="2.8" fill="#FFF3C4" />

        {/* Trunk */}
        <rect x="59" y="248" width="18" height="44" rx="2" fill="#3B281B" opacity="0.75" />
      </g>
    </svg>
  );
}

export function ChristmasThemeOverlay({ snowfall = true }: { snowfall?: boolean } = {}) {
  const { settings } = useReaderSettings();
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement>(null);

  const effectiveTheme = migrateThemeKey(settings.colorTheme);
  const enabled =
    settings.themeMode !== "system" &&
    effectiveTheme.startsWith("christmas-") &&
    !isReaderLayoutPath(pathname) &&
    !settings.focusMode;

  const showEffects =
    enabled &&
    snowfall &&
    settings.snowfallEnabled !== false &&
    !settings.reducedMotion;

  useEffect(() => {
    if (!enabled || !rootRef.current) return;
    const el = rootRef.current;
    const sync = () =>
      el.toggleAttribute(
        "data-paused",
        document.hidden ||
          !!(navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData
      );
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [enabled]);

  // All button types share a single, delegated snow burst.
  useEffect(() => {
    if (!showEffects) return;
    const root = document.documentElement;
    root.dataset.buttonSnow = "true";
    const onClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const specialBtn = target.closest<HTMLElement>(
        "button, [role='button'], a.bg-primary, .christmas-special-btn, [data-christmas-cta='true']"
      );
      if (!specialBtn || specialBtn.hasAttribute("data-no-snow")) return;
      emitFestiveSnowBurst(specialBtn, 5);
    };
    document.addEventListener("click", onClick, { passive: true });
    return () => {
      delete root.dataset.buttonSnow;
      document.removeEventListener("click", onClick);
    };
  }, [showEffects]);

  if (!enabled) return null;

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="christmas-overlay-root"
      data-christmas-variant={effectiveTheme}
    >
      {/* Subtle background evergreen Christmas trees framing the lower page margins */}
      <div className="christmas-bg-trees">
        <AmbientBackgroundTreesSvg side="left" />
        <AmbientBackgroundTreesSvg side="right" />
      </div>

      {/* Top evergreen bough, asynchronous warm fairy lights & hanging brass bells */}
      <div className="solstice" data-drift={showEffects}>
        {FAIRY_LIGHTS.map((bulb) => (
          <span
            key={bulb.id}
            className="christmas-fairy-bulb"
            style={{
              left: bulb.left,
              top: bulb.top,
              backgroundColor: bulb.color,
              animationDuration: bulb.duration,
              animationDelay: bulb.delay,
            }}
          />
        ))}
      </div>

      <div className="christmas-hanging-bells">
        {HANGING_BELLS.map((bell) => (
          <span
            key={bell.id}
            className={`christmas-bell-charm${bell.mobileHide ? " christmas-bell-desktop" : ""}`}
            style={{
              left: bell.left,
              animationDuration: bell.dur,
              animationDelay: bell.delay,
              transform: `scale(${bell.scale})`,
            }}
          >
            <HangingBellSvg cordHeight={bell.cord} />
          </span>
        ))}
      </div>

      {/* Compositor-driven 3-depth crystalline snowfall (transform + opacity only) */}
      {showEffects && (
        <div className="christmas-snowfall" data-christmas-variant={effectiveTheme}>
          {SNOWFLAKES.map((flake) => (
            <span
              key={flake.id}
              className="christmas-flake"
              data-tier={flake.tier}
              data-path={flake.path}
              data-gold={flake.goldTint ? "true" : undefined}
              style={{
                left: `${flake.leftPct}%`,
                width: `${flake.sizePx}px`,
                height: `${flake.sizePx}px`,
                animationDuration: `${flake.durationSec}s`,
                animationDelay: `${flake.delaySec}s`,
              }}
            >
              {flake.kind === "dendrite" ? (
                <DendriteCrystalSvg />
              ) : flake.kind === "star" ? (
                <StarCrystalSvg />
              ) : (
                <span className="christmas-flake-mote" />
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
