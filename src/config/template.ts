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

export type SiteColorThemeKey =
  | "obsidian-violet"
  | "pure-oled"
  | "midnight-cyan"
  | "crimson-noir"
  | "murim-jade"
  | "solar-amber"
  | "monochrome-studio"
  | "clean-paper";

export interface SiteColorTheme {
  key: SiteColorThemeKey;
  label: string;
  description: string;
  mode: "dark" | "light";
  bg: string;
  surface: string;
  sidebar: string;
  border: string;
  accentHex: string;
}

export const SITE_COLOR_THEMES: Record<SiteColorThemeKey, SiteColorTheme> = {
  "obsidian-violet": {
    key: "obsidian-violet",
    label: "Obsidian Violet",
    description: "Signature dark canvas & royal purple",
    mode: "dark",
    bg: "#050508",
    surface: "#0b0b10",
    sidebar: "#0a0a0c",
    border: "rgba(255,255,255,0.09)",
    accentHex: "#a855f7",
  },
  "pure-oled": {
    key: "pure-oled",
    label: "Pure OLED",
    description: "True #000000 pitch-black contrast",
    mode: "dark",
    bg: "#000000",
    surface: "#070709",
    sidebar: "#040406",
    border: "rgba(255,255,255,0.08)",
    accentHex: "#a855f7",
  },
  "midnight-cyan": {
    key: "midnight-cyan",
    label: "Midnight Cyan",
    description: "Deep navy slate & neon cyber blue",
    mode: "dark",
    bg: "#040812",
    surface: "#0a1222",
    sidebar: "#070d18",
    border: "rgba(125,211,252,0.12)",
    accentHex: "#06b6d4",
  },
  "crimson-noir": {
    key: "crimson-noir",
    label: "Crimson Noir",
    description: "Dark charcoal & action-manhwa rose",
    mode: "dark",
    bg: "#090507",
    surface: "#140b10",
    sidebar: "#0f080b",
    border: "rgba(251,113,133,0.14)",
    accentHex: "#f43f5e",
  },
  "murim-jade": {
    key: "murim-jade",
    label: "Murim Jade",
    description: "Night forest obsidian & emerald",
    mode: "dark",
    bg: "#040a08",
    surface: "#0a1612",
    sidebar: "#07110e",
    border: "rgba(52,211,153,0.13)",
    accentHex: "#10b981",
  },
  "solar-amber": {
    key: "solar-amber",
    label: "Solar Amber",
    description: "Espresso dark & warm gold highlight",
    mode: "dark",
    bg: "#0a0804",
    surface: "#151109",
    sidebar: "#100d07",
    border: "rgba(251,191,36,0.13)",
    accentHex: "#f59e0b",
  },
  "monochrome-studio": {
    key: "monochrome-studio",
    label: "Monochrome Studio",
    description: "Minimal silver & architectural black",
    mode: "dark",
    bg: "#070709",
    surface: "#111115",
    sidebar: "#0a0a0d",
    border: "rgba(255,255,255,0.11)",
    accentHex: "#e4e4e7",
  },
  "clean-paper": {
    key: "clean-paper",
    label: "Clean Paper",
    description: "Crisp daytime light reading theme",
    mode: "light",
    bg: "#f5f6f8",
    surface: "#ffffff",
    sidebar: "#eceef2",
    border: "rgba(15,23,42,0.10)",
    accentHex: "#7c3aed",
  },
};

const VALID_ACCENTS = new Set<AccentPresetKey>([
  "purple",
  "indigo",
  "rose",
  "emerald",
  "amber",
  "cyan",
]);

const VALID_COLOR_THEMES = new Set<SiteColorThemeKey>([
  "obsidian-violet",
  "pure-oled",
  "midnight-cyan",
  "crimson-noir",
  "murim-jade",
  "solar-amber",
  "monochrome-studio",
  "clean-paper",
]);

function resolveAccent(raw?: string): AccentPresetKey {
  const normalized = (raw || "").trim().toLowerCase() as AccentPresetKey;
  return VALID_ACCENTS.has(normalized) ? normalized : "purple";
}

function resolveColorTheme(raw?: string): SiteColorThemeKey {
  const normalized = (raw || "").trim().toLowerCase() as SiteColorThemeKey;
  return VALID_COLOR_THEMES.has(normalized) ? normalized : "obsidian-violet";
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
