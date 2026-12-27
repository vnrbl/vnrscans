"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Pause, Play, Sparkles } from "lucide-react";
import {
  SITE_COLOR_THEMES,
  TEMPLATE_CONFIG,
  migrateThemeKey,
  type ResolvedThemeKey,
} from "@/config/template";
import {
  getHero3DProfileForTheme,
  type Hero3DEngineMode,
} from "@/config/hero-scenes";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { useLiveSiteSettings } from "@/lib/site-settings-store";

const LandingThreeWaveStage = dynamic(
  () =>
    import("./LandingThreeWaveStage").then((m) => m.LandingThreeWaveStage),
  { ssr: false }
);

/**
 * Compact WCAG 2.2.2 Pause / Play 3D Motion Pill placed inline in the hero header row
 * so it never collides with seasonal top garlands or cover cards at any breakpoint.
 */
export function LandingMotionToggle() {
  const { settings, updateSettings } = useReaderSettings();
  const [osReducedMotion, setOsReducedMotion] = useState(false);
  const [isSaveData, setIsSaveData] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setOsReducedMotion(mqReduced.matches);
      const conn = (
        navigator as Navigator & {
          connection?: { saveData?: boolean; effectiveType?: string };
        }
      ).connection;
      setIsSaveData(
        Boolean(conn?.saveData) ||
          conn?.effectiveType === "slow-2g" ||
          conn?.effectiveType === "2g"
      );
    };
    sync();
    mqReduced.addEventListener("change", sync);
    return () => mqReduced.removeEventListener("change", sync);
  }, []);

  if (isSaveData || settings.lowPowerMode) return null;

  const animatedEnabled = settings.animatedBackgrounds !== false;
  const reducedMotionActive = Boolean(settings.reducedMotion) || osReducedMotion;
  const activelyAnimated = animatedEnabled && !reducedMotionActive;

  const handleToggleMotion = () => {
    if (reducedMotionActive && settings.reducedMotion) {
      updateSettings({ reducedMotion: false, animatedBackgrounds: true });
      return;
    }
    updateSettings({ animatedBackgrounds: !animatedEnabled });
  };

  return (
    <button
      type="button"
      onClick={handleToggleMotion}
      aria-label={
        activelyAnimated
          ? "Pause 3D background motion"
          : "Play 3D background motion"
      }
      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-1)]/85 backdrop-blur-sm px-3 py-1 type-meta font-medium text-[var(--text-secondary)] hover:text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
    >
      {activelyAnimated ? (
        <>
          <Pause className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />
          <span>Pause 3D</span>
        </>
      ) : (
        <>
          <Play className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />
          <span>Play 3D</span>
        </>
      )}
      <Sparkles className="h-3 w-3 opacity-65" aria-hidden="true" />
    </button>
  );
}

/**
 * Interactive 3D Motion Backdrop for the `vnrscans.com` (`/`) Front-Door Hero
 *
 * Combines MotionSites.ai 3D undulating silk-wave shaders, Three.js sculpted
 * crystal/torus-knot geometry + theme-adaptive particle fields, and native
 * Spline.design `.splinecode` / embed support — while keeping the restored
 * 4-Cover Live Archive Mosaic hero layout clean, fast, and WCAG AA+ readable.
 */
export function LandingMotionBackdrop() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { settings } = useReaderSettings();
  const liveSettings = useLiveSiteSettings();

  const [systemPrefersDark, setSystemPrefersDark] = useState(true);
  const [isInViewport, setIsInViewport] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [osReducedMotion, setOsReducedMotion] = useState(false);
  const [isSaveData, setIsSaveData] = useState(false);
  const [stageReady, setStageReady] = useState(false);
  const [stageFailed, setStageFailed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mqDark = window.matchMedia("(prefers-color-scheme: dark)");
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    const sync = () => {
      setSystemPrefersDark(mqDark.matches);
      setOsReducedMotion(mqReduced.matches);
      const conn = (
        navigator as Navigator & {
          connection?: { saveData?: boolean; effectiveType?: string };
        }
      ).connection;
      setIsSaveData(
        Boolean(conn?.saveData) ||
          conn?.effectiveType === "slow-2g" ||
          conn?.effectiveType === "2g"
      );
    };

    sync();
    mqDark.addEventListener("change", sync);
    mqReduced.addEventListener("change", sync);
    return () => {
      mqDark.removeEventListener("change", sync);
      mqReduced.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const el = containerRef.current;
    if (!el) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsInViewport(entry.isIntersecting && entry.intersectionRatio > 0.04);
        }
      },
      { threshold: [0, 0.05, 0.25] }
    );
    io.observe(el);

    const onVis = () => setIsTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const effectiveThemeKey: ResolvedThemeKey =
    settings.themeMode === "system"
      ? systemPrefersDark
        ? "obsidian"
        : "paper-light"
      : migrateThemeKey(settings.colorTheme, TEMPLATE_CONFIG.defaultColorTheme);

  const profile = useMemo(
    () => getHero3DProfileForTheme(effectiveThemeKey),
    [effectiveThemeKey]
  );

  const isLightTheme = SITE_COLOR_THEMES[effectiveThemeKey]?.mode === "light";

  const engineMode: Hero3DEngineMode =
    liveSettings.hero3dEngine === "spline" ? "spline" : "threejs";
  const splineSceneUrl = liveSettings.heroSplineSceneUrl || "";

  const animatedEnabled = settings.animatedBackgrounds !== false;
  const reducedMotionActive = Boolean(settings.reducedMotion) || osReducedMotion;
  const lowPowerActive = Boolean(settings.lowPowerMode);
  const shouldMountStage =
    animatedEnabled &&
    !reducedMotionActive &&
    !lowPowerActive &&
    !isSaveData &&
    !stageFailed;
  const isPlaying =
    shouldMountStage &&
    isInViewport &&
    isTabVisible;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="landing-motion-backdrop"
      data-theme-scene={effectiveThemeKey}
      data-engine={stageFailed ? "fallback" : engineMode}
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
    >
      {/* Zero-JS Frame-0 Atmospheric Aura (matches active theme immediately before WebGL mounts) */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isLightTheme
            ? `radial-gradient(ellipse 68% 64% at 72% 38%, color-mix(in srgb, var(--accent-primary) 18%, transparent), transparent 72%),
               radial-gradient(ellipse 56% 52% at 28% 72%, color-mix(in srgb, var(--accent-secondary) 14%, transparent), transparent 70%)`
            : `radial-gradient(ellipse 72% 66% at 68% 40%, color-mix(in srgb, var(--accent-primary) 26%, transparent), transparent 74%),
               radial-gradient(ellipse 58% 54% at 26% 76%, color-mix(in srgb, var(--accent-secondary) 18%, transparent), transparent 72%)`,
        }}
      />

      {/* Interactive Three.js 3D Silk Wave + Crystal Sculpture OR Live Spline.design Scene */}
      {shouldMountStage && (
        <div
          className={`absolute inset-0 transition-opacity duration-500 ${
            stageReady ? "opacity-100" : "opacity-0"
          }`}
        >
          <LandingThreeWaveStage
            profile={profile}
            engine={engineMode}
            splineUrl={splineSceneUrl}
            playing={isPlaying}
            onReady={() => setStageReady(true)}
            onFallback={() => setStageFailed(true)}
          />
        </div>
      )}

      {/* Localized Left Editorial Readability Halo — keeps text >= 7.5:1 contrast WITHOUT burying the 3D stage */}
      <div
        className="absolute inset-0"
        style={{
          background: isLightTheme
            ? `radial-gradient(ellipse 56% 74% at 24% 44%, color-mix(in srgb, var(--background) 84%, transparent) 0%, color-mix(in srgb, var(--background) 38%, transparent) 62%, transparent 100%),
               linear-gradient(to top, var(--background) 0%, transparent 16%)`
            : `radial-gradient(ellipse 56% 74% at 24% 44%, color-mix(in srgb, var(--background) 80%, transparent) 0%, color-mix(in srgb, var(--background) 34%, transparent) 62%, transparent 100%),
               linear-gradient(to top, var(--background) 0%, transparent 18%)`,
        }}
      />
    </div>
  );
}
