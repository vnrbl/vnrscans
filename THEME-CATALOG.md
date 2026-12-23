# VNRScans Theme Catalog (18 Themes)

Every theme in [`src/config/themes.ts`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/config/themes.ts) is verified against **WCAG 2.2 AA (`>= 4.5:1`)** across 12 foreground/background/status pairings by [`scripts/ui/verify-themes-contrast.mjs`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/scripts/ui/verify-themes-contrast.mjs).

Raw verification output: [`docs/ui/theme-contrast.json`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/ui/theme-contrast.json)  
Exported W3C DTCG tokens: [`design/tokens/themes.tokens.json`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/design/tokens/themes.tokens.json)

**Summary:** `checked=18 passed=18 failed=0`

---

## 1. Curated Themes (10)

| Theme | Key | Mode | `fg / bg` | `muted / surface` | `onAccent / accent` | `accentText / surface` | Min Status Ratio |
|---|---|---:|---:|---:|---:|---:|---:|
| **Obsidian** *(Default)* | `obsidian` | dark | `17.38` | `6.64` | `5.10` | `6.25` | `6.54` (danger) |
| **Midnight OLED** | `midnight-oled` | dark | `18.08` | `6.80` | `5.10` | `6.79` | `7.11` (danger) |
| **Paper Light** | `paper-light` | light | `16.12` | `6.49` | `5.94` | `6.90` | `6.47` (danger) |
| **Manga Sepia** | `manga-sepia` | light | `13.18` | `6.69` | `7.03` | `7.39` | `6.25` (warning) |
| **Nord Frost** | `nord-frost` | dark | `10.84` | `6.11` | `7.98` | `6.30` | `5.27` (danger) |
| **Catppuccin Mocha** | `catppuccin-mocha` | dark | `11.34` | `6.82` | `9.23` | `8.59` | `6.56` (danger) |
| **Catppuccin Latte** | `catppuccin-latte` | light | `9.69` | `6.27` | `6.43` | `7.49` | `5.79` (warning) |
| **Dracula** | `dracula` | dark | `14.81` | `6.94` | `7.03` | `7.18` | `5.68` (danger) |
| **Tokyo Night** | `tokyo-night` | dark | `11.47` | `6.39` | `7.16` | `7.50` | `5.95` (danger) |
| **Gruvbox** | `gruvbox` | dark | `11.95` | `6.39` | `6.61` | `8.69` | `5.48` (info) |

## 2. Preserved Classic Themes (8)

| Theme | Key | Mode | `fg / bg` | `muted / surface` | `onAccent / accent` | `accentText / surface` | Min Status Ratio |
|---|---|---:|---:|---:|---:|---:|---:|
| **Mommy's Default** | `atsu-default` | dark | `17.53` | `7.04` | `6.46` | `7.88` | `6.52` (danger) |
| **Christmas Noir** | `christmas-noir` | dark | `18.97` | `8.03` | `4.70` | `6.79` | `6.79` (danger) |
| **Obsidian Violet** | `obsidian-violet` | dark | `19.22` | `7.60` | `5.06` | `7.27` | `6.95` (danger) |
| **Midnight Cyan** | `midnight-cyan` | dark | `18.79` | `8.06` | `10.62` | `12.91` | `6.76` (danger) |
| **Crimson Noir** | `crimson-noir` | dark | `18.31` | `7.73` | `4.70` | `7.15` | `7.15` (danger) |
| **Murim Jade** | `murim-jade` | dark | `18.84` | `8.01` | `7.45` | `9.60` | `6.67` (danger) |
| **Solar Amber** | `solar-amber` | dark | `19.19` | `8.06` | `8.80` | `11.27` | `6.80` (danger) |
| **Monochrome Studio** | `monochrome-studio` | dark | `19.06` | `7.29` | `15.68` | `17.00` | `6.76` (danger) |

---

## 3. Contrast Adjustments Applied During Audit

Initial automated check flagged 4 failures that were corrected in `src/config/themes.ts`:
- `obsidian` & `midnight-oled`: darkened `accentHex` `#D94330` → `#C93A28` (`onAccentOnAccent`: `4.38:1` → `5.10:1`)
- `nord-frost`: lightened `status.danger` `#E07A84` → `#F29BA3` (`dangerOnSurface`: `3.84:1` → `5.27:1`)
- `gruvbox`: lightened `status.danger` `#FB4934` → `#FC7464` (`dangerOnSurface`: `4.29:1` → `5.49:1`)

---

## 4. System / Auto Mode & Pre-Paint Sync

- `themeMode: "system"` tracks `window.matchMedia("(prefers-color-scheme: dark)")` live and maps:
  - Dark OS → `obsidian`
  - Light OS → `paper-light`
- The synchronous `<head>` script in `src/app/layout.tsx` applies all CSS variables (`--background`, `--surface-*`, `--foreground`, `--accent-*`, `--status-*`, `--reader-canvas-bg`), `data-color-theme`, `data-theme-mode`, `color-scheme`, and `accent-color` before first paint to prevent theme flash on reload.
- `ChristmasThemeOverlay` (snowfall/garland) is strictly gated to `settings.themeMode !== "system" && settings.colorTheme === "christmas-noir"`.

---

## 5. Independent Reader Background Presets

Available in **Settings → Reading / Appearance** and the in-reader **HUD**:

| Mode | Label | Background | Text |
|---|---|---|---|
| `theme` | Match Theme | `var(--background)` | `var(--foreground)` |
| `black` | OLED Black | `#000000` | `#ECEEF2` |
| `graphite` | Graphite | `#14161B` | `#ECEEF2` |
| `sepia` | Warm Paper | `#F3EAD8` | `#2B2118` |
| `white` | Clean White | `#FAF9F7` | `#18191D` |

Reader panel artwork stays strictly untinted (`filter: none; color-scheme: normal;`) regardless of active site theme or reader background.

---

## 6. Legacy Theme Alias Migration

Handled automatically by `migrateThemeKey()` in `src/config/themes.ts` and the pre-paint `<head>` script:

| Legacy Stored Key | Resolves To |
|---|---|
| `pure-oled` | `midnight-oled` |
| `clean-paper` | `paper-light` |
| `mommy-default` | `atsu-default` |
| Unknown / invalid | `obsidian` |
