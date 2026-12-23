# VNRScans UI & Competitive Reference Audit

> **Branch:** `redesign/editorial-platform-2026-12`  
> **Figma Design File:** https://www.figma.com/design/95S8q5eCrL9QwHdvGdWWhV  
> **Baseline vs After Screenshots:** [`docs/ui/screenshots/before/`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/ui/screenshots/before/) · [`docs/ui/screenshots/after/`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/ui/screenshots/after/)

---

## 1. Competitive & Directory Research Summary

Directory checks via **EverythingMoe** (`manga` and `manhwa` sections) plus public UI patterns from six established reading platforms:

| Reference | Strongest Patterns Observed | Adapted for VNRScans |
|---|---|---|
| **WEBTOON** | Instant vertical-scroll reading entry, clear episode numbering, uncluttered mobile bottom bar | Kept floating mobile bottom nav focused on 5 essential destinations with `44px` tap targets |
| **Tapas** | Crisp compact format/genre tags and clean typography over thumbnails | Restrained single format badge + rating pill (only when `> 0`) on `SeriesCard` |
| **MANGA Plus** | Editorial dark-neutral contrast, high visual hierarchy on featured artwork, clear chapter order | Adopted **Obsidian** neutral graphite canvas (`#0D0E11`) with single vermilion accent (`#C93A28`) |
| **VIZ** | Compact metadata grids, clean horizontal discovery rails, reliable series-to-reader flow | `Barlow Condensed` display headlines paired with `Inter` UI metadata and `tabular-nums` |
| **BookWalker** | Clear print-style cover grids and subtle hairline framing instead of heavy card shadows | Flat `1px` `--border` card frames on `SeriesCard` and removed dark hover overlays obscuring art |
| **Kobo** | Comfortable sepia/paper reading presets that keep prose/pages readable without harsh glare | Added **Paper Light**, **Manga Sepia**, **Catppuccin Latte**, and independent Reader Background presets |

*Research note:* Only public, lawful UI patterns were studied; no third-party chapters, artwork, CSS, or proprietary code were copied.

---

## 2. Before-Redesign Issues Identified (from Screenshots & Code Audit)

| Severity | Issue Found | Evidence | Resolution |
|---|---|---|---|
| **P0 (Critical)** | `CookieConsentBanner` overlapped `MobileBottomNav` icons on `390px` mobile | `before/home-mobile-390.png` | Repositioned compact banner above bottom nav (`bottom-[calc(5.15rem+env(safe-area-inset-bottom,0px))] lg:bottom-4 lg:right-4`) using semantic tokens |
| **P1 (High)** | Light-mode CSS was hardcoded only to `html[data-color-theme="clean-paper"]` | `src/styles.css` | Generalized to `html[data-theme-mode="light"]` driven by CSS variables so **Paper Light**, **Manga Sepia**, and **Catppuccin Latte** all render with WCAG AA parity |
| **P1 (High)** | 4 theme contrast failures `< 4.5:1` (`obsidian`/`midnight-oled` button text, `nord-frost`/`gruvbox` danger text) | `verify-themes-contrast.mjs` | Adjusted `#D94330` → `#C93A28`, `#E07A84` → `#F29BA3`, `#FB4934` → `#FC7464` → **`18/18` pass** |
| **P1 (High)** | Semantic status colors (`emerald`, `sky`, `amber`, `red`) collapsed into brand accent | `src/styles.css` | Bound `emerald`/`green` → `--status-success`, `sky`/`blue` → `--status-info`, `amber`/`yellow` → `--status-warning`, `red`/`rose` → `--status-danger` |
| **P1 (High)** | Broken artwork in local `next start` showed raw browser broken-image icons | `before/browse-desktop-1440.png` | Updated `OptimizedImage.tsx` to reset error state on `src` change and render a clean `BookOpen` + title fallback card |
| **P2 (Medium)** | Visual clutter on default hero: `Caveat` tilted cursive signature, pulsing typewriter cursor, glowing CTA shadow, unused font loads | `before/home-desktop-1440.png`, `layout.tsx` | Removed `Montserrat`, `Caveat`, and render-blocking CDN `OpenDyslexic` `@import`; switched hero to `Barlow Condensed` + crisp primary/secondary CTAs |
| **P2 (Medium)** | `SeriesCard` dark hover overlay obscured cover art | `SeriesCard.tsx` | Removed full dark hover overlay; clean 2:3 cover art with title and chapter count below |
| **P2 (Medium)** | Hardcoded fake `DEMO_SERIES` counts (`5`, `25`) in `SimpleSidenav` | `SimpleSidenav.tsx` | Removed fake counts; added `System Auto` + **Curated (10)** / **Classic (8)** theme groups |
| **P2 (Medium)** | Missing accessible skip link & keyboard focus ring parity | `layout.tsx`, `styles.css` | Added `.skip-link` → `<main id="main-content" tabIndex={-1}>` and global `:focus-visible` outline |

---

## 3. Before vs After Visual Highlights

- **`home-mobile-390.png`:** Cookie banner now floats cleanly above the 5-icon mobile navigation pill with zero overlap.
- **`browse-desktop-1440.png`:** Crisp `SeriesCard` grid with graceful `BookOpen` fallback cards when R2 `/media/*` is unavailable locally.
- **`theme-obsidian-home.png` / `theme-paper-light-home.png` / `theme-manga-sepia-home.png` / `theme-catppuccin-latte-home.png` / `theme-nord-frost-home.png` / `theme-catppuccin-mocha-home.png` / `theme-gruvbox-home.png`:** Verified clean contrast, zero neon glow, distinct info/warning/accent hues, and consistent semantic surfaces across both dark and light modes.
- **Note on default `home-desktop-1440.png`:** Local Playwright still received `christmas-noir` from the live Supabase `public.site_settings` table when `/api/site-settings` hydrated; the live database was intentionally left untouched pending user approval. Once the admin switches the site default to **Obsidian** in `/admin/settings`, first-time visitors will land on the `Obsidian` view shown in `theme-obsidian-home.png`.
