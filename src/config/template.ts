/**
 * Centralized White-Label Template Configuration
 *
 * Buyers can customize their entire site identity, domain, contact emails,
 * social links, default color theme, global navbar/footer, and feature toggles
 * by setting NEXT_PUBLIC_* environment variables in `.env.local` without
 * touching component code.
 */

export type AccentPresetKey =
  | "purple"
  | "indigo"
  | "rose"
  | "emerald"
  | "amber"
  | "cyan";

export interface AccentPreset {
  key: AccentPresetKey;
  label: string;
  hex: string;
  hsl: string;
  description: string;
}

export const ACCENT_PRESETS: Record<AccentPresetKey, AccentPreset> = {
  purple: {
    key: "purple",
    label: "Royal Purple",
    hex: "#a855f7",
    hsl: "271 91% 65%",
    description: "Signature obsidian & violet theme",
  },
  indigo: {
    key: "indigo",
    label: "Electric Indigo",
    hex: "#6366f1",
    hsl: "239 84% 67%",
    description: "Deep twilight blue-violet glow",
  },
  rose: {
    key: "rose",
    label: "Crimson Rose",
    hex: "#f43f5e",
    hsl: "350 89% 60%",
    description: "Bold action-manhwa red accent",
  },
  emerald: {
    key: "emerald",
    label: "Jade Emerald",
    hex: "#10b981",
    hsl: "160 84% 39%",
    description: "Clean murim & fantasy emerald",
  },
  amber: {
    key: "amber",
    label: "Solar Amber",
    hex: "#f59e0b",
    hsl: "38 92% 50%",
    description: "Warm golden editorial accent",
  },
  cyan: {
    key: "cyan",
    label: "Neon Cyan",
    hex: "#06b6d4",
    hsl: "189 94% 43%",
    description: "Sharp sci-fi & cyber blue",
  },
};

export {
  SITE_COLOR_THEMES,
  CURATED_THEME_KEYS,
  KNIT_THEME_KEYS,
  LEGACY_THEME_KEYS,
  ALL_RESOLVED_THEME_KEYS,
  READER_BACKGROUND_PRESETS,
  THEME_STYLE_FAMILY_LABELS,
  isKnitThemeKey,
  migrateThemeKey,
  getThemeDefinition,
  getThemeStyleFamily,
  getAllCuratedThemes,
  getAllKnitThemes,
  getAllLegacyThemes,
  type CuratedThemeKey,
  type KnitThemeKey,
  type KnitTextureStrength,
  type LegacyThemeKey,
  type ResolvedThemeKey,
  type SiteColorThemeKey,
  type SiteColorTheme,
  type ReaderBackgroundMode,
  type ThemeStyleFamily,
} from "./themes";
import { migrateThemeKey, type ResolvedThemeKey } from "./themes";

const VALID_ACCENTS = new Set<AccentPresetKey>([
  "purple",
  "indigo",
  "rose",
  "emerald",
  "amber",
  "cyan",
]);

function resolveAccent(raw?: string): AccentPresetKey {
  const normalized = (raw || "").trim().toLowerCase() as AccentPresetKey;
  return VALID_ACCENTS.has(normalized) ? normalized : "purple";
}

function resolveColorTheme(raw?: string): ResolvedThemeKey {
  return migrateThemeKey(raw, "obsidian");
}

export type SiteNavbarVariant = "spotlight" | "sidenav";
export type SiteFooterVariant = "selemen" | "markopolo";

function resolveNavbarVariant(raw?: string): SiteNavbarVariant {
  const normalized = (raw || "").trim().toLowerCase();
  return normalized === "spotlight" ? "spotlight" : "sidenav";
}

function resolveFooterVariant(raw?: string): SiteFooterVariant {
  const normalized = (raw || "").trim().toLowerCase();
  return normalized === "selemen" ? "selemen" : "markopolo";
}

function resolveSiteUrl(raw?: string): string {
  const cleaned = (raw || "").trim().replace(/\/+$/, "");
  if (!cleaned) return "http://localhost:3000";
  if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
    return cleaned;
  }
  return `https://${cleaned}`;
}

export const TEMPLATE_CONFIG = {
  siteName: process.env.NEXT_PUBLIC_SITE_NAME?.trim() || "MommyScans",
  shortName: process.env.NEXT_PUBLIC_SITE_SHORT_NAME?.trim() || "MS",
  tagline:
    process.env.NEXT_PUBLIC_SITE_TAGLINE?.trim() ||
    "Premium Manhwa, Manga & Manhua Scanlations",
  description:
    process.env.NEXT_PUBLIC_SITE_DESCRIPTION?.trim() ||
    "MommyScans — High-speed scanlation hub for curated manhwa, manga, manhua, and light novels.",
  siteUrl: resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL),
  contactEmail:
    process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "contact@mommyscans.com",
  dmcaEmail: process.env.NEXT_PUBLIC_DMCA_EMAIL?.trim() || "dmca@mommyscans.com",
  defaultAccent: resolveAccent(process.env.NEXT_PUBLIC_DEFAULT_ACCENT),
  defaultColorTheme: resolveColorTheme(process.env.NEXT_PUBLIC_DEFAULT_THEME),
  defaultNavbar: resolveNavbarVariant(process.env.NEXT_PUBLIC_DEFAULT_NAVBAR),
  defaultFooter: resolveFooterVariant(process.env.NEXT_PUBLIC_DEFAULT_FOOTER),
  socials: {
    discord: process.env.NEXT_PUBLIC_DISCORD_URL?.trim() || "",
    twitter: process.env.NEXT_PUBLIC_TWITTER_URL?.trim() || "",
  },
  features: {
    novels: process.env.NEXT_PUBLIC_FEATURE_NOVELS !== "false",
    rankings: process.env.NEXT_PUBLIC_FEATURE_RANKINGS !== "false",
    leaderboard: process.env.NEXT_PUBLIC_FEATURE_LEADERBOARD !== "false",
    badges: process.env.NEXT_PUBLIC_FEATURE_BADGES !== "false",
    offlineDownloads: process.env.NEXT_PUBLIC_FEATURE_OFFLINE !== "false",
    demoCatalogFallback:
      process.env.NEXT_PUBLIC_ENABLE_DEMO_CATALOG !== "false",
  },
  templateMeta: {
    version: "1.0.0",
    licenseType:
      process.env.NEXT_PUBLIC_LICENSE_TIER?.trim() ||
      "Commercial Multi-Buyer Template",
  },
} as const;

export function getSiteUrl(): string {
  return TEMPLATE_CONFIG.siteUrl;
}

export function getDefaultAccentPreset(): AccentPreset {
  return ACCENT_PRESETS[TEMPLATE_CONFIG.defaultAccent];
}

export function isDemoFallbackEnabled(): boolean {
  return TEMPLATE_CONFIG.features.demoCatalogFallback;
}
