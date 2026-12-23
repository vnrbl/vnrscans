"use client";
import "./cosmetics/holiday.css";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { migrateThemeKey } from "@/config/themes";
import { isReaderLayoutPath } from "@/lib/layout";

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

/**
 * Deterministic 36-flake 3-depth parallax distribution across 2%–98% viewport width.
 * Negative animation delays ensure snowflakes populate the entire screen immediately
 * upon switching to Christmas Noir or Christmas Ivory.
 */
const SNOWFLAKES: SnowflakeSpec[] = Array.from({ length: 36 }, (_, i) => {
  const tier: "near" | "mid" | "far" =
    i % 3 === 0 ? "near" : i % 3 === 1 ? "mid" : "far";
  const kind: FlakeKind =
    tier === "near" ? "dendrite" : tier === "mid" ? "star" : "mote";
  const path = DRIFT_PATHS[(i * 3 + Math.floor(i / 4)) % DRIFT_PATHS.length];
  const leftPct = Number((1.8 + ((i * 29 + (i % 5) * 7) % 96) + (i % 3) * 0.4).toFixed(1));
  const sizePx =
    tier === "near"
      ? 18 + (i % 4) * 2.5
      : tier === "mid"
        ? 12 + (i % 4) * 1.6
        : 5 + (i % 4) * 1.2;
  const durationSec =
    tier === "near"
      ? 11.5 + (i % 5) * 1.1
      : tier === "mid"
        ? 15.2 + (i % 5) * 1.35
        : 20.5 + (i % 5) * 1.6;
  // Spread phase across full cycle so screen starts mid-snowfall immediately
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

function DendriteCrystalSvg() {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className="christmas-flake-svg">
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        {/* 3 intersecting main axes (6 arms) */}
        <line x1="16" y1="2.2" x2="16" y2="29.8" strokeWidth="1.35" />
        <line x1="4.05" y1="9.1" x2="27.95" y2="22.9" strokeWidth="1.35" />
        <line x1="27.95" y1="9.1" x2="4.05" y2="22.9" strokeWidth="1.35" />
        {/* Outer dendritic chevrons */}
        <path
          d="M13.3 5.8L16 8.4L18.7 5.8 M13.3 26.2L16 23.6L18.7 26.2"
          strokeWidth="1.15"
        />
        <path
          d="M6.3 12.6L9.9 12.5L8.9 9.0 M25.7 19.4L22.1 19.5L23.1 23.0"
          strokeWidth="1.15"
        />
        <path
          d="M23.1 9.0L22.1 12.5L25.7 12.6 M8.9 23.0L9.9 19.5L6.3 19.4"
          strokeWidth="1.15"
        />
        {/* Inner hexagonal crystal facet */}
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

export function ChristmasThemeOverlay({ snowfall = true }: { snowfall?: boolean } = {}) {
  const { settings } = useReaderSettings();
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement>(null);

  const effectiveTheme = migrateThemeKey(settings.colorTheme);
  const enabled =
    settings.themeMode !== "system" &&
    effectiveTheme.startsWith("christmas-") &&
    !isReaderLayoutPath(pathname);

  const showSnow =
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

  if (!enabled) return null;

  return (
    <div ref={rootRef} aria-hidden="true" className="christmas-overlay-root">
      {/* Top evergreen bough & warm candle garland */}
      <div className="solstice" data-drift={showSnow}>
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>

      {/* Compositor-driven 3-depth crystalline snowfall (transform + opacity only) */}
      {showSnow && (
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
