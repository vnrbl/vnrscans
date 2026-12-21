# Performance Report

Date: 2026-12-21
Mode: demo data (no Supabase env vars), production build (`ANALYZE=true npm run build`, Next.js 15.4.11), and `npm run start` + `curl` for HTML sizes.

## Baseline (before changes)

### Build: First Load JS per route

| Route | Route size | First Load JS |
| --- | --- | --- |
| `/` | 10.3 kB | 179 kB |
| `/home` | 13.6 kB | 309 kB |
| `/browse` | 28.8 kB | 306 kB |
| `/title/[slug]` | 77.7 kB | 391 kB |
| `/title/[slug]/[chapterSlug]` | 40.8 kB | 365 kB |
| `/novels` | 8.72 kB | 200 kB |
| `/leaderboard` | 7.63 kB | 176 kB |
| `/library` | 10.9 kB | 281 kB |
| `/admin` | 12.3 kB | 197 kB |
| Shared JS by all routes | - | 101 kB |

### HTML payload size (demo mode)

| Page | HTML bytes |
| --- | --- |
| `/` | 168,665 |
| `/home` | 147,091 |
| `/browse` | 72,124 |
| `/title/solo-leveling` | 170,692 |
| `/title/solo-leveling/chapter-1` | 29,497 |
| `/novels` | 52,768 |

### Large asset weights

- `public/` total: about 60 MB.
- `public/brand/mommyscans-hero.jpg`: 883,517 bytes (2560x1140) — LCP image on `/home`.
- `public/brand/mommyscans-footer-bg.jpg`: 892,429 bytes (2560x1200).
- `public/brand/logo-crest.png` and `logo-crest-badge.png`: about 275 KB each (512x512, shown at <= 64 px).
- `public/demo-catalog/`: 70 files (68 jpg + 2 png), 5,337 KB total; largest cover PNG is 428 KB.
- `public/brand/characters-2k` (38 MB) and `public/brand/manhwa-2k` (13 MB): not referenced by runtime code.

### Bundle findings (baseline)

- `Navbar` -> `Button` statically imported `@paper-design/shaders-react` (WebGL shader) and re-exported `LiquidMetalButton`/`AnimatedButton`; `Footer` and `SpotlightNavbar` imported `framer-motion`. These sat in shared chunks on every page.
- `SmoothScrollProvider` imported `lenis` statically, so it loaded on every route.
- `SpotlightNavbar` called `setHoverX` on every mousemove, causing a React re-render per pointer move.
- `/` loaded the WebGL shader in its initial JS, and `PixelatedImageTrail` preloaded up to 20 remote cover images on mount.
- `/home` server fetch used `get_series_with_latest_chapters` with `limit_count: 1000` and serialized the whole list into the HTML. The client query also had `initialDataUpdatedAt: 0` + `refetchOnMount: true`, so the same large list was fetched again right after hydration.

## Changes applied

### Images

- `public/brand/mommyscans-hero.jpg`: 2560px -> 1920px, quality 74, mozjpeg, progressive. Added `mommyscans-hero.webp` (1600px) and `mommyscans-hero.avif` (1600px) for a `<picture>` element on `/home` with `fetchPriority="high"` and explicit dimensions.
- `public/brand/mommyscans-footer-bg.jpg`: 2560px -> 1920px, quality 66, mozjpeg.
- `logo-crest.png` and `logo-crest-badge.png`: 512px -> 256px, palette PNG.
- `public/demo-catalog/`: all 70 jpg/png files converted to WebP (quality 78); references updated in `src/data/demo-catalog.ts`, `src/lib/roles-store.ts`, and `scripts/build-demo-pages.mjs`; old jpg/png files removed.
- `PixelatedImageTrail`: preloads at most 8 images, only after first pointer move or idle; disabled on touch-only devices and when reduced motion is on. Landing query now limits trail covers to 8.
- `HomeClient` showcase images use the optimized demo WebP covers.

### Bundle

- `SmoothScrollProvider`: Lenis is now a dynamic import loaded on idle, on desktop-like pointers only, and skipped for reduced motion. Lenis moved into async chunk `2810.*.js` (24.5 KB raw) and is not in the initial scripts.
- `ui/button.tsx`: removed the unused `framer-motion` import, removed the heavy re-exports, and lazy-loads `LiquidMetal` only when a liquid button renders.
- `ui/liquid-metal.tsx`: `@paper-design/shaders-react` is now a `next/dynamic` async chunk. The shader waits for idle before mounting and falls back to the CSS gradient on screens < 640px, reduced motion, or missing WebGL.
- `ui/spotlight-navbar.tsx`: removed `framer-motion` (`animate`) and replaced it with a small `requestAnimationFrame` tween. Pointer moves now set a CSS variable only; React state changes only on enter/leave.
- `components/Footer.tsx`: removed `framer-motion` (`motion.span`); wordmark reveal uses a small CSS keyframe (`.wordmark-reveal`) that respects reduced motion.

### `/home` payload and data flow

- New `src/lib/home-latest.ts` with `getLatestUpdates(limit)` (server-side; clamps 1..1000).
- New API route `GET /api/home/latest-updates?limit=...` (`src/app/api/home/latest-updates/route.ts`), with `Cache-Control: public, s-maxage=30, stale-while-revalidate=120`.
- `src/app/home/page.tsx` now serializes only the first 48 latest-update series into the HTML instead of up to 1000.
- `HomeClient` latest-updates query now fetches the 48-item page from the API and no longer refetches immediately on mount (`initialDataUpdatedAt: 0` removed).
- "Load More" in `LatestUpdatesSection` still works. When the reader reaches the end of the 48 loaded items, it fetches the full catalog (up to 1000) from the API and continues paginating in batches of 24.

## After measurements

### Build: First Load JS per route

| Route | Before | After | Change |
| --- | --- | --- | --- |
| `/` | 179 kB | 163 kB | -16 kB |
| `/home` | 309 kB | 253 kB | -56 kB |
| `/browse` | 306 kB | 250 kB | -56 kB |
| `/title/[slug]` | 391 kB | 335 kB | -56 kB |
| `/title/[slug]/[chapterSlug]` | 365 kB | 309 kB | -56 kB |
| `/leaderboard` | 176 kB | 120 kB | -56 kB |
| `/library` | 281 kB | 225 kB | -56 kB |
| `/admin` | 197 kB | 141 kB | -56 kB |
| `/novels` | 200 kB | 200 kB | 0 kB |
| Shared JS by all routes | 101 kB | 101 kB | 0 kB |

### HTML payload size (demo mode)

| Page | Before | After | Change |
| --- | --- | --- | --- |
| `/` | 168,665 | 168,113 | -552 |
| `/home` | 147,091 | 146,850 | -241 |
| `/browse` | 72,124 | 71,699 | -425 |
| `/title/solo-leveling` | 170,692 | 170,269 | -423 |
| `/title/solo-leveling/chapter-1` | 29,497 | 29,168 | -329 |
| `/novels` | 52,768 | 52,435 | -333 |

Note: demo mode only has 5 series, so the 1000 -> 48 `/home` payload cut is not visible in these numbers. It only shows with a real Supabase catalog.

### Images

| Asset | Before | After |
| --- | --- | --- |
| `mommyscans-hero.jpg` | 883,517 B | 161,509 B (-82%) |
| `mommyscans-hero.webp` | - | 90,706 B |
| `mommyscans-hero.avif` | - | 74,372 B |
| `mommyscans-footer-bg.jpg` | 892,429 B | 159,747 B (-82%) |
| `logo-crest.png` | 275,594 B | 25,003 B (-91%) |
| `logo-crest-badge.png` | 278,467 B | 25,042 B (-91%) |
| `public/demo-catalog/` (70 files) | 5,337 KB | 2,189 KB (-59%) |
| `public/` total | ~60 MB | ~56 MB |

## Verification

- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0.
- `GET /api/home/latest-updates?limit=48` and `?limit=1000`: 200, JSON `series` array returned.
- `/home` HTML contains `mommyscans-hero.avif`, `.webp`, and `.jpg` sources and no old `.jpg`/`.png` demo-catalog references.

## Remaining opportunities (not done)

- `public/brand/characters-2k` (~38 MB) and `public/brand/manhwa-2k` (~13 MB) are not referenced by code. They still ship in `public/`. Remove them from the deployed bundle or move them to non-served storage if they are only source art.
- Five Google font families still load globally from `src/app/layout.tsx` (Inter, Barlow Condensed, Lora, Roboto, JetBrains Mono). Reader-only fonts could move to reader layouts or be trimmed.
- `/title/[slug]` and the chapter reader remain the heaviest routes. Reviews, shared-universe sections, and admin-only reader modals are candidates for deferred/on-visible loading.
- No real-browser Lighthouse/Core Web Vitals run was done here. Run Lighthouse or PageSpeed Insights against a deployed instance with real Supabase data to confirm LCP, INP, and CLS.
- Unrelated concurrent edits appeared in `src/app/title/[slug]/*`, `src/app/title/[slug]/[chapterSlug]/ChapterReaderContent.tsx`, `src/components/profile/DiscordAtsuProfile.tsx`, and `src/contexts/ReaderSettingsContext.tsx` during this task. They were not part of this work; typecheck and build passed with them present.
