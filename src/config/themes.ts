/**
 * Canonical MommyScans Theme Collection (WCAG 2.2 AA Adapted)
 *
 * Single source of truth for:
 *  - 10 curated editorial & classic-editor-inspired themes (Obsidian default,
 *    Midnight OLED, Paper Light, Manga Sepia, Nord Frost, Catppuccin Mocha,
 *    Catppuccin Latte, Dracula, Tokyo Night, Gruvbox)
 *  - 8 preserved legacy/signature themes so existing user preferences migrate
 *    cleanly without loss
 *  - Explicit independent semantic status colors (success, info, warning, danger)
 *    that never get clobbered by a theme's primary brand accent
 *  - Legacy key migration helper (`pure-oled` -> `midnight-oled`,
 *    `clean-paper` -> `paper-light`)
 */

export type CuratedThemeKey =
  | "obsidian"
  | "midnight-oled"
  | "paper-light"
  | "manga-sepia"
  | "nord-frost"
  | "catppuccin-mocha"
  | "catppuccin-latte"
  | "dracula"
  | "tokyo-night"
  | "gruvbox";

export type KnitThemeKey =
  | "red-knit"
  | "pine-knit"
  | "navy-knit"
  | "nordic-knit"
  | "cream-knit";

export type KnitTextureStrength = "full" | "subtle" | "minimal";

export type LegacyThemeKey =
  | "atsu-default"
  | "christmas-noir"
  | "christmas-ivory"
  | "obsidian-violet"
  | "midnight-cyan"
  | "crimson-noir"
  | "murim-jade"
  | "solar-amber"
  | "monochrome-studio";

export type SiteColorThemeKey =
  | CuratedThemeKey
  | KnitThemeKey
  | LegacyThemeKey
  | "pure-oled"
  | "clean-paper";

export type ResolvedThemeKey = CuratedThemeKey | KnitThemeKey | LegacyThemeKey;

export type ReaderBackgroundMode = "theme" | "black" | "graphite" | "sepia" | "white";

/**
 * Six distinct visual craft families that drive theme-adaptive typography,
 * custom vector SVG cursors, and navigation/UI SVG icon sets:
 *  - sovereign: Condensed editorial display + sharp architectural arrowheads
 *  - winter:    Candlelit library serif + champagne-gold North-Star quill & festive icons
 *  - knit:      Handcrafted Fair Isle & Nordic wool textiles + yarn-stitch icons & needle cursor
 *  - literary:  Print folio & tankobon serif + calligraphy fountain nib & bookplate icons
 *  - murim:     Carved scroll serif + jade/gold blade pointer & eastern sect icons
 *  - cyber:     Monospace display + geometric Roboto UI + tactical prism reticle & node icons
 */
export type ThemeStyleFamily =
  | "sovereign"
  | "winter"
  | "knit"
  | "literary"
  | "murim"
  | "cyber";

export interface SiteColorTheme {
  key: ResolvedThemeKey;
  label: string;
  description: string;
  group: "curated" | "knit" | "classic";
  mode: "dark" | "light";
  bg: string;
  surface: string;
  surfaceElevated: string;
  surface3: string;
  sidebar: string;
  border: string;
  borderSubtle: string;
  divider: string;
  fg: string;
  fgSecondary: string;
  fgMuted: string;
  accentHex: string;
  accentText: string;
  onAccent: string;
  secondaryHex: string;
  highlightHex: string;
  status: {
    success: string;
    info: string;
    warning: string;
    danger: string;
  };
  knitPreview?: {
    subtitle: string;
    baseWool: string;
    panelWool: string;
    patchHex: string;
    seamHex: string;
    dotHex: string;
    stitchHex: string;
  };
  sourceNote?: string;
}

export const READER_BACKGROUND_PRESETS: Record<
  ReaderBackgroundMode,
  { key: ReaderBackgroundMode; label: string; bg: string; fg: string }
> = {
  theme: { key: "theme", label: "Match Theme", bg: "var(--background)", fg: "var(--foreground)" },
  black: { key: "black", label: "OLED Black", bg: "#000000", fg: "#ECEEF2" },
  graphite: { key: "graphite", label: "Graphite", bg: "#14161B", fg: "#ECEEF2" },
  sepia: { key: "sepia", label: "Warm Paper", bg: "#F3EAD8", fg: "#2B2118" },
  white: { key: "white", label: "Clean White", bg: "#FAF9F7", fg: "#18191D" },
};

export const SITE_COLOR_THEMES: Record<ResolvedThemeKey, SiteColorTheme> = {
  obsidian: {
    key: "obsidian",
    label: "Obsidian",
    description: "Graphite dark surfaces with warm ivory ink and restrained vermilion accent",
    group: "curated",
    mode: "dark",
    bg: "#0D0F13",
    surface: "#15181F",
    surfaceElevated: "#1D212B",
    surface3: "#272C38",
    sidebar: "#111319",
    border: "#2D3340",
    borderSubtle: "rgba(244,243,239,0.08)",
    divider: "#232833",
    fg: "#F4F3EF",
    fgSecondary: "#CCD0DA",
    fgMuted: "#9BA2B2",
    accentHex: "#C93A28",
    accentText: "#F2705C",
    onAccent: "#FFFFFF",
    secondaryHex: "#4F8EF7",
    highlightHex: "#EAB308",
    status: {
      success: "#34D399",
      info: "#60A5FA",
      warning: "#FBBF24",
      danger: "#F87171",
    },
    sourceNote: "Original MommyScans default editorial palette",
  },
  "midnight-oled": {
    key: "midnight-oled",
    label: "Midnight OLED",
    description: "True #000000 canvas with minimal chrome for late-night reading",
    group: "curated",
    mode: "dark",
    bg: "#000000",
    surface: "#0A0B0E",
    surfaceElevated: "#13151B",
    surface3: "#1D2029",
    sidebar: "#050608",
    border: "#242833",
    borderSubtle: "rgba(255,255,255,0.08)",
    divider: "#191C24",
    fg: "#ECEEF2",
    fgSecondary: "#C2C7D1",
    fgMuted: "#9198A8",
    accentHex: "#C93A28",
    accentText: "#F2705C",
    onAccent: "#FFFFFF",
    secondaryHex: "#38BDF8",
    highlightHex: "#F59E0B",
    status: {
      success: "#34D399",
      info: "#38BDF8",
      warning: "#FBBF24",
      danger: "#F87171",
    },
  },
  "paper-light": {
    key: "paper-light",
    label: "Paper Light",
    description: "Warm-white print paper, charcoal ink, and muted vermilion",
    group: "curated",
    mode: "light",
    bg: "#F7F5F0",
    surface: "#FFFFFF",
    surfaceElevated: "#EFECE5",
    surface3: "#E6E1D6",
    sidebar: "#F1EEE8",
    border: "#D8D1C5",
    borderSubtle: "rgba(24,25,29,0.08)",
    divider: "#E5E0D6",
    fg: "#18191D",
    fgSecondary: "#383B44",
    fgMuted: "#595E6B",
    accentHex: "#B83322",
    accentText: "#A82C1D",
    onAccent: "#FFFFFF",
    secondaryHex: "#1B6B5F",
    highlightHex: "#9A5B06",
    status: {
      success: "#166534",
      info: "#1D4ED8",
      warning: "#92400E",
      danger: "#B91C1C",
    },
  },
  "manga-sepia": {
    key: "manga-sepia",
    label: "Manga Sepia",
    description: "Warm tankobon parchment with deep espresso ink (artwork stays untinted)",
    group: "curated",
    mode: "light",
    bg: "#F3EAD8",
    surface: "#FAF4E8",
    surfaceElevated: "#E9DEC7",
    surface3: "#DED0B4",
    sidebar: "#EDE3CE",
    border: "#CFBE9E",
    borderSubtle: "rgba(43,33,24,0.10)",
    divider: "#DFD2B8",
    fg: "#2B2118",
    fgSecondary: "#4A3A2B",
    fgMuted: "#655340",
    accentHex: "#9E3524",
    accentText: "#8F2F20",
    onAccent: "#FFFFFF",
    secondaryHex: "#265E4F",
    highlightHex: "#87530E",
    status: {
      success: "#1E5E3A",
      info: "#244C7A",
      warning: "#854D0E",
      danger: "#991B1B",
    },
  },
  "nord-frost": {
    key: "nord-frost",
    label: "Nord Frost",
    description: "Muted Polar Night slate with cool Frost icy-blue accents",
    group: "curated",
    mode: "dark",
    bg: "#2E3440",
    surface: "#353C4A",
    surfaceElevated: "#3E4656",
    surface3: "#464F61",
    sidebar: "#292E39",
    border: "#4C566A",
    borderSubtle: "rgba(236,239,244,0.09)",
    divider: "#434C5E",
    fg: "#ECEFF4",
    fgSecondary: "#D8DEE9",
    fgMuted: "#B7C1D3",
    accentHex: "#88C0D0",
    accentText: "#8FCDDD",
    onAccent: "#1D222B",
    secondaryHex: "#81A1C1",
    highlightHex: "#EBCB8B",
    status: {
      success: "#A3BE8C",
      info: "#88C0D0",
      warning: "#EBCB8B",
      danger: "#F29BA3",
    },
    sourceNote: "Inspired by Nord (nordtheme.com), adjusted for WCAG 2.2 AA web contrast",
  },
  "catppuccin-mocha": {
    key: "catppuccin-mocha",
    label: "Catppuccin Mocha",
    description: "Soft charcoal base with calm Mauve and Sapphire pastel accents",
    group: "curated",
    mode: "dark",
    bg: "#1E1E2E",
    surface: "#242437",
    surfaceElevated: "#313244",
    surface3: "#3B3D52",
    sidebar: "#181825",
    border: "#45475A",
    borderSubtle: "rgba(205,214,244,0.09)",
    divider: "#34364A",
    fg: "#CDD6F4",
    fgSecondary: "#BAC2DE",
    fgMuted: "#A6ADC8",
    accentHex: "#CBA6F7",
    accentText: "#D4B6FA",
    onAccent: "#11111B",
    secondaryHex: "#89B4FA",
    highlightHex: "#F9E2AF",
    status: {
      success: "#A6E3A1",
      info: "#89B4FA",
      warning: "#F9E2AF",
      danger: "#F38BA8",
    },
    sourceNote: "Inspired by Catppuccin Mocha (MIT License, catppuccin.com/palette)",
  },
  "catppuccin-latte": {
    key: "catppuccin-latte",
    label: "Catppuccin Latte",
    description: "Crisp cool light paper with accessible Mauve and Blue accents",
    group: "curated",
    mode: "light",
    bg: "#EFF1F5",
    surface: "#FFFFFF",
    surfaceElevated: "#E6E9EF",
    surface3: "#DCE0E8",
    sidebar: "#E6E9EF",
    border: "#C4C9D4",
    borderSubtle: "rgba(76,79,105,0.10)",
    divider: "#DCE0E8",
    fg: "#383B52",
    fgSecondary: "#4C4F69",
    fgMuted: "#5B5F77",
    accentHex: "#7A2CE0",
    accentText: "#6E23CF",
    onAccent: "#FFFFFF",
    secondaryHex: "#1B5BD8",
    highlightHex: "#A4620B",
    status: {
      success: "#286E1A",
      info: "#1B5BD8",
      warning: "#945708",
      danger: "#B91C42",
    },
    sourceNote: "Inspired by Catppuccin Latte (MIT License, darkened for ≥4.5:1 web contrast)",
  },
  dracula: {
    key: "dracula",
    label: "Dracula",
    description: "Restrained blue-gray night palette with balanced violet & rose accents",
    group: "curated",
    mode: "dark",
    bg: "#21222C",
    surface: "#282A36",
    surfaceElevated: "#323544",
    surface3: "#3C4052",
    sidebar: "#1C1D26",
    border: "#44475A",
    borderSubtle: "rgba(248,248,242,0.09)",
    divider: "#343746",
    fg: "#F8F8F2",
    fgSecondary: "#D7DAE8",
    fgMuted: "#AEB4CF",
    accentHex: "#BD93F9",
    accentText: "#CBA9FA",
    onAccent: "#1B1C24",
    secondaryHex: "#FF8AC8",
    highlightHex: "#F1FA8C",
    status: {
      success: "#6CEB91",
      info: "#8BE9FD",
      warning: "#F1FA8C",
      danger: "#FF7B7B",
    },
    sourceNote: "Inspired by Dracula (MIT License, draculatheme.com), toned for long reading",
  },
  "tokyo-night": {
    key: "tokyo-night",
    label: "Tokyo Night",
    description: "Deep navy evening surfaces with calm periwinkle and lavender accents",
    group: "curated",
    mode: "dark",
    bg: "#1A1B26",
    surface: "#202230",
    surfaceElevated: "#292C3E",
    surface3: "#33374D",
    sidebar: "#16161E",
    border: "#3B4261",
    borderSubtle: "rgba(192,202,245,0.09)",
    divider: "#282B3C",
    fg: "#C8D3F5",
    fgSecondary: "#B4C0E6",
    fgMuted: "#98A4CC",
    accentHex: "#7AA2F7",
    accentText: "#8FB3FA",
    onAccent: "#15161E",
    secondaryHex: "#BB9AF7",
    highlightHex: "#E0AF68",
    status: {
      success: "#9ECE6A",
      info: "#7DCFFF",
      warning: "#E0AF68",
      danger: "#F7768E",
    },
    sourceNote: "Inspired by Tokyo Night Storm/Night palette, tuned for readability",
  },
  gruvbox: {
    key: "gruvbox",
    label: "Gruvbox",
    description: "Earthy retro dark surfaces with warm amber gold and muted sage",
    group: "curated",
    mode: "dark",
    bg: "#1D2021",
    surface: "#282828",
    surfaceElevated: "#32302F",
    surface3: "#3C3836",
    sidebar: "#181A1B",
    border: "#504945",
    borderSubtle: "rgba(235,219,178,0.09)",
    divider: "#3C3836",
    fg: "#EBDBB2",
    fgSecondary: "#D5C4A1",
    fgMuted: "#B8A98E",
    accentHex: "#D79921",
    accentText: "#FABD2F",
    onAccent: "#1D2021",
    secondaryHex: "#8EC07C",
    highlightHex: "#FE8019",
    status: {
      success: "#B8BB26",
      info: "#83A598",
      warning: "#FABD2F",
      danger: "#FC7464",
    },
    sourceNote: "Inspired by Gruvbox Dark palette, verified for WCAG 2.2 AA contrast",
  },

  // ── Winter Knit Collection (5 Original Handcrafted Wool Textiles) ─────────
  "red-knit": {
    key: "red-knit",
    label: "Red Knit",
    description: "Cranberry wool sweater with Fair Isle snow stars, woodland stags & cream seams",
    group: "knit",
    mode: "dark",
    bg: "#5D1521",
    surface: "#48101A",
    surfaceElevated: "#5B1622",
    surface3: "#6E1D2B",
    sidebar: "#3F0D16",
    border: "#822A39",
    borderSubtle: "rgba(243,229,208,0.16)",
    divider: "#681C29",
    fg: "#FAF2E6",
    fgSecondary: "#EAD8C7",
    fgMuted: "#CFAEB0",
    accentHex: "#A3394A",
    accentText: "#F5C2C9",
    onAccent: "#FFF9F2",
    secondaryHex: "#2F6F52",
    highlightHex: "#F3E5D0",
    status: {
      success: "#6EE7B7",
      info: "#93C5FD",
      warning: "#FDE68A",
      danger: "#FDA4AF",
    },
    knitPreview: {
      subtitle: "Cranberry Wool",
      baseWool: "#5D1521",
      panelWool: "#48101A",
      patchHex: "#A3394A",
      seamHex: "#F3E5D0",
      dotHex: "#55B88B",
      stitchHex: "#B84759",
    },
    sourceNote: "Original MommyScans Fair Isle cranberry wool jacquard textile",
  },
  "pine-knit": {
    key: "pine-knit",
    label: "Pine Knit",
    description: "Deep forest evergreen wool with Nordic spruce boughs, woven argyle & cream yarn",
    group: "knit",
    mode: "dark",
    bg: "#143528",
    surface: "#0F291E",
    surfaceElevated: "#173D2E",
    surface3: "#20503D",
    sidebar: "#0B2017",
    border: "#2B5E49",
    borderSubtle: "rgba(239,229,210,0.15)",
    divider: "#1D4635",
    fg: "#F4EFE4",
    fgSecondary: "#D7E2DA",
    fgMuted: "#A5BFB0",
    accentHex: "#2B6E53",
    accentText: "#8CE0BD",
    onAccent: "#F9F6EE",
    secondaryHex: "#A83344",
    highlightHex: "#EFE5D2",
    status: {
      success: "#6EE7B7",
      info: "#7DD3FC",
      warning: "#FDE68A",
      danger: "#FDA4AF",
    },
    knitPreview: {
      subtitle: "Evergreen Wool",
      baseWool: "#143528",
      panelWool: "#0F291E",
      patchHex: "#2B6E53",
      seamHex: "#EFE5D2",
      dotHex: "#6EE7B7",
      stitchHex: "#3A7E62",
    },
    sourceNote: "Original MommyScans Nordic evergreen & argyle wool jacquard textile",
  },
  "navy-knit": {
    key: "navy-knit",
    label: "Navy Knit",
    description: "Midnight indigo wool with silver-white moons, alpine peaks & muted coral stitches",
    group: "knit",
    mode: "dark",
    bg: "#14243E",
    surface: "#0F1C31",
    surfaceElevated: "#182B49",
    surface3: "#223B63",
    sidebar: "#0B1526",
    border: "#2E4C78",
    borderSubtle: "rgba(232,239,250,0.15)",
    divider: "#1E3354",
    fg: "#F0F5FC",
    fgSecondary: "#D2DDF0",
    fgMuted: "#A2B5D2",
    accentHex: "#2F558A",
    accentText: "#A9C7F5",
    onAccent: "#F8FAFF",
    secondaryHex: "#D6685E",
    highlightHex: "#E8EFFA",
    status: {
      success: "#6EE7B7",
      info: "#93C5FD",
      warning: "#FCD34D",
      danger: "#FCA5A5",
    },
    knitPreview: {
      subtitle: "Midnight Sweater",
      baseWool: "#14243E",
      panelWool: "#0F1C31",
      patchHex: "#2F558A",
      seamHex: "#E8EFFA",
      dotHex: "#F28B82",
      stitchHex: "#466FA6",
    },
    sourceNote: "Original MommyScans midnight alpine & celestial wool jacquard textile",
  },
  "nordic-knit": {
    key: "nordic-knit",
    label: "Nordic Knit",
    description: "Storm slate & frost wool with symmetrical Icelandic lopapeysa yoke & ice mandalas",
    group: "knit",
    mode: "dark",
    bg: "#273442",
    surface: "#1E2935",
    surfaceElevated: "#293847",
    surface3: "#354759",
    sidebar: "#19222C",
    border: "#445A70",
    borderSubtle: "rgba(229,236,243,0.15)",
    divider: "#303F4F",
    fg: "#F0F4F8",
    fgSecondary: "#D5DFE9",
    fgMuted: "#A8B7C7",
    accentHex: "#4A6680",
    accentText: "#B2D8EE",
    onAccent: "#F8FBFF",
    secondaryHex: "#86B6D0",
    highlightHex: "#E6EDF4",
    status: {
      success: "#86EFAC",
      info: "#93C5FD",
      warning: "#FDE68A",
      danger: "#FCA5A5",
    },
    knitPreview: {
      subtitle: "Frost Wool",
      baseWool: "#273442",
      panelWool: "#1E2935",
      patchHex: "#4A6680",
      seamHex: "#E5ECF3",
      dotHex: "#86B6D0",
      stitchHex: "#5B7690",
    },
    sourceNote: "Original MommyScans Scandinavian lopapeysa frost wool textile",
  },
  "cream-knit": {
    key: "cream-knit",
    label: "Cream Knit",
    description: "Warm ivory cashmere & oatmeal Aran cable-knit with espresso ink & burgundy patches",
    group: "knit",
    mode: "light",
    bg: "#E6DAC5",
    surface: "#F7F2E7",
    surfaceElevated: "#EDE3D1",
    surface3: "#DFD2BC",
    sidebar: "#DDD0B9",
    border: "#BFA98A",
    borderSubtle: "rgba(33,25,19,0.12)",
    divider: "#D4C3A8",
    fg: "#211913",
    fgSecondary: "#45372B",
    fgMuted: "#655344",
    accentHex: "#8B2635",
    accentText: "#7C1F2D",
    onAccent: "#FCF8F2",
    secondaryHex: "#6D563E",
    highlightHex: "#9A5B13",
    status: {
      success: "#166534",
      info: "#1E40AF",
      warning: "#92400E",
      danger: "#991B1B",
    },
    knitPreview: {
      subtitle: "Ivory Cashmere",
      baseWool: "#E6DAC5",
      panelWool: "#F7F2E7",
      patchHex: "#8B2635",
      seamHex: "#7E6A54",
      dotHex: "#8B2635",
      stitchHex: "#B59E7F",
    },
    sourceNote: "Original MommyScans Aran cable-knit ivory cashmere light textile",
  },

  // ── Preserved Classic / Legacy Themes ─────────────────────────────────────
  "atsu-default": {
    key: "atsu-default",
    label: "Mommy's Default",
    description: "Legacy charcoal zinc surfaces with soft indigo accent",
    group: "classic",
    mode: "dark",
    bg: "#0E0E11",
    surface: "#16161A",
    surfaceElevated: "#1F1F24",
    surface3: "#2A2A32",
    sidebar: "#121216",
    border: "#2E2E36",
    borderSubtle: "rgba(255,255,255,0.08)",
    divider: "#232329",
    fg: "#F4F4F5",
    fgSecondary: "#D4D4D8",
    fgMuted: "#A1A1AA",
    accentHex: "#818CF8",
    accentText: "#9CA5FA",
    onAccent: "#0E0E11",
    secondaryHex: "#38BDF8",
    highlightHex: "#F4F4F5",
    status: {
      success: "#34D399",
      info: "#38BDF8",
      warning: "#FBBF24",
      danger: "#F87171",
    },
  },
  "christmas-ivory": {
    key: "christmas-ivory",
    label: "Christmas Ivory",
    description: "Warm ivory library parchment, deep evergreen, cranberry & champagne gold",
    group: "classic",
    mode: "light",
    bg: "#F6EFE2",
    surface: "#FFFDF8",
    surfaceElevated: "#EDE3D0",
    surface3: "#E2D5BE",
    sidebar: "#EFE6D5",
    border: "rgba(16,60,47,0.16)",
    borderSubtle: "rgba(16,60,47,0.09)",
    divider: "#E3D9C6",
    fg: "#0B201A",
    fgSecondary: "#214036",
    fgMuted: "#4A6158",
    accentHex: "#A52639",
    accentText: "#8B1D2E",
    onAccent: "#F7F0E2",
    secondaryHex: "#103C2F",
    highlightHex: "#8A6421",
    status: {
      success: "#105E43",
      info: "#24568A",
      warning: "#8A5210",
      danger: "#A52639",
    },
  },
  "christmas-noir": {
    key: "christmas-noir",
    label: "Christmas Noir",
    description: "Midnight pine manga library, differentiated evergreen surfaces, warm ivory & vermilion-cranberry",
    group: "classic",
    mode: "dark",
    bg: "#0B1F19",
    surface: "#123128",
    surfaceElevated: "#184034",
    surface3: "#205243",
    sidebar: "#0E261F",
    border: "rgba(217,182,116,0.20)",
    borderSubtle: "rgba(217,182,116,0.11)",
    divider: "#1B4538",
    fg: "#F7F0E2",
    fgSecondary: "#DCE7E2",
    fgMuted: "#A8BEB5",
    accentHex: "#B82D42",
    accentText: "#F493A2",
    onAccent: "#F7F0E2",
    secondaryHex: "#247A5F",
    highlightHex: "#D9B674",
    status: {
      success: "#34D399",
      info: "#7DD3FC",
      warning: "#D9B674",
      danger: "#FB7185",
    },
  },
  "obsidian-violet": {
    key: "obsidian-violet",
    label: "Obsidian Violet",
    description: "Deep obsidian with royal violet accent (legacy preset)",
    group: "classic",
    mode: "dark",
    bg: "#07070B",
    surface: "#0E0E16",
    surfaceElevated: "#161622",
    surface3: "#202030",
    sidebar: "#0A0A10",
    border: "#28283A",
    borderSubtle: "rgba(255,255,255,0.08)",
    divider: "#1D1D2B",
    fg: "#F8FAFC",
    fgSecondary: "#D1D5E5",
    fgMuted: "#A1A1B8",
    accentHex: "#A855F7",
    accentText: "#C084FC",
    onAccent: "#0B0612",
    secondaryHex: "#818CF8",
    highlightHex: "#F472B6",
    status: {
      success: "#34D399",
      info: "#60A5FA",
      warning: "#FBBF24",
      danger: "#F87171",
    },
  },
  "midnight-cyan": {
    key: "midnight-cyan",
    label: "Midnight Cyan",
    description: "Deep navy with crisp cyan accent",
    group: "classic",
    mode: "dark",
    bg: "#040812",
    surface: "#0A1222",
    surfaceElevated: "#101C33",
    surface3: "#182846",
    sidebar: "#070D18",
    border: "#1F3354",
    borderSubtle: "rgba(125,211,252,0.12)",
    divider: "#15233B",
    fg: "#F0F9FF",
    fgSecondary: "#C8DCF0",
    fgMuted: "#93ADC7",
    accentHex: "#22D3EE",
    accentText: "#67E8F9",
    onAccent: "#04101A",
    secondaryHex: "#60A5FA",
    highlightHex: "#E0F2FE",
    status: {
      success: "#34D399",
      info: "#67E8F9",
      warning: "#FBBF24",
      danger: "#F87171",
    },
  },
  "crimson-noir": {
    key: "crimson-noir",
    label: "Crimson Noir",
    description: "Charcoal ink with action crimson accent",
    group: "classic",
    mode: "dark",
    bg: "#0B0608",
    surface: "#150C10",
    surfaceElevated: "#1F1218",
    surface3: "#2B1921",
    sidebar: "#0F080C",
    border: "#38222B",
    borderSubtle: "rgba(251,113,133,0.14)",
    divider: "#26161D",
    fg: "#FFF1F2",
    fgSecondary: "#E2CCD0",
    fgMuted: "#BA9DA3",
    accentHex: "#E11D48",
    accentText: "#FB7185",
    onAccent: "#FFFFFF",
    secondaryHex: "#FB923C",
    highlightHex: "#FBBF24",
    status: {
      success: "#34D399",
      info: "#60A5FA",
      warning: "#FBBF24",
      danger: "#FB7185",
    },
  },
  "murim-jade": {
    key: "murim-jade",
    label: "Murim Jade",
    description: "Night forest with calm jade emerald accent",
    group: "classic",
    mode: "dark",
    bg: "#050B09",
    surface: "#0B1612",
    surfaceElevated: "#11221C",
    surface3: "#183028",
    sidebar: "#07110E",
    border: "#203B31",
    borderSubtle: "rgba(52,211,153,0.14)",
    divider: "#162A23",
    fg: "#ECFDF5",
    fgSecondary: "#BFD7CE",
    fgMuted: "#91B2A5",
    accentHex: "#10B981",
    accentText: "#34D399",
    onAccent: "#04140E",
    secondaryHex: "#2DD4BF",
    highlightHex: "#F59E0B",
    status: {
      success: "#34D399",
      info: "#38BDF8",
      warning: "#FBBF24",
      danger: "#F87171",
    },
  },
  "solar-amber": {
    key: "solar-amber",
    label: "Solar Amber",
    description: "Warm espresso dark with solar amber accent",
    group: "classic",
    mode: "dark",
    bg: "#0B0905",
    surface: "#15110A",
    surfaceElevated: "#20190F",
    surface3: "#2C2315",
    sidebar: "#100D07",
    border: "#382D1D",
    borderSubtle: "rgba(251,191,36,0.14)",
    divider: "#271F14",
    fg: "#FFFBEB",
    fgSecondary: "#DDD0B6",
    fgMuted: "#B7A88C",
    accentHex: "#F59E0B",
    accentText: "#FBBF24",
    onAccent: "#161006",
    secondaryHex: "#FB923C",
    highlightHex: "#FDE68A",
    status: {
      success: "#4ADE80",
      info: "#60A5FA",
      warning: "#FBBF24",
      danger: "#F87171",
    },
  },
  "monochrome-studio": {
    key: "monochrome-studio",
    label: "Monochrome Studio",
    description: "Architectural neutral black with crisp silver accent",
    group: "classic",
    mode: "dark",
    bg: "#09090B",
    surface: "#121216",
    surfaceElevated: "#1C1C22",
    surface3: "#27272F",
    sidebar: "#0C0C0F",
    border: "#2E2E38",
    borderSubtle: "rgba(255,255,255,0.10)",
    divider: "#22222A",
    fg: "#FAFAFA",
    fgSecondary: "#D4D4D8",
    fgMuted: "#A1A1AA",
    accentHex: "#E4E4E7",
    accentText: "#F4F4F5",
    onAccent: "#09090B",
    secondaryHex: "#94A3B8",
    highlightHex: "#38BDF8",
    status: {
      success: "#34D399",
      info: "#38BDF8",
      warning: "#FBBF24",
      danger: "#F87171",
    },
  },
};

export const CURATED_THEME_KEYS: CuratedThemeKey[] = [
  "obsidian",
  "midnight-oled",
  "paper-light",
  "manga-sepia",
  "nord-frost",
  "catppuccin-mocha",
  "catppuccin-latte",
  "dracula",
  "tokyo-night",
  "gruvbox",
];

export const KNIT_THEME_KEYS: KnitThemeKey[] = [
  "red-knit",
  "pine-knit",
  "navy-knit",
  "nordic-knit",
  "cream-knit",
];

export const LEGACY_THEME_KEYS: LegacyThemeKey[] = [
  "atsu-default",
  "christmas-noir",
  "christmas-ivory",
  "obsidian-violet",
  "midnight-cyan",
  "crimson-noir",
  "murim-jade",
  "solar-amber",
  "monochrome-studio",
];

export const ALL_RESOLVED_THEME_KEYS: ResolvedThemeKey[] = [
  ...CURATED_THEME_KEYS,
  ...KNIT_THEME_KEYS,
  ...LEGACY_THEME_KEYS,
];

export function isKnitThemeKey(raw: string | null | undefined): raw is KnitThemeKey {
  if (!raw || typeof raw !== "string") return false;
  return (KNIT_THEME_KEYS as string[]).includes(raw.trim().toLowerCase());
}

const LEGACY_ALIAS_MAP: Record<string, ResolvedThemeKey> = {
  "pure-oled": "midnight-oled",
  "clean-paper": "paper-light",
  "mommy-default": "atsu-default",
};

/**
 * Safely migrates any persisted or query-param theme key (including removed
 * aliases like `pure-oled` and `clean-paper`) to a valid ResolvedThemeKey.
 */
export function migrateThemeKey(
  raw: string | null | undefined,
  fallback: ResolvedThemeKey = "obsidian"
): ResolvedThemeKey {
  if (!raw || typeof raw !== "string") return fallback;
  const normalized = raw.trim().toLowerCase();
  if (normalized in LEGACY_ALIAS_MAP) {
    return LEGACY_ALIAS_MAP[normalized];
  }
  if (normalized in SITE_COLOR_THEMES) {
    return normalized as ResolvedThemeKey;
  }
  return fallback;
}

export function getThemeDefinition(raw: string | null | undefined): SiteColorTheme {
  return SITE_COLOR_THEMES[migrateThemeKey(raw)];
}

export function getAllCuratedThemes(): SiteColorTheme[] {
  return CURATED_THEME_KEYS.map((k) => SITE_COLOR_THEMES[k]);
}

export function getAllKnitThemes(): SiteColorTheme[] {
  return KNIT_THEME_KEYS.map((k) => SITE_COLOR_THEMES[k]);
}

export function getAllLegacyThemes(): SiteColorTheme[] {
  return LEGACY_THEME_KEYS.map((k) => SITE_COLOR_THEMES[k]);
}

const THEME_STYLE_FAMILY_MAP: Record<ResolvedThemeKey, ThemeStyleFamily> = {
  obsidian: "sovereign",
  "midnight-oled": "sovereign",
  "crimson-noir": "sovereign",
  "obsidian-violet": "sovereign",
  "atsu-default": "sovereign",
  "monochrome-studio": "sovereign",
  "christmas-noir": "winter",
  "christmas-ivory": "winter",
  "red-knit": "knit",
  "pine-knit": "knit",
  "navy-knit": "knit",
  "nordic-knit": "knit",
  "cream-knit": "knit",
  "paper-light": "literary",
  "manga-sepia": "literary",
  "catppuccin-latte": "literary",
  "murim-jade": "murim",
  gruvbox: "murim",
  "solar-amber": "murim",
  "tokyo-night": "cyber",
  dracula: "cyber",
  "nord-frost": "cyber",
  "midnight-cyan": "cyber",
  "catppuccin-mocha": "cyber",
};

export function getThemeStyleFamily(raw: string | null | undefined): ThemeStyleFamily {
  const resolved = migrateThemeKey(raw, "obsidian");
  return THEME_STYLE_FAMILY_MAP[resolved] || "sovereign";
}

export const THEME_STYLE_FAMILY_LABELS: Record<ThemeStyleFamily, string> = {
  sovereign: "Sovereign",
  winter: "Festive",
  knit: "Winter Knit",
  literary: "Folio",
  murim: "Murim",
  cyber: "Cyber",
};
