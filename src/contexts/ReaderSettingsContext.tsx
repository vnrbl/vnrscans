"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  ALL_RESOLVED_THEME_KEYS,
  READER_BACKGROUND_PRESETS,
  SITE_COLOR_THEMES,
  TEMPLATE_CONFIG,
  getThemeStyleFamily,
  isKnitThemeKey,
  migrateThemeKey,
  type AccentPresetKey,
  type KnitTextureStrength,
  type ReaderBackgroundMode,
  type ResolvedThemeKey,
  type SiteColorThemeKey,
} from "@/config/template";
import { applyThemeTypographyToRoot } from "@/config/typography";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  COOKIE_CONSENT_EVENT,
  applyCursorConsentAttribute,
  cookiesAllowed,
  getCookieConsentState,
  readSitePrefsCookie,
  writeSitePrefsCookie,
} from "@/lib/cookie-settings";

export type ReaderDeviceType = "mobile" | "tablet" | "desktop";
export type ReaderSizePreset = "auto" | "compact" | "comfortable" | "wide" | "full" | "custom";
export type ReaderClickBehavior = "hybrid" | "scroll" | "settings" | "nothing";
export type ReaderProgressBarEdge = "bottom" | "left" | "top" | "right";
export type ReaderCommentsDisplayMode = "visible" | "click-to-reveal" | "hidden";

export interface ReaderControlBarItems {
  fullscreen: boolean;
  focusMode: boolean;
  seriesInfo: boolean;
  home: boolean;
  captureMoment: boolean;
  download: boolean;
  reloadPages: boolean;
  comments: boolean;
}

export interface ReaderDeviceWidths {
  mobile: number; // percentage (75-100)
  tablet: number; // percentage (60-100)
  desktop: number; // pixels (480-1440)
}

export interface ReaderSettings {
  readingDirection: "ltr" | "rtl" | "vertical";
  pageFit: "width" | "height" | "original";
  readingMode: "page" | "webtoon";
  imageQuality: "high" | "medium" | "low";
  autoScrollSpeed: number;
  showNovelsOnHome: boolean;
  readingFilter: "normal" | "oled" | "warm" | "dim";
  enable30MinHold: boolean;
  smoothScroll: boolean;
  reducedMotion: boolean;
  lowPowerMode: boolean;
  accentPreset: AccentPresetKey;
  themeMode: "system" | "custom";
  colorTheme: SiteColorThemeKey;
  readerBgMode: ReaderBackgroundMode;
  customAccentHex: string;
  customSecondaryHex: string;
  customHighlightHex: string;
  // atsu.moe Content Preferences & Reader Engine extensions
  enabledMediums: Array<"manhwa" | "manhua" | "manga" | "novel">;
  contentRating: "safe" | "suggestive" | "18+";
  excludedTags: string[];
  homeSectionOrder: string[];
  hiddenHomeSections: string[];
  pageLayout: "single" | "spread";
  readerWidth: number;
  pageGap: number;
  autoScrollMode: "off" | "creep" | "jump";
  preloadMode: "none" | "partial" | "full";
  progressPosition: "tl" | "tc" | "tr" | "bl" | "bc" | "br";
  showProgressBar: boolean;
  imageDim: number;
  imageWarmth: number;
  imageGrayscale: number;
  imageSaturation: number;
  imageContrast: number;
  readerBgColor: string;
  // atsu.moe In-Reader HUD & Advanced Engine
  sizingMode: "clamp" | "natural";
  continuousScroll: boolean;
  chapterTransition: boolean;
  pagedZoom: number;
  previewStripMode: "attached" | "hover" | "off";
  hideControls: boolean;
  hideCursorWhileReading: boolean;
  showPageProgress: boolean;
  showChapterProgress: boolean;
  loadingStrategy: "eager" | "lazy";
  sizePreset: ReaderSizePreset;
  deviceWidths: ReaderDeviceWidths;
  snowfallEnabled: boolean;
  knitTextureStrength: KnitTextureStrength;
  focusMode: boolean;
  animatedBackgrounds: boolean;
  // Upgraded atsu.moe parity & enhancements
  readerWidthScale: number; // 10 - 200 (100 = comfortable 780px baseline)
  spreadOffsetCover: boolean;
  clickBehavior: ReaderClickBehavior;
  progressBarEdge: ReaderProgressBarEdge;
  commentsDisplayMode: ReaderCommentsDisplayMode;
  showReaderToasts: boolean;
  wakeDistance: number; // 0 - 50px
  controlBarEnabled: boolean;
  controlBarItems: ReaderControlBarItems;
  oneScrollMigratedV1?: boolean;
}

const defaultSettings: ReaderSettings = {
  readingDirection: "vertical",
  pageFit: "width",
  readingMode: "webtoon",
  imageQuality: "high",
  autoScrollSpeed: 50,
  showNovelsOnHome: false,
  readingFilter: "normal",
  enable30MinHold: true,
  smoothScroll: true,
  reducedMotion: false,
  lowPowerMode: false,
  accentPreset: TEMPLATE_CONFIG.defaultAccent,
  themeMode: "custom",
  colorTheme: TEMPLATE_CONFIG.defaultColorTheme,
  readerBgMode: "theme",
  customAccentHex: "",
  customSecondaryHex: "",
  customHighlightHex: "",
  enabledMediums: ["manhwa", "manhua", "manga", "novel"],
  contentRating: "safe",
  excludedTags: [],
  homeSectionOrder: [
    "followed-chapters",
    "reading-history",
    "latest-updates",
    "popular",
    "high-score",
  ],
  hiddenHomeSections: [],
  pageLayout: "single",
  readerWidth: 75,
  pageGap: 0,
  autoScrollMode: "off",
  preloadMode: "partial",
  progressPosition: "bc",
  showProgressBar: true,
  imageDim: 0,
  imageWarmth: 0,
  imageGrayscale: 0,
  imageSaturation: 100,
  imageContrast: 100,
  readerBgColor: "",
  sizingMode: "clamp",
  continuousScroll: true,
  chapterTransition: true,
  pagedZoom: 1,
  previewStripMode: "attached",
  hideControls: false,
  hideCursorWhileReading: false,
  showPageProgress: true,
  showChapterProgress: true,
  loadingStrategy: "lazy",
  sizePreset: "auto",
  deviceWidths: {
    mobile: 100,
    tablet: 84,
    desktop: 780,
  },
  snowfallEnabled: true,
  knitTextureStrength: "full",
  focusMode: false,
  animatedBackgrounds: true,
  readerWidthScale: 100,
  spreadOffsetCover: true,
  clickBehavior: "settings",
  progressBarEdge: "bottom",
  commentsDisplayMode: "visible",
  showReaderToasts: true,
  wakeDistance: 22,
  controlBarEnabled: false,
  oneScrollMigratedV1: true,
  controlBarItems: {
    fullscreen: true,
    focusMode: true,
    seriesInfo: true,
    home: true,
    captureMoment: true,
    download: true,
    reloadPages: true,
    comments: true,
  },
};

export function detectReaderDevice(viewportWidth: number): ReaderDeviceType {
  if (viewportWidth < 640) return "mobile";
  if (viewportWidth < 1024) return "tablet";
  return "desktop";
}

export function resolveReaderContainerLayout(
  settings: Pick<
    ReaderSettings,
    "sizingMode" | "sizePreset" | "deviceWidths" | "readerWidthScale"
  >,
  viewportWidth: number
): {
  device: ReaderDeviceType;
  maxWidthCss: string;
  paddingClass: string;
  readableLabel: string;
  scaleValue: number;
} {
  const device = detectReaderDevice(viewportWidth);
  const scale = Math.max(10, Math.min(200, Math.round(settings.readerWidthScale ?? 100)));

  if (settings.sizingMode === "natural") {
    return {
      device,
      maxWidthCss: "none",
      paddingClass: "px-0",
      readableLabel: "Natural 1:1",
      scaleValue: scale,
    };
  }

  const preset = settings.sizePreset || "auto";
  const widths = settings.deviceWidths || defaultSettings.deviceWidths;

  if (device === "mobile") {
    if (preset === "compact") {
      return {
        device,
        maxWidthCss: "92%",
        paddingClass: "px-2",
        readableLabel: "92%",
        scaleValue: 82,
      };
    }
    if (preset === "custom") {
      // Scale 10-200 maps smoothly onto 55% - 100% on phones
      const pctFromScale =
        settings.readerWidthScale != null
          ? Math.max(55, Math.min(100, Math.round(52 + (scale / 200) * 48)))
          : Math.max(75, Math.min(100, Math.round(widths.mobile || 100)));
      return {
        device,
        maxWidthCss: `${pctFromScale}%`,
        paddingClass: pctFromScale >= 98 ? "px-0" : "px-2",
        readableLabel: `${pctFromScale}%`,
        scaleValue: scale,
      };
    }
    return {
      device,
      maxWidthCss: "100%",
      paddingClass: "px-0",
      readableLabel: "100%",
      scaleValue: 200,
    };
  }

  if (device === "tablet") {
    if (preset === "compact") {
      return {
        device,
        maxWidthCss: "min(74vw, 640px)",
        paddingClass: "px-3",
        readableLabel: "74%",
        scaleValue: 82,
      };
    }
    if (preset === "wide") {
      return {
        device,
        maxWidthCss: "94%",
        paddingClass: "px-2",
        readableLabel: "94%",
        scaleValue: 135,
      };
    }
    if (preset === "full") {
      return {
        device,
        maxWidthCss: "100%",
        paddingClass: "px-0",
        readableLabel: "100%",
        scaleValue: 200,
      };
    }
    if (preset === "custom") {
      const pctFromScale =
        settings.readerWidthScale != null
          ? Math.max(50, Math.min(100, Math.round(45 + (scale / 200) * 55)))
          : Math.max(60, Math.min(100, Math.round(widths.tablet || 84)));
      return {
        device,
        maxWidthCss: `${pctFromScale}%`,
        paddingClass: pctFromScale >= 98 ? "px-0" : "px-2",
        readableLabel: `${pctFromScale}%`,
        scaleValue: scale,
      };
    }
    return {
      device,
      maxWidthCss: "min(86vw, 760px)",
      paddingClass: "px-3",
      readableLabel: "86%",
      scaleValue: 100,
    };
  }

  // Desktop / PC / 2K+
  if (preset === "compact") {
    return {
      device,
      maxWidthCss: "640px",
      paddingClass: "px-4",
      readableLabel: "640px",
      scaleValue: 82,
    };
  }
  if (preset === "comfortable") {
    return {
      device,
      maxWidthCss: "780px",
      paddingClass: "px-4",
      readableLabel: "780px",
      scaleValue: 100,
    };
  }
  if (preset === "wide") {
    return {
      device,
      maxWidthCss: "1020px",
      paddingClass: "px-4",
      readableLabel: "1020px",
      scaleValue: 132,
    };
  }
  if (preset === "full") {
    return {
      device,
      maxWidthCss: "100%",
      paddingClass: "px-0",
      readableLabel: "100%",
      scaleValue: 200,
    };
  }
  if (preset === "custom") {
    if (scale >= 198) {
      return {
        device,
        maxWidthCss: "100%",
        paddingClass: "px-0",
        readableLabel: "100%",
        scaleValue: 200,
      };
    }
    // Scale 10 -> 360px, Scale 100 -> 780px, Scale 195 -> 1520px
    const px =
      settings.readerWidthScale != null
        ? Math.round(
            scale <= 100
              ? 360 + ((scale - 10) / 90) * (780 - 360)
              : 780 + ((scale - 100) / 98) * (1540 - 780)
          )
        : Math.max(480, Math.min(1440, Math.round(widths.desktop || 780)));
    return {
      device,
      maxWidthCss: `${px}px`,
      paddingClass: "px-4",
      readableLabel: `${px}px`,
      scaleValue: scale,
    };
  }

  const autoPx = viewportWidth >= 1800 ? 840 : 780;
  return {
    device,
    maxWidthCss: `${autoPx}px`,
    paddingClass: "px-4",
    readableLabel: `${autoPx}px`,
    scaleValue: 100,
  };
}

interface ReaderSettingsContextType {
  settings: ReaderSettings;
  updateSettings: (newSettings: Partial<ReaderSettings>) => void;
  resetSettings: () => void;
}

const ReaderSettingsContext = createContext<ReaderSettingsContextType | undefined>(undefined);

function isValidHex(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test((hex || "").trim());
}

/**
 * Enforces the atsu.moe One-Scroll Vertical architecture across all localStorage,
 * cookie, and Supabase profile states so no chapter is ever split into paged spreads,
 * and upgrades pre-migration states to single-tap compact settings + continuous scroll.
 */
export function normalizeOneScrollSettings(candidate: ReaderSettings): ReaderSettings {
  const firstMigration = candidate.oneScrollMigratedV1 !== true;
  return {
    ...candidate,
    readingMode: "webtoon",
    readingDirection: "vertical",
    pageLayout: "single",
    ...(firstMigration
      ? {
          continuousScroll: true,
          clickBehavior: "settings",
          progressPosition: "bc",
          progressBarEdge: "bottom",
          oneScrollMigratedV1: true,
        }
      : {
          oneScrollMigratedV1: true,
        }),
  };
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 180;
}

function resolveEffectiveThemeKey(settings: Pick<ReaderSettings, "themeMode" | "colorTheme">): ResolvedThemeKey {
  if (settings.themeMode === "system" && typeof window !== "undefined") {
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? true;
    return prefersDark ? "obsidian" : "paper-light";
  }
  return migrateThemeKey(settings.colorTheme, "obsidian");
}

function applyGlobalAppearance(settings: ReaderSettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (
    root.getAttribute("data-admin-workspace") === "true" ||
    (typeof window !== "undefined" &&
      (window.location.hostname.startsWith("admin.") ||
        window.location.pathname === "/admin" ||
        window.location.pathname.startsWith("/admin/")))
  ) {
    root.removeAttribute("data-knit-theme");
    root.removeAttribute("data-knit-texture");
    return;
  }
  const resolvedKey = resolveEffectiveThemeKey(settings);
  const themeDef = SITE_COLOR_THEMES[resolvedKey] || SITE_COLOR_THEMES.obsidian;

  const primaryHex = isValidHex(settings.customAccentHex)
    ? settings.customAccentHex.trim()
    : themeDef.accentHex;
  const secondaryHex = isValidHex(settings.customSecondaryHex)
    ? settings.customSecondaryHex.trim()
    : themeDef.secondaryHex;
  const highlightHex = isValidHex(settings.customHighlightHex)
    ? settings.customHighlightHex.trim()
    : themeDef.highlightHex;
  const hasCustomPrimary = isValidHex(settings.customAccentHex);
  const primaryFg = hasCustomPrimary
    ? isLightHex(primaryHex)
      ? "#0D0E11"
      : "#FFFFFF"
    : themeDef.onAccent;
  const accentTextHex = hasCustomPrimary ? primaryHex : themeDef.accentText;
  const secondaryFg = isLightHex(secondaryHex) ? "#0D0E11" : "#FFFFFF";
  const isLightMode = themeDef.mode === "light";

  // 60% — Base Canvas, Surface Ladder, Ink & Border Tokens
  const isChristmasTheme = resolvedKey.startsWith("christmas-");
  const isKnitTheme = isKnitThemeKey(resolvedKey);
  const borderStrong = isChristmasTheme
    ? isLightMode
      ? "rgba(16,60,47,0.15)"
      : "rgba(217,182,116,0.14)"
    : isKnitTheme
      ? themeDef.border
      : isLightMode
        ? "rgba(24,25,29,0.24)"
        : `color-mix(in srgb, ${primaryHex} 38%, rgba(255,255,255,0.22))`;

  root.style.setProperty("--bg-canvas", themeDef.bg);
  root.style.setProperty("--background", themeDef.bg);
  root.style.setProperty("--card", themeDef.surface);
  root.style.setProperty("--popover", themeDef.surfaceElevated);
  root.style.setProperty("--surface-theme", themeDef.surface);
  root.style.setProperty("--surface-1", themeDef.surface);
  root.style.setProperty("--surface-2", themeDef.surfaceElevated);
  root.style.setProperty("--surface-3", themeDef.surface3);
  root.style.setProperty("--surface-elevated", themeDef.surfaceElevated);
  root.style.setProperty("--secondary", themeDef.surfaceElevated);
  root.style.setProperty("--muted", themeDef.surfaceElevated);
  root.style.setProperty("--input", isLightMode ? "#FFFFFF" : themeDef.surfaceElevated);
  root.style.setProperty("--sidebar", themeDef.sidebar);
  root.style.setProperty("--sidebar-accent", themeDef.surfaceElevated);
  root.style.setProperty("--sidebar-border", themeDef.border);
  root.style.setProperty("--sidebar-foreground", themeDef.fg);
  root.style.setProperty("--sidebar-primary", primaryHex);
  root.style.setProperty("--sidebar-primary-foreground", primaryFg);
  root.style.setProperty("--sidebar-ring", primaryHex);
  root.style.setProperty("--border", themeDef.border);
  root.style.setProperty("--border-theme", themeDef.border);
  root.style.setProperty("--border-subtle", themeDef.borderSubtle);
  root.style.setProperty("--border-default", themeDef.border);
  root.style.setProperty("--border-strong", borderStrong);
  root.style.setProperty("--divider", themeDef.divider);
  root.style.setProperty("--foreground", themeDef.fg);
  root.style.setProperty("--text-primary", themeDef.fg);
  root.style.setProperty("--text-secondary", themeDef.fgSecondary);
  root.style.setProperty("--card-foreground", themeDef.fg);
  root.style.setProperty("--popover-foreground", themeDef.fg);
  root.style.setProperty("--secondary-foreground", themeDef.fg);
  root.style.setProperty("--muted-foreground", themeDef.fgMuted);
  root.style.setProperty("--text-muted", themeDef.fgMuted);

  // 30% — Primary Brand Accent + derived shades
  root.style.setProperty("--primary", primaryHex);
  root.style.setProperty("--primary-foreground", primaryFg);
  root.style.setProperty("--accent", primaryHex);
  root.style.setProperty("--accent-text", accentTextHex);
  root.style.setProperty("--accent-foreground", primaryFg);
  root.style.setProperty("--ring", primaryHex);
  root.style.setProperty("--accent-hex", primaryHex);
  root.style.setProperty("--accent-primary", primaryHex);
  root.style.setProperty("--accent-soft", `color-mix(in srgb, ${primaryHex} 14%, transparent)`);
  root.style.setProperty("--accent-border", `color-mix(in srgb, ${primaryHex} 42%, transparent)`);
  root.style.setProperty("--accent-glow", `color-mix(in srgb, ${primaryHex} 24%, transparent)`);

  // 10% — Harmonized Secondary & Highlight Companion Pair + derived shades
  root.style.setProperty("--accent-secondary", secondaryHex);
  root.style.setProperty("--accent-secondary-foreground", secondaryFg);
  root.style.setProperty("--accent-secondary-soft", `color-mix(in srgb, ${secondaryHex} 14%, transparent)`);
  root.style.setProperty("--accent-secondary-border", `color-mix(in srgb, ${secondaryHex} 40%, transparent)`);
  root.style.setProperty("--accent-secondary-glow", `color-mix(in srgb, ${secondaryHex} 22%, transparent)`);

  root.style.setProperty("--accent-highlight", highlightHex);
  root.style.setProperty("--accent-highlight-soft", `color-mix(in srgb, ${highlightHex} 14%, transparent)`);
  root.style.setProperty("--accent-highlight-border", `color-mix(in srgb, ${highlightHex} 40%, transparent)`);
  root.style.setProperty("--accent-highlight-glow", `color-mix(in srgb, ${highlightHex} 22%, transparent)`);

  // Independent WCAG-verified Semantic Status Tokens
  root.style.setProperty("--status-success", themeDef.status.success);
  root.style.setProperty("--status-info", themeDef.status.info);
  root.style.setProperty("--status-warning", themeDef.status.warning);
  root.style.setProperty("--status-danger", themeDef.status.danger);

  // Independent Reader Background Preset
  const rPreset = READER_BACKGROUND_PRESETS[settings.readerBgMode || "theme"];
  root.style.setProperty(
    "--reader-canvas-bg",
    settings.readerBgMode && settings.readerBgMode !== "theme"
      ? rPreset.bg
      : settings.readerBgColor || themeDef.bg
  );

  // Charts synced to 3-color theme triad
  root.style.setProperty("--chart-1", primaryHex);
  root.style.setProperty("--chart-2", secondaryHex);
  root.style.setProperty("--chart-3", highlightHex);
  root.style.setProperty("--chart-4", themeDef.status.success);
  root.style.setProperty("--chart-5", themeDef.status.info);

  root.style.colorScheme = themeDef.mode;
  root.style.accentColor = primaryHex;
  root.setAttribute("data-color-theme", themeDef.key);
  root.setAttribute("data-theme-mode", themeDef.mode);
  root.setAttribute("data-theme-style", getThemeStyleFamily(themeDef.key));
  if (isKnitTheme) {
    root.setAttribute("data-knit-theme", "true");
    root.setAttribute(
      "data-knit-texture",
      settings.knitTextureStrength === "subtle" || settings.knitTextureStrength === "minimal"
        ? settings.knitTextureStrength
        : "full"
    );
  } else {
    root.removeAttribute("data-knit-theme");
    root.removeAttribute("data-knit-texture");
  }
  applyThemeTypographyToRoot(root, themeDef.key, { warmActiveDisplayFont: true });
  root.classList.remove("dark", "light");
  root.classList.add(themeDef.mode);

  if (settings.reducedMotion) {
    root.setAttribute("data-reduced-motion", "true");
  } else {
    root.removeAttribute("data-reduced-motion");
  }

  const saveDataEnabled =
    typeof navigator !== "undefined" &&
    Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
  if (settings.lowPowerMode || saveDataEnabled) {
    root.setAttribute("data-low-power", "true");
  } else {
    root.removeAttribute("data-low-power");
  }

  if (settings.focusMode) {
    root.setAttribute("data-reader-focus", "true");
  } else {
    root.removeAttribute("data-reader-focus");
  }
}

export function ReaderSettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<ReaderSettings>(defaultSettings);
  const [mounted, setMounted] = useState(false);
  const userIdRef = useRef<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleProfileSync = (updated: ReaderSettings) => {
    if (!isSupabaseConfigured() || !userIdRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    const uid = userIdRef.current;
    saveTimerRef.current = setTimeout(() => {
      void supabase
        .from("profiles")
        .update({
          reader_settings: updated as unknown as Json,
          theme_preference: updated.colorTheme,
        })
        .eq("user_id", uid)
        .then(({ error }) => {
          if (error) console.warn("[ReaderSettings] profile sync skipped:", error.message);
        });
    }, 600);
  };

  useEffect(() => {
    setMounted(true);
    applyCursorConsentAttribute(getCookieConsentState());
    const stored = localStorage.getItem("readerSettings");
    const cookiePrefs = readSitePrefsCookie();
    let hasLocalOverride = false;
    let initial: ReaderSettings = defaultSettings;
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        hasLocalOverride = true;
        initial = normalizeOneScrollSettings({
          ...defaultSettings,
          ...parsed,
          oneScrollMigratedV1: parsed?.oneScrollMigratedV1 === true,
          colorTheme: migrateThemeKey(parsed?.colorTheme, defaultSettings.colorTheme as ResolvedThemeKey),
          deviceWidths: {
            ...defaultSettings.deviceWidths,
            ...(parsed?.deviceWidths || {}),
          },
          controlBarItems: {
            ...defaultSettings.controlBarItems,
            ...(parsed?.controlBarItems || {}),
          },
        });
        localStorage.setItem("readerSettings", JSON.stringify(initial));
      } catch (e) {
        console.error("Failed to parse reader settings:", e);
      }
    } else if (cookiePrefs) {
      // Cross-subdomain hydration from `mommy_prefs` cookie (e.g. vnrscans.com <-> www.vnrscans.com)
      hasLocalOverride = true;
      initial = normalizeOneScrollSettings({
        ...defaultSettings,
        colorTheme: migrateThemeKey(cookiePrefs.theme, defaultSettings.colorTheme as ResolvedThemeKey),
        themeMode: cookiePrefs.themeMode === "system" ? "system" : "custom",
        knitTextureStrength:
          cookiePrefs.knitTexture === "subtle" || cookiePrefs.knitTexture === "minimal"
            ? cookiePrefs.knitTexture
            : "full",
        readingMode: "webtoon",
        snowfallEnabled: cookiePrefs.snowfall !== false,
      });
    }
    setSettings(initial);
    applyGlobalAppearance(initial);

    const onConsentChange = () => {
      const consent = getCookieConsentState();
      applyCursorConsentAttribute(consent);
      if (consent?.preferences) {
        writeSitePrefsCookie({
          theme: migrateThemeKey(initial.colorTheme, "obsidian"),
          themeMode: initial.themeMode,
          knitTexture: initial.knitTextureStrength || "full",
          readingMode: initial.readingMode,
          snowfall: initial.snowfallEnabled !== false,
          customCursor: consent.customCursor,
        });
      }
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, onConsentChange);

    if (!isSupabaseConfigured()) {
      return () => {
        window.removeEventListener(COOKIE_CONSENT_EVENT, onConsentChange);
      };
    }

    // 1. Load admin global defaults for visitors with no personal override
    if (!hasLocalOverride) {
      void fetch("/api/site-settings")
        .then((r) => (r.ok ? r.json() : null) as Promise<any>)
        .then((data: any) => {
          if (!data?.configured) return;
          const patch: Partial<ReaderSettings> = {};
          if (data.defaultColorTheme && ALL_RESOLVED_THEME_KEYS.includes(migrateThemeKey(data.defaultColorTheme))) {
            patch.colorTheme = migrateThemeKey(data.defaultColorTheme);
          }
          if (data.customAccentHex) patch.customAccentHex = data.customAccentHex;
          if (data.customSecondaryHex) patch.customSecondaryHex = data.customSecondaryHex;
          if (data.customHighlightHex) patch.customHighlightHex = data.customHighlightHex;
          if (Object.keys(patch).length > 0) {
            setSettings((prev) => {
              const merged = { ...prev, ...patch };
              applyGlobalAppearance(merged);
              return merged;
            });
          }
        })
        .catch(() => {});
    }

    // 2. Sync authenticated user's personal reader_settings & theme_preference from profiles
    const hydrateUserSettings = async (uid: string | null) => {
      userIdRef.current = uid;
      if (!uid) return;
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("reader_settings, theme_preference")
          .eq("user_id", uid)
          .maybeSingle();
        if (error || !data) return;
        const remote = (data.reader_settings && typeof data.reader_settings === "object"
          ? (data.reader_settings as Partial<ReaderSettings>)
          : {}) as Partial<ReaderSettings>;
        const remoteTheme =
          typeof data.theme_preference === "string" && data.theme_preference.trim()
            ? migrateThemeKey(data.theme_preference, defaultSettings.colorTheme as ResolvedThemeKey)
            : remote.colorTheme
              ? migrateThemeKey(remote.colorTheme, defaultSettings.colorTheme as ResolvedThemeKey)
              : undefined;
        if (Object.keys(remote).length === 0 && !remoteTheme) {
          if (hasLocalOverride) {
            scheduleProfileSync(initial);
          }
          return;
        }
        setSettings((prev) => {
          const needsRemoteCleanup =
            remote.readingMode === "page" || remote.oneScrollMigratedV1 !== true;
          const merged = normalizeOneScrollSettings({
            ...prev,
            ...remote,
            oneScrollMigratedV1: remote.oneScrollMigratedV1 === true,
            ...(remoteTheme ? { colorTheme: remoteTheme } : {}),
            deviceWidths: {
              ...prev.deviceWidths,
              ...(remote.deviceWidths || {}),
            },
            controlBarItems: {
              ...prev.controlBarItems,
              ...(remote.controlBarItems || {}),
            },
          });
          localStorage.setItem("readerSettings", JSON.stringify(merged));
          applyGlobalAppearance(merged);
          if (needsRemoteCleanup) {
            scheduleProfileSync(merged);
          }
          return merged;
        });
      } catch {
        // Ignore transient network errors
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      void hydrateUserSettings(data?.session?.user?.id ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_evt, session) => {
      void hydrateUserSettings(session?.user?.id ?? null);
    });

    return () => {
      window.removeEventListener(COOKIE_CONSENT_EVENT, onConsentChange);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      sub?.subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (mounted) {
      applyGlobalAppearance(settings);
    }
  }, [settings, mounted]);

  // Follow OS color-scheme live when user chooses System / Auto
  useEffect(() => {
    if (!mounted || settings.themeMode !== "system" || typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyGlobalAppearance(settings);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [mounted, settings]);

  const updateSettings = (newSettings: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const updated = normalizeOneScrollSettings({ ...prev, ...newSettings });
      if (mounted) {
        localStorage.setItem("readerSettings", JSON.stringify(updated));
        applyGlobalAppearance(updated);
        if (cookiesAllowed()) {
          writeSitePrefsCookie({
            theme: migrateThemeKey(updated.colorTheme, "obsidian"),
            themeMode: updated.themeMode,
            knitTexture: updated.knitTextureStrength || "full",
            readingMode: updated.readingMode,
            snowfall: updated.snowfallEnabled !== false,
          });
        }
        scheduleProfileSync(updated);
      }
      return updated;
    });
  };

  const resetSettings = () => {
    setSettings(defaultSettings);
    if (mounted) {
      localStorage.setItem("readerSettings", JSON.stringify(defaultSettings));
      applyGlobalAppearance(defaultSettings);
      if (cookiesAllowed()) {
        writeSitePrefsCookie({
          theme: migrateThemeKey(defaultSettings.colorTheme, "obsidian"),
          themeMode: defaultSettings.themeMode,
          knitTexture: defaultSettings.knitTextureStrength,
          readingMode: defaultSettings.readingMode,
          snowfall: defaultSettings.snowfallEnabled !== false,
        });
      }
      scheduleProfileSync(defaultSettings);
    }
  };

  return (
    <ReaderSettingsContext.Provider value={{ settings, updateSettings, resetSettings }}>
      {children}
    </ReaderSettingsContext.Provider>
  );
}

export function useReaderSettings() {
  const context = useContext(ReaderSettingsContext);
  if (context === undefined) {
    throw new Error("useReaderSettings must be used within a ReaderSettingsProvider");
  }
  return context;
}
