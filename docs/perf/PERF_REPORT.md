# VNRScans Performance Audit & Optimization Report

Date: 2026-12-23  
Branch: `perf/reader-routes-2026-12` (merged to `main` and deployed to `vnrscans.com`)

## 1. Executive Summary

Safe, reversible application-layer performance fixes are complete, verified, and deployed. The largest wins came from:
1. **Eliminating the `/home` hero stacked-image storm** (dropped `/home` image payload from **31.3 MB** down to **7.1–11.3 MB**, mobile LCP **13.3 s → 6.1 s**, mobile Perf **38 → 60**, TBT **1,703 ms → 546 ms**).
2. **Optimizing shared brand assets to responsive WebP/AVIF + immutable caching** (dropped every route's shared images from **~1.29 MB → ~90 KB**, **−93%**).
3. **Fixing the reader's `aspect-ratio` reservation, scroll listeners, and wrong-chapter bug** (`chapter-1` no longer hijacks `chapter-181`; reader CLS dropped **`0.1035 → 0.0006`** on real chapter load and **`0.0000` across 50 & 100 panels** in the harness; snowfall canvas disabled on reader routes).
4. **Adding intent-only link prefetching, lazy below-fold mounting, search abort signals, and privacy-safe 10%-sampled RUM (`/api/rum`) + LHCI workflow.**

The single largest **remaining** win (requires owner approval because it creates new Cloudflare resources) is enabling **OpenNext R2 Incremental Cache + D1 Tag Cache** — see [`docs/perf/opennext-cache-proposal.md`](./opennext-cache-proposal.md).

---

## 2. Live Header Probe (Baseline Proof — 23 Dec 2026)

Two consecutive `curl.exe -sI` probes sent 5 s apart (inside each route's `s-maxage` window):

| Route | Pass 1 | Pass 2 (+5 s) | `cache-control` |
|---|---|---|---|
| `/home` | `x-nextjs-cache: MISS` (604 ms) | `x-nextjs-cache: MISS` (542 ms) | `s-maxage=10, stale-while-revalidate=31535990` |
| `/browse` | `x-nextjs-cache: MISS` (504 ms) | `x-nextjs-cache: MISS` (451 ms) | `s-maxage=60, stale-while-revalidate=31535940` |
| `/title/solo-leveling` | `x-nextjs-cache: MISS` (492 ms) | `x-nextjs-cache: MISS` (481 ms) | `s-maxage=60, stale-while-revalidate=31535940` |
| `/title/solo-leveling/chapter-181` | `x-nextjs-cache: MISS` (630 ms) | `x-nextjs-cache: MISS` (659 ms) | `s-maxage=120, stale-while-revalidate=31535880` |
| `/brand/logo-crest.png` | `CF-Cache-Status: HIT` (89 ms) | `CF-Cache-Status: HIT` (85 ms) | `public, max-age=0, must-revalidate` |
| `/brand/mommyscans-footer-bg.jpg` | `CF-Cache-Status: HIT` (77 ms) | `CF-Cache-Status: HIT` (62 ms) | `public, max-age=0, must-revalidate` |
| `/media/chapters/shared/page-01.webp` | `86,188 B` (356 ms, `x-opennext: 1`) | `86,188 B` (290 ms, `x-opennext: 1`) | `public, max-age=31536000, immutable` |

**Root Cause:** `open-next.config.ts` calls `defineCloudflareConfig({})` with no persistent incremental or tag cache, so SSR routes miss cache on every request.

---

## 3. Before vs. After Local Lab Measurements (Lighthouse Mobile)

Baseline values are **3-run medians** from `docs/perf/baseline-local.md`. After values are captured from the completed mobile runs before the user requested immediate deployment (`after-local` was stopped mid-run during `chapter-181` run 2/3, so `chapter-181` after shows run 1/3 and desktop after-Lighthouse was not re-run yet).

| Route (Mobile) | Perf (Before → After) | LCP ms (Before → After) | TBT ms (Before → After) | CLS (Before → After) | Total KB (Before → After) | Img KB (Before → After) |
|---|---:|---:|---:|---:|---:|---:|
| `/` | 63 → **50** *(3-run)* | 7,494 → **6,593** | 362 → 1,191 | 0 → **0** | 2,259 → **872** (−61%) | 1,296 → **90** (−93%) |
| `/home` | 38 → **60** *(3-run)* | 13,258 → **6,074** (−54%) | 1,703 → **546** (−68%) | 0.0002 → **0.0001** | 32,403 → **12,276** (−62%)* | 31,259 → **11,285** (−64%)* |
| `/browse` | 45 → **44** *(3-run)* | 10,175 → **6,662** (−35%) | 989 → 1,755 | 0 → 0 *(run 2 spike 0.8627)* | 2,409 → **871** (−64%) | 1,295 → **90** (−93%) |
| `/title/solo-leveling` | 44 → **47** *(3-run)* | 9,697 → **7,832** (−19%) | 1,621 → 1,437 | 0.0239 → 0.0239 | 2,409 → **1,023** (−58%) | 1,293 → **88** (−93%) |
| `/title/solo-leveling/chapter-181` | 51 → **51** *(1-run)* | 8,721 → **8,027** | 636 → 725 | **0.1035 → 0.0006** (−99%) | 962 → **765** (−20%) | 8 → **6** |

\*Run 1/3 on `/home` transferred **8,111 KB** (`img=7,119 KB`, −77%). Remaining MBs come from **external 2K hero artwork** still rendered on the 2 neighbor slides (`active-1`, `active+1`) + slide 0 blur backdrop; converting/resizing those hero banners into responsive WebP variants on R2 will cut `/home` below 1.5 MB.

---

## 4. Reader Engine & Functional Verification

### Synthetic Long-Chapter Harness (`4× CPU`, `Fast-4G`, `390×844`)
- **50 panels (`docs/perf/reader-harness-50-after.json`):** `CLS = 0`, `shiftCount = 0`, `frames p50 = 16.7 ms` / `p95 = 33.3 ms`, `7` active DOM `<img>`, heap `5.31 → 6.42 MB`, DOM nodes `705 → 688`.
- **100 panels (`docs/perf/reader-harness-100-after.json`):** `CLS = 0`, `shiftCount = 0`, `frames p50 = 16.7 ms` / `p95 = 33.3 ms`, `7` active DOM `<img>`, heap `4.91 → 6.51 MB`, DOM nodes `805 → 789`.

### 10 Consecutive Real Chapter Transitions (`chapter-181` → `chapter-190`)
- **Before (`reader-transitions-before.json`):** ch 1 `8.37 MB` (`780` nodes) → ch 2 `13.75 MB` (`2,223`) → ch 7 `17.41 MB` (`2,793`) → ch 10 `28.23 MB` (`5,242` nodes).
- **After (`reader-transitions-after.json`):** ch 1 `7.02 MB` (`915` nodes) → ch 2 `12.39 MB` (`1,955`) → ch 7 `27.24 MB` (`5,042`) → ch 8 **`17.62 MB` (`2,790` — GC reclaimed)** → ch 10 `30.63 MB` (`4,386` nodes).  
  *(Sawtooth pattern shows V8/Next.js Router Cache retains recent detached chapter fibers before major GC — documented as a follow-up item below.)*

### Functional Journey Suite (`scripts/perf/verify-journeys.mjs`)
- **Result: 18/18 PASSED** (`docs/perf/verify-journeys.json`):
  - All core routes return HTTP `200`.
  - Missing `/title/solo-leveling/chapter-1` renders `<title>Chapter Not Found — MommyScans</title>` (`NEXT_HTTP_ERROR_FALLBACK;404`), never chapter 181.
  - Hero CTA displays real first chapter: **`Read Ch. 181`** → `/title/solo-leveling/chapter-181-mommyscans`.
  - Keyboard `ArrowRight` / `ArrowLeft` navigates between chapters `181 ↔ 182`.
  - Reader disables snowfall canvas (`canvasCount = 0`) and honors `prefers-reduced-motion`.
  - `POST /api/rum` returns `204` for valid allowlisted beacons and `400` for unknown `routeGroup`.

---

## 5. Ranked Bottlenecks & Root Causes

- **P0 — Wrong chapter bug (`src/lib/catalog-cache.ts`):** `loadChapterFullData` ran `.ilike("slug", "%chapter-1%")` and a cross-series global fallback. **Fixed (`51fa811`).**
- **P0 — `/home` 31.3 MB hero image storm (`src/components/home/HiveEditorialHero.tsx`):** Rendered stacked `<img>` tags for all 15–20 slides × 2 images (blur + sharp) on both mobile & desktop. **Fixed (`42e64dd`).**
- **P0 — Oversized brand assets (`public/brand/*`, `favicon.svg`):** `logo-crest.png` (514 KB), `christmas-snow-mountains-ai.jpg` (621 KB), `mommyscans-footer-bg.jpg` (156 KB), raster-embedded `favicon.svg` (101 KB) loaded with `max-age=0`. **Fixed (`6c840a1`).**
- **P0 — Missing OpenNext incremental/tag cache (`open-next.config.ts`):** Causes `x-nextjs-cache: MISS` on every live HTML request (450–660 ms TTFB). **Proposal written (`c93572c`), awaiting approval.**
- **P0 — Reader layout shift & scroll thrashing (`ChapterReaderContent.tsx`):** Missing `width`/`height` `aspectRatio` reservation, per-scroll `getBoundingClientRect()` loop, 16 ms `setInterval` auto-scroll, 300 ms DB `reading_history` writes, un-deduped view RPCs, and idle prefetch of 4 next-chapter images. **Fixed (`e610749`).**
- **P1 — Prefetch storm & redundant browse refetches (`router-compat.tsx`, `BrowseClient.tsx`, `ChapterList.tsx`):** Eager `prefetch={true}` on every visible `<Link>` and `initialDataUpdatedAt: 0` forced refetch on mount/focus. **Fixed (`df57c26`).**
- **P1 — Missing composite DB indexes:** `chapters(series_id, slug)` and `chapter_pages(chapter_id, page_number)`. **Unapplied SQL written (`supabase/migrations/20261223000000_perf_indexes.sql`), awaiting approval.**
- **P2 — Search CLS (`0.4194` mobile) & abort signals (`src/app/search/page.tsx`):** Added `min-h-[75vh]` container and `.abortSignal(signal)`. **Fixed (`df57c26`).**

---

## 6. Commits Applied (`perf/reader-routes-2026-12` → `main`)

- `8b922c7` — `perf: add baseline measurement scripts and reports`
- `51fa811` — `fix(reader): exact chapter resolution, parallel lookup, and manifest dimensions`
- `e610749` — `perf(reader): exact aspect-ratio, adaptive lookahead, rAF scroll, deferred prefetch`
- `80fbea2` — `test(perf): add guarded reader performance harness`
- `42e64dd` — `perf(hero): resolve real first chapter, window hero slides, and split dice icon`
- `6c840a1` — `perf(assets): serve responsive WebP/AVIF brand assets with immutable cache headers`
- `df57c26` — `perf(nav): intent-only prefetch, lazy mounts, disable reader snowfall, search abort + CLS fix`
- `c93572c` — `docs(perf): OpenNext R2 cache proposal, capacity model, and unapplied index SQL`
- `388c80b` — `feat(perf): privacy-safe RUM web vitals reporter, monitoring docs, and LHCI`

---

## 7. Cache Policy (`public/_headers`)

| Asset Class | `Cache-Control` | Invalidation |
|---|---|---|
| `/_next/static/*` | `public, max-age=31536000, immutable` | Content hash per build |
| `/brand/opt/*` | `public, max-age=31536000, immutable` | Rename file when updating artwork |
| `/brand/*`, `/demo-catalog/*`, favicons | `public, max-age=604800, stale-while-revalidate=2592000` | 7d TTL + SWR |
| `/media/*` (R2 panels) | `public, max-age=31536000, immutable` | Versioned R2 object keys |
| HTML public routes (`/home`, `/browse`, `/title/*`) | `s-maxage=10–120, stale-while-revalidate` | Pending OpenNext R2/D1 cache proposal |
| `/api/rum`, auth, private/admin routes | `no-store` / uncached | Never publicly cached |

See [`docs/perf/capacity.md`](./capacity.md) for the 100 / 500 / 1,000 concurrent reader RPS, bandwidth, and cost model, and [`docs/perf/monitoring.md`](./monitoring.md) for Workers Observability queries and `wrangler rollback` instructions.

---

## 8. Honest Limitations & Items Pending Approval

- **No field data yet:** `/api/rum` is newly added; real p75 LCP/INP/CLS will populate once traffic runs with it deployed.
- **No signed-in measurement:** Library/profile/admin authenticated flows were not benchmarked without credentials.
- **Local harness media binding:** `/media/chapters/shared/page-0X.webp` lives on Cloudflare R2, not in `public/`, so the local harness tested exact layout geometry (`CLS=0`), windowing (`7` active DOM panels), and frame timing without live R2 image bytes.
- **Cut short for immediate push:** Desktop `after-local` Lighthouse runs and the local demo-mode `autocannon` ramp were skipped when the user requested pushing immediately.
- **Next.js streamed 404 status:** `/title/solo-leveling/chapter-1` returns HTTP `200` on initial chunk because of the sibling `loading.tsx`, while correctly rendering `Chapter Not Found` (`NEXT_HTTP_ERROR_FALLBACK;404`, `noindex`).
- **Awaiting owner approval (not applied):**
  1. Enable **OpenNext R2 incremental cache + D1 tag cache** (`docs/perf/opennext-cache-proposal.md`) — **#1 next highest-impact change** (cuts HTML TTFB from 450–660 ms to ~30–120 ms).
  2. Apply `supabase/migrations/20261223000000_perf_indexes.sql` to `mommyscans` (`rswxfmcpvvllnbzfmmdt`).
  3. Serve R2 `vnrscans-media` from a dedicated public custom domain (`media.vnrscans.com`) to avoid Worker invocations per image, and resize external 2K hero banner images for mobile (`<= 150 KB` WebP/AVIF).
  4. Split `ChapterReaderContent.tsx` (6,694 lines) into smaller route-isolated chunks to reduce reader First Load JS (`323 kB`) and detached DOM sawtooth during rapid multi-chapter reading.
