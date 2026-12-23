# OpenNext Cloudflare Incremental Cache Proposal

> **STATUS: PROPOSAL ONLY — REQUIRES OWNER APPROVAL.**
> Do **not** apply changes to `open-next.config.ts`, `wrangler.jsonc`, or create Cloudflare resources without explicit owner approval.

## Evidence (Live Probe — 23 Dec 2026)

Two consecutive `curl.exe -sI` probes sent 5 seconds apart (well inside each route's `s-maxage` window) returned `x-nextjs-cache: MISS` on **every** HTML route:

| Route | Pass 1 | Pass 2 (+5 s) | `cache-control` |
|---|---|---|---|
| `/home` | `x-nextjs-cache: MISS`, TTFB 604 ms | `x-nextjs-cache: MISS`, TTFB 542 ms | `s-maxage=10, stale-while-revalidate=31535990` |
| `/browse` | `x-nextjs-cache: MISS`, TTFB 504 ms | `x-nextjs-cache: MISS`, TTFB 451 ms | `s-maxage=60, stale-while-revalidate=31535940` |
| `/title/solo-leveling` | `x-nextjs-cache: MISS`, TTFB 492 ms | `x-nextjs-cache: MISS`, TTFB 481 ms | `s-maxage=60, stale-while-revalidate=31535940` |
| `/title/solo-leveling/chapter-181` | `x-nextjs-cache: MISS`, TTFB 630 ms | `x-nextjs-cache: MISS`, TTFB 659 ms | `s-maxage=120, stale-while-revalidate=31535880` |

**Root Cause:** `open-next.config.ts` currently calls `defineCloudflareConfig({})` with **no** `incrementalCache`, `tagCache`, or `queue` overrides. As a result, `export const revalidate = …`, `unstable_cache(...)`, and `revalidateTag(...)` in `src/lib/catalog-cache.ts` and `/api/revalidate` do not persist between Worker requests.

## Proposed `open-next.config.ts` Diff

```diff
 import { defineCloudflareConfig } from "@opennextjs/cloudflare";
+import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
+import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";
+import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
+import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";

-const config = defineCloudflareConfig({});
+const config = defineCloudflareConfig({
+  incrementalCache: withRegionalCache(r2IncrementalCache, { mode: "long-lived" }),
+  tagCache: d1NextTagCache,
+  queue: doQueue,
+});
 config.buildCommand = "npm run build";

 export default config;
```

*(Note: verify `doQueue` vs. `memoryQueue` and Durable Object migration syntax against `@opennextjs/cloudflare` v1.11.0 before enabling.)*

## Proposed `wrangler.jsonc` Bindings

```jsonc
{
  "r2_buckets": [
    { "binding": "MEDIA", "bucket_name": "vnrscans-media" },
    { "binding": "NEXT_INC_CACHE_R2_BUCKET", "bucket_name": "vnrscans-inc-cache" }
  ],
  "d1_databases": [
    {
      "binding": "NEXT_TAG_CACHE_D1",
      "database_name": "vnrscans-tag-cache",
      "database_id": "<fill-after-create>"
    }
  ],
  "durable_objects": {
    "bindings": [
      { "name": "NEXT_CACHE_DO_QUEUE", "class_name": "DOQueueHandler" }
    ]
  },
  "migrations": [
    { "tag": "v1", "new_sqlite_classes": ["DOQueueHandler"] }
  ]
}
```

## Setup Commands (After Approval)

```powershell
# 1. Dedicated R2 bucket for Next.js ISR/data cache (separate from MEDIA bucket)
npx wrangler r2 bucket create vnrscans-inc-cache

# 2. D1 database for tag-based revalidation (revalidateTag)
npx wrangler d1 create vnrscans-tag-cache

# 3. Copy database_id into wrangler.jsonc, then build & deploy
npm run cf:app:build
npm run cf:app:deploy
```

## Expected Effect & Cost

- **TTFB:** Public HTML (`/home`, `/browse`, `/title/*`, chapter pages) drops from **450–660 ms** cold Supabase SSR to **~30–120 ms** warm R2/regional cache HITs.
- **Database load:** Dramatic reduction in repetitive anonymous Supabase reads during popular chapter bursts (tens of reads/hour instead of thousands/minute).
- **Invalidation:** Existing `revalidateTag` calls inside `/api/revalidate` begin working globally via D1 tag timestamps.
- **Estimated incremental cost:**
  - R2 cache bucket: typically **\$0/mo** inside free tier (10 GB storage, 1M Class A writes, 10M Class B reads/mo).
  - D1 tag cache: typically **\$0/mo** inside free tier (5M reads/day, 100K writes/day) for low/moderate publish rates.
  - Durable Object queue: requires Workers Paid (\$5/mo) only if using DO queue; free tier users can start with R2 incremental cache + D1 tag cache + default queue before upgrading.
- **Safety:** Do **not** cache authenticated routes (`/library`, `/profile`, `/admin`, `/settings`, `/notifications`) or API endpoints reading cookies/Authorization headers.
