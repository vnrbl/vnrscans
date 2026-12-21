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
  | "atsu-default"
  | "christmas-noir"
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
  surfaceElevated: string;
  sidebar: string;
  border: string;
  fg: string;
  fgMuted: string;
  accentHex: string;
  secondaryHex: string;
  highlightHex: string;
}

export const SITE_COLOR_THEMES: Record<SiteColorThemeKey, SiteColorTheme> = {
  "atsu-default": {
    key: "atsu-default",
    label: "Mommy's Default",
    description: "MommyScans signature charcoal dark, clean zinc cards & soft indigo accent",
    mode: "dark",
    bg: "#0e0e11",
    surface: "#16161a",
    surfaceElevated: "#1f1f24",
    sidebar: "#121216",
    border: "rgba(255,255,255,0.08)",
    fg: "#f4f4f5",
    fgMuted: "#a1a1aa",
    accentHex: "#818cf8",
    secondaryHex: "#38bdf8",
    highlightHex: "#f4f4f5",
  },
  "christmas-noir": {
    key: "christmas-noir",
    label: "Christmas Noir",
    description: "Midnight pine, ruby crimson, frost emerald & champagne gold",
    mode: "dark",
    bg: "#050b09",
    surface: "#0c1714",
    surfaceElevated: "#12211d",
    sidebar: "#07100e",
    border: "rgba(251,191,36,0.16)",
    fg: "#f8fafc",
    fgMuted: "#9db0a9",
    accentHex: "#e11d48",
    secondaryHex: "#10b981",
    highlightHex: "#fbbf24",
  },
  "obsidian-violet": {
    key: "obsidian-violet",
    label: "Obsidian Violet",
    description: "Deep obsidian, royal violet, electric indigo & rose-gold",
    mode: "dark",
    bg: "#050508",
    surface: "#0c0c12",
    surfaceElevated: "#14141d",
    sidebar: "#0a0a0d",
    border: "rgba(255,255,255,0.09)",
    fg: "#f8fafc",
    fgMuted: "#a1a1b5",
    accentHex: "#a855f7",
    secondaryHex: "#6366f1",
    highlightHex: "#f472b6",
  },
  "pure-oled": {
    key: "pure-oled",
    label: "Pure OLED",
    description: "True #000000 pitch-black, vivid violet, ice cyan & amber",
    mode: "dark",
    bg: "#000000",
    surface: "#09090c",
    surfaceElevated: "#111116",
    sidebar: "#040406",
    border: "rgba(255,255,255,0.09)",
    fg: "#fafafa",
    fgMuted: "#9ca3af",
    accentHex: "#a855f7",
    secondaryHex: "#06b6d4",
    highlightHex: "#f59e0b",
  },
  "midnight-cyan": {
    key: "midnight-cyan",
    label: "Midnight Cyan",
    description: "Deep navy, cyber cyan, cobalt blue & silver frost",
    mode: "dark",
    bg: "#040812",
    surface: "#0a1222",
    surfaceElevated: "#101c33",
    sidebar: "#070d18",
    border: "rgba(125,211,252,0.14)",
    fg: "#f0f9ff",
    fgMuted: "#93adc7",
    accentHex: "#06b6d4",
    secondaryHex: "#3b82f6",
    highlightHex: "#e0f2fe",
  },
  "crimson-noir": {
    key: "crimson-noir",
    label: "Crimson Noir",
    description: "Charcoal ink, action crimson, ember coral & warm gold",
    mode: "dark",
    bg: "#090507",
    surface: "#140b10",
    surfaceElevated: "#1d1017",
    sidebar: "#0f080b",
    border: "rgba(251,113,133,0.15)",
    fg: "#fff1f2",
    fgMuted: "#b99aa0",
    accentHex: "#f43f5e",
    secondaryHex: "#fb923c",
    highlightHex: "#fbbf24",
  },
  "murim-jade": {
    key: "murim-jade",
    label: "Murim Jade",
    description: "Night forest, jade emerald, deep teal & imperial gold",
    mode: "dark",
    bg: "#040a08",
    surface: "#0a1612",
    surfaceElevated: "#10211c",
    sidebar: "#07110e",
    border: "rgba(52,211,153,0.14)",
    fg: "#ecfdf5",
    fgMuted: "#8fb0a3",
    accentHex: "#10b981",
    secondaryHex: "#14b8a6",
    highlightHex: "#f59e0b",
  },
  "solar-amber": {
    key: "solar-amber",
    label: "Solar Amber",
    description: "Espresso dark, solar amber, burnt terracotta & warm ivory",
    mode: "dark",
    bg: "#0a0804",
    surface: "#151109",
    surfaceElevated: "#1f190e",
    sidebar: "#100d07",
    border: "rgba(251,191,36,0.15)",
    fg: "#fffbeb",
    fgMuted: "#b5a68a",
    accentHex: "#f59e0b",
    secondaryHex: "#ea580c",
    highlightHex: "#fde68a",
  },
  "monochrome-studio": {
    key: "monochrome-studio",
    label: "Monochrome Studio",
    description: "Minimal silver, architectural black, steel blue & ice white",
    mode: "dark",
    bg: "#070709",
    surface: "#111115",
    surfaceElevated: "#1a1a20",
    sidebar: "#0a0a0d",
    border: "rgba(255,255,255,0.12)",
    fg: "#fafafa",
    fgMuted: "#a1a1aa",
    accentHex: "#e4e4e7",
    secondaryHex: "#64748b",
    highlightHex: "#38bdf8",
  },
  "clean-paper": {
    key: "clean-paper",
    label: "Clean Paper",
    description: "Soft editorial alabaster, deep indigo, slate teal & amber",
    mode: "light",
    bg: "#f4f5f8",
    surface: "#ffffff",
    surfaceElevated: "#eceff5",
    sidebar: "#eaedf3",
    border: "rgba(15,23,42,0.12)",
    fg: "#0f172a",
    fgMuted: "#475569",
    accentHex: "#6d28d9",
    secondaryHex: "#0f766e",
    highlightHex: "#d97706",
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
  "atsu-default",
  "christmas-noir",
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
  return VALID_COLOR_THEMES.has(normalized) ? normalized : "christmas-noir";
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
