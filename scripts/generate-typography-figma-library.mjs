import fs from "node:fs";
import path from "node:path";

/**
 * Generates docs/design/typography-figma-library.svg — a structured 2600x2080
 * Figma-importable vector design library board covering:
 *  1. The 12 Semantic Responsive clamp() Type Styles (Mobile & Desktop specs)
 *  2. All 19 Actual MommyScans Themes rendered on their real bg/surface/fg/accent tokens
 *  3. Desktop (1440px) & Mobile (390px) UI Component & Multilingual Specimen Frames
 */

const THEMES = [
  { id: "obsidian", name: "Obsidian (Default)", world: "Grand Obsidian Archive", display: "Barlow Condensed", ui: "Inter", bg: "#0D0E11", surf: "#14161B", fg: "#F2F3F5", muted: "#969DAB", accent: "#F2705C", border: "#2A2F3A", sample: "Beyond Every Page" },
  { id: "atsu-default", name: "Mommy's Default", world: "Astral Indigo Sanctum", display: "Barlow Condensed", ui: "Inter", bg: "#0E0E11", surf: "#16161A", fg: "#F4F4F5", muted: "#A1A1AA", accent: "#9CA5FA", border: "#2E2E36", sample: "Blossoming Blade · Ch. 152" },
  { id: "midnight-oled", name: "Midnight OLED", world: "Abyssal Starlit Vault", display: "Manrope", ui: "Inter", bg: "#000000", surf: "#0A0B0E", fg: "#ECEEF2", muted: "#9198A8", accent: "#F2705C", border: "#242833", sample: "Omniscient Reader" },
  { id: "monochrome-studio", name: "Monochrome Studio", world: "Silverplate Gallery", display: "Manrope", ui: "Inter", bg: "#09090B", surf: "#121216", fg: "#FAFAFA", muted: "#A1A1AA", accent: "#F4F4F5", border: "#2E2E38", sample: "Vagabond · Vol. 37" },
  { id: "crimson-noir", name: "Crimson Noir", world: "Scarlet Eclipse Temple", display: "Cinzel", ui: "Inter", bg: "#0B0608", surf: "#150C10", fg: "#FFF1F2", muted: "#BA9DA3", accent: "#FB7185", border: "#38222B", sample: "Sovereign of Shadows" },
  { id: "obsidian-violet", name: "Obsidian Violet", world: "Royal Amethyst Citadel", display: "Cinzel", ui: "Inter", bg: "#07070B", surf: "#0E0E16", fg: "#F8FAFC", muted: "#A1A1B8", accent: "#C084FC", border: "#28283A", sample: "Throne of the Archmage" },
  { id: "solar-amber", name: "Solar Amber", world: "Sunken Sun-Dial Vault", display: "Cinzel", ui: "Inter", bg: "#0B0905", surf: "#15110A", fg: "#FFFBEB", muted: "#B7A88C", accent: "#FBBF24", border: "#382D1D", sample: "Golden Core Chronicles" },
  { id: "christmas-noir", name: "Christmas Noir", world: "Midnight Pine Library", display: "Cormorant Garamond", ui: "Inter", bg: "#0B201A", surf: "#0E2820", fg: "#F7F0E2", muted: "#9AB0A7", accent: "#D9B674", border: "#284B3E", sample: "Winter Solstice Library" },
  { id: "christmas-ivory", name: "Christmas Ivory", world: "Yuletide Reading Room", display: "Cormorant Garamond", ui: "Inter", bg: "#F7F0E2", surf: "#FCF8EF", fg: "#0B201A", muted: "#4E635B", accent: "#8F1E30", border: "#D7CEBC", sample: "Candlelit Anthology IV" },
  { id: "dracula", name: "Dracula", world: "Nocturne Gothic Athenaeum", display: "Cormorant Garamond", ui: "Inter", bg: "#21222C", surf: "#282A36", fg: "#F8F8F2", muted: "#AEB4CF", accent: "#CBA9FA", border: "#44475A", sample: "Nocturne Rose Window" },
  { id: "paper-light", name: "Paper Light", world: "Sunlit Hinoki Hall", display: "Source Serif 4", ui: "Inter", bg: "#F7F5F0", surf: "#FFFFFF", fg: "#18191D", muted: "#595E6B", accent: "#A82C1D", border: "#D8D1C5", sample: "Frieren: Beyond Journey" },
  { id: "manga-sepia", name: "Manga Sepia", world: "Antiquarian Atelier", display: "Lora", ui: "Inter", bg: "#F3EAD8", surf: "#FAF4E8", fg: "#2B2118", muted: "#655340", accent: "#8F2F20", border: "#CFBE9E", sample: "Witch Hat Atelier · 82" },
  { id: "gruvbox", name: "Gruvbox", world: "Amber Hearth Hall", display: "Lora", ui: "Inter", bg: "#1D2021", surf: "#282828", fg: "#EBDBB2", muted: "#B8A98E", accent: "#FABD2F", border: "#504945", sample: "Dungeon Meshi Ledger" },
  { id: "murim-jade", name: "Murim Jade", world: "Cloud-Peak Jade Sect", display: "Noto Serif", ui: "Inter", bg: "#050B09", surf: "#0B1612", fg: "#ECFDF5", muted: "#91B2A5", accent: "#34D399", border: "#203B31", sample: "Mount Hua Pavilion" },
  { id: "catppuccin-latte", name: "Catppuccin Latte", world: "Wisteria Orangery", display: "Fraunces", ui: "Inter", bg: "#EFF1F5", surf: "#FFFFFF", fg: "#383B52", muted: "#5B5F77", accent: "#6E23CF", border: "#C4C9D4", sample: "Seasons of Blossom" },
  { id: "catppuccin-mocha", name: "Catppuccin Mocha", world: "Twilight Conservatory", display: "Fraunces", ui: "Inter", bg: "#1E1E2E", surf: "#242437", fg: "#CDD6F4", muted: "#A6ADC8", accent: "#D4B6FA", border: "#45475A", sample: "Moonlight Glasshouse" },
  { id: "tokyo-night", name: "Tokyo Night", world: "Shibuya Sky-Library", display: "Space Grotesk", ui: "Inter + JetBrains Mono", bg: "#1A1B26", surf: "#202230", fg: "#C8D3F5", muted: "#98A4CC", accent: "#8FB3FA", border: "#3B4261", sample: "Pick Me Up · Gacha" },
  { id: "midnight-cyan", name: "Midnight Cyan", world: "Abyssal Coastline", display: "Space Grotesk", ui: "Inter + JetBrains Mono", bg: "#040812", surf: "#0A1222", fg: "#F0F9FF", muted: "#93ADC7", accent: "#67E8F9", border: "#1F3354", sample: "Leviathan · Deep Arc" },
  { id: "nord-frost", name: "Nord Frost", world: "Polar Fjord Scriptorium", display: "Space Grotesk", ui: "Inter + JetBrains Mono", bg: "#2E3440", surf: "#353C4A", fg: "#ECEFF4", muted: "#B7C1D3", accent: "#8FCDDD", border: "#4C566A", sample: "Vinland · North Sea" },
];

const SCALE_ROWS = [
  { role: "Hero Headline", token: "--type-hero", spec: "36–42px -> 60–70px · lh 1.06 · w 700", sample: "Beyond Every Page", size: 44, weight: 700 },
  { role: "Main Page Title", token: "--type-page-title", spec: "29–33px -> 40–44px · lh 1.12 · w 650", sample: "Browse the Living Archive", size: 34, weight: 600 },
  { role: "Series Detail Title", token: "--type-series-title", spec: "28–34px -> 40–46px · lh 1.12 · w 700", sample: "Omniscient Reader's Viewpoint", size: 34, weight: 700 },
  { role: "Section Heading", token: "--type-section", spec: "22–25px -> 28–32px · lh 1.18 · w 600", sample: "Latest Chapter Releases", size: 26, weight: 600 },
  { role: "Subheading", token: "--type-subheading", spec: "18–20px -> 21–23px · lh 1.28 · w 600", sample: "Reader Verdict & Community Notes", size: 20, weight: 600 },
  { role: "Important Statistics", token: "--type-stat", spec: "22–26px -> 30–34px · tabular-nums · w 700", sample: "14,280 Qi  ·  Lv. 42  ·  #01", size: 26, weight: 700 },
  { role: "Card Title", token: "--type-card-title", spec: "15px -> 16–17px · lh 1.35 · w 600", sample: "Return of the Blossoming Blade", size: 17, weight: 600 },
  { role: "Novel Prose", token: "--type-novel", spec: "17–22px adjustable · lh 1.78 · max 68ch", sample: "The lantern light trembled across the stone steps as Dok-Ja turned the final page.", size: 18, weight: 400 },
  { role: "Body Copy", token: "--type-body", spec: "16px -> 16.5–17px · lh 1.60 · w 400", sample: "High-resolution vertical and paged reading synced across desktop, tablet, and mobile.", size: 16, weight: 400 },
  { role: "Navigation & Controls", token: "--type-control", spec: "14–15px · lh 1.40 · w 500", sample: "Explore Library   ·   Continue Reading · Ch. 185   ·   Reader Settings", size: 14.5, weight: 500 },
  { role: "Chapter Links", token: "--type-chapter", spec: "13.5–15px · lh 1.40 · tabular-nums", sample: "Chapter 200  ·  20 of 20 available  ·  Updated 3h ago", size: 14, weight: 500 },
  { role: "Metadata & Badges", token: "--type-meta", spec: "12–13.5px (zero sub-12px labels) · lh 1.42", sample: "Manhwa  ·  Ongoing  ·  Action · Fantasy  ·  96% Positive (14 reviews)", size: 12.5, weight: 500 },
];

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const scaleSvg = SCALE_ROWS.map((r, i) => {
  const y = 178 + i * 64;
  return `
    <g transform="translate(56, ${y})">
      <line x1="0" y1="52" x2="1080" y2="52" stroke="#232833" stroke-width="1"/>
      <text x="0" y="18" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="14" font-weight="600">${esc(r.role)}</text>
      <text x="0" y="38" fill="#F2705C" font-family="JetBrains Mono, Consolas, monospace" font-size="12">${esc(r.token)} · ${esc(r.spec)}</text>
      <text x="390" y="30" fill="#F2F3F5" font-family="Georgia, Inter, serif" font-size="${Math.min(r.size, 32)}" font-weight="${r.weight}">${esc(r.sample)}</text>
    </g>`;
}).join("");

const themeCardsSvg = THEMES.map((t, idx) => {
  const col = idx % 4;
  const row = Math.floor(idx / 4);
  const x = 1200 + col * 336;
  const y = 166 + row * 214;
  return `
    <g transform="translate(${x}, ${y})">
      <rect width="320" height="198" rx="14" fill="${t.surf}" stroke="${t.border}" stroke-width="1.5"/>
      <rect x="14" y="14" width="292" height="32" rx="8" fill="${t.bg}" stroke="${t.border}" stroke-width="1"/>
      <circle cx="28" cy="30" r="5" fill="${t.accent}"/>
      <text x="42" y="34" fill="${t.fg}" font-family="Inter, Segoe UI, sans-serif" font-size="12.5" font-weight="600">${esc(t.name)}</text>
      <text x="296" y="34" text-anchor="end" fill="${t.muted}" font-family="JetBrains Mono, Consolas, monospace" font-size="11">${esc(t.id)}</text>

      <text x="16" y="76" fill="${t.accent}" font-family="Inter, Segoe UI, sans-serif" font-size="12" font-weight="600">${esc(t.display)} + ${esc(t.ui)}</text>
      <text x="16" y="108" fill="${t.fg}" font-family="${esc(t.display)}, Georgia, Segoe UI, serif" font-size="21" font-weight="600">${esc(t.sample)}</text>
      <text x="16" y="134" fill="${t.muted}" font-family="Inter, Segoe UI, sans-serif" font-size="13">${esc(t.world)} · Ch. 181–200</text>

      <rect x="16" y="150" width="124" height="32" rx="8" fill="${t.accent}"/>
      <text x="78" y="170" text-anchor="middle" fill="${t.bg === '#F7F5F0' || t.bg === '#F3EAD8' || t.bg === '#EFF1F5' || t.bg === '#F7F0E2' ? '#FFFFFF' : '#0D0E11'}" font-family="Inter, Segoe UI, sans-serif" font-size="12.5" font-weight="600">Resume Ch. 185</text>
      <text x="302" y="171" text-anchor="end" fill="${t.fg}" font-family="JetBrains Mono, Consolas, monospace" font-size="13" font-weight="600">14,280 Qi</text>
    </g>`;
}).join("");

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="2600" height="2020" viewBox="0 0 2600 2020">
  <rect width="2600" height="2020" fill="#090A0D"/>

  <!-- Top Studio Title Header -->
  <rect x="40" y="32" width="2520" height="96" rx="16" fill="#12141A" stroke="#262B36"/>
  <text x="72" y="74" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="28" font-weight="700">MommyScans (vnrscans.com) — 19-Theme Editorial Typography &amp; Responsive Scale Library</text>
  <text x="72" y="104" fill="#969DAB" font-family="Inter, Segoe UI, sans-serif" font-size="14">Figma File: figma.com/design/1BKx9s5p9kiWfXGtO4PSap  ·  Self-Hosted Variable WOFF2 (Active-Theme Lazy @font-face)  ·  WCAG 2.2 AA &amp; 200% Zoom Verified  ·  Zero Sub-12px Functional Labels</text>

  <!-- Left Column: 12 Semantic Responsive clamp() Text Styles -->
  <rect x="40" y="148" width="1120" height="820" rx="18" fill="#111319" stroke="#242934"/>
  <text x="56" y="168" fill="#969DAB" font-family="JetBrains Mono, Consolas, monospace" font-size="12" font-weight="600">01 · SEMANTIC FLUID TYPE RAMP (rem + clamp(), max &lt;= 2.5x min for WCAG 1.4.4 200% Zoom)</text>
  ${scaleSvg}

  <!-- Bottom-Left: Desktop & Mobile Component Specimens + Multilingual CJK/Devanagari Proof -->
  <rect x="40" y="992" width="1120" height="984" rx="18" fill="#111319" stroke="#242934"/>
  <text x="64" y="1032" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="22" font-weight="600">02 · Component States, Multilingual Script Coverage &amp; Reader HUD Ergonomics</text>

  <!-- Desktop Reader & Chapter List Specimen (700px) -->
  <g transform="translate(64, 1060)">
    <rect width="660" height="410" rx="14" fill="#151821" stroke="#2A2F3A"/>
    <text x="24" y="36" fill="#F2705C" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600">Series Detail &amp; Tabular Chapter Rows (1440px Desktop Specimen)</text>
    <text x="24" y="80" fill="#F2F3F5" font-family="Georgia, serif" font-size="34" font-weight="700">Return of the Blossoming Blade</text>
    <text x="24" y="108" fill="#C8CDD8" font-family="Inter, Segoe UI, sans-serif" font-size="14">화산귀환  ·  華山歸還  ·  Manhwa · Ongoing · Ch. 1–152 available</text>
    <text x="24" y="138" fill="#C8CDD8" font-family="Inter, Segoe UI, sans-serif" font-size="14.5">
      <tspan x="24" dy="0">When Chung Myung, thirteenth disciple of the Mount Hua Sect,</tspan>
      <tspan x="24" dy="22">awakens a century after defeating the Heavenly Demon, his sect lies in ruins.</tspan>
    </text>

    <!-- Chapter rows (14px-15px legible links + tabular numerals) -->
    <rect x="24" y="172" width="612" height="46" rx="10" fill="#1C202B" stroke="#2D3342"/>
    <text x="40" y="200" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="14.5" font-weight="600">Chapter 152 · Plum Blossoms in Winter</text>
    <text x="618" y="200" text-anchor="end" fill="#969DAB" font-family="JetBrains Mono, Consolas, monospace" font-size="13">MommyScans · 2h ago</text>

    <rect x="24" y="228" width="612" height="46" rx="10" fill="#1C202B" stroke="#2D3342"/>
    <text x="40" y="256" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="14.5" font-weight="600">Chapter 151 · Sword of the Twenty-Four Petals</text>
    <text x="618" y="256" text-anchor="end" fill="#969DAB" font-family="JetBrains Mono, Consolas, monospace" font-size="13">MommyScans · 6d ago</text>

    <!-- Reader HUD Pill Controls (upgraded from 9-10px to 13.5-14.5px) -->
    <rect x="24" y="296" width="612" height="90" rx="12" fill="#0D0E11" stroke="#2A2F3A"/>
    <text x="40" y="324" fill="#969DAB" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600">Reader HUD Controls (Upgraded 13.5–15px Controls · Zero 9–10px Micro-Labels)</text>
    <rect x="40" y="338" width="138" height="36" rx="8" fill="#C93A28"/>
    <text x="109" y="361" text-anchor="middle" fill="#FFFFFF" font-family="Inter, Segoe UI, sans-serif" font-size="13.5" font-weight="600">Vertical Strip</text>
    <rect x="188" y="338" width="138" height="36" rx="8" fill="#1C1F26" stroke="#2A2F3A"/>
    <text x="257" y="361" text-anchor="middle" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="13.5" font-weight="500">Single Page</text>
    <rect x="336" y="338" width="152" height="36" rx="8" fill="#1C1F26" stroke="#2A2F3A"/>
    <text x="412" y="361" text-anchor="middle" fill="#F2F3F5" font-family="JetBrains Mono, Consolas, monospace" font-size="13.5" font-weight="500">Ch. 152 · 18/20</text>
  </g>

  <!-- Mobile 390px Frame -->
  <g transform="translate(748, 1060)">
    <rect width="388" height="410" rx="22" fill="#0D0E11" stroke="#2E3442" stroke-width="2"/>
    <text x="24" y="36" fill="#969DAB" font-family="JetBrains Mono, Consolas, monospace" font-size="12">Mobile 390px · Compact Hierarchy</text>
    <text x="24" y="78" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="32" font-weight="700">Beyond Every Page</text>
    <text x="24" y="106" fill="#C8CDD8" font-family="Inter, Segoe UI, sans-serif" font-size="14.5">Curated manhwa, manga &amp; novels synced everywhere.</text>
    <rect x="24" y="130" width="164" height="42" rx="10" fill="#C93A28"/>
    <text x="106" y="156" text-anchor="middle" fill="#FFFFFF" font-family="Inter, Segoe UI, sans-serif" font-size="14" font-weight="600">Explore Library</text>
    <rect x="198" y="130" width="166" height="42" rx="10" fill="#161922" stroke="#2A2F3A"/>
    <text x="281" y="156" text-anchor="middle" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="14" font-weight="600">Resume · Ch. 185</text>

    <rect x="24" y="192" width="340" height="194" rx="14" fill="#14161B" stroke="#2A2F3A"/>
    <text x="40" y="222" fill="#F2705C" font-family="Inter, Segoe UI, sans-serif" font-size="12.5" font-weight="600">Manhwa · Completed · Ch. 181–200</text>
    <text x="40" y="254" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="20" font-weight="700">Solo Leveling</text>
    <text x="40" y="280" fill="#969DAB" font-family="Inter, Segoe UI, sans-serif" font-size="13.5">Action · Adventure · Fantasy</text>
    <rect x="40" y="326" width="148" height="40" rx="9" fill="#C93A28"/>
    <text x="114" y="351" text-anchor="middle" fill="#FFFFFF" font-family="Inter, Segoe UI, sans-serif" font-size="14" font-weight="600">Resume Ch. 185</text>
  </g>

  <!-- Multilingual, Tabular Leaderboard & Novel Prose Specimen -->
  <g transform="translate(64, 1494)">
    <rect width="1072" height="456" rx="14" fill="#151821" stroke="#2A2F3A"/>
    <text x="28" y="38" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="18" font-weight="600">Multilingual Optical Fallback, Tabular Numerals &amp; Independent Novel Prose</text>

    <text x="28" y="76" fill="#C8CDD8" font-family="Inter, Segoe UI, sans-serif" font-size="16">Korean: 나 혼자만 레벨업 · 전지적 독자 시점 · 화산귀환   |   Japanese: 葬送のフリーレン · とんがり帽子のアトリエ   |   Nepali/Devanagari: मम्मी स्क्यान्स आर्काइभ</text>
    <text x="28" y="106" fill="#969DAB" font-family="Inter, Segoe UI, sans-serif" font-size="14">Long Title Overflow Stress Test: My Life as an Internet Novel: Surviving as the Villainess's Younger Sister in the Imperial Academy Library</text>

    <!-- Tabular Numerals Leaderboard & VIP Pricing Table -->
    <rect x="28" y="130" width="500" height="296" rx="12" fill="#0F1117" stroke="#262B36"/>
    <text x="48" y="162" fill="#F2705C" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600">Aligned Tabular Numerals (Rank · Level · Qi · VIP Pricing)</text>
    <text x="48" y="200" fill="#F2F3F5" font-family="JetBrains Mono, Consolas, monospace" font-size="15">#01   MommyScans          Lv. 100     128,450 Qi</text>
    <text x="48" y="234" fill="#C8CDD8" font-family="JetBrains Mono, Consolas, monospace" font-size="15">#02   ChronicleKeeper     Lv.  64      41,200 Qi</text>
    <text x="48" y="268" fill="#C8CDD8" font-family="JetBrains Mono, Consolas, monospace" font-size="15">#03   JadeArchivist       Lv.  51      22,850 Qi</text>
    <line x1="48" y1="292" x2="508" y2="292" stroke="#242934"/>
    <text x="48" y="326" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="15" font-weight="600">Jade Insignia VIP</text>
    <text x="508" y="326" text-anchor="end" fill="#34D399" font-family="JetBrains Mono, Consolas, monospace" font-size="18" font-weight="700">$1.00 / mo</text>
    <text x="48" y="362" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="15" font-weight="600">Crimson Regent VIP</text>
    <text x="508" y="362" text-anchor="end" fill="#FB7185" font-family="JetBrains Mono, Consolas, monospace" font-size="18" font-weight="700">$2.50 / mo</text>
    <text x="48" y="398" fill="#F2F3F5" font-family="Inter, Segoe UI, sans-serif" font-size="15" font-weight="600">Sovereign of the Archive</text>
    <text x="508" y="398" text-anchor="end" fill="#FBBF24" font-family="JetBrains Mono, Consolas, monospace" font-size="18" font-weight="700">$4.00 / mo</text>

    <!-- Novel Reader Adjustable Prose Card -->
    <rect x="552" y="130" width="492" height="296" rx="12" fill="#FAF4E8" stroke="#CFBE9E"/>
    <text x="576" y="162" fill="#8F2F20" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600">Novel Reader Prose (17–22px · lh 1.65–1.85 · Independent User Controls)</text>
    <text x="576" y="204" fill="#2B2118" font-family="Georgia, Lora, serif" font-size="22" font-weight="600">Chapter 14 · The Silent Library</text>
    <text x="576" y="236" fill="#2B2118" font-family="Georgia, Lora, serif" font-size="16">
      <tspan x="576" dy="0">“There are three ways to survive in a ruined world,”</tspan>
      <tspan x="576" dy="27">the screen murmured in the dark carriage. “Yet one</tspan>
      <tspan x="576" dy="27">certainty remains: whoever reads these lines survives.”</tspan>
    </text>
    <text x="576" y="336" fill="#4A3A2B" font-family="Georgia, Lora, serif" font-size="16">
      <tspan x="576" dy="0">Outside the window, the Han River bridge fractured</tspan>
      <tspan x="576" dy="27">into silver shards against the winter sky.</tspan>
    </text>
    <text x="576" y="402" fill="#655340" font-family="JetBrains Mono, Consolas, monospace" font-size="12">Font: Lora / Source Serif / Inter · Size: 19px · lh: 1.80</text>
  </g>

  <!-- Right Column: All 19 Actual Theme Typography Specimens -->
  <text x="1200" y="152" fill="#969DAB" font-family="JetBrains Mono, Consolas, monospace" font-size="12" font-weight="600">03 · ALL 19 ACTUAL CODEBASE THEMES — COORDINATED DISPLAY + UI + TABULAR NUMERAL PAIRINGS</text>
  ${themeCardsSvg}
</svg>`;

const outFile = path.resolve("docs/design/typography-figma-library.svg");
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, svg, "utf8");
console.log("Generated", outFile, svg.length, "bytes");
