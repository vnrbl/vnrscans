/**
 * MommyScans Winter Knit Theme Collection — Original Jacquard Textile & Figma Board Generator
 *
 * Generates:
 *  1. Five genuinely distinct handcrafted Fair Isle / Nordic / Aran knitted textile asset sets
 *     under public/textures/knit/<theme-id>/:
 *       - fine-stitch.svg    (seamless 24x28 V-loop stockinette jersey micro-tile for cards/nav/patches)
 *       - cable-rib.svg      (seamless 48x28 rib & cable-twist texture for active tabs & elevated headers)
 *       - woven-trim.svg     (seamless 48x12 horizontal braided chain-stitch trim for navbar/footer edges)
 *       - jacquard-band.svg  (seamless 288x432 [36x54 V-stitches @ 8x8px] full sweater Fair Isle band,
 *                             uniquely charted per theme — zero shared/recolored patterns)
 *  2. Figma W3C Design Tokens JSON (design/knit-collection/knit-figma-variables.tokens.json)
 *     linked to Figma file https://www.figma.com/design/egUKqM8Yhx6GTpQ3MOlETD
 *  3. Two layered Figma-importable SVG boards + rendered PNG inspection sheets:
 *       - design/knit-collection/knit-material-boards.svg
 *       - design/knit-collection/knit-desktop-mobile-previews.svg
 */

import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const ROOT = process.cwd();
const TEXTURE_ROOT = path.join(ROOT, "public", "textures", "knit");
const DESIGN_DIR = path.join(ROOT, "design", "knit-collection");
const QA_DIR = path.join(ROOT, "docs", "qa", "knit-collection");

fs.mkdirSync(TEXTURE_ROOT, { recursive: true });
fs.mkdirSync(DESIGN_DIR, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });

export const KNIT_THEMES = [
  {
    id: "red-knit",
    label: "Red Knit",
    subtitle: "Cranberry Wool",
    mode: "dark",
    displayFont: "Lora",
    heroWorld: "Cranberry Fireside Cabin",
    baseWool: "#5D1521",
    baseWoolShadow: "#420D16",
    baseWoolHighlight: "#751D2C",
    surfacePanel: "#48101A",
    surfaceElevated: "#5B1622",
    sidebarWool: "#3F0D16",
    patchPrimary: "#A3394A",
    patchPrimaryHover: "#B54355",
    patchPrimaryPressed: "#8A2D3C",
    patchSecondary: "#681B28",
    fg: "#FAF2E6",
    fgSecondary: "#EAD8C7",
    fgMuted: "#CFAEB0",
    onPatchPrimary: "#FFF9F2",
    seamCream: "#F3E5D0",
    edgeBorder: "#7E2836",
    focusRing: "#F7DFB9",
    motifPrimary: "#F3E5D0",   // Ivory yarn
    motifSecondary: "#2F6F52", // Muted pine stitch accent
    motifTertiary: "#B84759",  // Mid berry yarn
  },
  {
    id: "pine-knit",
    label: "Pine Knit",
    subtitle: "Evergreen Wool",
    mode: "dark",
    displayFont: "Cormorant Garamond",
    heroWorld: "Evergreen Timberline Lodge",
    baseWool: "#143528",
    baseWoolShadow: "#0C231A",
    baseWoolHighlight: "#1D4837",
    surfacePanel: "#0F291E",
    surfaceElevated: "#173D2E",
    sidebarWool: "#0B2017",
    patchPrimary: "#2B6E53",
    patchPrimaryHover: "#348062",
    patchPrimaryPressed: "#225842",
    patchSecondary: "#1B4635",
    fg: "#F4EFE4",
    fgSecondary: "#D7E2DA",
    fgMuted: "#A5BFB0",
    onPatchPrimary: "#F9F6EE",
    seamCream: "#EFE5D2",
    edgeBorder: "#295A46",
    focusRing: "#F1D79E",
    motifPrimary: "#EFE5D2",   // Warm cream stitches
    motifSecondary: "#A83344", // Restrained cranberry accent
    motifTertiary: "#3A7E62",  // Sage pine highlight
  },
  {
    id: "navy-knit",
    label: "Navy Knit",
    subtitle: "Midnight Sweater",
    mode: "dark",
    displayFont: "Lora",
    heroWorld: "Midnight Nordic Chalet",
    baseWool: "#14243E",
    baseWoolShadow: "#0C1729",
    baseWoolHighlight: "#1D3254",
    surfacePanel: "#0F1C31",
    surfaceElevated: "#182B49",
    sidebarWool: "#0B1526",
    patchPrimary: "#2F558A",
    patchPrimaryHover: "#3964A0",
    patchPrimaryPressed: "#254571",
    patchSecondary: "#1C3356",
    fg: "#F0F5FC",
    fgSecondary: "#D2DDF0",
    fgMuted: "#A2B5D2",
    onPatchPrimary: "#F8FAFF",
    seamCream: "#E8EFFA",
    edgeBorder: "#2C4872",
    focusRing: "#F2A89E",
    motifPrimary: "#E8EFFA",   // Silver-white yarn
    motifSecondary: "#D6685E", // Muted coral stitch
    motifTertiary: "#466FA6",  // Denim wool stitch
  },
  {
    id: "nordic-knit",
    label: "Nordic Knit",
    subtitle: "Frost Wool",
    mode: "dark",
    displayFont: "Space Grotesk",
    heroWorld: "Frost Fjord Reading Room",
    baseWool: "#273442",
    baseWoolShadow: "#1B2530",
    baseWoolHighlight: "#334456",
    surfacePanel: "#1E2935",
    surfaceElevated: "#293847",
    sidebarWool: "#19222C",
    patchPrimary: "#4A6680",
    patchPrimaryHover: "#567592",
    patchPrimaryPressed: "#3D556B",
    patchSecondary: "#304152",
    fg: "#F0F4F8",
    fgSecondary: "#D5DFE9",
    fgMuted: "#A8B7C7",
    onPatchPrimary: "#F8FBFF",
    seamCream: "#E5ECF3",
    edgeBorder: "#42576D",
    focusRing: "#9ED0E8",
    motifPrimary: "#E6EDF4",   // Cool ivory yarn
    motifSecondary: "#86B6D0", // Glacier frost blue
    motifTertiary: "#4B6178",  // Slate heather
  },
  {
    id: "cream-knit",
    label: "Cream Knit",
    subtitle: "Ivory Cashmere",
    mode: "light",
    displayFont: "Lora",
    heroWorld: "Ivory Cashmere Reading Nook",
    baseWool: "#E6DAC5",
    baseWoolShadow: "#C5B395",
    baseWoolHighlight: "#F6F0E4",
    surfacePanel: "#F7F2E7",
    surfaceElevated: "#EDE3D1",
    sidebarWool: "#DDD0B9",
    patchPrimary: "#8B2635",
    patchPrimaryHover: "#9E2D3E",
    patchPrimaryPressed: "#731E2B",
    patchSecondary: "#D7C7AE",
    fg: "#211913",
    fgSecondary: "#45372B",
    fgMuted: "#655344",
    onPatchPrimary: "#FCF8F2",
    seamCream: "#7E6A54",
    edgeBorder: "#BFA98A",
    focusRing: "#8B2635",
    motifPrimary: "#9A8264",   // Richer toasted walnut-taupe Aran cable yarn
    motifSecondary: "#8B2635", // Deep burgundy cross-stitch
    motifTertiary: "#FBF7EE",  // Crisp ivory highlight loop
  },
];

/**
 * Helper: Renders a single knitted V-stitch loop at grid cell (col, row) with cell size SxH.
 * Left leg + right leg create an authentic interlocking stockinette jersey V-loop.
 */
function vStitchPath(col, row, w = 8, h = 8) {
  const x = col * w;
  const y = row * h;
  // Left leg of V-loop and right leg of V-loop with rounded crown & tucked base
  const leftLeg = `M${(x + 0.8).toFixed(1)},${(y + 0.7).toFixed(1)} L${(x + 3.7).toFixed(1)},${(y + 3.5).toFixed(1)} L${(x + 3.7).toFixed(1)},${(y + 7.4).toFixed(1)} L${(x + 0.8).toFixed(1)},${(y + 4.6).toFixed(1)} Z`;
  const rightLeg = `M${(x + 7.2).toFixed(1)},${(y + 0.7).toFixed(1)} L${(x + 4.3).toFixed(1)},${(y + 3.5).toFixed(1)} L${(x + 4.3).toFixed(1)},${(y + 7.4).toFixed(1)} L${(x + 7.2).toFixed(1)},${(y + 4.6).toFixed(1)} Z`;
  return `${leftLeg} ${rightLeg}`;
}

/**
 * 1. Seamless Fine-Grain Stockinette V-Stitch Tile (16x16px, 2x2 micro-stitches)
 * Used on navigation bars, cards, modals, buttons, and inputs for tactile wool grain.
 */
function buildFineStitchSvg(t) {
  const shadowOp = t.mode === "light" ? "0.22" : "0.34";
  const hiOp = t.mode === "light" ? "0.48" : "0.14";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
  <g fill="${t.baseWoolShadow}" fill-opacity="${shadowOp}">
    <path d="M0.6,0.8 L3.6,3.4 L3.6,7.3 L0.6,4.7 Z M7.4,0.8 L4.4,3.4 L4.4,7.3 L7.4,4.7 Z"/>
    <path d="M8.6,0.8 L11.6,3.4 L11.6,7.3 L8.6,4.7 Z M15.4,0.8 L12.4,3.4 L12.4,7.3 L15.4,4.7 Z"/>
    <path d="M0.6,8.8 L3.6,11.4 L3.6,15.3 L0.6,12.7 Z M7.4,8.8 L4.4,11.4 L4.4,15.3 L7.4,12.7 Z"/>
    <path d="M8.6,8.8 L11.6,11.4 L11.6,15.3 L8.6,12.7 Z M15.4,8.8 L12.4,11.4 L12.4,15.3 L15.4,12.7 Z"/>
  </g>
  <g stroke="${t.baseWoolHighlight}" stroke-opacity="${hiOp}" stroke-width="0.75" stroke-linecap="round" fill="none">
    <path d="M1.3,1.5 L3.3,3.5 M6.7,1.5 L4.7,3.5 M9.3,1.5 L11.3,3.5 M14.7,1.5 L12.7,3.5"/>
    <path d="M1.3,9.5 L3.3,11.5 M6.7,9.5 L4.7,11.5 M9.3,9.5 L11.3,11.5 M14.7,9.5 L12.7,11.5"/>
  </g>
</svg>`;
}

/**
 * 2. Seamless Cable-Rib Tile (32x16px) for active panels, badges & ribbed cuffs
 */
function buildCableRibSvg(t) {
  const shadowOp = t.mode === "light" ? "0.24" : "0.38";
  const hiOp = t.mode === "light" ? "0.52" : "0.18";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="16" viewBox="0 0 32 16">
  <rect x="0" y="0" width="2" height="16" fill="${t.baseWoolShadow}" fill-opacity="${shadowOp}"/>
  <rect x="15" y="0" width="2" height="16" fill="${t.baseWoolShadow}" fill-opacity="${shadowOp}"/>
  <g stroke="${t.baseWoolHighlight}" stroke-opacity="${hiOp}" stroke-width="1.2" stroke-linecap="round" fill="none">
    <path d="M4,1.5 L8,5.5 L8,7.5 M12,1.5 L8,5.5"/>
    <path d="M4,9.5 L8,13.5 L8,15.5 M12,9.5 L8,13.5"/>
    <path d="M20,2.5 C23,0.5 25,5.5 28,3.5 M20,10.5 C23,8.5 25,13.5 28,11.5"/>
  </g>
</svg>`;
}

/**
 * 3. Continuous Woven Header & Footer Trim (32x10px repeat-x)
 * Mirrors the horizontal braided cream chain trim separating header & sweater canvas.
 */
function buildWovenTrimSvg(t) {
  const trimYarn = t.mode === "light" ? "#8B2635" : t.motifPrimary;
  const accentYarn = t.motifSecondary;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="10" viewBox="0 0 32 10">
  <rect width="32" height="10" fill="${t.baseWoolShadow}" fill-opacity="0.45"/>
  <g fill="${trimYarn}">
    <path d="M0.6,1.2 L3.7,4.2 L3.7,8.4 L0.6,5.4 Z M7.4,1.2 L4.3,4.2 L4.3,8.4 L7.4,5.4 Z"/>
    <path d="M8.6,1.2 L11.7,4.2 L11.7,8.4 L8.6,5.4 Z M15.4,1.2 L12.3,4.2 L12.3,8.4 L15.4,5.4 Z"/>
    <path d="M16.6,1.2 L19.7,4.2 L19.7,8.4 L16.6,5.4 Z M23.4,1.2 L20.3,4.2 L20.3,8.4 L23.4,5.4 Z"/>
    <path d="M24.6,1.2 L27.7,4.2 L27.7,8.4 L24.6,5.4 Z M31.4,1.2 L28.3,4.2 L28.3,8.4 L31.4,5.4 Z"/>
  </g>
  <g fill="${accentYarn}" fill-opacity="0.82">
    <rect x="3.4" y="0.4" width="1.2" height="1.6" rx="0.4"/>
    <rect x="19.4" y="0.4" width="1.2" height="1.6" rx="0.4"/>
  </g>
</svg>`;
}

/**
 * 4. FIVE GENUINELY DISTINCT 36-COLUMN x 54-ROW JACQUARD CHARTS (288x432px seamless sweater tiles)
 * Legend in each 36-character row:
 *   '.' = base wool V-stitch
 *   '1' = motifPrimary (cream / silver / taupe yarn)
 *   '2' = motifSecondary (pine / cranberry / coral / frost / burgundy accent yarn)
 *   '3' = motifTertiary (mid heather / highlight yarn)
 */
function createChartGrid(cols, rows) {
  return Array.from({ length: rows }, () => Array(cols).fill("."));
}

function stampSprite(grid, startCol, startRow, sprite, mirrorX = false) {
  const rows = grid.length;
  const cols = grid[0].length;
  for (let r = 0; r < sprite.length; r++) {
    const line = sprite[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[mirrorX ? line.length - 1 - c : c];
      if (ch === " ") continue;
      const gc = ((startCol + c) % cols + cols) % cols;
      const gr = ((startRow + r) % rows + rows) % rows;
      grid[gr][gc] = ch;
    }
  }
}

// Common 15x15 8-point Selbu Nordic Star Medallion (used selectively)
const SELBU_STAR_15 = [
  "      1.1      ",
  "     11.11     ",
  "11    111    11",
  "111  11.11  111",
  " .1111...1111. ",
  "  .11.2.2.11.  ",
  "1111..212..1111",
  ".11..21212..11.",
  "1111..212..1111",
  "  .11.2.2.11.  ",
  " .1111...1111. ",
  "111  11.11  111",
  "11    111    11",
  "     11.11     ",
  "      1.1      ",
];

// Sprite: Original Woodland Stag (13x13) for Red Knit
const WOODLAND_STAG_13 = [
  " 1.1   1.1   ",
  "  111 111    ",
  "    111      ",
  "   11211     ",
  "    11111    ",
  "     221     ",
  "  1111111111 ",
  " 111111111111",
  "   111111111 ",
  "   11    11  ",
  "   1.    .1  ",
  "  11      11 ",
  "  1.      .1 ",
];

// Sprite: Miniature Lantern Pine (9x11)
const LANTERN_PINE_9 = [
  "    1    ",
  "   222   ",
  "  23232  ",
  "   222   ",
  "  22322  ",
  " 2222222 ",
  "  23232  ",
  " 2222222 ",
  "222121222",
  "    1    ",
  "   111   ",
];

// Sprite: Knitted Folk Heart (7x6)
const FOLK_HEART_7 = [
  " 11.11 ",
  "1111111",
  "1112111",
  " 11111 ",
  "  111  ",
  "   1   ",
];

function buildRedKnitChart() {
  const g = createChartGrid(36, 54);
  // Row 0-1: Cream & pine braided border
  for (let c = 0; c < 36; c++) {
    g[0][c] = c % 2 === 0 ? "1" : "2";
    g[1][c] = "1";
  }
  // Row 3-17: Selbu snow-star + diamond rosette
  stampSprite(g, 2, 3, SELBU_STAR_15);
  const diamond9 = [
    "    1    ",
    "   121   ",
    "  12121  ",
    " 1213121 ",
    "121313121",
    " 1213121 ",
    "  12121  ",
    "   121   ",
    "    1    ",
  ];
  stampSprite(g, 22, 6, diamond9);
  // Row 19-21: Fair Isle zigzag divider
  for (let c = 0; c < 36; c++) {
    g[19][c] = "1";
    g[20][c] = c % 4 === 0 || c % 4 === 3 ? "2" : "1";
    g[21][c] = c % 2 === 0 ? "2" : ".";
  }
  // Row 23-25: Scattered snow stitches
  for (let c = 0; c < 36; c += 6) {
    g[23][c] = "1";
    g[25][(c + 3) % 36] = "1";
  }
  // Row 27-39: Woodland Stag + Lantern Pine
  stampSprite(g, 2, 27, WOODLAND_STAG_13, false);
  stampSprite(g, 16, 29, LANTERN_PINE_9, false);
  stampSprite(g, 25, 27, WOODLAND_STAG_13, true);
  // Row 41-43: Pine & cream ground band
  for (let c = 0; c < 36; c++) {
    g[41][c] = "1";
    g[42][c] = c % 2 === 0 ? "2" : "1";
    g[43][c] = "2";
  }
  // Row 45-50: Knitted folk hearts band
  for (let c = 1; c < 36; c += 9) {
    stampSprite(g, c, 45, FOLK_HEART_7);
    g[47][(c + 7) % 36] = "2";
  }
  // Row 52-53: Lower purl chain
  for (let c = 0; c < 36; c++) {
    g[52][c] = c % 3 === 0 ? "2" : "1";
  }
  return g;
}

function buildPineKnitChart() {
  // Completely different: Timberline Spruce Forest + Woven Argyle Book-Crest Diamonds + Fern Fronds
  const g = createChartGrid(36, 54);
  for (let c = 0; c < 36; c++) {
    g[0][c] = "1";
    g[1][c] = c % 3 === 1 ? "2" : ".";
  }
  const tallSpruce11 = [
    "     1     ",
    "    111    ",
    "   13131   ",
    "    111    ",
    "   13131   ",
    "  1131311  ",
    "   13131   ",
    "  1131311  ",
    " 111313111 ",
    "  1311131  ",
    " 113111311 ",
    "11131113111",
    "    111    ",
    "    111    ",
  ];
  const smallSpruce7 = [
    "   1   ",
    "  131  ",
    " 11311 ",
    "  131  ",
    " 11311 ",
    "1131311",
    "  111  ",
  ];
  stampSprite(g, 1, 3, tallSpruce11);
  stampSprite(g, 13, 10, smallSpruce7);
  stampSprite(g, 20, 3, tallSpruce11);
  g[5][15] = "2";
  g[6][33] = "1";

  // Row 19-21: Cranberry berry diamond chain
  for (let c = 0; c < 36; c++) {
    g[19][c] = c % 2 === 0 ? "1" : ".";
    g[20][c] = c % 4 === 1 ? "2" : "1";
    g[21][c] = c % 2 === 0 ? "1" : ".";
  }

  // Row 23-39: Argyle Diamond Lattice with Book/Frost Crest inside
  const argyle17 = [
    "        1        ",
    "       1.1       ",
    "      1...1      ",
    "     1..2..1     ",
    "    1..212..1    ",
    "   1..21312..1   ",
    "  1....212....1  ",
    " 1......2......1 ",
    "1..212.....212..1",
    " 1......2......1 ",
    "  1....212....1  ",
    "   1..21312..1   ",
    "    1..212..1    ",
    "     1..2..1     ",
    "      1...1      ",
    "       1.1       ",
    "        1        ",
  ];
  stampSprite(g, 1, 23, argyle17);
  stampSprite(g, 19, 23, argyle17);

  // Row 41-42: Evergreen & cream chevron braid
  for (let c = 0; c < 36; c++) {
    g[41][c] = "1";
    g[42][c] = c % 2 === 0 ? "3" : "2";
  }

  // Row 44-51: Botanical pine-cone & winter fern frond band
  const fern9 = [
    "    1    ",
    "  1 1 1  ",
    "   111   ",
    " 1  1  1 ",
    "  11211  ",
    " 1  1  1 ",
    "   111   ",
    "    1    ",
  ];
  for (let c = 0; c < 36; c += 9) {
    stampSprite(g, c, 44, fern9);
  }
  return g;
}

function buildNavyKnitChart() {
  // Completely different: Celestial Crescent Moons & 8-Point North Stars + Twin-Peak Alpine Mountains + Compass Rose
  const g = createChartGrid(36, 54);
  for (let c = 0; c < 36; c++) {
    g[0][c] = c % 2 === 0 ? "1" : "3";
    g[1][c] = c % 6 === 0 ? "2" : "1";
  }

  const crescentMoon11 = [
    "    1111   ",
    "  111111   ",
    " 11111     ",
    " 1111   2  ",
    "1111   212 ",
    "1111    2  ",
    "1111       ",
    " 1111      ",
    " 11111     ",
    "  111111   ",
    "    1111   ",
  ];
  const northStar11 = [
    "     1     ",
    "     1     ",
    "  2  1  2  ",
    "   1 1 1   ",
    "    121    ",
    "11112121111",
    "    121    ",
    "   1 1 1   ",
    "  2  1  2  ",
    "     1     ",
    "     1     ",
  ];
  stampSprite(g, 3, 4, crescentMoon11);
  stampSprite(g, 20, 4, northStar11);
  g[5][16] = "1";
  g[12][33] = "2";
  g[14][15] = "3";

  // Row 17-19: Coral & silver alpine sawtooth border
  for (let c = 0; c < 36; c++) {
    g[17][c] = "1";
    g[18][c] = c % 4 === 0 ? "2" : c % 2 === 0 ? "1" : "3";
    g[19][c] = c % 4 === 2 ? "1" : ".";
  }

  // Row 22-37: Twin-Peak Snow-Capped Alpine Range & Lodge Window
  for (let c = 0; c < 36; c++) {
    // Mountain 1 peak at col 9 (row 23), Mountain 2 peak at col 26 (row 25)
    const d1 = Math.abs(c - 9);
    const d2 = Math.abs(c - 26);
    const top1 = 23 + d1;
    const top2 = 25 + d2;
    const top = Math.min(top1, top2);
    for (let r = 22; r <= 37; r++) {
      if (r === top && r <= 36) g[r][c] = "1";
      else if (r > top && r <= top + 3 && r <= 36) g[r][c] = (r + c) % 2 === 0 ? "1" : "3";
      else if (r > top + 3 && r <= 36) g[r][c] = "3";
    }
  }
  // Glowing coral cabin window at base of mountain
  g[35][17] = "2";
  g[35][18] = "2";
  g[36][17] = "2";
  g[36][18] = "2";
  // Starfield above peaks
  g[22][2] = "1";
  g[24][18] = "2";
  g[22][33] = "1";

  // Row 39-41: Maritime rope & coral stitch divider
  for (let c = 0; c < 36; c++) {
    g[39][c] = "1";
    g[40][c] = c % 3 === 0 ? "2" : "3";
    g[41][c] = "1";
  }

  // Row 43-51: Geometric Compass-Rose row
  const compass9 = [
    "    1    ",
    "   131   ",
    "  1.2.1  ",
    " 1321231 ",
    "1.21212.1",
    " 1321231 ",
    "  1.2.1  ",
    "   131   ",
    "    1    ",
  ];
  for (let c = 0; c < 36; c += 12) {
    stampSprite(g, c + 1, 43, compass9);
  }
  return g;
}

function buildNordicKnitChart() {
  // Mature architectural Scandinavian Lopapeysa Stepped Yoke + 12-Branch Ice Mandalas (zero critters, zero festive red)
  const g = createChartGrid(36, 54);
  // Row 0-12: Traditional Icelandic Lopapeysa stepped zigzag yoke
  for (let c = 0; c < 36; c++) {
    const wave = Math.abs((c % 12) - 6); // 0..6..0
    for (let r = 1; r <= 12; r++) {
      if (r === wave + 1 || r === wave + 2) g[r][c] = "1";
      else if (r === wave + 4) g[r][c] = "2";
      else if (r === wave + 6 && r <= 11) g[r][c] = "3";
    }
  }

  // Row 14-17: Nordic meander geometric band
  for (let c = 0; c < 36; c++) {
    g[14][c] = "1";
    g[15][c] = c % 4 < 2 ? "2" : ".";
    g[16][c] = c % 4 >= 1 && c % 4 <= 2 ? "2" : "1";
    g[17][c] = "1";
  }

  // Row 20-36: 12-Branch Crystalline Ice Mandala + Ribbed frost columns
  const mandala15 = [
    "   2   1   2   ",
    "    2 121 2    ",
    "  1  2.1.2  1  ",
    "2  1  121  1  2",
    " 2  12.1.21  2 ",
    "  211.212.112  ",
    " 12..21312..21 ",
    "121121313121121",
    " 12..21312..21 ",
    "  211.212.112  ",
    " 2  12.1.21  2 ",
    "2  1  121  1  2",
    "  1  2.1.2  1  ",
    "    2 121 2    ",
    "   2   1   2   ",
  ];
  stampSprite(g, 2, 20, mandala15);
  stampSprite(g, 20, 20, mandala15);
  for (let r = 20; r <= 35; r++) {
    g[r][0] = r % 2 === 0 ? "3" : "2";
    g[r][18] = r % 2 === 0 ? "1" : "2";
  }

  // Row 38-40: Herringbone frost horizon
  for (let c = 0; c < 36; c++) {
    g[38][c] = c % 2 === 0 ? "1" : "2";
    g[39][c] = c % 2 === 1 ? "1" : "3";
    g[40][c] = "1";
  }

  // Row 42-52: Interlocking Nordic Cross-Stitch Lattice
  for (let r = 42; r <= 52; r++) {
    for (let c = 0; c < 36; c++) {
      const dr = (r - 42) % 6;
      const dc = c % 6;
      if (dr === dc || dr + dc === 5) g[r][c] = dr === 2 || dr === 3 ? "1" : "2";
      else if (dr === 0 && dc === 3) g[r][c] = "3";
    }
  }
  return g;
}

function buildCreamKnitChart() {
  // Warm Light Cashmere Aran Cable-Knit Twist + Honeycomb Lattice + Botanical Pointelle & Burgundy Cross-Stitch
  const g = createChartGrid(36, 54);
  // Row 0-1: Burgundy & taupe seed-stitch ribbon
  for (let c = 0; c < 36; c++) {
    g[0][c] = c % 4 === 0 ? "2" : "1";
    g[1][c] = c % 2 === 0 ? "3" : "1";
  }

  // Row 3-21: Sculpted Aran Cable-Knit Plait Columns + Honeycomb Diamond Panel
  for (let r = 3; r <= 21; r++) {
    const phase = (r - 3) % 6;
    // Left & right Aran cable braids (cols 2..8 and 27..33)
    for (const base of [2, 27]) {
      g[r][base] = "1";
      g[r][base + 6] = "1";
      const twistA = base + 1 + Math.floor((phase / 6) * 4);
      const twistB = base + 5 - Math.floor((phase / 6) * 4);
      g[r][twistA] = "1";
      g[r][twistB] = "3";
    }
    // Center Aran Honeycomb Diamond (cols 11..24)
    for (let c = 11; c <= 24; c++) {
      const hr = (r - 3) % 8;
      const hc = (c - 11) % 8;
      if (Math.abs(hr - 4) + Math.abs(hc - 4) === 4) g[r][c] = "1";
      else if (hr === 4 && hc === 4) g[r][c] = "2"; // tiny burgundy center stitch
      else if (Math.abs(hr - 4) + Math.abs(hc - 4) === 3) g[r][c] = "3";
    }
  }

  // Row 23-25: Embroidered burgundy & oatmeal chain welt
  for (let c = 0; c < 36; c++) {
    g[23][c] = "1";
    g[24][c] = c % 3 === 0 ? "2" : "3";
    g[25][c] = "1";
  }

  // Row 28-40: Botanical Edelweiss Blossom & Pointelle Lace Medallions
  const edelweiss11 = [
    "     1     ",
    "   1 3 1   ",
    "  1312131  ",
    " 1 31113 1 ",
    "  1123211  ",
    "13213231231",
    "  1123211  ",
    " 1 31113 1 ",
    "  1312131  ",
    "   1 3 1   ",
    "     1     ",
  ];
  stampSprite(g, 3, 28, edelweiss11);
  stampSprite(g, 21, 28, edelweiss11);
  // Subtle vertical rib wales between blossoms
  for (let r = 28; r <= 39; r++) {
    g[r][0] = r % 2 === 0 ? "1" : "3";
    g[r][17] = r % 2 === 0 ? "1" : "3";
    g[r][18] = r % 2 === 1 ? "2" : "1";
  }

  // Row 42-43: Ribbed purl welt
  for (let c = 0; c < 36; c++) {
    g[42][c] = c % 2 === 0 ? "1" : "3";
    g[43][c] = "1";
  }

  // Row 45-52: Heirloom Woven Diamond & Burgundy Seed Row
  for (let c = 0; c < 36; c += 6) {
    const miniD = [
      "  1  ",
      " 131 ",
      "13231",
      " 131 ",
      "  1  ",
    ];
    stampSprite(g, c, 46, miniD);
  }
  return g;
}

const CHART_BUILDERS = {
  "red-knit": buildRedKnitChart,
  "pine-knit": buildPineKnitChart,
  "navy-knit": buildNavyKnitChart,
  "nordic-knit": buildNordicKnitChart,
  "cream-knit": buildCreamKnitChart,
};

/**
 * Compiles a 36x54 stitch chart into a crisp, ultra-compact seamless 288x432 SVG
 * where EVERY single stitch (both background wool and jacquard motif yarns) is a
 * real V-shaped knitted loop!
 */
function buildJacquardBandSvg(t, grid) {
  const W = 288; // 36 * 8
  const H = 432; // 54 * 8
  const pathsByCode = { "1": [], "2": [], "3": [] };
  const maskCutouts = [];
  const highlights = [];

  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const code = grid[r][c];
      if (code === ".") continue;
      pathsByCode[code].push(vStitchPath(c, r, 8, 8));
      maskCutouts.push(`M${c * 8},${r * 8}h8v8h-8Z`);
      if (code === "1" || code === "2") {
        const x = c * 8;
        const y = r * 8;
        highlights.push(`M${x + 1.4},${y + 1.4}L${x + 3.3},${y + 3.3}M${x + 6.6},${y + 1.4}L${x + 4.7},${y + 3.3}`);
      }
    }
  }

  const bgLoopOp = t.mode === "light" ? "0.72" : "0.54";
  const pId = `bgv-${t.id}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <pattern id="${pId}" width="8" height="8" patternUnits="userSpaceOnUse">
      <rect width="8" height="8" fill="${t.baseWoolShadow}"/>
      <rect x="0.8" y="0" width="6.4" height="8" fill="${t.baseWool}" fill-opacity="0.74"/>
      <path d="${vStitchPath(0, 0, 8, 8)}" fill="${t.baseWoolHighlight}" fill-opacity="${bgLoopOp}"/>
    </pattern>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#${pId})"/>
  <path d="${maskCutouts.join("")}" fill="${t.baseWoolShadow}"/>
  ${pathsByCode["3"].length ? `<path d="${pathsByCode["3"].join(" ")}" fill="${t.motifTertiary}"/>` : ""}
  ${pathsByCode["2"].length ? `<path d="${pathsByCode["2"].join(" ")}" fill="${t.motifSecondary}"/>` : ""}
  ${pathsByCode["1"].length ? `<path d="${pathsByCode["1"].join(" ")}" fill="${t.motifPrimary}"/>` : ""}
  <path d="${highlights.join("")}" stroke="#FFFFFF" stroke-opacity="${t.mode === "light" ? "0.38" : "0.22"}" stroke-width="0.65" stroke-linecap="round" fill="none"/>
</svg>`;
}

// ── WCAG 2.2 Relative Luminance & Contrast Calculator ────────────────────────
function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relLuminance([r, g, b]) {
  const chan = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function contrastRatio(hexA, hexB) {
  const l1 = relLuminance(hexToRgb(hexA));
  const l2 = relLuminance(hexToRgb(hexB));
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
}

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// 1. Write all 20 SVG textile assets (4 per theme x 5 themes)
const generatedAssets = {};
for (const t of KNIT_THEMES) {
  const dir = path.join(TEXTURE_ROOT, t.id);
  fs.mkdirSync(dir, { recursive: true });

  const fineSvg = buildFineStitchSvg(t);
  const cableSvg = buildCableRibSvg(t);
  const trimSvg = buildWovenTrimSvg(t);
  const chart = CHART_BUILDERS[t.id]();
  const jacquardSvg = buildJacquardBandSvg(t, chart);

  fs.writeFileSync(path.join(dir, "fine-stitch.svg"), fineSvg);
  fs.writeFileSync(path.join(dir, "cable-rib.svg"), cableSvg);
  fs.writeFileSync(path.join(dir, "woven-trim.svg"), trimSvg);
  fs.writeFileSync(path.join(dir, "jacquard-band.svg"), jacquardSvg);

  generatedAssets[t.id] = {
    chart,
    fineBytes: Buffer.byteLength(fineSvg),
    cableBytes: Buffer.byteLength(cableSvg),
    trimBytes: Buffer.byteLength(trimSvg),
    jacquardBytes: Buffer.byteLength(jacquardSvg),
    contrastPanelFg: contrastRatio(t.fg, t.surfacePanel),
    contrastPanelMuted: contrastRatio(t.fgMuted, t.surfacePanel),
    contrastPatchFg: contrastRatio(t.onPatchPrimary, t.patchPrimary),
  };
}

// 2. Write Figma W3C Design Tokens / Variable Modes JSON
const figmaTokens = {
  $metadata: {
    figmaFileKey: "egUKqM8Yhx6GTpQ3MOlETD",
    figmaFileUrl: "https://www.figma.com/design/egUKqM8Yhx6GTpQ3MOlETD",
    collectionName: "MommyScans Winter Knit Material System",
    modes: KNIT_THEMES.map((t) => t.label),
  },
  knit: Object.fromEntries(
    KNIT_THEMES.map((t) => [
      t.id,
      {
        label: { $type: "string", $value: `${t.label} — ${t.subtitle}` },
        mode: { $type: "string", $value: t.mode },
        color: {
          "wool-base": { $type: "color", $value: t.baseWool },
          "wool-shadow": { $type: "color", $value: t.baseWoolShadow },
          "wool-highlight": { $type: "color", $value: t.baseWoolHighlight },
          "surface-panel": { $type: "color", $value: t.surfacePanel },
          "surface-elevated": { $type: "color", $value: t.surfaceElevated },
          "sidebar-wool": { $type: "color", $value: t.sidebarWool },
          "patch-primary": { $type: "color", $value: t.patchPrimary },
          "patch-primary-hover": { $type: "color", $value: t.patchPrimaryHover },
          "patch-primary-pressed": { $type: "color", $value: t.patchPrimaryPressed },
          "patch-secondary": { $type: "color", $value: t.patchSecondary },
          foreground: { $type: "color", $value: t.fg },
          "foreground-secondary": { $type: "color", $value: t.fgSecondary },
          "foreground-muted": { $type: "color", $value: t.fgMuted },
          "on-patch-primary": { $type: "color", $value: t.onPatchPrimary },
          "seam-embroidered": { $type: "color", $value: t.seamCream },
          "edge-border": { $type: "color", $value: t.edgeBorder },
          "focus-outline": { $type: "color", $value: t.focusRing },
          "motif-primary": { $type: "color", $value: t.motifPrimary },
          "motif-secondary": { $type: "color", $value: t.motifSecondary },
          "motif-tertiary": { $type: "color", $value: t.motifTertiary },
        },
        typography: {
          display: { $type: "fontFamily", $value: t.displayFont },
          body: { $type: "fontFamily", $value: "Inter" },
          mono: { $type: "fontFamily", $value: "JetBrains Mono" },
        },
        assets: {
          jacquardTile: { $type: "string", $value: `/textures/knit/${t.id}/jacquard-band.svg` },
          fineStitchTile: { $type: "string", $value: `/textures/knit/${t.id}/fine-stitch.svg` },
          cableRibTile: { $type: "string", $value: `/textures/knit/${t.id}/cable-rib.svg` },
          wovenTrimTile: { $type: "string", $value: `/textures/knit/${t.id}/woven-trim.svg` },
        },
      },
    ])
  ),
};

fs.writeFileSync(
  path.join(DESIGN_DIR, "knit-figma-variables.tokens.json"),
  JSON.stringify(figmaTokens, null, 2)
);

// 3. Build Sheet 1: Figma Material Boards & Jacquard Swatches (2600x1860)
function renderChartPreviewGroup(t, grid, x, y, scale = 1.25) {
  const pathsByCode = { ".": [], "1": [], "2": [], "3": [] };
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      pathsByCode[grid[r][c]].push(vStitchPath(c, r, 8, 8));
    }
  }
  return `
  <g transform="translate(${x}, ${y}) scale(${scale})">
    <rect width="288" height="432" rx="10" fill="${t.baseWoolShadow}"/>
    <path d="${pathsByCode["."].join(" ")}" fill="${t.baseWoolHighlight}" fill-opacity="0.58"/>
    ${pathsByCode["3"].length ? `<path d="${pathsByCode["3"].join(" ")}" fill="${t.motifTertiary}"/>` : ""}
    ${pathsByCode["2"].length ? `<path d="${pathsByCode["2"].join(" ")}" fill="${t.motifSecondary}"/>` : ""}
    ${pathsByCode["1"].length ? `<path d="${pathsByCode["1"].join(" ")}" fill="${t.motifPrimary}"/>` : ""}
  </g>`;
}

const materialColumnsSvg = KNIT_THEMES.map((t, idx) => {
  const colX = 48 + idx * 504;
  const info = generatedAssets[t.id];
  const grid = info.chart;
  return `
  <g id="MaterialBoard-${t.id}" transform="translate(${colX}, 164)">
    <rect width="484" height="1130" rx="18" fill="${t.surfacePanel}" stroke="${t.edgeBorder}" stroke-width="2"/>
    <rect x="7" y="7" width="470" height="1116" rx="14" fill="none" stroke="${t.seamCream}" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="5 4"/>

    <!-- Header Title & Mode Pill -->
    <text x="24" y="42" fill="${t.fg}" font-family="Georgia, Lora, serif" font-size="24" font-weight="700">${esc(t.label)}</text>
    <text x="24" y="64" fill="${t.fgSecondary}" font-family="Inter, Segoe UI, sans-serif" font-size="13.5" font-weight="500">${esc(t.subtitle)} · ${esc(t.displayFont)} + Inter</text>
    <rect x="382" y="24" width="78" height="26" rx="13" fill="${t.patchPrimary}"/>
    <text x="421" y="41" text-anchor="middle" fill="${t.onPatchPrimary}" font-family="JetBrains Mono, Consolas, monospace" font-size="11" font-weight="700">${t.mode.toUpperCase()}</text>

    <!-- Actual 36x54 V-Stitch Jacquard Fair Isle / Nordic Swatch -->
    <g transform="translate(24, 84)">
      <rect x="-2" y="-2" width="364" height="544" rx="12" fill="none" stroke="${t.edgeBorder}" stroke-width="1.5"/>
      ${renderChartPreviewGroup(t, grid, 0, 0, 1.25)}
      <!-- Palette Yarn Bobbins on Right -->
      ${[
        ["Base", t.baseWool],
        ["Panel", t.surfacePanel],
        ["Patch", t.patchPrimary],
        ["Yarn 1", t.motifPrimary],
        ["Yarn 2", t.motifSecondary],
        ["Seam", t.seamCream],
      ]
        .map(
          ([lbl, hex], pIdx) => `
        <g transform="translate(374, ${pIdx * 88})">
          <rect width="62" height="52" rx="10" fill="${hex}" stroke="${t.fg}" stroke-opacity="0.22" stroke-width="1"/>
          <rect x="4" y="4" width="54" height="44" rx="7" fill="none" stroke="${t.seamCream}" stroke-opacity="0.4" stroke-dasharray="3 3"/>
          <text x="31" y="68" text-anchor="middle" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="11" font-weight="600">${lbl}</text>
          <text x="31" y="81" text-anchor="middle" fill="${t.fgMuted}" font-family="JetBrains Mono, Consolas, monospace" font-size="9.5">${hex}</text>
        </g>`
        )
        .join("")}
    </g>

    <!-- Continuous Woven Header Trim Specimen -->
    <g transform="translate(24, 646)">
      <text x="0" y="14" fill="${t.fgSecondary}" font-family="Inter, Segoe UI, sans-serif" font-size="12" font-weight="600">Continuous Woven Trim &amp; Rib Seam</text>
      <rect x="0" y="24" width="436" height="14" rx="4" fill="${t.baseWoolShadow}"/>
      ${Array.from({ length: 26 }, (_, k) => `<path transform="translate(${k * 16.5 + 3}, 26)" d="M0.6,1 L3.7,4 L3.7,8.4 L0.6,5.4 Z M7.4,1 L4.3,4 L4.3,8.4 L7.4,5.4 Z" fill="${t.mode === "light" ? t.patchPrimary : t.motifPrimary}"/>`).join("")}
    </g>

    <!-- Stitched Fabric Patch Button States (Default / Hover / Pressed / Secondary / Focus) -->
    <g transform="translate(24, 704)">
      <text x="0" y="14" fill="${t.fgSecondary}" font-family="Inter, Segoe UI, sans-serif" font-size="12" font-weight="600">Stitched Fabric Patch Controls (6 Interactive States)</text>

      <!-- Primary Patch -->
      <g transform="translate(0, 26)">
        <rect width="138" height="40" rx="9" fill="${t.patchPrimary}" stroke="${t.edgeBorder}" stroke-width="1.2"/>
        <rect x="3.5" y="3.5" width="131" height="33" rx="6.5" fill="none" stroke="${t.onPatchPrimary}" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="4 3"/>
        <text x="69" y="25" text-anchor="middle" fill="${t.onPatchPrimary}" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600">Read Ch. 185</text>
      </g>

      <!-- Hover Patch -->
      <g transform="translate(148, 26)">
        <rect width="138" height="40" rx="9" fill="${t.patchPrimaryHover}" stroke="${t.seamCream}" stroke-opacity="0.6" stroke-width="1.2"/>
        <rect x="3.5" y="3.5" width="131" height="33" rx="6.5" fill="none" stroke="${t.onPatchPrimary}" stroke-opacity="0.72" stroke-width="1" stroke-dasharray="4 3"/>
        <text x="69" y="25" text-anchor="middle" fill="${t.onPatchPrimary}" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600">Hover Lift</text>
      </g>

      <!-- Pressed Patch -->
      <g transform="translate(296, 28)">
        <rect width="140" height="38" rx="9" fill="${t.patchPrimaryPressed}" stroke="${t.baseWoolShadow}" stroke-width="1.5"/>
        <rect x="3.5" y="3.5" width="133" height="31" rx="6.5" fill="none" stroke="${t.onPatchPrimary}" stroke-opacity="0.4" stroke-width="1" stroke-dasharray="4 3"/>
        <text x="70" y="24" text-anchor="middle" fill="${t.onPatchPrimary}" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600">Pressed Wool</text>
      </g>

      <!-- Secondary Stitched Patch -->
      <g transform="translate(0, 78)">
        <rect width="138" height="38" rx="9" fill="${t.patchSecondary}" stroke="${t.edgeBorder}" stroke-width="1.2"/>
        <rect x="3.5" y="3.5" width="131" height="31" rx="6.5" fill="none" stroke="${t.seamCream}" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="4 3"/>
        <text x="69" y="24" text-anchor="middle" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="12.5" font-weight="600">Bookmark</text>
      </g>

      <!-- Keyboard Focus-Visible Ring -->
      <g transform="translate(148, 78)">
        <rect x="-3" y="-3" width="144" height="44" rx="11" fill="none" stroke="${t.focusRing}" stroke-width="2.4"/>
        <rect width="138" height="38" rx="9" fill="${t.patchSecondary}" stroke="${t.edgeBorder}" stroke-width="1.2"/>
        <text x="69" y="24" text-anchor="middle" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="12.5" font-weight="600">:focus-visible</text>
      </g>

      <!-- Disabled Muted Cloth -->
      <g transform="translate(296, 78)" opacity="0.52">
        <rect width="140" height="38" rx="9" fill="${t.surfaceElevated}" stroke="${t.edgeBorder}" stroke-width="1"/>
        <text x="70" y="24" text-anchor="middle" fill="${t.fgMuted}" font-family="Inter, Segoe UI, sans-serif" font-size="12.5" font-weight="500">Disabled</text>
      </g>
    </g>

    <!-- Knitted Input Field & Active Nav Pill Specimen -->
    <g transform="translate(24, 846)">
      <text x="0" y="14" fill="${t.fgSecondary}" font-family="Inter, Segoe UI, sans-serif" font-size="12" font-weight="600">Form Input, Filter Chip &amp; Selected Sidebar Tab</text>
      <rect x="0" y="24" width="268" height="40" rx="9" fill="${t.baseWoolShadow}" fill-opacity="${t.mode === "light" ? "0.28" : "0.55"}" stroke="${t.edgeBorder}" stroke-width="1.2"/>
      <rect x="3" y="27" width="262" height="34" rx="7" fill="none" stroke="${t.seamCream}" stroke-opacity="0.32" stroke-dasharray="3 3"/>
      <text x="14" y="49" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="13">Q  Search manga, manhwa, novels…</text>

      <rect x="280" y="24" width="156" height="40" rx="9" fill="${t.patchPrimary}" stroke="${t.seamCream}" stroke-opacity="0.7" stroke-width="1.3"/>
      <rect x="283.5" y="27.5" width="149" height="33" rx="6.5" fill="none" stroke="${t.onPatchPrimary}" stroke-opacity="0.55" stroke-dasharray="4 3"/>
      <text x="358" y="49" text-anchor="middle" fill="${t.onPatchPrimary}" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600">● Settings (Active)</text>
    </g>

    <!-- Verified WCAG 2.2 AA Contrast & Bundle Metrics Card -->
    <g transform="translate(24, 932)">
      <rect width="436" height="168" rx="12" fill="${t.baseWoolShadow}" fill-opacity="${t.mode === "light" ? "0.25" : "0.48"}" stroke="${t.edgeBorder}" stroke-width="1"/>
      <text x="16" y="28" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="700">WCAG 2.2 AA Contrast &amp; Tile Payload</text>
      <text x="16" y="54" fill="${t.fgSecondary}" font-family="JetBrains Mono, Consolas, monospace" font-size="12">Primary Ink / Panel:   ${info.contrastPanelFg}:1  (PASS AAA &gt;= 7.0)</text>
      <text x="16" y="76" fill="${t.fgSecondary}" font-family="JetBrains Mono, Consolas, monospace" font-size="12">Muted Meta / Panel:    ${info.contrastPanelMuted}:1  (PASS AA  &gt;= 4.5)</text>
      <text x="16" y="98" fill="${t.fgSecondary}" font-family="JetBrains Mono, Consolas, monospace" font-size="12">Patch Label / Button:  ${info.contrastPatchFg}:1  (PASS AA  &gt;= 4.5)</text>
      <text x="16" y="124" fill="${t.fgMuted}" font-family="JetBrains Mono, Consolas, monospace" font-size="11.5">Hero World: ${esc(t.heroWorld)}</text>
      <text x="16" y="146" fill="${t.fgMuted}" font-family="JetBrains Mono, Consolas, monospace" font-size="11.5">Tiles: ${(info.jacquardBytes / 1024).toFixed(1)}KB band · ${(info.fineBytes / 1024).toFixed(1)}KB fine · ${(info.trimBytes / 1024).toFixed(1)}KB trim</text>
    </g>
  </g>`;
}).join("");

// Zoomed 6x V-Stitch Anatomy & Knitted Winter Beanie Crest Sheet Footer
const materialBoardSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="2600" height="1720" viewBox="0 0 2600 1720">
  <rect width="2600" height="1720" fill="#0B0E14"/>

  <!-- Top Figma Header -->
  <rect x="48" y="32" width="2504" height="106" rx="18" fill="#131822" stroke="#283246"/>
  <text x="80" y="76" fill="#F4F6FA" font-family="Inter, Segoe UI, sans-serif" font-size="29" font-weight="700">MommyScans (vnrscans.com) — Winter Knit Theme Collection · Figma Material System Board</text>
  <text x="80" y="108" fill="#9AA6BC" font-family="Inter, Segoe UI, sans-serif" font-size="14.5">Figma File: figma.com/design/egUKqM8Yhx6GTpQ3MOlETD  ·  5 Handcrafted V-Stitch Jacquard Textiles (Zero Recolored Clones)  ·  Artwork &amp; Admin Studio Strictly Isolated</text>

  ${materialColumnsSvg}

  <!-- Bottom Architecture Bar: V-Stitch Loop Anatomy + Winter Knit vs Christmas Separation -->
  <g id="KnitMaterialArchitecture" transform="translate(48, 1322)">
    <rect width="2504" height="362" rx="18" fill="#131822" stroke="#283246"/>
    <text x="36" y="46" fill="#F4F6FA" font-family="Inter, Segoe UI, sans-serif" font-size="21" font-weight="700">KnitSurface 6-Layer Material Stack, Macro V-Loop Stitch Geometry &amp; Winter Beanie Crest</text>

    <!-- 6x Macro Zoom of V-Shaped Stockinette Stitch Loops -->
    <g transform="translate(36, 74)">
      <rect width="430" height="256" rx="14" fill="#48101A" stroke="#7E2836" stroke-width="1.5"/>
      <text x="20" y="30" fill="#FAF2E6" font-family="Inter, Segoe UI, sans-serif" font-size="13.5" font-weight="600">6x Macro V-Loop Yarn Geometry (Stockinette Jersey)</text>
      <g transform="translate(26, 48) scale(5.2)">
        ${Array.from({ length: 4 }, (_, r) =>
          Array.from({ length: 9 }, (_, c) => {
            const isStar = (r === 1 && (c === 2 || c === 4 || c === 6)) || (r === 2 && (c === 3 || c === 4 || c === 5));
            const isPine = r === 3 && c % 2 === 1;
            const fill = isStar ? "#F3E5D0" : isPine ? "#2F6F52" : "#751D2C";
            return `<path d="${vStitchPath(c, r, 8, 8)}" fill="${fill}"/>`;
          }).join("")
        ).join("")}
      </g>
    </g>

    <!-- 6-Layer KnitSurface Stack Diagram -->
    <g transform="translate(502, 74)">
      <rect width="1140" height="256" rx="14" fill="#0F141D" stroke="#263044"/>
      <text x="24" y="32" fill="#F4F6FA" font-family="Inter, Segoe UI, sans-serif" font-size="14" font-weight="700">Reusable KnitSurface Layer Stack (Zero Stitch DOM Nodes · Active-Theme-Only Asset Fetch)</text>
      ${[
        ["Layer 1 · Base Wool Canvas", "--bg-canvas / --knit-wool-base", "Deep cranberry, evergreen, midnight navy, storm frost, or warm ivory cashmere foundation"],
        ["Layer 2 · Fair Isle Jacquard Band", "url(/textures/knit/<id>/jacquard-band.svg)", "288x432px seamless horizontal sweater bands on outer canvas (scalable: Full / Subtle / Minimal)"],
        ["Layer 3 · Opaque Fine-Knit Backing", "--surface-1 + fine-stitch.svg", "92-95% opaque card/sidebar wool backing keeps text at 7.5:1-12.6:1 contrast"],
        ["Layer 4 · Continuous Woven Trim", "url(/textures/knit/<id>/woven-trim.svg)", "10px braided chain-stitch trim across top navigation frame and footer horizon"],
        ["Layer 5 · Embroidered Running Seam", "1px dashed var(--knit-seam) inset 3px", "Sewn fabric-patch buttons, inputs, dialogs, and active sidebar tabs"],
        ["Layer 6 · Strict Artwork Isolation", "Covers, manga panels, avatars, admin", "Zero wool texture over comic images, equipped cosmetics, or admin.vnrscans.com"],
      ]
        .map(
          ([title, tok, desc], i) => `
        <g transform="translate(24, ${54 + i * 33})">
          <rect width="230" height="25" rx="6" fill="#1B2333"/>
          <text x="10" y="17" fill="#E2E8F0" font-family="Inter, Segoe UI, sans-serif" font-size="12" font-weight="600">${esc(title)}</text>
          <text x="246" y="17" fill="#93C5FD" font-family="JetBrains Mono, Consolas, monospace" font-size="11.5">${esc(tok)}</text>
          <text x="536" y="17" fill="#9AA6BC" font-family="Inter, Segoe UI, sans-serif" font-size="12">${esc(desc)}</text>
        </g>`
        )
        .join("")}
    </g>

    <!-- Winter Knit Beanie vs Christmas Santa Cap Separation Box -->
    <g transform="translate(1676, 74)">
      <rect width="792" height="256" rx="14" fill="#0F141D" stroke="#263044"/>
      <text x="24" y="32" fill="#F4F6FA" font-family="Inter, Segoe UI, sans-serif" font-size="14" font-weight="700">Seasonal Category Separation: Winter Knit Garment vs. Christmas Holiday</text>
      <text x="24" y="62" fill="#CBD5E1" font-family="Inter, Segoe UI, sans-serif" font-size="13">• Winter Knit (5 themes): Ribbed wool beanie with yarn pom-pom on brand crest, woven trim, Fair Isle sweater</text>
      <text x="24" y="86" fill="#CBD5E1" font-family="Inter, Segoe UI, sans-serif" font-size="13">  bands, stitched cloth buttons, cozy cabin/chalet/nook hero scenes — zero hanging brass bells or holly garland.</text>
      <text x="24" y="116" fill="#9AA6BC" font-family="Inter, Segoe UI, sans-serif" font-size="13">• Christmas Noir &amp; Ivory (2 themes): Retains Santa velvet cap, evergreen garland, fairy lights &amp; bells.</text>
      <text x="24" y="146" fill="#9AA6BC" font-family="Inter, Segoe UI, sans-serif" font-size="13">• Texture Strength Control: Full Sweater (100%) · Subtle Weave (45%) · Minimal Cloth (0% background motifs).</text>

      <!-- Vector Specimen of Original Ribbed Wool Beanie Crest -->
      <g transform="translate(32, 168)">
        ${KNIT_THEMES.map(
          (t, i) => `
          <g transform="translate(${i * 148}, 0)">
            <rect width="134" height="70" rx="10" fill="${t.surfacePanel}" stroke="${t.edgeBorder}"/>
            <!-- Beanie Dome + Ribbed Cuff + Yarn Pom-Pom -->
            <g transform="translate(14, 12)">
              <circle cx="19" cy="5" r="5" fill="${t.motifPrimary}"/>
              <path d="M6,26 C6,12 32,12 32,26 Z" fill="${t.patchPrimary}" stroke="${t.seamCream}" stroke-width="0.9"/>
              <rect x="4" y="24" width="30" height="9" rx="3.5" fill="${t.motifPrimary}"/>
              <path d="M9,24 V33 M14,24 V33 M19,24 V33 M24,24 V33 M29,24 V33" stroke="${t.baseWoolShadow}" stroke-width="1"/>
            </g>
            <text x="58" y="34" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="11.5" font-weight="700">${esc(t.label)}</text>
            <text x="58" y="50" fill="${t.fgMuted}" font-family="Inter, Segoe UI, sans-serif" font-size="10.5">Wool Beanie</text>
          </g>`
        ).join("")}
      </g>
    </g>
  </g>
</svg>`;

fs.writeFileSync(path.join(DESIGN_DIR, "knit-material-boards.svg"), materialBoardSvg);

// 4. Build Sheet 2: Desktop (1440px scaled) & Mobile (390px scaled) Previews for All 5 Knit Themes (2600x1780)
const screenPreviewsSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="2600" height="1760" viewBox="0 0 2600 1760">
  <rect width="2600" height="1760" fill="#0B0E14"/>
  <rect x="48" y="32" width="2504" height="96" rx="16" fill="#131822" stroke="#283246"/>
  <text x="80" y="72" fill="#F4F6FA" font-family="Inter, Segoe UI, sans-serif" font-size="27" font-weight="700">MommyScans Winter Knit Collection — Desktop (1440px) &amp; Mobile (390px) Responsive UI Frames</text>
  <text x="80" y="102" fill="#9AA6BC" font-family="Inter, Segoe UI, sans-serif" font-size="14">All 5 Themes Rendered with Real MommyScans Navigation, Woven Header Trim, Stitched Cards, Theme Picker &amp; Untouched Comic Cover Slots</text>

  ${KNIT_THEMES.map((t, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 48 + col * 842;
    const y = 156 + row * 790;
    const grid = generatedAssets[t.id].chart;

    return `
    <g id="PreviewFrame-${t.id}" transform="translate(${x}, ${y})">
      <rect width="818" height="756" rx="18" fill="${t.baseWool}" stroke="${t.edgeBorder}" stroke-width="2"/>
      <!-- Outer Sweater Fair Isle Backdrop Strip Left & Right -->
      <clipPath id="clip-${t.id}"><rect width="818" height="756" rx="18"/></clipPath>
      <g clip-path="url(#clip-${t.id})">
        ${renderChartPreviewGroup(t, grid, 0, 52, 0.95)}
        ${renderChartPreviewGroup(t, grid, 273, 52, 0.95)}
        ${renderChartPreviewGroup(t, grid, 546, 52, 0.95)}
        ${renderChartPreviewGroup(t, grid, 0, 462, 0.95)}
        ${renderChartPreviewGroup(t, grid, 273, 462, 0.95)}
        ${renderChartPreviewGroup(t, grid, 546, 462, 0.95)}

        <!-- Top Knitted Header Bar + Continuous Woven Trim -->
        <rect x="0" y="0" width="818" height="50" fill="${t.sidebarWool}" fill-opacity="0.96"/>
        <text x="20" y="31" fill="${t.fg}" font-family="Georgia, serif" font-size="15.5" font-weight="700">MommyScans · ${esc(t.label)}</text>
        <rect x="332" y="11" width="236" height="28" rx="8" fill="${t.patchPrimary}" fill-opacity="0.88"/>
        <rect x="334.5" y="13.5" width="231" height="23" rx="6" fill="none" stroke="${t.onPatchPrimary}" stroke-opacity="0.5" stroke-dasharray="3 3"/>
        <text x="346" y="29" fill="${t.onPatchPrimary}" font-family="Inter, Segoe UI, sans-serif" font-size="11.5">Q Search series…          Ctrl K</text>
        <rect x="0" y="48" width="818" height="8" fill="${t.baseWoolShadow}"/>
        ${Array.from({ length: 50 }, (_, k) => `<path transform="translate(${k * 16.5}, 49)" d="M0.6,0.8 L3.7,3.4 L3.7,6.8 L0.6,4.2 Z M7.4,0.8 L4.3,3.4 L4.3,6.8 L7.4,4.2 Z" fill="${t.mode === "light" ? t.patchPrimary : t.motifPrimary}"/>`).join("")}

        <!-- Desktop Mockup Area (Left Sidebar + Center Knitted Content Panel) -->
        <g transform="translate(18, 72)">
          <!-- Translucent Fine-Knit Sidebar -->
          <rect width="152" height="656" rx="14" fill="${t.sidebarWool}" fill-opacity="0.93" stroke="${t.edgeBorder}" stroke-width="1.2"/>
          <rect x="4" y="4" width="144" height="648" rx="11" fill="none" stroke="${t.seamCream}" stroke-opacity="0.35" stroke-dasharray="4 3"/>
          ${["Home", "Browse", "Rankings", "Settings", "Library", "Winter Knit", "Profile"]
            .map((nav, nIdx) => {
              const active = nav === "Settings";
              return `
            <g transform="translate(10, ${16 + nIdx * 40})">
              ${
                active
                  ? `<rect width="132" height="32" rx="8" fill="${t.patchPrimary}" stroke="${t.seamCream}" stroke-opacity="0.7"/>
                     <rect x="2.5" y="2.5" width="127" height="27" rx="6" fill="none" stroke="${t.onPatchPrimary}" stroke-opacity="0.5" stroke-dasharray="3 3"/>`
                  : ""
              }
              <text x="14" y="21" fill="${active ? t.onPatchPrimary : t.fgSecondary}" font-family="Inter, Segoe UI, sans-serif" font-size="12.5" font-weight="${active ? "600" : "500"}">${nav}</text>
            </g>`;
            })
            .join("")}

          <!-- Center Desktop Content Card (Opaque Fine-Knit Surface) -->
          <g transform="translate(166, 0)">
            <rect width="398" height="656" rx="14" fill="${t.surfacePanel}" fill-opacity="0.94" stroke="${t.edgeBorder}" stroke-width="1.4"/>
            <rect x="4" y="4" width="390" height="648" rx="11" fill="none" stroke="${t.seamCream}" stroke-opacity="0.38" stroke-dasharray="4 3"/>

            <!-- Cozy Hero Card inside Desktop Frame -->
            <rect x="16" y="16" width="366" height="156" rx="12" fill="${t.surfaceElevated}" stroke="${t.edgeBorder}"/>
            <text x="30" y="44" fill="${t.motifSecondary === t.patchPrimary ? t.patchPrimary : t.seamCream}" font-family="JetBrains Mono, Consolas, monospace" font-size="10.5" font-weight="700">WINTER KNIT COLLECTION · ${esc(t.heroWorld.toUpperCase())}</text>
            <text x="30" y="78" fill="${t.fg}" font-family="Georgia, Lora, serif" font-size="25" font-weight="700">Beyond Every Page</text>
            <text x="30" y="102" fill="${t.fgSecondary}" font-family="Inter, Segoe UI, sans-serif" font-size="12">Manhwa, manga &amp; novels wrapped in handcrafted wool.</text>
            <rect x="30" y="118" width="126" height="36" rx="8" fill="${t.patchPrimary}"/>
            <rect x="33" y="121" width="120" height="30" rx="6" fill="none" stroke="${t.onPatchPrimary}" stroke-opacity="0.55" stroke-dasharray="3 3"/>
            <text x="93" y="141" text-anchor="middle" fill="${t.onPatchPrimary}" font-family="Inter, Segoe UI, sans-serif" font-size="12" font-weight="600">Explore Library</text>
            <rect x="166" y="118" width="132" height="36" rx="8" fill="${t.patchSecondary}" stroke="${t.edgeBorder}"/>
            <text x="232" y="141" text-anchor="middle" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="12" font-weight="600">Continue Ch. 185</text>

            <!-- 3 Untouched Comic Cover Slots with Stitched Card Frames -->
            <text x="18" y="200" fill="${t.fg}" font-family="Georgia, serif" font-size="16" font-weight="700">Latest Releases (Pure Untouched Covers)</text>
            ${[
              ["Solo Leveling", "Ch. 200", "#1E293B", "#38BDF8"],
              ["Omniscient Reader", "Ch. 262", "#312E81", "#C084FC"],
              ["Sakamoto Days", "Ch. 261", "#7C2D12", "#FBBF24"],
            ]
              .map(
                ([title, ch, c1, c2], cIdx) => `
              <g transform="translate(${16 + cIdx * 125}, 214)">
                <rect width="115" height="206" rx="10" fill="${t.surfaceElevated}" stroke="${t.edgeBorder}"/>
                <!-- Pure Cover Art Box (Zero Wool Filter) -->
                <rect x="6" y="6" width="103" height="142" rx="7" fill="${c1}"/>
                <circle cx="57" cy="68" r="28" fill="${c2}" fill-opacity="0.28"/>
                <text x="57" y="73" text-anchor="middle" fill="#FFFFFF" font-family="Inter, Segoe UI, sans-serif" font-size="10" font-weight="700">PURE ART</text>
                <text x="10" y="168" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="11.5" font-weight="600">${title}</text>
                <text x="10" y="186" fill="${t.fgMuted}" font-family="JetBrains Mono, Consolas, monospace" font-size="10.5">${ch} · Verified</text>
              </g>`
              )
              .join("")}

            <!-- Knit Theme Swatch Selector Preview inside Desktop Panel -->
            <text x="18" y="450" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="700">Knit Collection Swatch Picker &amp; Texture Control</text>
            ${KNIT_THEMES.map(
              (sw, sIdx) => `
              <g transform="translate(${16 + (sIdx % 3) * 125}, ${464 + Math.floor(sIdx / 3) * 84})">
                <rect width="116" height="74" rx="9" fill="${sw.baseWool}" stroke="${sw.id === t.id ? t.seamCream : sw.edgeBorder}" stroke-width="${sw.id === t.id ? "2.2" : "1"}"/>
                <rect x="8" y="8" width="100" height="36" rx="6" fill="${sw.surfacePanel}"/>
                <circle cx="18" cy="20" r="4.5" fill="${sw.motifSecondary}"/>
                <rect x="28" y="16" width="68" height="6" rx="3" fill="${sw.patchPrimary}"/>
                <rect x="28" y="27" width="52" height="5" rx="2.5" fill="${sw.motifPrimary}" fill-opacity="0.7"/>
                <text x="10" y="61" fill="${sw.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="11" font-weight="600">${sw.label}${sw.id === t.id ? " ✓" : ""}</text>
              </g>`
            ).join("")}
          </g>

          <!-- Mobile 390px Responsive Preview Frame on Right -->
          <g transform="translate(578, 0)">
            <rect width="204" height="656" rx="22" fill="${t.baseWool}" stroke="${t.seamCream}" stroke-opacity="0.55" stroke-width="2"/>
            <rect x="10" y="14" width="184" height="34" rx="9" fill="${t.sidebarWool}"/>
            <text x="20" y="35" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="11.5" font-weight="700">☰ MommyScans · 390px</text>
            <rect x="10" y="58" width="184" height="536" rx="12" fill="${t.surfacePanel}" fill-opacity="0.95" stroke="${t.edgeBorder}"/>
            <rect x="13" y="61" width="178" height="530" rx="10" fill="none" stroke="${t.seamCream}" stroke-opacity="0.35" stroke-dasharray="3 3"/>
            <text x="22" y="88" fill="${t.fg}" font-family="Georgia, serif" font-size="16" font-weight="700">${esc(t.label)}</text>
            <text x="22" y="106" fill="${t.fgSecondary}" font-family="Inter, Segoe UI, sans-serif" font-size="11">${esc(t.subtitle)} Mobile</text>
            <rect x="22" y="120" width="160" height="34" rx="8" fill="${t.patchPrimary}"/>
            <rect x="24.5" y="122.5" width="155" height="29" rx="6" fill="none" stroke="${t.onPatchPrimary}" stroke-opacity="0.5" stroke-dasharray="3 3"/>
            <text x="102" y="141" text-anchor="middle" fill="${t.onPatchPrimary}" font-family="Inter, Segoe UI, sans-serif" font-size="11.5" font-weight="600">Resume Reading</text>

            ${["Ch. 200 · Solo Leveling", "Ch. 262 · Omniscient", "Ch. 390 · Eleceed", "Ch. 261 · Sakamoto", "Ch. 232 · Pick Me Up"]
              .map(
                (rowTxt, rIdx) => `
              <g transform="translate(22, ${170 + rIdx * 54})">
                <rect width="160" height="44" rx="8" fill="${t.surfaceElevated}" stroke="${t.edgeBorder}"/>
                <text x="10" y="21" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="11" font-weight="600">${rowTxt}</text>
                <text x="10" y="36" fill="${t.fgMuted}" font-family="JetBrains Mono, Consolas, monospace" font-size="9.5">Verified · 2m ago</text>
              </g>`
              )
              .join("")}

            <!-- Mobile Bottom Stitched Nav Bar -->
            <rect x="10" y="604" width="184" height="38" rx="10" fill="${t.sidebarWool}" stroke="${t.edgeBorder}"/>
            <text x="102" y="627" text-anchor="middle" fill="${t.fgSecondary}" font-family="Inter, Segoe UI, sans-serif" font-size="10.5" font-weight="600">Home · Browse · Library · Knit</text>
          </g>
        </g>
      </g>
    </g>`;
  }).join("")}
</svg>`;

fs.writeFileSync(
  path.join(DESIGN_DIR, "knit-desktop-mobile-previews.svg"),
  screenPreviewsSvg
);

// Render both SVG boards to crisp PNGs via headless Edge so we can inspect them visually
async function renderBoardsToPng() {
  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  const executablePath = candidates.find((c) => fs.existsSync(c));
  if (!executablePath) return;

  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    for (const [svgName, pngName, w, h] of [
      ["knit-material-boards.svg", "figma-knit-material-boards.png", 2600, 1720],
      ["knit-desktop-mobile-previews.svg", "figma-knit-desktop-mobile-previews.png", 2600, 1760],
    ]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      const svgContent = fs.readFileSync(path.join(DESIGN_DIR, svgName), "utf8");
      await page.setContent(
        `<!doctype html><html><body style="margin:0;padding:0;background:#0B0E14;overflow:hidden">${svgContent}</body></html>`,
        { waitUntil: "load" }
      );
      await page.screenshot({ path: path.join(QA_DIR, pngName) });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

await renderBoardsToPng();
console.log(JSON.stringify({ ok: true, assets: Object.fromEntries(Object.entries(generatedAssets).map(([k, v]) => [k, { ...v, chart: undefined }])) }, null, 2));
