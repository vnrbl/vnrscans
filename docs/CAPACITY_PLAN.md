# Capacity & Traffic Plan — Phase 0 Baseline

Date: 2026-12-21
Build: Next.js 15.4.11, production build (`npm run build`), served with `npx next start -p 3100`, measured with `curl -I` / timing.
Mode: demo data (no Supabase env vars). Query counts are static occurrences of `.from(` / `.rpc(` in route source; runtime fallback branches can add more.
Related: `docs/PERFORMANCE_REPORT.md` (frontend baseline), `docs/OPTIMIZATION_MASTER_PROMPT.md` (phase plan).

---

## 1. Traffic model

Fill in the owner's real numbers. Until then, use this formula and the reference rows.

```
avg pageviews/s   = daily pageviews / 86,400
peak pageviews/s  = avg pageviews/s × 6          (peak factor for a manga site)
peak HTTP RPS     = peak pageviews/s × 3         (HTML + RSC/data + API per page view)
origin RPS        = peak HTTP RPS × (1 − cache hit ratio)
```

| Scale | Daily pageviews | Avg pv/s | Peak pv/s | Peak RPS | Origin RPS @ 95% cache | Origin RPS @ 0% cache |
|---|---|---|---|---|---|---|
| Small | 100,000 | 1.2 | 6.9 | 21 | 1 | 21 |
| Medium | 1,000,000 | 11.6 | 69 | 208 | 10 | 208 |
| Large | 5,000,000 | 58 | 347 | 1,042 | 52 | 1,042 |
| Very large | 20,000,000 | 231 | 1,389 | 4,167 | 208 | 4,167 |
| **1M concurrent readers** (1 page view / 60 s) | — | — | 16,667 pv/s | 50,000 | **2,500** | 50,000 |

**Verdict:** "millions of users at the same time" is not a user-count problem, it is a cache-hit-ratio problem.
- At 1M concurrent readers, even 95% caching still leaves ~2,500 RPS hitting Next + Supabase, which the current uncached reader/title routes cannot absorb.
- That level needs **≥ 99% of anonymous requests served from the CDN edge** (500 origin RPS), plus request collapsing so a new chapter drop causes one origin render, not thousands.

---

## 2. What is actually cached today (measured)

| Route | Build type | `Cache-Control` measured | `x-nextjs-cache` | Verdict |
|---|---|---|---|---|
| `/` | `○` (revalidate 120) | `s-maxage=120, stale-while-revalidate=31535880` | HIT | Cached |
| `/home` | `○` (revalidate 10) | `s-maxage=10, stale-while-revalidate=31535990` | HIT | Cached |
| `/browse` | `○` (revalidate 60) | `s-maxage=60, stale-while-revalidate=31535940` | HIT | Cached |
| `/novels` | `○` (revalidate 120) | `s-maxage=120, stale-while-revalidate=31535880` | HIT | Cached |
| `/search` | `○` static shell | `s-maxage=31536000` | HIT | Cached (client fetches data) |
| `/rankings` | `○` static shell | `s-maxage=31536000` | HIT | Cached (client fetches data) |
| `/leaderboard` | `○` static shell | (static) | — | Cached (client fetches data) |
| `/articles/[slug]` | `●` SSG (9 paths) | static | — | Cached |
| **`/title/[slug]`** | **`ƒ` Dynamic** | **`private, no-cache, no-store, max-age=0, must-revalidate`** | none | **NOT cached** |
| **`/title/[slug]/[chapterSlug]`** | **`ƒ` Dynamic** | **`private, no-cache, no-store, max-age=0, must-revalidate`** | none | **NOT cached** |
| **`/tags/[slug]`** | **`ƒ` Dynamic** | **`private, no-cache, no-store, max-age=0, must-revalidate`** | none | **NOT cached** |
| `/title/[slug]/followers` | `ƒ` Dynamic | no-store | none | NOT cached |
| `/tags` | `ƒ` force-dynamic | no-store | none | NOT cached |
| `/data-map` | `ƒ` force-dynamic | no-store | none | NOT cached |
| All `/api/*` | `ƒ` | varies | none | Only `/api/home/latest-updates` sets `s-maxage=30` |

### Key finding: `revalidate` on the reader routes is inactive

`src/app/title/[slug]/page.tsx` (`revalidate = 60`), `src/app/title/[slug]/[chapterSlug]/page.tsx` (`revalidate = 120`), `src/app/tags/[slug]/page.tsx` (`revalidate = 120`) and `followers` (`revalidate = 60`) all declare ISR, but:

- the build lists them as `ƒ` with **no Revalidate value**,
- they are absent from `.next/prerender-manifest.json` (only `/articles/[slug]` is in `dynamicRoutes`),
- live responses are `private, no-store`.

The only dynamic route that is statically generated (`/articles/[slug]`) has `generateStaticParams`. The working ISR routes (`/`, `/home`, `/browse`, `/novels`) are non-parametrized. The likely cause is the missing `generateStaticParams` on the dynamic routes; Phase 2 must confirm and fix (add `generateStaticParams` for top slugs, or move the data reads into `unstable_cache` / static shells).

**Impact:** the two highest-traffic routes on a manga site — title page and chapter reader — run a full server render + Supabase queries on **every single request**.

---

## 3. Origin work per page view (server + browser)

| Route | Mode | Supabase queries at request time | Where | Cached? |
|---|---|---|---|---|
| `/` | ISR 120 s | 5 `.from` | server | Yes |
| `/home` | ISR 10 s | 3 `.from` + client fetch `/api/home/latest-updates` (`s-maxage=30`) | server + browser | Yes (10 s) |
| `/browse` | ISR 60 s | 5 `.from` | server | Yes |
| `/novels` | ISR 120 s | 2 `.from` | server | Yes |
| `/tags/[slug]` | dynamic | 2 `.from` | server | **No** |
| `/title/[slug]` | dynamic | 2 `.from` + up to 3 fallback slug queries + chapter list | server | **No** |
| `/title/[slug]/[chapterSlug]` | dynamic | 6 `.from` + slug/chapter fallback chain (up to ~9 worst case) | server | **No** |
| `/title/[slug]/followers` | dynamic | 2 `.from` | server | **No** |
| `/tags` | force-dynamic | 1 `.from` (no `isSupabaseConfigured()` guard — demo mode blocks ~7 s on placeholder host) | server | **No** |
| `/data-map` | force-dynamic | 3 `.from` | server | **No** |
| `/rankings` | static shell | 5 `.from` + 1 `.rpc` | browser → Supabase | **No** |
| `/recommendations` | static shell | 12 `.from` + 1 `.rpc` | browser → Supabase | **No** |
| `/security` | static shell | 10 `.from` | browser → Supabase | **No** |
| `/search` | static shell | 2 `.from` per search | browser → Supabase | **No** |
| `/leaderboard` | static shell | client queries | browser → Supabase | **No** |
| `/library`, `/notifications`, `/admin/*` | static shell | 4–6 `.from` per signed-in visitor | browser → Supabase | **No** |
| Sitemaps | force-dynamic | DB queries on every crawler hit (`revalidate = 3600` is overridden by `force-dynamic`) | server | **No** |

There is **no `revalidateTag` / `revalidatePath` / `unstable_cache` anywhere in `src/`**, so even the cached pages cannot be invalidated on publish — they only expire on their TTL.

---

## 4. Bottleneck ranking — what breaks first

### 1. Uncached reader + title pages (highest impact)
- Every page view of `/title/[slug]` and `/title/[slug]/[chapterSlug]` = server render + 2–9 Supabase queries.
- At 10× peak this is the first thing to exhaust Supabase connections/CPU and Vercel function concurrency.
- Fix: `generateStaticParams` + working ISR (target 300–600 s for catalog pages, shorter for recently updated series), `revalidateTag("series:<id>")` from admin publish, and cacheable static shells.

### 2. Chapter image delivery through `/api/proxy/image`
- `src/app/api/proxy/image/route.ts`: `force-dynamic`, fetches upstream, buffers the whole image with `arrayBuffer()`, no size limit, no rate limit.
- External chapter images are routed through it by `toProxiedImageUrl` in `src/lib/chapter-utils.ts`.
- Response sets `max-age` but **not `s-maxage`**, so edge caching is not guaranteed.
- One chapter = 20–60 images. 1,000 concurrent readers × 30 pages = a 30k-request burst of function invocations + upstream fetches + memory equal to concurrency × image size.
- It is also an open, unauthenticated image proxy (bandwidth abuse).
- Fix: stream + size cap + content-type allowlist + `s-maxage` + edge-cache at Cloudflare or move to R2/Cloudflare Images. Add rate limit.

### 3. Direct browser → Supabase fan-out on public pages
- `/recommendations` (13 queries), `/security` (10), `/rankings` (6) per visitor, uncached, using the anon key.
- The Next origin is bypassed, so no server cache, no request collapsing; Supabase takes 100% of the load and the anon key is exposed to scraping.
- Fix: move public aggregates into cached server reads (ISR or `unstable_cache` with tags) or precomputed views; keep only user-specific data client-side.

### 4. Uncached dynamic SSR: `/tags`, `/data-map`
- Every request runs Supabase queries. Demo mode blocks **~7.0 s** per request because `/tags` queries the placeholder host without an `isSupabaseConfigured()` guard or timeout (measured on `/tags` and `/data-map`).
- Fix: make them ISR/static, add the demo guard, and add `AbortSignal.timeout` on all Supabase/network calls.

### 5. Sitemaps forced dynamic
- `export const revalidate = 3600` is overridden by `export const dynamic = "force-dynamic"` in all sitemap routes. Every crawler hit queries the DB.
- Manga sitemaps are crawled heavily. Fix: remove `force-dynamic`, keep hourly ISR.

### 6. No edge protection
- No `middleware.ts`, no `vercel.json` (no region pinning, memory, or duration config), no Redis/KV-backed rate limiter.
- Only `/api/contact` has an in-memory rate limiter (per instance, lost on cold start).
- 10 of 12 API routes are open, including `/api/gifs/search` (upstream fetches, per-instance memory cache) and `/api/proxy/image`.
- No bot management or WAF in front of the site. The Cloudflare Worker already has a `RATE_LIMIT` KV binding but the site is not routed through it.

### 7. Media / deploy weight
- `public/` is 57.6 MB / 125 files. The auth page references 9 files from `brand/characters-2k` and `brand/manhwa-2k` (~30 MB total) as a showcase; 14 files (19.9 MB) are unreferenced.
- 76 raw `<img>` tags across 44 files vs 10 `next/image` usages → full-size images, no resizing.

---

## 5. Caching layers today vs. target

| Layer | Today | Target |
|---|---|---|
| Browser | `/_next/static` immutable, `/api/proxy/image` 1 y, service worker (`public/sw.js`) | same + immutable media |
| CDN / edge | Vercel default only; no Cloudflare cache rules, no WAF, no bot rules | Cloudflare in front, cache anonymous HTML + media, request collapsing |
| Next ISR | `/`, `/home`, `/browse`, `/novels`, 9 articles only | all public catalog routes + reader shell |
| Next data cache | none (`unstable_cache` unused) | tagged cache for series/chapters/home/rankings |
| Inv alidation | none (TTL only) | `revalidateTag` on publish + webhook |
| Supabase | no materialized views / counters found in repo | counters + materialized rankings, read replica for public reads |

---

## 6. Recommended order (mapped to `OPTIMIZATION_MASTER_PROMPT.md`)

1. **Phase 2 (caching):** fix ISR on title/chapter/tags (the `revalidate` finding), add `generateStaticParams` + `unstable_cache` + `revalidateTag`.
2. **Phase 3 (media):** harden and edge-cache `/api/proxy/image`; cap size; stream; `s-maxage`.
3. **Phase 2 (data):** move `/rankings`, `/recommendations`, `/security` public reads server-side/cached; fix `/tags` + `/data-map`; fix sitemaps.
4. **Phase 4 (edge):** Cloudflare in front of Vercel, cache rules, WAF, bots; `vercel.json` region pinning.
5. **Phase 5/6:** timeouts, circuit breakers, degraded mode, rate limits, Redis/KV limiter.
6. **Phase 7:** k6 load test at 10× target to confirm the SLOs.

---

## 7. Decisions needed from the owner

- [ ] Real traffic target: peak RPS and concurrent sessions (needed to finish section 1).
- [ ] Monthly budget for Vercel / Supabase / Cloudflare.
- [ ] May Cloudflare become the front door (DNS proxy)?
- [ ] Freshness target: how many seconds after publishing must a new chapter appear on title/reader pages? (sets ISR TTL)
- [ ] Can `/auth` showcase art be compressed or lazy-loaded (currently ~30 MB of 2–7 MB images)?
- [ ] Supabase plan/region: confirm region vs. function region, pool size, and whether a read replica is available.
