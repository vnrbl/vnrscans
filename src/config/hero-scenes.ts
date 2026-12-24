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
  getThemeStyleFamily,
  migrateThemeKey,
  type ResolvedThemeKey,
} from "./themes";

export type Hero3DEngineMode = "threejs" | "spline" | "video";

export type Hero3DDriftMode = "embers" | "snow" | "petals" | "qi" | "aurora";

export type Hero3DArchetype =
  | "celestial-orrery"
  | "yuletide-sanctum"
  | "scriptorium-folios"
  | "jade-talismans"
  | "prism-citadel";

export interface Hero3DThemeProfile {
  themeId: ResolvedThemeKey;
  archetype: Hero3DArchetype;
  mode: "dark" | "light";
  coreHex: string;
  coreEmissiveHex: string;
  ringPrimaryHex: string;
  ringSecondaryHex: string;
  folioSlabHex: string;
  folioEdgeHex: string;
  particleHex: string;
  particleSecondaryHex: string;
  ambientHex: string;
  fogHex: string;
  driftMode: Hero3DDriftMode;
  ringSpeed: number;
  folioSpread: number;
}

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
  "red-knit": buildSceneEntry(
    "red-knit",
    "Cranberry Fireside Cabin",
    "Snow-dusted cedar cabin window, folded Fair Isle cranberry wool blanket, warm mug steam, and quiet evening snowfall.",
    "Original MommyScans cedar fireside cabin & Fair Isle wool throw illustration + periodic 6s hearth ember & window snowfall loop"
  ),
  "pine-knit": buildSceneEntry(
    "pine-knit",
    "Evergreen Timberline Lodge",
    "Deep forest timber-beam reading lodge overlooking snow-laden spruce ridges, brass lantern glow, and evergreen wool throw.",
    "Original MommyScans evergreen timberline library lodge & brass lantern matte + periodic 6s spruce snowfall & lantern glow loop"
  ),
  "navy-knit": buildSceneEntry(
    "navy-knit",
    "Midnight Nordic Chalet",
    "A-frame midnight alpine chalet framing a silver crescent moon, snow-capped peaks, coral lamp light, and knitted throw.",
    "Original MommyScans A-frame midnight alpine chalet & crescent moon vista + periodic 6s starlight & alpine snow loop"
  ),
  "nordic-knit": buildSceneEntry(
    "nordic-knit",
    "Frost Fjord Reading Room",
    "Scandinavian slate-and-birch fjord study with pale glacier aurora ribbons, frosted windowpanes, and storm-wool comfort.",
    "Original MommyScans Scandinavian fjord study & glacier aurora matte + periodic 6s aurora ribbon & frost crystal loop"
  ),
  "cream-knit": buildSceneEntry(
    "cream-knit",
    "Ivory Cashmere Reading Nook",
    "Sunlit daytime winter bay-window seat draped in an ivory Aran cable-knit throw, steaming mug, and soft daylight snow.",
    "Original MommyScans sunlit ivory cashmere bay-window reading nook & steaming ceramic mug matte + periodic 6s steam wisp & daylight snow loop"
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

/**
 * Classifies and validates an external or self-hosted Spline 3D scene URL.
 * Only permits HTTPS URLs from official Spline hosts (`prod.spline.design`,
 * `my.spline.design`, `draft.spline.design`) or safe same-origin `/hero-scenes/.../*.splinecode`.
 */
export function classifySplineSceneUrl(
  rawUrl: string | null | undefined
): { kind: "splinecode" | "embed"; url: string } | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return null;

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.includes("..")) return null;
    if (/^\/hero-scenes\/[a-z0-9/_-]+\.splinecode(\?[a-z0-9=&_.-]*)?$/i.test(trimmed)) {
      return { kind: "splinecode", url: trimmed };
    }
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      (host === "prod.spline.design" || host === "draft.spline.design") &&
      /\.splinecode$/i.test(parsed.pathname)
    ) {
      return { kind: "splinecode", url: parsed.toString() };
    }
    if (host === "my.spline.design" && parsed.pathname.replace(/^\/+|\/+$/g, "").length >= 3) {
      return { kind: "embed", url: parsed.toString() };
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidSplineSceneUrl(rawUrl: string | null | undefined): boolean {
  return classifySplineSceneUrl(rawUrl) !== null;
}

/**
 * Resolves the bespoke Three.js 3D sculpture, material, lighting, and particle
 * physics profile for any of the 19 MommyScans color themes.
 */
export function getHero3DProfileForTheme(
  rawThemeKey: string | null | undefined
): Hero3DThemeProfile {
  const themeId = migrateThemeKey(rawThemeKey, "obsidian");
  const theme = SITE_COLOR_THEMES[themeId];
  const family = getThemeStyleFamily(themeId);

  if (family === "knit") {
    const isLightKnit = theme.mode === "light";
    return {
      themeId,
      archetype: isLightKnit ? "scriptorium-folios" : "yuletide-sanctum",
      mode: theme.mode,
      coreHex: theme.accentHex,
      coreEmissiveHex: isLightKnit ? "#9A5B13" : theme.highlightHex,
      ringPrimaryHex: isLightKnit ? "#8B2635" : theme.highlightHex,
      ringSecondaryHex: theme.secondaryHex,
      folioSlabHex: theme.surfaceElevated,
      folioEdgeHex: isLightKnit ? "#8B2635" : theme.highlightHex,
      particleHex: isLightKnit ? "#8B2635" : theme.highlightHex,
      particleSecondaryHex: theme.secondaryHex,
      ambientHex: theme.fg,
      fogHex: theme.bg,
      driftMode: "snow",
      ringSpeed: 0.78,
      folioSpread: 1.0,
    };
  }

  if (family === "winter") {
    const isIvory = themeId === "christmas-ivory";
    return {
      themeId,
      archetype: "yuletide-sanctum",
      mode: theme.mode,
      coreHex: isIvory ? "#A52639" : "#164A3B",
      coreEmissiveHex: "#D9B674",
      ringPrimaryHex: isIvory ? "#8A6421" : "#D9B674",
      ringSecondaryHex: "#A52639",
      folioSlabHex: isIvory ? "#EFE6D4" : "#103C2F",
      folioEdgeHex: isIvory ? "#A52639" : "#D9B674",
      particleHex: isIvory ? "#8A6421" : "#FFF8E7",
      particleSecondaryHex: isIvory ? "#A52639" : "#D9B674",
      ambientHex: theme.fg,
      fogHex: theme.bg,
      driftMode: "snow",
      ringSpeed: 0.88,
      folioSpread: 1.02,
    };
  }

  if (family === "literary") {
    return {
      themeId,
      archetype: "scriptorium-folios",
      mode: theme.mode,
      coreHex: theme.accentHex,
      coreEmissiveHex: theme.highlightHex,
      ringPrimaryHex: theme.accentHex,
      ringSecondaryHex: theme.secondaryHex,
      folioSlabHex: theme.surfaceElevated,
      folioEdgeHex: theme.accentHex,
      particleHex: theme.accentHex,
      particleSecondaryHex: theme.secondaryHex,
      ambientHex: "#FFFFFF",
      fogHex: theme.bg,
      driftMode: "petals",
      ringSpeed: 0.82,
      folioSpread: 1.05,
    };
  }

  if (family === "murim") {
    return {
      themeId,
      archetype: "jade-talismans",
      mode: theme.mode,
      coreHex: theme.surface3,
      coreEmissiveHex: theme.accentHex,
      ringPrimaryHex: theme.accentHex,
      ringSecondaryHex: theme.highlightHex,
      folioSlabHex: theme.surfaceElevated,
      folioEdgeHex: theme.accentText,
      particleHex: theme.accentText,
      particleSecondaryHex: theme.highlightHex,
      ambientHex: theme.fgSecondary,
      fogHex: theme.bg,
      driftMode: "qi",
      ringSpeed: 0.96,
      folioSpread: 1.0,
    };
  }

  if (family === "cyber") {
    return {
      themeId,
      archetype: "prism-citadel",
      mode: theme.mode,
      coreHex: theme.surface3,
      coreEmissiveHex: theme.accentHex,
      ringPrimaryHex: theme.accentText,
      ringSecondaryHex: theme.secondaryHex,
      folioSlabHex: theme.surfaceElevated,
      folioEdgeHex: theme.accentHex,
      particleHex: theme.accentText,
      particleSecondaryHex: theme.secondaryHex,
      ambientHex: theme.fgSecondary,
      fogHex: theme.bg,
      driftMode: "aurora",
      ringSpeed: 1.08,
      folioSpread: 1.04,
    };
  }

  // Default: "sovereign" family (obsidian, midnight-oled, crimson-noir, obsidian-violet, atsu-default, monochrome-studio)
  return {
    themeId,
    archetype: "celestial-orrery",
    mode: theme.mode,
    coreHex: theme.surface3,
    coreEmissiveHex: theme.accentHex,
    ringPrimaryHex: theme.accentText,
    ringSecondaryHex: theme.highlightHex,
    folioSlabHex: theme.surfaceElevated,
    folioEdgeHex: theme.accentText,
    particleHex: theme.accentText,
    particleSecondaryHex: theme.highlightHex,
    ambientHex: theme.fgSecondary,
    fogHex: theme.bg,
    driftMode: "embers",
    ringSpeed: 1.0,
    folioSpread: 1.0,
  };
}
