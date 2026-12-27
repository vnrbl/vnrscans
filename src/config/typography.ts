/**
 * Centralized 19-Theme Editorial Typography & Responsive Semantic Scale Engine
 *
 * Single source of truth for:
 *  - Coordinated display, UI/body, prose, and tabular-numeral font pairings across
 *    all 19 canonical ResolvedThemeKey themes (zero fictional theme IDs).
 *  - Optical display-size normalization (--theme-display-scale), calibrated heading
 *    weights (--theme-hero-weight, --theme-heading-weight), and tracking tokens.
 *  - 12 reusable fluid semantic type scale tokens (rem + clamp(), max <= 2.5x min
 *    for WCAG 1.4.4 200% text resize & OS Dynamic Type compatibility).
 *  - Active-theme-only WOFF2 prewarming helper so unused theme fonts never download.
 */

import {
  ALL_RESOLVED_THEME_KEYS,
  migrateThemeKey,
  type ResolvedThemeKey,
} from "./themes";

export type DisplayFontKey =
  | "barlow-condensed"
  | "cinzel"
  | "cormorant-garamond"
  | "source-serif-4"
  | "lora"
  | "noto-serif"
  | "fraunces"
  | "space-grotesk"
  | "manrope";

export interface ThemeTypographyProfile {
  themeId: ResolvedThemeKey;
  displayKey: DisplayFontKey;
  displayLabel: string;
  bodyLabel: string;
  monoLabel: string;
  displayStack: string;
  bodyStack: string;
  proseStack: string;
  monoStack: string;
  /** Optical size multiplier applied to large display headlines so delicate serifs and wide inscriptions balance */
  displayScale: number;
  heroWeight: number;
  headingWeight: number;
  subheadingWeight: number;
  headingTracking: string;
  bodyTracking: string;
  /** Self-hosted primary Latin WOFF2 asset for zero-flash active-theme prewarming */
  primaryDisplayWoff2: string;
  rationale: string;
}

const CJK_SANS_FALLBACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans KR', 'Noto Sans JP', 'Noto Sans SC', sans-serif";

const CJK_SERIF_FALLBACK =
  "'Noto Serif KR', 'Noto Serif JP', 'Noto Serif SC', 'Source Han Serif K', 'Hiragino Mincho ProN', 'Yu Mincho', 'Batang', 'Songti SC', Georgia, 'Times New Roman', serif";

export const CORE_BODY_STACK = `'Inter', 'Inter Fallback', ${CJK_SANS_FALLBACK}`;
export const CORE_NUMERIC_STACK = `'Inter', 'Inter Fallback', 'JetBrains Mono', 'JetBrains Mono Fallback', ${CJK_SANS_FALLBACK}`;
export const CORE_MONO_STACK =
  "'JetBrains Mono', 'JetBrains Mono Fallback', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const DISPLAY_STACKS: Record<
  DisplayFontKey,
  { label: string; stack: string; woff2: string }
> = {
  "barlow-condensed": {
    label: "Barlow Condensed",
    stack: `'Barlow Condensed', 'Barlow Condensed Fallback', 'Arial Narrow', ${CJK_SANS_FALLBACK}`,
    woff2: "/fonts/barlow-condensed-600-latin.woff2",
  },
  cinzel: {
    label: "Cinzel",
    stack: `'Cinzel', 'Cinzel Fallback', ${CJK_SERIF_FALLBACK}`,
    woff2: "/fonts/cinzel-400-800-latin.woff2",
  },
  "cormorant-garamond": {
    label: "Cormorant Garamond",
    stack: `'Cormorant Garamond', 'Cormorant Fallback', ${CJK_SERIF_FALLBACK}`,
    woff2: "/fonts/cormorant-garamond-600-latin.woff2",
  },
  "source-serif-4": {
    label: "Source Serif 4",
    stack: `'Source Serif 4', 'Source Serif Fallback', ${CJK_SERIF_FALLBACK}`,
    woff2: "/fonts/source-serif-4-400-700-latin.woff2",
  },
  lora: {
    label: "Lora",
    stack: `'Lora', 'Lora Fallback', ${CJK_SERIF_FALLBACK}`,
    woff2: "/fonts/lora-400-700-latin.woff2",
  },
  "noto-serif": {
    label: "Noto Serif",
    stack: `'Noto Serif', 'Noto Serif Fallback', ${CJK_SERIF_FALLBACK}`,
    woff2: "/fonts/noto-serif-400-700-latin.woff2",
  },
  fraunces: {
    label: "Fraunces",
    stack: `'Fraunces', 'Fraunces Fallback', ${CJK_SERIF_FALLBACK}`,
    woff2: "/fonts/fraunces-400-700-latin.woff2",
  },
  "space-grotesk": {
    label: "Space Grotesk",
    stack: `'Space Grotesk', 'Space Grotesk Fallback', ${CJK_SANS_FALLBACK}`,
    woff2: "/fonts/space-grotesk-400-700-latin.woff2",
  },
  manrope: {
    label: "Manrope",
    stack: `'Manrope', 'Manrope Fallback', ${CJK_SANS_FALLBACK}`,
    woff2: "/fonts/manrope-400-800-latin.woff2",
  },
};

function makeProfile(
  themeId: ResolvedThemeKey,
  displayKey: DisplayFontKey,
  opts: {
    displayScale: number;
    heroWeight: number;
    headingWeight: number;
    subheadingWeight?: number;
    headingTracking: string;
    bodyTracking?: string;
    useSerifProse?: boolean;
    rationale: string;
  }
): ThemeTypographyProfile {
  const disp = DISPLAY_STACKS[displayKey];
  return {
    themeId,
    displayKey,
    displayLabel: disp.label,
    bodyLabel: "Inter",
    monoLabel: "JetBrains Mono",
    displayStack: disp.stack,
    bodyStack: CORE_BODY_STACK,
    proseStack: opts.useSerifProse ? DISPLAY_STACKS.lora.stack : CORE_BODY_STACK,
    monoStack: CORE_MONO_STACK,
    displayScale: opts.displayScale,
    heroWeight: opts.heroWeight,
    headingWeight: opts.headingWeight,
    subheadingWeight: opts.subheadingWeight ?? 600,
    headingTracking: opts.headingTracking,
    bodyTracking: opts.bodyTracking ?? "-0.006em",
    primaryDisplayWoff2: disp.woff2,
    rationale: opts.rationale,
  };
}

export const THEME_TYPOGRAPHY_PROFILES: Record<
  ResolvedThemeKey,
  ThemeTypographyProfile
> = {
  obsidian: makeProfile("obsidian", "barlow-condensed", {
    displayScale: 1.02,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "0.012em",
    rationale:
      "Default editorial condensed headlines paired with high-legibility Inter UI copy for the Grand Obsidian Archive.",
  }),
  "atsu-default": makeProfile("atsu-default", "barlow-condensed", {
    displayScale: 1.02,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "0.01em",
    rationale:
      "Classic scanlation condensed display balanced with lighter 600 section hierarchy and Inter controls.",
  }),
  "midnight-oled": makeProfile("midnight-oled", "manrope", {
    displayScale: 0.96,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.022em",
    rationale:
      "Open-aperture geometric Manrope display avoids pure-black OLED halation while keeping late-night reading crisp.",
  }),
  "monochrome-studio": makeProfile("monochrome-studio", "manrope", {
    displayScale: 0.96,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.024em",
    rationale:
      "Architectural Swiss-gallery Manrope proportions matched to Silverplate concrete and chiaroscuro lighting.",
  }),
  "crimson-noir": makeProfile("crimson-noir", "cinzel", {
    displayScale: 0.92,
    heroWeight: 600,
    headingWeight: 600,
    headingTracking: "0.024em",
    rationale:
      "Engraved classical Cinzel display titles frame the Scarlet Eclipse Temple without sacrificing Inter body clarity.",
  }),
  "obsidian-violet": makeProfile("obsidian-violet", "cinzel", {
    displayScale: 0.92,
    heroWeight: 600,
    headingWeight: 600,
    headingTracking: "0.02em",
    rationale:
      "Sovereign carved Cinzel capitals echo the Royal Amethyst Citadel's arcane monuments.",
  }),
  "solar-amber": makeProfile("solar-amber", "cinzel", {
    displayScale: 0.92,
    heroWeight: 600,
    headingWeight: 600,
    headingTracking: "0.018em",
    rationale:
      "Sun-dial bronze & sandstone inscriptions rendered in Cinzel 600 with clean Inter metadata.",
  }),
  "christmas-noir": makeProfile("christmas-noir", "cormorant-garamond", {
    displayScale: 1.02,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.008em",
    useSerifProse: true,
    rationale:
      "Luxurious candlelit Cormorant Garamond bookplate display tailored to the Midnight Pine Winter Library.",
  }),
  "christmas-ivory": makeProfile("christmas-ivory", "cormorant-garamond", {
    displayScale: 1.02,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.008em",
    useSerifProse: true,
    rationale:
      "Warm ivory holiday anthology edition using Cormorant Garamond display over crisp Inter controls.",
  }),
  dracula: makeProfile("dracula", "cormorant-garamond", {
    displayScale: 1.02,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.006em",
    rationale:
      "Gothic rose-window Cormorant Garamond headings replace monospaced titles in the Nocturne Gothic Athenaeum.",
  }),
  "paper-light": makeProfile("paper-light", "source-serif-4", {
    displayScale: 0.98,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.016em",
    useSerifProse: true,
    rationale:
      "Optical-size Source Serif 4 editorial headings & long-form prose paired with Inter UI navigation on warm print paper.",
  }),
  "manga-sepia": makeProfile("manga-sepia", "lora", {
    displayScale: 0.98,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.014em",
    useSerifProse: true,
    rationale:
      "Calligraphic brushed Lora serif for Antiquarian Tankobon Atelier headings & synopses, with Inter interactive controls.",
  }),
  gruvbox: makeProfile("gruvbox", "lora", {
    displayScale: 0.98,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.012em",
    rationale:
      "Warm hearth-lit Lora chronicle headings harmonized with earthy amber-gold surfaces and Inter body legibility.",
  }),
  "murim-jade": makeProfile("murim-jade", "noto-serif", {
    displayScale: 0.96,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "0.004em",
    useSerifProse: true,
    rationale:
      "Scholarly Noto Serif with pan-CJK serif fallback coverage for the Cloud-Peak Jade Sect Scripture Pavilion.",
  }),
  "catppuccin-latte": makeProfile("catppuccin-latte", "fraunces", {
    displayScale: 0.97,
    heroWeight: 600,
    headingWeight: 600,
    headingTracking: "-0.018em",
    rationale:
      "Soft-serif Fraunces display brings botanical warmth to the Morning Wisteria Orangery while Inter anchors all UI text.",
  }),
  "catppuccin-mocha": makeProfile("catppuccin-mocha", "fraunces", {
    displayScale: 0.97,
    heroWeight: 600,
    headingWeight: 600,
    headingTracking: "-0.018em",
    rationale:
      "Expressive twilight Fraunces display paired with calm Inter UI copy in the Velvet Twilight Conservatory.",
  }),
  "tokyo-night": makeProfile("tokyo-night", "space-grotesk", {
    displayScale: 0.95,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.024em",
    rationale:
      "Engineered Space Grotesk display + Inter body + JetBrains Mono strictly reserved for tabular numerals and technical badges.",
  }),
  "midnight-cyan": makeProfile("midnight-cyan", "space-grotesk", {
    displayScale: 0.95,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.022em",
    rationale:
      "Crisp Space Grotesk geometric titles over deep-sea navy surfaces with tabular JetBrains Mono counters.",
  }),
  "nord-frost": makeProfile("nord-frost", "space-grotesk", {
    displayScale: 0.95,
    heroWeight: 600,
    headingWeight: 600,
    headingTracking: "-0.02em",
    rationale:
      "Clean Nordic Space Grotesk headings paired with Inter reading comfort and icy frost tabular metrics.",
  }),
  "red-knit": makeProfile("red-knit", "lora", {
    displayScale: 0.98,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.012em",
    useSerifProse: true,
    rationale:
      "Warm fireside Lora editorial display paired with crisp Inter controls over Cranberry Wool knit surfaces.",
  }),
  "pine-knit": makeProfile("pine-knit", "cormorant-garamond", {
    displayScale: 1.02,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.008em",
    rationale:
      "Refined Cormorant Garamond bookplate headings matched to Evergreen Wool timberline textures and Inter UI labels.",
  }),
  "navy-knit": makeProfile("navy-knit", "lora", {
    displayScale: 0.98,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.012em",
    useSerifProse: true,
    rationale:
      "Quiet midnight reading-room Lora serif display balanced with high-clarity Inter navigation on Midnight Sweater wool.",
  }),
  "nordic-knit": makeProfile("nordic-knit", "space-grotesk", {
    displayScale: 0.95,
    heroWeight: 600,
    headingWeight: 600,
    headingTracking: "-0.018em",
    rationale:
      "Understated Scandinavian Space Grotesk geometry harmonized with Frost Wool lopapeysa patterns and Inter copy.",
  }),
  "cream-knit": makeProfile("cream-knit", "lora", {
    displayScale: 0.98,
    heroWeight: 700,
    headingWeight: 600,
    headingTracking: "-0.012em",
    useSerifProse: true,
    rationale:
      "Tactile Lora editorial serif in deep espresso ink over Ivory Cashmere cable-knit panels with Inter UI controls.",
  }),
};

export interface SemanticTypeTokenSpec {
  id:
    | "hero"
    | "page-title"
    | "series-title"
    | "section"
    | "subheading"
    | "card-title"
    | "body"
    | "control"
    | "chapter"
    | "meta"
    | "novel"
    | "stat";
  cssVar: string;
  clampCss: string;
  minRem: number;
  maxRem: number;
  lineHeight: number;
  roleDescription: string;
}

export const SEMANTIC_TYPE_SCALE: SemanticTypeTokenSpec[] = [
  {
    id: "hero",
    cssVar: "--type-hero",
    clampCss: "clamp(1.625rem, 1.18rem + 1.9vw, 2.875rem)",
    minRem: 1.625, // 26px
    maxRem: 2.875, // 46px (ratio 1.77x <= 2.5x)
    lineHeight: 1.08,
    roleDescription: "Hero primary display headline (26–32px mobile / 40–46px desktop, kayn/atsu editorial balance)",
  },
  {
    id: "page-title",
    cssVar: "--type-page-title",
    clampCss: "clamp(1.375rem, 1.22rem + 0.68vw, 1.75rem)",
    minRem: 1.375, // 22px
    maxRem: 1.75, // 28px (ratio 1.27x)
    lineHeight: 1.16,
    roleDescription: "Main route H1 title (22–24px mobile / 26–28px desktop)",
  },
  {
    id: "series-title",
    cssVar: "--type-series-title",
    clampCss: "clamp(1.375rem, 1.18rem + 0.85vw, 1.875rem)",
    minRem: 1.375, // 22px
    maxRem: 1.875, // 30px (ratio 1.36x — exact atsu.moe 30px desktop / 22-24px mobile benchmark)
    lineHeight: 1.18,
    roleDescription: "Series detail H1 title (22–24px mobile / 28–30px desktop, matching atsu.moe & comix/kayn)",
  },
  {
    id: "section",
    cssVar: "--type-section",
    clampCss: "clamp(1.125rem, 1.02rem + 0.45vw, 1.375rem)",
    minRem: 1.125, // 18px
    maxRem: 1.375, // 22px (ratio 1.22x — matches comix 20px, kayn 22px, atsu.moe 24px)
    lineHeight: 1.25,
    roleDescription: "Major section H2 heading (18–20px mobile / 20–22px desktop)",
  },
  {
    id: "subheading",
    cssVar: "--type-subheading",
    clampCss: "clamp(0.9375rem, 0.87rem + 0.28vw, 1.125rem)",
    minRem: 0.9375, // 15px
    maxRem: 1.125, // 18px (ratio 1.20x)
    lineHeight: 1.3,
    roleDescription: "Panel & subsection H3 heading (15–16px mobile / 17–18px desktop)",
  },
  {
    id: "card-title",
    cssVar: "--type-card-title",
    clampCss: "clamp(0.8125rem, 0.79rem + 0.1vw, 0.875rem)",
    minRem: 0.8125, // 13px
    maxRem: 0.875, // 14px (exact atsu.moe /explore 14px, comix 14px, kayn 14px)
    lineHeight: 1.32,
    roleDescription: "Series & collection card title (13px mobile / 14px desktop)",
  },
  {
    id: "body",
    cssVar: "--type-body",
    clampCss: "clamp(0.84375rem, 0.82rem + 0.1vw, 0.90625rem)",
    minRem: 0.84375, // 13.5px
    maxRem: 0.90625, // 14.5px (matches comix 14px & high-density reader UI copy)
    lineHeight: 1.58,
    roleDescription: "Standard reading & description body copy (13.5–14.5px)",
  },
  {
    id: "control",
    cssVar: "--type-control",
    clampCss: "clamp(0.8125rem, 0.79rem + 0.1vw, 0.875rem)",
    minRem: 0.8125, // 13px
    maxRem: 0.875, // 14px (matches atsu.moe 14px, comix 13-14px, kayn 14px)
    lineHeight: 1.4,
    roleDescription: "Navigation links, buttons, tabs, inputs & reader controls (13–14px)",
  },
  {
    id: "chapter",
    cssVar: "--type-chapter",
    clampCss: "clamp(0.78125rem, 0.76rem + 0.09vw, 0.84375rem)",
    minRem: 0.78125, // 12.5px
    maxRem: 0.84375, // 13.5px (matches comix 12-13px & kayn 12-14px chapter rows)
    lineHeight: 1.4,
    roleDescription: "Chapter rows, feed links & release numbers (12.5–13.5px tabular-nums)",
  },
  {
    id: "meta",
    cssVar: "--type-meta",
    clampCss: "clamp(0.71875rem, 0.7rem + 0.05vw, 0.75rem)",
    minRem: 0.71875, // 11.5px
    maxRem: 0.75, // 12px (matches atsu.moe 11-12px, comix 11-12px, kayn 12px tags & timestamps)
    lineHeight: 1.38,
    roleDescription: "Metadata, timestamps, genre chips & status badges (11.5–12px)",
  },
  {
    id: "novel",
    cssVar: "--type-novel",
    clampCss: "clamp(1rem, 0.93rem + 0.3vw, 1.1875rem)",
    minRem: 1.0, // 16px
    maxRem: 1.1875, // 19px default (user slider 14–34px)
    lineHeight: 1.78,
    roleDescription: "Serialized novel prose default (16–19px, user adjustable 14–34px)",
  },
  {
    id: "stat",
    cssVar: "--type-stat",
    clampCss: "clamp(1.125rem, 0.95rem + 0.75vw, 1.625rem)",
    minRem: 1.125, // 18px
    maxRem: 1.625, // 26px (ratio 1.44x)
    lineHeight: 1.15,
    roleDescription: "Important statistics, Qi totals, rank counters & VIP prices (18–26px tabular-nums)",
  },
];

export function getThemeTypographyProfile(
  rawThemeKey: string | null | undefined
): ThemeTypographyProfile {
  const resolved = migrateThemeKey(rawThemeKey, "obsidian");
  return THEME_TYPOGRAPHY_PROFILES[resolved] || THEME_TYPOGRAPHY_PROFILES.obsidian;
}

export function getAllThemeTypographyProfiles(): ThemeTypographyProfile[] {
  return ALL_RESOLVED_THEME_KEYS.map((k) => THEME_TYPOGRAPHY_PROFILES[k]);
}

/**
 * Applies the active theme's typography CSS custom properties to <html> and
 * optionally prewarms only the active theme's primary display WOFF2 face via
 * CSS Font Loading API (zero downloads for the other 8 display families).
 */
export function applyThemeTypographyToRoot(
  root: HTMLElement,
  rawThemeKey: string | null | undefined,
  options?: { warmActiveDisplayFont?: boolean }
): ThemeTypographyProfile {
  const profile = getThemeTypographyProfile(rawThemeKey);
  root.style.setProperty("--font-theme-display", profile.displayStack);
  root.style.setProperty("--font-theme-body", profile.bodyStack);
  root.style.setProperty("--font-theme-prose", profile.proseStack);
  root.style.setProperty("--font-theme-mono", profile.monoStack);
  root.style.setProperty("--font-type-display", profile.displayStack);
  root.style.setProperty("--font-type-ui", profile.bodyStack);
  root.style.setProperty("--font-type-numeric", CORE_NUMERIC_STACK);
  root.style.setProperty("--font-type-reading", profile.proseStack);
  root.style.setProperty("--theme-display-scale", String(profile.displayScale));
  root.style.setProperty("--theme-hero-weight", String(profile.heroWeight));
  root.style.setProperty("--theme-heading-weight", String(profile.headingWeight));
  root.style.setProperty("--theme-subheading-weight", String(profile.subheadingWeight));
  root.style.setProperty("--theme-heading-tracking", profile.headingTracking);
  root.style.setProperty("--theme-body-tracking", profile.bodyTracking);
  root.setAttribute("data-display-font", profile.displayKey);

  if (
    options?.warmActiveDisplayFont &&
    typeof document !== "undefined" &&
    "fonts" in document
  ) {
    try {
      void document.fonts
        .load(`${profile.headingWeight} 1em "${profile.displayLabel}"`)
        .catch(() => {
          // Graceful fallback when self-hosted WOFF2 is offline or blocked
        });
    } catch {
      // Font Loading API blocked or unavailable — CSS @font-face handles swap automatically
    }
  }

  return profile;
}
