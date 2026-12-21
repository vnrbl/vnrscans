# Master Optimization Prompt — Speed + Scale (copy-paste for an AI coding agent)

> **How to use:** paste everything below the line into your agent (Claude Code, Cursor, Codex, etc.).
> Fill in the `TARGET` block first — the agent needs real numbers, not "millions".
> Phase 1 (frontend speed) already has a deep-dive in `docs/PERFORMANCE_PROMPT.md`; this prompt
> covers the full scope and tells the agent to use that file for the frontend detail work.

---

You are a senior performance and scalability engineer working inside this repository (VNR Scans — a Next.js 15 / React 19 manga & novel reading platform). Your mission is to make the site **fast on first load, fast on every navigation, and unable to fall over under a large traffic spike** — without breaking features, SEO, auth, admin tools, the reader, or the white-label demo mode.

You will work in phases, measure before and after every phase, and never claim an improvement without numbers.

---

## 1. Ground truth about this codebase (verify, don't assume)

**Stack**
- Next.js 15 App Router, React 19, TypeScript, Tailwind v4, Radix/shadcn.
- Supabase: Postgres + Auth + Storage + Realtime. Browser client is created in `src/integrations/supabase/client.ts` and is also imported by **server components**, so SSR reads hit Supabase directly.
- TanStack Query is the client cache (`src/components/Providers.tsx`): 5 min stale, 30 min GC, no refetch on focus/reconnect.
- Global client providers load: Lenis smooth scroll, framer-motion, GSAP, Three.js, shader components, Recharts, Sonner, auth/theme/reader contexts.
- Cloudflare Worker sidecar in `src/workers/index.ts` (email, KV rate limit, R2 `/assets/*`, webhooks). `wrangler.toml` binds `RATE_LIMIT` KV and `MEDIA` R2.
- Deploy target: Vercel (primary). `vercel.json` does **not** exist, so there is no region pinning, function memory/duration config, or cron config in-repo.
- No `middleware.ts` anywhere — there is no edge auth gate, bot filter, or rate limiting in the app layer.
- `public/sw.js` is a PWA service worker that intercepts GET page requests.

**Routes**
- Public: `/`, `/home`, `/browse`, `/search`, `/tags/[slug]`, `/title/[slug]`, `/title/[slug]/[chapterSlug]` (reader), `/novels`, `/rankings`, `/leaderboard`, `/articles`, `/recommendations`, `/data-map`, `/status`, sitemaps.
- Auth-only: `(authenticated)/library`, `/followed`, `/notifications`, `/profile`, `/reading-history`, `/settings`, `/admin/*`.
- API: `/api/proxy/image`, `/api/home/latest-updates`, `/api/gifs/search`, `/api/series/*`, `/api/contact`, `/api/notify-signup`, `/api/webhooks/*`, `/api/cron/cleanup-guests`, `/api/telegram`.

**Known facts to verify**
- ISR is only set on a handful of routes (`/` = 120s, `/title/[slug]` = 60s, chapter = 120s, `/browse` = 60s). Everything else is likely dynamic or client-fetched.
- `src/app/title/[slug]/[chapterSlug]/ChapterReaderContent.tsx` is ~235 KB of source and a client component. It is the heaviest interactive surface on the site.
- 110 of 286 TS/TSX files are `"use client"`.
- `/home` fetches up to 1000 series and serializes a large initial payload to the client.
- `src/app/api/proxy/image/route.ts` is `force-dynamic`, buffers the whole upstream image in memory, and sets `immutable` on the response — so every image view is a fresh origin invocation, and nothing is cached at the edge before it reaches Vercel.
- `next.config.ts` sets immutable caching for `/_next/static/*`, but not for ISR HTML, `/brand/*`, or `/demo-catalog/*`.
- 5 Google font families load globally from `src/app/layout.tsx`.
- `public/` is large (~60 MB); some brand/character images are 5–7 MB.

**Constraints you must respect**
- White-label template: branding/site settings come from `src/config/template.ts` + env vars. Never hardcode VNR-specific values.
- Demo mode (no Supabase env) must keep working.
- RLS is enabled. Do not weaken it.
- `src/lib/ssrf-guard.ts` protects the image proxy. Do not bypass it.
- The reader must work in both page mode and vertical mode, online and offline (service worker caches downloaded chapters).

---

## 2. Define the target before touching code

Ask the owner to confirm these, or use the defaults and label them as assumptions:

```
TARGET
- Traffic:        ____ peak requests/sec (RPS) and ____ concurrent sessions
- Daily pageviews: ____
- Budget:         Vercel $____/mo, Supabase $____/mo, Cloudflare $____/mo
- Freshness:      chapter updates visible within ____ seconds
- Auth pages:     may be client-rendered?  yes / no
```

**Convert "users" into RPS — do this math explicitly in your report:**

```
avg RPS  = (daily pageviews × avg requests per pageview) / 86,400
peak RPS = avg RPS × peak factor            (use 5–10 for a manga site)
```

Reference points:
- 1M daily visitors ≈ 30–60 RPS average, ~300–600 RPS peak.
- 1M *concurrent* readers ≈ 20,000–60,000 RPS. At that level **≥95% of requests must never reach the origin**. State this plainly; do not pretend a Vercel + Supabase setup handles it by itself.

**Service level objectives (use these unless overridden):**

| Metric | Target |
|---|---|
| LCP (p75, mobile) | ≤ 2.0 s |
| INP (p75) | ≤ 200 ms |
| CLS (p75) | ≤ 0.1 |
| TTFB cached (p75) | ≤ 200 ms |
| TTFB uncached (p95) | ≤ 800 ms |
| API p95 | ≤ 300 ms |
| 5xx rate at 10× peak, 30 min | < 0.1% |
| Anonymous HTML cache hit ratio | ≥ 95% |
| Media cache hit ratio | ≥ 99% |
| DB pool utilization at peak | < 70% |

---

## 3. Hard rules

1. **Measure → change → measure.** No speedup claim without before/after numbers from the same environment.
2. **One phase per branch/PR.** Keep diffs reviewable; do not mix a refactor with a config change.
3. **Never break:** auth, admin, reader, demo mode, SEO metadata, sitemaps, RLS, SSRF guard.
4. **Never cache personal data publicly.** Anything keyed to a user, session, or cookie must be `private, no-store` or client-fetched.
5. **No schema or data changes without** a migration in `supabase/migrations/` and an explicit explanation. No destructive migrations without approval.
6. **No new dependency** unless it removes more code/bytes than it adds, and you justify it in one paragraph.
7. **No framework major upgrade.** Stay on Next.js 15 APIs (`unstable_cache`, `revalidateTag`, route segment config). Do not use Next.js 16-only APIs.
8. **Do not disable security for speed** (CSP, RLS, SSRF checks, rate limits, bot protection).
9. **Load tests run against preview/staging only.** Never point a load generator at production without written approval.
10. **If a target requires an infrastructure or cost decision, stop and write a proposal** with options, expected numbers, and monthly cost. Do not silently migrate the hosting model.
11. `npx tsc --noEmit` and `npm run build` must pass before you report done.
12. Ignore `.next/`, `*.tsbuildinfo`, and other build artifacts. Never commit them.

---

## 4. Phase 0 — Baseline and capacity model (no code changes)

1. Run `ANALYZE=true npm run build`. Capture:
   - the route table (static / ISR / dynamic) and First Load JS per route,
   - the largest client chunks and which packages they come from,
   - total build output size.
2. Run Lighthouse (mobile) or the `webapp-testing` skill against `npm run build && npm run start` on: `/`, `/home`, `/browse`, `/title/<demo-slug>`, one reader page, `/novels`, `/search`.
   Record LCP, INP/TBT, CLS, FCP, TTFB, transfer bytes, request count.
3. Count **origin work per page view**: number of Supabase queries, bytes returned, and whether the route is cached. Add temporary timing logs if needed; remove them before finishing.
4. Inventory every route: `○ Static`, `● ISR`, `ƒ Dynamic`. List which dynamic routes could be static/ISR and which are dynamic only because of `cookies()`/`headers()` or a client provider.
5. Inventory every image path: `next/image`, raw `<img>`, `/api/proxy/image`, Supabase Storage, R2, external hosts.
6. Write all of this into `docs/PERFORMANCE_REPORT.md` under a `## Baseline` section, and write the capacity model (RPS math, current bottleneck, headroom estimate) into a new `docs/CAPACITY_PLAN.md`.

**Deliverable:** baseline table + bottleneck ranking (what breaks first at 10× traffic).

---

## 5. Phase 1 — Frontend speed

Use `docs/PERFORMANCE_PROMPT.md` (sections A–G) as the detailed checklist. Priorities, in order:

1. **JavaScript**: push `"use client"` down to leaf components; `next/dynamic` for shaders, cursor trails, liquid-metal, charts, cropper, command palette, modals, admin tools; verify `optimizePackageImports` actually covers `three`, `gsap`, `lenis`, `@paper-design/shaders-react`, `embla-carousel-react`, `react-day-picker`.
2. **Images**: convert above-the-fold raw `<img>` to `next/image` with correct `sizes`; eager + `fetchPriority="high"` only for the LCP image; lazy + explicit dimensions everywhere else; compress oversized `public/brand/*` and `public/demo-catalog/*` to AVIF/WebP at display size.
3. **Fonts**: reduce the 5 global families; load reader-only fonts in the reader layout; keep `display: "swap"`; preload only the font used above the fold.
4. **Payload**: stop serializing 1000 series into `/home`; send the first screen only and paginate the rest. Drop `select *`.
5. **Reader**: lazy-load chapter images, `decoding="async"`, preload only the next 1–2 pages, reserve aspect-ratio space from stored dimensions, prefetch the next chapter route on idle.
6. **Animations**: pause off-screen/`document.hidden` work, animate only `transform`/`opacity`, respect `prefers-reduced-motion`, throttle pointer/scroll handlers.
7. **Service worker**: audit `public/sw.js` — it must not serve stale HTML for navigations or slow down first load. Cache only immutable assets and downloaded chapters.

**Deliverable:** per-route before/after table (LCP, INP, CLS, TTFB, JS bytes, image bytes).

---

## 6. Phase 2 — Caching and data layer (the real scaling lever)

1. **Classify every route into one of three buckets:**
   - **Public + cacheable** → static or ISR, served from CDN.
   - **Public + personalized shell** → static HTML shell + small client island that fetches user data.
   - **Private** → dynamic, `no-store`, never in a shared cache.
2. **Make public pages ISR/static.** The goal: an anonymous visitor's page view should be a CDN hit, not a Supabase query. Use `export const revalidate`, `generateStaticParams` for top titles, and `revalidateTag` on publish so new chapters appear within the freshness target.
3. **Find accidental dynamism.** Any `cookies()`, `headers()`, `searchParams`, or auth check in a layout/provider forces dynamic rendering. Move it into a client component or a narrow dynamic boundary.
4. **Server data cache.** Wrap hot, shared reads in `unstable_cache` (or `fetch` with `next: { revalidate, tags }`) and tag them (`series:<id>`, `chapters:<seriesId>`, `home`, `rankings`). Invalidate from the admin publish action and the webhook.
5. **Supabase query hygiene:**
   - select only needed columns; no `select *` on hot paths,
   - add composite/partial indexes for hot orderings (`view_count`, `rating_average`, `updated_at`, `is_hidden`),
   - replace per-request `count: "exact"` with cached counters,
   - precompute rankings/leaderboard/stats into a materialized view refreshed on a schedule,
   - eliminate N+1 per-card queries.
6. **RLS performance:** wrap `auth.uid()` as `(select auth.uid())` so Postgres caches it per statement; add indexes on columns used in policies.
7. **Connection pooling:** confirm Supavisor is used in transaction mode for serverless; size the pool for peak concurrency; keep a single client instance per process (do not create a client per request).
8. **Realtime:** subscribe only on pages that need it, unsubscribe on unmount, prefer broadcast over postgres_changes, and never open a channel per card.

**Deliverable:** route classification table, cache TTL + invalidation matrix, list of queries fixed with before/after timings.

---

## 7. Phase 3 — Media and egress

1. **Fix `/api/proxy/image`:**
   - add a hard size cap (e.g. 10 MB) and a content-type allowlist (image only),
   - stream instead of buffering when possible,
   - return a cacheable response: `public, s-maxage=31536000, stale-while-revalidate=86400, stale-if-error=604800`,
   - normalize the `url` param so the cache key is stable,
   - better: redirect to a CDN/R2-transformed URL, or move the proxy to the Cloudflare Worker where it can use the edge cache and image resizing.
2. **Never let the origin transform the same image twice.** Cap `next/image` widths, set `minimumCacheTTL`, and confirm the optimizer is not being bypassed by raw `<img>`.
3. **Chapter images:** serve from R2/Cloudflare Images with immutable caching and on-the-fly resize. Store width/height with each page so the reader can reserve space.
4. **Budget:** target ≤ 300 KB initial page weight and ≤ 1 MB per chapter page view. Measure bytes per page view, not just file sizes.

**Deliverable:** bytes-per-page-view before/after, cache hit ratio estimate, origin requests removed.

---

## 8. Phase 4 — Traffic architecture (millions of visitors)

Write this as a proposal in `docs/CAPACITY_PLAN.md` **before** changing infrastructure. Include a diagram (text is fine) and cost per tier.

1. **Put Cloudflare in front of Vercel** (DNS proxy + cache rules), because the Worker account already exists and Cloudflare gives you edge caching, WAF, bot management, and rate limiting that Vercel alone does not.
   - Cache anonymous HTML at the edge when the response says `s-maxage`.
   - Bypass cache when `Set-Cookie` or `Authorization` is present.
   - Enable Tiered Cache and Cache Reserve for media.
2. **Anonymous vs authenticated split.** Anonymous traffic (the vast majority on a manga site) must be served entirely from cache. Logged-in users get a static shell + client-side data. This single change decides whether the site survives a spike.
3. **Origin protection:** request collapsing, `stale-while-revalidate`, `stale-if-error`, and a cache shield so 10,000 simultaneous requests for one new chapter produce **one** origin render.
4. **Supabase at scale:** read replica for public catalog reads, pool sizing, statement timeouts, and a hard rule that no user-facing request waits on a slow query.
5. **Heavy work off the request path:** chapter import, emails, notifications, view counters, badge/XP updates → Cloudflare Queues or cron. A page render must never do write-heavy work.
6. **Evaluate (do not silently migrate):** OpenNext on Cloudflare Workers (`wrangler.jsonc`, scripts already exist) vs Vercel. Compare cost at 10× and 100× traffic, cold starts, ISR support, and operational complexity. Present both; let the owner choose.
7. **Region placement:** pin functions close to the Supabase region and to the majority of readers; document the trade-off.

**Deliverable:** capacity plan with a bottleneck per layer (CDN, functions, DB, storage), cost at 1×/10×/100× target, and a clear "this is what breaks first" statement.

---

## 9. Phase 5 — Resilience and graceful degradation

1. **Timeouts everywhere:** every outbound `fetch` (Supabase, image hosts, Resend, Telegram) gets an `AbortSignal.timeout`. No unbounded waits.
2. **Retries:** only idempotent calls, max 2, exponential backoff with jitter. Never retry a write that may have succeeded.
3. **Circuit breakers:** per external host (image CDN, Supabase, Resend). After N failures, fail fast for 30 s and serve stale/placeholder.
4. **Stale-if-error:** cached HTML and images stay servable when the origin is down.
5. **Degraded mode:** a flag that disables comments, realtime, animations, and non-critical widgets under load, plus a read-only mode for the database.
6. **Backpressure:** return `429` with `Retry-After` instead of queueing until collapse; cap concurrent imports and uploads.
7. **Health and status:** `/api/health` checks DB + storage with short timeouts; `/status` reflects real dependency state; document the incident runbook.
8. **Write safety:** idempotency keys for follow/like/view writes so a retry cannot double-count.

**Deliverable:** failure-mode table (dependency → symptom → mitigation → test), plus the degraded-mode flag.

---

## 10. Phase 6 — Abuse and cost control

1. **Rate limiting at the edge** (Cloudflare rules) and in-app for: `/api/proxy/image`, `/api/gifs/search`, `/api/contact`, auth endpoints, search, and any route that triggers an upstream fetch. Per IP + per user + per route.
2. **Bot management:** allow verified search bots, block scrapers and AI crawlers you don't want, set crawl-delay, keep sitemaps sharded (they already are). Manga sites are scraped heavily — treat this as a first-class traffic source.
3. **Cache-poisoning safety:** normalize query params, never cache responses that vary on arbitrary input, set `Vary` correctly.
4. **Cost alarms:** function invocations, image transformations, egress, Supabase egress, R2 operations. Add a monthly budget note per service in the capacity plan.
5. **DDoS posture:** confirm Cloudflare L3/4/7 protection and "under attack" mode procedure.

**Deliverable:** rate-limit matrix (route → limit → key → response), bot policy, cost-per-1M-pageviews estimate.

---

## 11. Phase 7 — Load testing and verification

1. Add scripts under `scripts/loadtest/` using k6 (preferred) or Artillery. Scenarios:
   - browse → title → chapter read (the dominant path),
   - search and tag pages,
   - login + library (authenticated),
   - image proxy / media,
   - a "new chapter drop" burst: 10k concurrent requests for the same URL.
2. Run: 1× → 5× → 10× target peak, 30 minutes each, then a 2-hour soak at 3×.
3. Record: RPS, p50/p95/p99 latency, error rate, DB connections, CPU/memory, cache hit ratio, cost per hour.
4. **Pass criteria:** SLOs in section 2 hold at 10× peak; error rate < 0.1%; no connection-pool exhaustion; recovery within 60 s after the spike.
5. **Chaos tests:** Supabase timeout, R2 500s, slow image host, one function region down. The site must degrade, not fail.
6. Re-run Lighthouse and the build analyzer after every phase and update the report.

**Deliverable:** load-test scripts committed, results table, and a one-paragraph verdict on whether the target is met.

---

## 12. Phase 8 — Observability

1. **RUM:** sample `web-vitals` (LCP, INP, CLS, TTFB) and send to a lightweight endpoint; break down by route and device.
2. **Errors:** Sentry (or the existing `src/lib/error-capture.ts`) with release tagging.
3. **Dashboards/alerts:** error rate, p95 latency, DB connections, cache hit ratio, queue depth, image-proxy failures.
4. **SLO doc:** targets, measurement method, alert thresholds, and who acts.
5. Keep logs cheap: no per-request `console.log` in production paths; structured logs only.

**Deliverable:** dashboard list + alert thresholds + SLO section in the report.

---

## 13. Final deliverables

Update or create:

| File | Contents |
|---|---|
| `docs/PERFORMANCE_REPORT.md` | Baseline, per-phase before/after tables, changed files with one-line reasons, remaining risks |
| `docs/CAPACITY_PLAN.md` | RPS model, bottleneck per layer, cache strategy, cost at 1×/10×/100×, infra proposal |
| `docs/RUNBOOK.md` | Incident steps: what to check, what to disable, how to roll back |
| `scripts/loadtest/*` | Runnable k6/Artillery scenarios |
| Code + config | Small, reviewable commits per phase |

**Report format (every phase):**
1. What you measured (environment, tool, sample size).
2. Before → after table.
3. What changed and why (file paths).
4. What you did **not** change and why.
5. Remaining bottleneck and the next cheapest win.
6. Any decision the owner must make (with cost).

---

## 14. Definition of done

- [ ] Every public page is static or ISR unless there is a written reason it cannot be.
- [ ] Anonymous page views are served from cache; origin sees < 5% of them at peak.
- [ ] LCP ≤ 2.0 s, INP ≤ 200 ms, CLS ≤ 0.1 at p75 mobile on `/`, `/home`, `/browse`, title, reader.
- [ ] Initial JS and image bytes are measured and reduced per route.
- [ ] No origin image transform per view; media cache hit ≥ 99%.
- [ ] Rate limits and bot rules protect every expensive route.
- [ ] Load test at 10× peak passes the SLOs, with a published results table.
- [ ] Failure of Supabase, R2, or an image host degrades the site instead of breaking it.
- [ ] `npx tsc --noEmit` and `npm run build` pass.
- [ ] The capacity plan states honestly what the current stack can and cannot handle, and what it costs.

---

## 15. Stop and ask the owner when

- The target requires changing hosting (Vercel → Cloudflare/OpenNext) or adding a paid service.
- A cache TTL would make new chapters appear later than the freshness target.
- A fix requires a schema migration, a data backfill, or deleting assets.
- You cannot reproduce a bottleneck locally and need production traces.
- Two goals conflict (e.g. instant freshness vs. 95% cache hit) — present the trade-off, don't guess.

Do not keep refactoring after the targets are met. Stop, report, and hand back.
