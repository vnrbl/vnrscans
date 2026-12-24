/**
 * Centralized, Strictly Typed Hero Scene Registry ("The Living Archive")
 *
 * Maps EVERY canonical ResolvedThemeKey (all 19 themes in src/config/themes.ts,
 * plus legacy aliases via migrateThemeKey) to its own distinct illustrated world,
 * responsive desktop & mobile WebP posters, and silent 6.0s seamless VP9 WebM +
 * H.264 MP4 video loops.
 *
 * Separating theme worlds from editorial featured-series selection guarantees:
 *  - Switching themes swaps the architectural scene immediately (never a CSS hue filter on one video).
 *  - Updating featured series in Admin never breaks or overwrites a theme's background world.
 */

import {
  ALL_RESOLVED_THEME_KEYS,
  SITE_COLOR_THEMES,
  migrateThemeKey,
  type ResolvedThemeKey,
} from "./themes";

export interface HeroSceneMediaVariant {
  width: number;
  height: number;
  posterWebp: string;
  videoWebm: string;
  videoMp4: string;
}

export interface HeroThemeScene {
  themeId: ResolvedThemeKey;
  sceneId: string;
  worldTitle: string;
  atmosphereNote: string;
  mode: "dark" | "light";
  loopDurationSec: number;
  fps: number;
  hasAudio: false;
  desktop: HeroSceneMediaVariant;
  mobile: HeroSceneMediaVariant;
  focalPointDesktop: string;
  focalPointMobile: string;
  provenance: string;
  license: string;
  revision: string;
}

function buildSceneEntry(
  themeId: ResolvedThemeKey,
  worldTitle: string,
  atmosphereNote: string,
  provenance: string,
  focalPointDesktop = "72% 46%",
  focalPointMobile = "58% 44%"
): HeroThemeScene {
  const mode = SITE_COLOR_THEMES[themeId].mode;
  return {
    themeId,
    sceneId: `living-archive-${themeId}`,
    worldTitle,
    atmosphereNote,
    mode,
    loopDurationSec: 6.0,
    fps: 24,
    hasAudio: false,
    desktop: {
      width: 1280,
      height: 640,
      posterWebp: `/hero-scenes/${themeId}/poster-desktop.webp`,
      videoWebm: `/hero-scenes/${themeId}/loop-desktop.webm`,
      videoMp4: `/hero-scenes/${themeId}/loop-desktop.mp4`,
    },
    mobile: {
      width: 640,
      height: 800,
      posterWebp: `/hero-scenes/${themeId}/poster-mobile.webp`,
      videoWebm: `/hero-scenes/${themeId}/loop-mobile.webm`,
      videoMp4: `/hero-scenes/${themeId}/loop-mobile.mp4`,
    },
    focalPointDesktop,
    focalPointMobile,
    provenance,
    license: "First-party MommyScans original artwork (authorized commercial use)",
    revision: "2026.12.24-v1",
  };
}

export const HERO_THEME_SCENES: Record<ResolvedThemeKey, HeroThemeScene> = {
  obsidian: buildSceneEntry(
    "obsidian",
    "Grand Obsidian Archive",
    "Soaring dark basalt manga cathedral with warm vermilion paper lanterns and slow drifting dust.",
    "Original Nano Banana hand-painted architectural illustration + periodic 6s lantern & dust compositor"
  ),
  "midnight-oled": buildSceneEntry(
    "midnight-oled",
    "Abyssal Starlit Vault",
    "Near-black celestial observatory arches with a silver-and-crimson armillary astrolabe and quiet starfield.",
    "Original MommyScans multi-plane celestial observatory matte + periodic 6s astrolabe loop"
  ),
  "paper-light": buildSceneEntry(
    "paper-light",
    "Sunlit Hinoki Reading Hall",
    "Warm Japanese hinoki timber and washi-paper veranda with morning sunbeams and drifting maple leaves.",
    "Original MommyScans Japanese timber & shoji pavilion matte + periodic 6s drifting maple leaves loop"
  ),
  "manga-sepia": buildSceneEntry(
    "manga-sepia",
    "Antiquarian Tankobon Atelier",
    "Honey-walnut bookcases, warm parchment tones, antique brass reading lamp, and golden afternoon dust.",
    "Original MommyScans walnut bookcase & brass reading lamp matte + periodic 6s sunbeam dust loop"
  ),
  "nord-frost": buildSceneEntry(
    "nord-frost",
    "Polar Fjord Scriptorium",
    "Slate-stone Nordic cliffside scriptorium overlooking icy-blue fjord aurora ribbons and frost crystals.",
    "Original MommyScans alpine winter valley painting framed in Nordic stone scriptorium arches + periodic 6s aurora loop"
  ),
  "catppuccin-mocha": buildSceneEntry(
    "catppuccin-mocha",
    "Velvet Twilight Conservatory",
    "Wrought-iron twilight conservatory study lit by pastel mauve and sapphire lanterns with drifting fireflies.",
    "Original MommyScans wrought-iron twilight glasshouse matte + periodic 6s lantern & firefly loop"
  ),
  "catppuccin-latte": buildSceneEntry(
    "catppuccin-latte",
    "Morning Wisteria Orangery",
    "Sun-washed botanical reading glasshouse with gently swaying lavender wisteria blossoms.",
    "Original MommyScans sunlit botanical reading orangery matte + periodic 6s wisteria petal breeze loop"
  ),
  dracula: buildSceneEntry(
    "dracula",
    "Nocturne Gothic Athenaeum",
    "Moonlit gothic rose-window gallery with violet moonbeams and flickering silver candelabra tapers.",
    "Original MommyScans gothic rose-window & candelabra gallery matte + periodic 6s moonbeam & taper flicker loop"
  ),
  "tokyo-night": buildSceneEntry(
    "tokyo-night",
    "Rain-Washed Shibuya Sky-Library",
    "High-floor Tokyo reading lounge at midnight with calm rain streaks on glass and periwinkle skyline reflections.",
    "Original MommyScans nocturnal Tokyo penthouse lounge matte + periodic 6s rain-on-glass & skyline shimmer loop"
  ),
  gruvbox: buildSceneEntry(
    "gruvbox",
    "Amber Hearth Chronicle Hall",
    "Dark-oak guild library warmed by an amber iron hearth brazier and gently rising sparks.",
    "Original MommyScans dark-oak chronicle hall & iron brazier matte + periodic 6s warm hearth ember loop"
  ),
  "atsu-default": buildSceneEntry(
    "atsu-default",
    "Astral Indigo Sanctum",
    "Charcoal-zinc archive gallery with indigo astrolabe rings and soft floating astral motes.",
    "Original MommyScans archive showcase framed in astral indigo colonnade + periodic 6s astrolabe & mote loop"
  ),
  "christmas-noir": buildSceneEntry(
    "christmas-noir",
    "Midnight Pine Winter Library",
    "Candlelit evergreen manga library with garlands, champagne-gold bells, and snowfall outside frosted arches.",
    "Original MommyScans winter alpine village painting framed in candlelit evergreen library arches + periodic 6s snowfall loop"
  ),
  "christmas-ivory": buildSceneEntry(
    "christmas-ivory",
    "Candlelit Yuletide Reading Room",
    "Warm ivory winter conservatory trimmed with pine boughs, cranberry ribbons, and daytime snowfall.",
    "Original MommyScans ivory evergreen & cranberry yuletide reading hall matte + periodic 6s gentle snowfall loop"
  ),
  "obsidian-violet": buildSceneEntry(
    "obsidian-violet",
    "Royal Amethyst Citadel",
    "Vaulted obsidian colonnade inlaid with faceted amethyst crystal pillars and arcane rune dust.",
    "Original MommyScans obsidian & faceted amethyst spire archive matte + periodic 6s arcane dust loop"
  ),
  "midnight-cyan": buildSceneEntry(
    "midnight-cyan",
    "Moonlit Abyssal Coastline",
    "Deep navy cliffside reading pavilion overlooking moonlit bioluminescent cyan waves.",
    "Original MommyScans moonlit cliffside pavilion & bioluminescent tide matte + periodic 6s wave reflection loop"
  ),
  "crimson-noir": buildSceneEntry(
    "crimson-noir",
    "Scarlet Eclipse Temple",
    "Ancient stone torii and open-air scroll sanctuary under a crimson eclipse moon with mist and drifting embers.",
    "Original Nano Banana hand-painted scarlet eclipse shrine illustration + periodic 6s mist, water ripple & ember compositor"
  ),
  "murim-jade": buildSceneEntry(
    "murim-jade",
    "Cloud-Peak Jade Sect",
    "High-mountain Scripture Pavilion with jade pagoda eaves, swaying bamboo, and drifting valley clouds.",
    "Original MommyScans high-mountain jade pagoda & bamboo ink-wash matte + periodic 6s valley cloud & bamboo sway loop"
  ),
  "solar-amber": buildSceneEntry(
    "solar-amber",
    "Sunken Sun-Dial Vault",
    "Carved sandstone rotunda with a bronze oculus pouring golden light shafts and swirling sand motes.",
    "Original MommyScans sandstone rotunda & bronze oculus sun-dial matte + periodic 6s golden light-shaft & sand mote loop"
  ),
  "monochrome-studio": buildSceneEntry(
    "monochrome-studio",
    "Silverplate Architectural Gallery",
    "Minimalist board-formed concrete manga gallery pierced by a dramatic silver chiaroscuro skylight beam.",
    "Original MommyScans concrete skylight manga exhibition hall matte + periodic 6s chiaroscuro beam & silver dust loop"
  ),
};

export interface HeroSceneOverrideConfig {
  /** Optional scheduled seasonal scene override (only applies when current time is inside [startsAt, endsAt]) */
  seasonalSceneThemeId?: ResolvedThemeKey | "" | null;
  seasonalStartsAt?: string | null;
  seasonalEndsAt?: string | null;
  /** Optional custom poster/video override validated by isValidHeroMediaPath */
  customDesktopPosterUrl?: string | null;
  customMobilePosterUrl?: string | null;
  customDesktopVideoUrl?: string | null;
  customMobileVideoUrl?: string | null;
}

/**
 * Validates a hero poster or video URL before saving or rendering in Admin/Frontend.
 * Accepts same-origin paths (`/hero-scenes/...`, `/media/...`, `/brand/...`) or HTTPS URLs
 * with expected image/video extensions, rejecting javascript:/data:/http: or webpage links.
 */
export function isValidHeroMediaUrl(
  rawUrl: string | null | undefined,
  kind: "poster" | "video"
): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return false;

  const extRegex =
    kind === "poster"
      ? /\.(webp|avif|png|jpe?g)(\?[a-z0-9=&_.-]*)?$/i
      : /\.(webm|mp4)(\?[a-z0-9=&_.-]*)?$/i;

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.includes("..")) return false;
    return extRegex.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    return extRegex.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function isSeasonalSceneScheduleActive(
  override: HeroSceneOverrideConfig | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!override?.seasonalSceneThemeId) return false;
  const targetKey = migrateThemeKey(override.seasonalSceneThemeId, "obsidian");
  if (!(targetKey in HERO_THEME_SCENES)) return false;

  if (override.seasonalStartsAt) {
    const startMs = Date.parse(override.seasonalStartsAt);
    if (Number.isFinite(startMs) && nowMs < startMs) return false;
  }
  if (override.seasonalEndsAt) {
    const endMs = Date.parse(override.seasonalEndsAt);
    if (Number.isFinite(endMs) && nowMs > endMs) return false;
  }
  return true;
}

/**
 * Resolves the exact HeroThemeScene for any active user theme, with deterministic
 * fallback and optional admin-scheduled seasonal override (only when user hasn't
 * explicitly picked a custom non-default theme, OR when previewing in Admin).
 */
export function resolveHeroSceneForTheme(
  rawThemeKey: string | null | undefined,
  override?: HeroSceneOverrideConfig | null,
  options?: { allowSeasonalOverride?: boolean; nowMs?: number }
): HeroThemeScene {
  const migrated = migrateThemeKey(rawThemeKey, "obsidian");
  let effectiveKey: ResolvedThemeKey = migrated;

  if (
    options?.allowSeasonalOverride &&
    override?.seasonalSceneThemeId &&
    isSeasonalSceneScheduleActive(override, options.nowMs)
  ) {
    effectiveKey = migrateThemeKey(override.seasonalSceneThemeId, migrated);
  }

  const base = HERO_THEME_SCENES[effectiveKey] || HERO_THEME_SCENES.obsidian;

  if (!override) return base;

  const customDesktopPoster = isValidHeroMediaUrl(override.customDesktopPosterUrl, "poster")
    ? override.customDesktopPosterUrl!.trim()
    : null;
  const customMobilePoster = isValidHeroMediaUrl(override.customMobilePosterUrl, "poster")
    ? override.customMobilePosterUrl!.trim()
    : null;
  const customDesktopVideo = isValidHeroMediaUrl(override.customDesktopVideoUrl, "video")
    ? override.customDesktopVideoUrl!.trim()
    : null;
  const customMobileVideo = isValidHeroMediaUrl(override.customMobileVideoUrl, "video")
    ? override.customMobileVideoUrl!.trim()
    : null;

  if (
    !customDesktopPoster &&
    !customMobilePoster &&
    !customDesktopVideo &&
    !customMobileVideo
  ) {
    return base;
  }

  return {
    ...base,
    desktop: {
      ...base.desktop,
      ...(customDesktopPoster ? { posterWebp: customDesktopPoster } : {}),
      ...(customDesktopVideo
        ? {
            videoWebm: customDesktopVideo.endsWith(".webm")
              ? customDesktopVideo
              : base.desktop.videoWebm,
            videoMp4: customDesktopVideo.endsWith(".mp4")
              ? customDesktopVideo
              : base.desktop.videoMp4,
          }
        : {}),
    },
    mobile: {
      ...base.mobile,
      ...(customMobilePoster ? { posterWebp: customMobilePoster } : {}),
      ...(customMobileVideo
        ? {
            videoWebm: customMobileVideo.endsWith(".webm")
              ? customMobileVideo
              : base.mobile.videoWebm,
            videoMp4: customMobileVideo.endsWith(".mp4")
              ? customMobileVideo
              : base.mobile.videoMp4,
          }
        : {}),
    },
  };
}

export function getAllHeroThemeScenes(): HeroThemeScene[] {
  return ALL_RESOLVED_THEME_KEYS.map((key) => HERO_THEME_SCENES[key]);
}
