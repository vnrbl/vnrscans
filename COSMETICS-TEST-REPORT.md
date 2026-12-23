# VNRScans Cosmetics & Achievements — Verification & Test Report

> **Branch:** `feat/collectibles-cosmetics-achievements-2026-12`
> **Test Date:** 2026-12-23
> **Production Deploy Status:** **NOT deployed** (`cf:app:deploy` intentionally held pending user approval)
> **Live Migration Status:** **NOT applied** (`20261224100000_collectible_cosmetics_and_achievements.sql` intentionally held pending user approval)

---

## 1. Automated Verification Summary

| Check | Command | Expected | Observed | Status |
| --- | --- | --- | --- | --- |
| Cosmetics & Achievements tests | `npm run test:cosmetics` | All pass | **`11/11` pass, `0` fail** (`213.08ms`) | PASS |
| Security regression suite | `npm run test:security` | All pass | **`67/67` pass, `0` fail** (`657.76ms`) | PASS |
| TypeScript strict check | `npx tsc --noEmit` | Exit `0` | Exit **`0`** (`TSC=0`) | PASS |
| ESLint (modified files) | `npx eslint src/app/api/cosmetics/sync-progress/route.ts src/components/profile/DiscordAtsuProfile.tsx` | `0` errors | **`0` errors**, `9` pre-existing `@typescript-eslint/no-explicit-any` warnings (`ESLINT=0`) | PASS |
| Clean Next.js production build | `Remove-Item -Recurse -Force .next; npm run build` (and incremental rebuild after `8f59cf7`) | Exit `0` | Exit **`0`**, `136/136` static pages generated (`NEXT_BUILD=0`) | PASS |
| Cloudflare Workers bundle build | `npm run cf:app:build` | Exit `0` | Exit **`0`**, `.open-next\worker.js` generated (`CF_BUILD=0`) | PASS |

### What `npm run test:cosmetics` Covered (`11/11`)
- `countUniqueCompletedChapters` deduplicates retries, scan sources, and partial reads.
- Legacy v1 unlocks preserve original dates and cannot be newly unlocked.
- Future-catalog milestones never unlock falsely on empty or small stats.
- Measured rarity is suppressed when `totalUsers < MIN_USERS_FOR_MEASURED_RARITY` (`25`).
- Repeated evaluation is strictly idempotent.
- Default cosmetics are always eligible for anonymous/new users.
- VIP tier hierarchy strictly gates `Jade Insignia`, `Crimson Regent`, `Sovereign of the Archive`, and the shared Patron Seal.
- Expired VIP gracefully strips subscription-only equipped cosmetics while keeping achievement items.
- Reserved staff labels cannot be impersonated by decorative cosmetics.
- Revoked entitlements override achievement or VIP eligibility.
- All `27` collectible SVG assets are sanitized, valid, and contain zero executable content or external URLs (beyond standard `xmlns="http://www.w3.org/2000/svg"`).

---

## 2. Playwright Local Runtime & Visual Inspection (Port `3012`)

Captured against production `next start -H 127.0.0.1 -p 3012` using local Chromium (`chromium-1259`) with `reducedMotion: "reduce"`. Server cleanly stopped after capture.

| Screenshot | Route | Viewport / Theme | HTTP | Final URL | `overflowX` | Cosmetic SVGs Loaded | Notes |
| --- | --- | --- | ---: | --- | --- | --- | --- |
| [vip-desktop-obsidian.png](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/cosmetics/screenshots/vip-desktop-obsidian.png) | `/vip` | `1440×900` / `obsidian` | `200` | `/vip` | `false` | **`7/7`** (`complete: true`) | Clean layout; `bgColor: rgb(13, 14, 17)`. Zero broken images. |
| [vip-desktop-paper-light.png](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/cosmetics/screenshots/vip-desktop-paper-light.png) | `/vip` | `1440×900` / `paper-light` | `200` | `/vip` | `false` | **`7/7`** (`complete: true`) | High-contrast light parity (`bgColor: rgb(247, 245, 240)`). Zero broken images. |
| [vip-mobile-obsidian.png](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/cosmetics/screenshots/vip-mobile-obsidian.png) | `/vip` | `390×844` / `obsidian` | `200` | `/vip` | `false` | **`7/7`** (`complete: true`) | Re-verified after eager medallion fix (`8f59cf7`). Footer background `.webp` was lazy-loaded below fold. |
| [badges-desktop-obsidian.png](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/cosmetics/screenshots/badges-desktop-obsidian.png) | `/profile/badges` | `1440×900` / `obsidian` | `200` | `/auth` | `false` | n/a (auth redirect) | Correctly gated unauthenticated access to `/auth`. |
| [profile-desktop-obsidian.png](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/cosmetics/screenshots/profile-desktop-obsidian.png) | `/profile` | `1440×900` / `obsidian` | `200` | `/auth` | `false` | n/a (auth redirect) | Correctly gated unauthenticated access to `/auth`. |
| [admin-cosmetics-desktop.png](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/docs/cosmetics/screenshots/admin-cosmetics-desktop.png) | `/admin/cosmetics` | `1440×900` / `obsidian` | `200` | `/auth` | `false` | n/a (auth redirect) | Correctly gated unauthenticated access to `/auth`. |

### Issue Caught & Fixed During Visual QA
- **First Capture (`vip-mobile-obsidian.png`):** The 4 below-the-fold `badge-vip-*.svg` medallions inside `AchievementBadgeMedallion` had `loading="lazy"`, so they did not paint before scrolling on `390px` mobile.
- **Fix (`8f59cf7`):** Switched `AchievementBadgeMedallion` in [src/components/cosmetics/CosmeticArt.tsx](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/components/cosmetics/CosmeticArt.tsx) to `loading="eager"`, rebuilt Next.js + OpenNext Workers (`NEXT_BUILD=0`, `CF_BUILD=0`), and re-captured — all `7/7` SVG assets now load immediately (`naturalWidth: 160` / `48`).

### Non-Blocking / Pre-Existing Observations
- **Console message (`1` per page):** `"The Content Security Policy directive 'upgrade-insecure-requests' is ignored when delivered in a report-only policy."` (pre-existing report-only CSP header, unrelated to cosmetics).
- **Authenticated screenshots:** Because no test session cookie was injected in this unauthenticated local check, `/profile`, `/profile/badges`, and `/admin/cosmetics` redirected cleanly to `/auth`.
- **Auth wall background images:** Off-screen lazy decorative covers on the `/auth` tilted card wall report `complete: false` in the un-scrolled snapshot; unrelated to cosmetics.
- **Cookie banner:** Visible in lower right corner of fresh incognito captures (normal first-visit behavior).
- **Figma Page 1 minor frame edge:** Card 6 (`Eternal Archive`) overhangs the right border of section `secA` by a few pixels in the Figma reference canvas (`gsxEOyHeC5z03DQXQXkm8R`); app UI is unaffected.
