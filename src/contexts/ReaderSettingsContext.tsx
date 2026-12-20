"use client";

import { createContext, useContext, useEffect, useState } from "react";
import {
  SITE_COLOR_THEMES,
  TEMPLATE_CONFIG,
  type AccentPresetKey,
  type SiteColorThemeKey,
} from "@/config/template";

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
  accentPreset: AccentPresetKey;
  colorTheme: SiteColorThemeKey;
  customAccentHex: string;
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
}

const defaultSettings: ReaderSettings = {
  readingDirection: "ltr",
  pageFit: "width",
  readingMode: "webtoon",
  imageQuality: "high",
  autoScrollSpeed: 50,
  showNovelsOnHome: false,
  readingFilter: "normal",
  enable30MinHold: true,
  smoothScroll: true,
  reducedMotion: false,
  accentPreset: TEMPLATE_CONFIG.defaultAccent,
  colorTheme: TEMPLATE_CONFIG.defaultColorTheme,
  customAccentHex: "",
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
  progressPosition: "br",
  showProgressBar: true,
  imageDim: 0,
  imageWarmth: 0,
  imageGrayscale: 0,
  imageSaturation: 100,
  imageContrast: 100,
  readerBgColor: "#000000",
};

interface ReaderSettingsContextType {
  settings: ReaderSettings;
  updateSettings: (newSettings: Partial<ReaderSettings>) => void;
  resetSettings: () => void;
}

const ReaderSettingsContext = createContext<ReaderSettingsContextType | undefined>(undefined);

function isValidHex(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test((hex || "").trim());
}

function applyGlobalAppearance(settings: ReaderSettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const themeDef =
    SITE_COLOR_THEMES[settings.colorTheme] ||
    SITE_COLOR_THEMES[TEMPLATE_CONFIG.defaultColorTheme] ||
    SITE_COLOR_THEMES["obsidian-violet"];

  const activeAccentHex = isValidHex(settings.customAccentHex)
    ? settings.customAccentHex.trim()
    : themeDef.accentHex;

  root.style.setProperty("--background", themeDef.bg);
  root.style.setProperty("--card", themeDef.surface);
  root.style.setProperty("--surface-theme", themeDef.surface);
  root.style.setProperty("--sidebar", themeDef.sidebar);
  root.style.setProperty("--border-theme", themeDef.border);
  root.style.setProperty("--accent", activeAccentHex);
  root.style.setProperty("--ring", activeAccentHex);
  root.style.setProperty("--accent-hex", activeAccentHex);
  root.style.colorScheme = themeDef.mode;

  root.setAttribute("data-color-theme", themeDef.key);
  root.classList.remove("dark", "light");
  root.classList.add(themeDef.mode);

  if (settings.reducedMotion) {
    root.setAttribute("data-reduced-motion", "true");
  } else {
    root.removeAttribute("data-reduced-motion");
  }
}

export function ReaderSettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<ReaderSettings>(defaultSettings);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const stored = localStorage.getItem("readerSettings");
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        const merged: ReaderSettings = { ...defaultSettings, ...parsed };
        setSettings(merged);
        applyGlobalAppearance(merged);
        return;
      } catch (e) {
        console.error("Failed to parse reader settings:", e);
      }
    }
    applyGlobalAppearance(defaultSettings);
  }, []);

  useEffect(() => {
    if (mounted) {
      applyGlobalAppearance(settings);
    }
  }, [settings, mounted]);

  const updateSettings = (newSettings: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const updated = { ...prev, ...newSettings };
      if (mounted) {
        localStorage.setItem("readerSettings", JSON.stringify(updated));
        applyGlobalAppearance(updated);
      }
      return updated;
    });
  };

  const resetSettings = () => {
    setSettings(defaultSettings);
    if (mounted) {
      localStorage.setItem("readerSettings", JSON.stringify(defaultSettings));
      applyGlobalAppearance(defaultSettings);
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
