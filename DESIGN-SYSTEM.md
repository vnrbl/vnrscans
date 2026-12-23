# VNRScans Design System

> **Figma Design File:** https://www.figma.com/design/95S8q5eCrL9QwHdvGdWWhV  
> *Note on Figma Starter plan structure:* The Starter tier allows up to 3 pages and 1 variable mode per collection. All redesign sections are organized cleanly across 3 structured pages with 25 WEB-syntax Figma Variables and 7 Auto Layout Main Components:
> - **Page 01 — Research, Audit & Brand Directions** (`1:33`, 1680×1224px)
> - **Page 02 — Design System & Themes** (`1:105`, 1680×1323px — Buttons, SeriesCard 2:3, ChapterRow, 10 curated theme previews, handoff notes)
> - **Page 03 — Screens, Reader & Prototype** (`2:2`, 2600×981px — Desktop 1440px Home, Tablet 768px Browse, Mobile 390px Home, Reader Experience, interactive flow map)

---

## 1. Visual Direction — Editorial Dark (Selected)

Selected over **Clean Library** and **Cinematic Discovery** for high-frequency manga/manhwa/manhua reading:
- **Artwork first:** UI chrome frames covers and chapter panels rather than competing with neon glows, blurred overlays, or tilted script accents.
- **Restrained surfaces:** Stepped graphite ladder (`#0D0E11` → `#14161B` → `#1C1F26` → `#252932`) with crisp 1px borders (`#2A2F3A`) and zero ambient blur clutter.
- **Single editorial accent:** Vermilion (`#C93A28` for fills / `#F2705C` for text on dark) draws attention to primary reading CTAs and active states.
- **Independent semantic statuses:** Success, Info, Warning, and Danger maintain fixed WCAG-compliant hues across themes instead of collapsing into the brand accent.

---

## 2. Token Files & Single Source of Truth

| Artifact | Purpose |
|---|---|
| [`src/config/themes.ts`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/config/themes.ts) | Canonical 18-theme definitions (10 curated + 8 preserved classic), `READER_BACKGROUND_PRESETS`, and `migrateThemeKey()` |
| [`design/tokens/vnrscans.tokens.json`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/design/tokens/vnrscans.tokens.json) | W3C DTCG base tokens (typography, 4/8px spacing, radii, breakpoints, z-index, motion) |
| [`design/tokens/themes.tokens.json`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/design/tokens/themes.tokens.json) | Exported W3C DTCG token map for all 18 color themes |
| [`docs/ui/theme-contrast.json`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/ui/theme-contrast.json) | Automated WCAG 2.2 AA contrast verification output (`18/18` passed) |
| [`src/app/layout.tsx`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/app/layout.tsx) | Synchronous pre-paint `<head>` script applying all 18 themes, `themeMode: "system"`, and legacy aliases with zero flash |
| [`src/styles.css`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/styles.css) | Semantic Tailwind v4 token mapping, `html[data-theme-mode="light"]` parity, `.skip-link`, `:focus-visible`, zero-tint reader rule |

---

## 3. Typography

Loaded via self-hosted `next/font/google` in `src/app/layout.tsx` (removed unused `Montserrat`, `Caveat`, and render-blocking CDN `OpenDyslexic` `@import`):

| Role | Font Family | CSS Variable | Usage |
|---|---|---|---|
| **Display** | Barlow Condensed (`500/600/700`) | `--font-barlow-condensed` / `--font-display` | Hero headlines, page headings, section titles |
| **UI / Body** | Inter (`400–700`) | `--font-inter` | Navigation, metadata, cards, descriptions, buttons |
| **Novel Serif** | Lora | `--font-lora` | Novel reader preset |
| **Novel Clean** | Roboto | `--font-roboto` | Novel reader preset |
| **Mono / Counters** | JetBrains Mono | `--font-jetbrains-mono` | Chapter numbers, rank badges, ratings (`tabular-nums`) |

---

## 4. Spacing, Radii & Breakpoints

- **Spacing scale:** 4px base (`4`, `8`, `12`, `16`, `20`, `24`, `32`, `40`, `48`, `64`).
- **Corner radii:** `sm` `4px` (badges), `md` `6px` (chips), `lg` `8px` (buttons, inputs, `SeriesCard`), `xl` `12px` (panels, popovers), `2xl` `16px` (settings containers), `full` `9999px` (mobile nav pill, avatars).
- **Breakpoints:** `360px` (compact mobile), `390px` (standard mobile), `768px` (tablet portrait), `1024px` (tablet landscape / desktop sidenav breakpoint), `1440px` (desktop), `1920px` (widescreen).
- **Z-index ladder:** base `0` → sticky `30` → nav `40` → drawer `50` → cookie banner `60` → modal `100` → skip-link `99999`.

---

## 5. Core Components Updated

- **`SeriesCard` (`src/components/SeriesCard.tsx`):** Art-first 2:3 cover card (`rounded-lg`, hairline `--border`), removed dark hover overlay that obscured artwork, single format badge + rating pill only when `rating_average > 0`, clean title & chapter/status line below.
- **`OptimizedImage` (`src/components/OptimizedImage.tsx`):** Shared singleton `IntersectionObserver`, resets error state when `src` changes, renders graceful `BookOpen` fallback tile instead of raw broken browser icons.
- **`HiveEditorialHero` (`src/components/home/HiveEditorialHero.tsx`):** `Barlow Condensed` display headline, removed tilted `Caveat` signature, typewriter cursor pulse, and neon button glow; clean genre/chapter strip and primary/secondary CTAs; light/dark theme-mode aware.
- **`SimpleSidenav` & `Navbar`:** Semantic token surfaces, removed fake `DEMO_SERIES` hardcoded count badges, upgraded theme popover with `System Auto` + **Curated (10)** / **Classic (8)** groups + live canvas/surface/accent chips.
- **`MobileBottomNav` & `CookieConsentBanner`:** Fixed critical mobile overlap by positioning the compact consent banner cleanly above the floating bottom nav (`bottom-[calc(5.15rem+env(safe-area-inset-bottom,0px))] lg:bottom-4 lg:right-4`).
- **Appearance Settings & Reader HUD:** Visual mini UI preview cards for all 18 themes, `System Auto` toggle, and 5 independent **Reader Background** presets (`Match Theme`, `OLED Black`, `Graphite`, `Warm Paper`, `Clean White`).

---

## 6. CSS, Accessibility & Artwork Rules

1. **Zero artwork tinting:** `.reader-page-container img` resets `color-scheme: normal; filter: none;` so switching to `Paper Light`, `Manga Sepia`, or `Dracula` never tints manga/manhwa panels. Optional eye-comfort filters apply only when explicitly toggled by the reader.
2. **Keyboard & focus:** Visible skip link (`#main-content`), global `:focus-visible` outline (`2px solid var(--accent-text)`), and `data-reduced-motion="true"` parity with `@media (prefers-reduced-motion: reduce)`.
3. **Cross-browser scrollbars:** Standard `scrollbar-width` / `scrollbar-color` with `@supports not (scrollbar-color: auto)` WebKit fallback.
4. **Light mode parity:** All light-theme rules target `html[data-theme-mode="light"]` driven by CSS variables, covering `paper-light`, `manga-sepia`, and `catppuccin-latte` identically.
