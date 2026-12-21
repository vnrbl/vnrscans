# Performance Optimization Prompt (copy-paste for an AI coding agent)

You are a senior web performance engineer. Your job is to make this site load faster and feel smoother, using proven methods. Work inside this repository only.

## Project context

- Stack: Next.js 15 (App Router, React 19), Tailwind CSS v4, Radix UI / shadcn, Supabase (PostgreSQL + Auth + Storage), optional Cloudflare Worker + R2 (`src/workers/index.ts`, `wrangler.toml`), TanStack Query, framer-motion / GSAP / Lenis, some Three.js and shader components.
- Main routes: `/` (landing), `/home` (catalog feed), `/browse`, `/title/[slug]`, `/title/[slug]/[chapterSlug]` (manga reader), `/novels`, `/rankings`, `/leaderboard`, `/articles`, `/admin/*`.
- Config: `next.config.ts` already has `@next/bundle-analyzer`, `optimizePackageImports`, image formats (AVIF/WebP), and security/cache headers. Scripts: `npm run build`, `ANALYZE=true npm run build`, `npm run lint`, `npx tsc --noEmit`.
- Demo/buyer mode: when Supabase env vars are missing, the app serves demo catalog data. Keep that working.

## Skills and sources to use

Use the installed project skills in `.agents/skills/` when relevant:

- `vercel-react-best-practices`, `vercel-composition-patterns` (React/Next.js rendering, data fetching, bundle rules)
- `web-design-guidelines` (run its UI/UX/a11y audit on changed pages)
- `frontend-design`
- `webapp-testing` (verify UI behavior in a browser)
- `animation-performance`, `review-animations` (INP, long tasks, motion performance)
- `supabase`, `supabase-postgres-best-practices` (queries, indexes, RLS)

Also use the account/global skills if available: `web-perf`, `next-best-practices`, `nextjs-on-cloudflare`, `tailwind-4-docs`, `wrangler`, `workers-best-practices`.

Reference repositories and docs for proven methods:

- `vercel-labs/agent-skills` (Vercel React/Next.js and web design guidelines)
- `anthropics/skills` (frontend design, webapp testing)
- `emilkowalski/skills` (animation performance)
- `supabase/agent-skills`
- `cloudflare/skills` (Workers / R2 caching and edge)
- `addyosmani/agent-skills` (`web-performance-auditor` checklist)
- `GoogleChrome/web-vitals` and `GoogleChrome/lighthouse-ci` (measurement)
- Next.js official docs: Production Checklist, Package Bundling, Optimizing Images/Fonts/Prefetching, Caching

If you need another skill from skills.sh, first list what is installed with `npx skills ls`, then install only compatible ones with `npx skills add <owner/repo> --skill <name>` (for example `npx skills add cloudflare/skills`). Do not install skills that require a newer Next.js version unless the project is upgraded separately.

## Hard rules

1. Measure first, then change, then measure again. Never claim a speedup without before/after numbers.
2. Keep the white-label template working: branding and site settings come from `src/config/template.ts` and env vars. Do not hardcode VNR-specific values.
3. Do not break features, routes, demo mode, auth, admin pages, or the reader.
4. Do not do a framework major-version upgrade. Do not add dependencies unless clearly justified and minimal.
5. Do not change database schema or data without a migration file in `supabase/migrations/` and a clear explanation.
6. Prefer small, focused edits. Explain each change in one or two sentences.
7. After changes: `npx tsc --noEmit` and `npm run build` must pass. Fix any failure before continuing.
8. Ignore build caches (`.next/`, `*.tsbuildinfo`). Never commit them.

## Step 1 — Baseline and targets

1. Run `ANALYZE=true npm run build` and capture:
   - route table (static / dynamic / ISR) and First Load JS per route,
   - the largest client chunks and their packages.
2. Run Lighthouse (mobile preset) or `webapp-testing` on these pages in demo mode (or against a running `npm run dev` / `npm run start`):
   - `/`, `/home`, `/browse`, `/title/<demo-slug>`, one chapter reader page, `/novels`.
   - Record LCP, INP/TBT, CLS, FCP, TTFB, total bytes, request count.
3. Targets (mobile, good field data):
   - LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1, TTFB <= 800 ms.
   - Cut unused client JS per route and total image bytes as much as practical without visual regressions.
4. Write the baseline into `docs/PERFORMANCE_REPORT.md` before editing code.

## Step 2 — Audit and fix, in this priority order

### A. Images (biggest likely win)

Known facts to verify: `public/` is about 60 MB; `public/brand/characters-2k/` has JPG/PNG files of 5–7 MB each; several pages use raw `<img>`; only a few components use `next/image`.

- Find all raw `<img>` tags and convert where it helps to `next/image` with correct `sizes`, `fill` or explicit `width`/`height`, and `loading`/`priority` rules. The LCP image must be eager, have `fetchPriority="high"`, and must not be lazy.
- Optimize oversized static assets in `public/brand/` and `public/demo-catalog/` to WebP/AVIF at sensible display sizes (keep originals out of the served path or replace them). Do not delete source art without need; keep file names working for existing `<img>` references (or update references).
- Give every image or media box explicit dimensions or `aspect-ratio` to stop layout shift.
- For remote covers: use `next/image` with existing `remotePatterns` where allowed, or CDN resizing (Supabase Storage transformations / Cloudflare R2 + Worker) to avoid sending full-size covers. Keep external hosts that are not in `remotePatterns` working.
- Lazy-load below-the-fold covers, add blurred or solid-color placeholders, and prefetch only the first few cards.
- Check the landing page showcase `<video>`/`<img>` and the hero cursor-trail images: do not load 20 large covers on first paint.

### B. JavaScript bundle and client boundaries

Known facts to verify: dependencies include `three`, `gsap`, `framer-motion`, `lenis`, `@paper-design/shaders-react`, `recharts`, `mammoth`, `react-easy-crop`, `@dnd-kit/*`.

- Use `ANALYZE=true npm run build` output to find packages in the First Load JS of `/` and `/home`.
- Keep pages as Server Components. Push `"use client"` down to small leaf components. Do not wrap whole pages in client providers when only a small part needs state.
- Load heavy or decorative components with `next/dynamic` / `React.lazy` where they are not needed for first paint or SEO (shaders, cursor trails, liquid-metal buttons, charts, image cropper, command palette, modals, admin-only tools).
- Make sure `optimizePackageImports` covers the actual heavy packages (check `@paper-design/shaders-react`, `three`, `gsap`, `lenis`, `embla-carousel-react`, `react-day-picker`, `date-fns`, `lucide-react`, `framer-motion`). Verify with the analyzer before and after.
- Remove unused dependencies or imports only when proven unused.
- Use React `cache()` / request deduplication for repeated server reads.

### C. Rendering, data fetching, and caching

Known facts to verify: `/home` calls `supabase.rpc("get_series_with_latest_chapters", { limit_count: 1000 })` and fetches all series with `select("id,slug,title,cover_url,type,updated_at")`, then sends a large initial payload to the client. `/` uses `revalidate = 120`; `/home` uses `revalidate = 10`.

- Measure the rendered payload size for `/home` and `/`. Reduce what is serialized to the client: send only what the first screen needs, paginate or slice the rest, and keep "Load More" working through an API/Server Action or paginated server fetch instead of embedding up to 1000 series.
- Avoid `select *` (for example in `getStats`). Select only needed columns.
- Fetch independent data in parallel (already done in some places — keep it) and add `Suspense` boundaries with skeletons that match final layout sizes to stream slow sections.
- Check the build route table. Routes that can be static or ISR should be. Do not let a root layout or global provider read `cookies()`/`headers()` and make everything dynamic by accident.
- Review ISR/revalidate values. Keep content fresh but not rebuild-heavy. Use route segment config or cache helpers appropriate for Next.js 15 (not Next.js 16-only APIs).
- For user-specific data (auth, library, history), keep it client-side or in a small dynamic boundary so public pages stay cacheable.
- TanStack Query defaults are already tuned; reuse them, do not refetch on focus/reconnect, and avoid duplicate client fetches for data already sent from the server.

### D. Database and backend (Supabase + Cloudflare)

- Use the `supabase-postgres-best-practices` skill.
- Check the query plan and indexes for the hot queries: series ordered by `view_count`, by `rating_average`, by `updated_at`; hidden filter `is_hidden`; chapter counts; `get_series_with_latest_chapters` RPC. Add composite or partial indexes in a migration if missing.
- Avoid per-card N+1 queries and repeated `count: "exact"` head queries on every request when a cached count or cheaper query works.
- For the Cloudflare Worker `/assets/*` route, add strong `Cache-Control` headers and make sure R2 objects are served with immutable or long-lived caching where safe. If image resizing is available (Cloudflare Images / R2 transformations), use it for chapter and cover images. Check `src/workers/index.ts` and `wrangler.toml` for opportunities, but keep non-Worker deployments working.

### E. Fonts, CSS, and animations

- `src/app/layout.tsx` loads 5 Google font families globally (Inter, Barlow Condensed, Lora, Roboto, JetBrains Mono). Reduce families/weights if possible, load reader-only fonts only in reader/novel layouts if this does not cause flicker, and keep `display: "swap"`. Check `styles.css` for the remaining CDN font (OpenDyslexic) and heavy backdrop-filter/blur usage.
- Use the `animation-performance` and `review-animations` skills. For continuous motion (cursor trail, liquid metal shader, particles, smooth scroll, spotlight): throttle pointer and scroll handlers, pause when off-screen or when `document.hidden`, animate only `transform`/`opacity`, and respect `prefers-reduced-motion`. Disable costly effects on low-end/mobile viewports when safe.
- Do not let long tasks block input. Break large synchronous loops into chunks and defer non-critical work with `requestIdleCallback` / `scheduler.yield` or a fallback.

### F. Reader performance

- Check `src/app/title/[slug]/[chapterSlug]/ChapterReaderContent.tsx` and related components.
- Lazy-load chapter images, decode async, preload only the next one or two images, unload images far from the viewport if list virtualization is safe, and reserve aspect-ratio space from stored dimensions when available.
- Prefetch the next chapter route and its first images on idle. Keep page-mode and vertical-mode readers both snappy.

### G. Delivery

- Verify `next.config.ts` headers for static assets are correct and cached immutably.
- Add sensible cache headers for `/brand/*` and `/demo-catalog/*` if missing.
- Check the service worker (`public/sw.js`) does not cause stale or slow loads and caches only what is useful.
- Preconnect to image hosts used above the fold.
- Check third-party scripts and widgets: load with `next/script` strategies (`afterInteractive` / `lazyOnload`), defer analytics.

## Step 3 — Verify and report

1. Re-run `ANALYZE=true npm run build`, Lighthouse/`webapp-testing`, and record the same metrics.
2. Run `npx tsc --noEmit` and `npm run build`. Both must pass.
3. Compare key pages visually or with `webapp-testing` to confirm nothing broke (navbar, home carousel, browse, title page, reader, dark theme, admin).
4. Update `docs/PERFORMANCE_REPORT.md` with:
   - baseline vs after table per route/metric,
   - what changed and why (files),
   - bundle or payload size changes,
   - anything still slow and why (e.g., needs production deploy, CDN, real images),
   - any follow-up tasks that need user decisions (e.g., re-encoding artwork, changing storage/CDN, upgrading Next.js).
5. Stop when targets are met or further gains need a product/infra decision. Do not keep refactoring for style.

## Output format

- Start with a short summary of the biggest wins and their measured effect.
- Then a table of before/after numbers.
- Then the list of changed files with one-line reasons.
- Then remaining risks and next steps.
