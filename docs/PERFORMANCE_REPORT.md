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

---

## Scale baseline (Phase 0 — added 2026-12-21)

Method: `npm run build` (Next.js 15.4.11), `npx next start -p 3100`, `curl -I` + timing on each route, source scan of `src/app`. Full plan in `docs/CAPACITY_PLAN.md`.

### Build route types (verified)

- Static / ISR (`○`): `/` (2m), `/home` (10s), `/browse` (1m), `/novels` (2m), `/search`, `/rankings`, `/leaderboard`, `/articles`, `/library`, `/notifications`, `/auth`, `/admin/*`, legal pages.
- SSG (`●`): `/articles/[slug]` (9 paths).
- Dynamic (`ƒ`): `/title/[slug]`, `/title/[slug]/[chapterSlug]`, `/title/[slug]/followers`, `/title/[slug]/character/[characterSlug]`, `/tags/[slug]`, `/tags`, `/data-map`, `/user/[username]`, `/followed`, `/reading-history`, `/home/history/[section]`, all 12 API routes, all sitemap routes, `/opengraph-image`.
- First Load JS now: `/` 163 kB, `/home` 263 kB, `/browse` 252 kB, `/title/[slug]` 337 kB, reader 311 kB, `/novels` 200 kB, `/security` 318 kB (largest). Shared JS 101 kB.

### Measured cache headers

| Route | Cache-Control | x-nextjs-cache |
|---|---|---|
| `/` | `s-maxage=120, stale-while-revalidate=31535880` | HIT |
| `/home` | `s-maxage=10, stale-while-revalidate=31535990` | HIT |
| `/browse` | `s-maxage=60, stale-while-revalidate=31535940` | HIT |
| `/novels` | `s-maxage=120, stale-while-revalidate=31535880` | HIT |
| `/search`, `/rankings` | `s-maxage=31536000` (static shell) | HIT |
| `/title/solo-leveling` | `private, no-cache, no-store, max-age=0, must-revalidate` | none |
| `/title/solo-leveling/chapter-1` | `private, no-cache, no-store, max-age=0, must-revalidate` | none |
| `/tags/action` | `private, no-cache, no-store, max-age=0, must-revalidate` | none |
| `/tags`, `/data-map` | `private, no-cache, no-store, max-age=0, must-revalidate` | none |

### Finding: reader/title/tag `revalidate` exports are inactive

`export const revalidate = 60/120` in `title/[slug]`, `title/[slug]/[chapterSlug]`, `tags/[slug]`, `followers` does not produce ISR: the build marks them `ƒ` with no Revalidate value, they are missing from `.next/prerender-manifest.json`, and responses are `no-store`. Only `/articles/[slug]` (which has `generateStaticParams`) is in `dynamicRoutes`. Every title/reader page view therefore runs a fresh server render + Supabase queries.

### HTML payload (demo mode, measured)

| Page | Bytes |
|---|---|
| `/` | 187,410 |
| `/home` | 175,648 |
| `/browse` | 91,342 |
| `/novels` | 71,742 |
| `/tags` | 71,505 |
| `/data-map` | 90,792 |
| `/search` | 65,806 |
| `/rankings` | 78,860 |
| `/title/solo-leveling` | 189,686 |
| `/title/solo-leveling/chapter-1` | 42,887 |

### Origin work

- No `unstable_cache`, `revalidateTag`, or `revalidatePath` anywhere in `src/` — cached pages can only expire by TTL.
- Server-rendered Supabase queries per request: `/` 5, `/home` 3, `/browse` 5, `/novels` 2, `/title/[slug]` 2 + slug/chapter fallbacks, reader 6 + fallbacks, `/tags/[slug]` 2, `/title/[slug]/followers` 2, `/tags` 1, `/data-map` 3.
- Browser-side Supabase queries per visitor: `/recommendations` 12 `.from` + 1 `.rpc`, `/security` 10, `/rankings` 5 + 1 `.rpc`, `/search` 2, `/library` 5, `/notifications` 6, `/admin/upload` 4.
- Demo-mode `/tags` and `/data-map` block ~7.0 s per request (query the placeholder Supabase host with no `isSupabaseConfigured()` guard or timeout).
- Sitemap routes declare `revalidate = 3600` **and** `dynamic = "force-dynamic"` — the route config is dynamic, but the handler sets `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400`, so the CDN should cache them; verify `x-vercel-cache: HIT` in production.

### Media and API exposure

- `/api/proxy/image`: `force-dynamic`, full-image `arrayBuffer()` buffering, no size cap, no rate limit, `Cache-Control` has `max-age` but no `s-maxage`. External chapter images route through it via `toProxiedImageUrl` in `src/lib/chapter-utils.ts`.
- 12 API routes; only `/api/contact` has a rate limiter (in-memory per instance) and only cron/webhooks check secrets. `/api/gifs/search` makes upstream fetches with a per-instance memory cache.
- 76 raw `<img>` tags across 44 files vs 10 `next/image` usages.
- `public/` is 57.6 MB / 125 files. `/auth` references 9 files from `brand/characters-2k` + `brand/manhwa-2k` (~30 MB); 14 files (19.9 MB) in those folders are unreferenced. (Corrects the earlier note that all of both folders were unused.)
- No `middleware.ts`, no `vercel.json`, no Redis/KV-backed rate limiter in the Next app; the Cloudflare Worker's `RATE_LIMIT` KV is not in front of site traffic.

---

## Phase 2 — Caching fix (2026-12-21)

### Root cause

Next.js 15 only applies ISR to a dynamic-segment route (`[slug]`) when the route exports `generateStaticParams`. Without it the route builds as `ƒ` Dynamic, `revalidate` is ignored, and responses are `private, no-store`. `/articles/[slug]` worked because it had `generateStaticParams`; the title, chapter, tag and followers routes did not.

### Changes

- `src/lib/catalog-params.ts` (new): build-time param sources — `getPopularSeriesSlugs` (top 50 by `view_count`, demo slugs in demo mode), `getPopularTagSlugs` (top 100 by `usage_count`). Failure-safe (8 s abort, returns `[]` on error/missing columns).
- `generateStaticParams` added to `/title/[slug]` (warm 50), `/tags/[slug]` (warm 100), `/title/[slug]/followers` (warm 20), `/title/[slug]/[chapterSlug]` (returns `[]`; all chapters on-demand ISR).
- `src/lib/catalog-cache.ts` (new): tagged `unstable_cache` wrappers for `getSeriesBySlugCached`, `getChaptersBySeriesCached`, `getChapterFullDataCached`, `getTagBySlugCached`. Tags: `series:<slug>`, `series-chapters:<slug>`, `chapter:<series>:<chapter>`, `tag:<slug>`.
- Title page, chapter page, followers page, tag page now read through those cached wrappers (chapter loader moved out of the page file; page keeps `React.cache` for per-request dedup).
- `src/app/api/revalidate/route.ts` (new): on-demand purge. Accepts `x-revalidate-secret` header (`REVALIDATE_SECRET` or `WEBHOOK_SECRET`) or an admin Supabase bearer token (verified against `user_roles.role = admin`). Tags are allowlisted to catalog prefixes, paths must be site-relative; limits 50 tags / 20 paths.
- `src/lib/catalog-revalidate.ts` (new): client helper used after admin writes (`revalidateCatalog`, `seriesCacheTags`).
- Invalidation hooks added to: `LiveChapterModal` (create/update/delete), `ChapterList` (unlock/delete), `LiveSeriesEditor` (create/update/single delete/bulk delete), and `/api/chapters/auto-unlock` (server-side `revalidateTag` for every series whose scheduled chapter was published).

### Verification (production build, `npx next start -p 3100`)

Build route table:

| Route | Before | After |
|---|---|---|
| `/title/[slug]` | `ƒ` Dynamic, no revalidate | `●` ISR, `1m`, 50 paths pre-rendered |
| `/title/[slug]/[chapterSlug]` | `ƒ` Dynamic | `●` ISR, `2m`, on-demand |
| `/tags/[slug]` | `ƒ` Dynamic | `●` ISR, `2m`, 100 paths pre-rendered |
| `/title/[slug]/followers` | `ƒ` Dynamic | `●` ISR, `1m`, 20 paths pre-rendered |

Runtime headers (`curl -I`):

| Route | Before | After |
|---|---|---|
| `/title/solo-leveling` | `private, no-cache, no-store` | `s-maxage=60, stale-while-revalidate=31535940` · `x-nextjs-cache: HIT` |
| `/title/solo-leveling/chapter-1` | `private, no-cache, no-store` | first request `MISS`, then `HIT` · `s-maxage=120` |
| `/tags/dungeon` | `no-store` | `s-maxage=120` · `x-nextjs-cache: HIT` |
| `/title/solo-leveling/followers` | `no-store` | `s-maxage=60` · `x-nextjs-cache: HIT` |

Invalidation test:

| Request | Result |
|---|---|
| `POST /api/revalidate` no auth | `401` |
| `POST /api/revalidate` wrong secret | `401` |
| `POST /api/revalidate` secret + `{"tags":["evil:tag"]}` | `400` (rejected by allowlist) |
| `POST /api/revalidate` secret + `series:solo-leveling`, `series-chapters:solo-leveling` | `200` |
| Next `/title/solo-leveling` | `MISS`, then `HIT` |
| Next chapter page | `MISS`, then `HIT` |

### Checks

- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0.

### Notes / follow-ups

- Admin token auth in `/api/revalidate` needs `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or anon key fallback) and `SUPABASE_SERVICE_ROLE_KEY` set in the deployment env. Without them, admin-token requests return 401; the secret header and normal ISR TTL still work.
- For webhook/automation use, set `REVALIDATE_SECRET` (or reuse `WEBHOOK_SECRET`) and POST `{ "tags": ["series:<slug>","series-chapters:<slug>"] }` with header `x-revalidate-secret`.
- Demo mode has no real session token, so admin-triggered purges are no-ops there; ISR TTLs still refresh pages.
- Still uncached: `/title/[slug]/character/[characterSlug]`, `/tags`, `/data-map`, `/user/[username]`, client-side Supabase pages (`/rankings`, `/recommendations`, `/security`, `/search`), and `/api/proxy/image` (Phase 3).
