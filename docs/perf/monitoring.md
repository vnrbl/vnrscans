# Performance Monitoring & Rollback Runbook

## 1. Real-User Monitoring (RUM)

- Client reporter: `src/components/perf/WebVitalsReporter.tsx` (mounted in `Providers.tsx`).
- Sampling: **10% per session** (stored once in `sessionStorage`), automatically skipped when `navigator.connection.saveData` is enabled.
- Privacy guarantee: reports **only** `{ name, value, rating, routeGroup, navType, deviceMemoryBucket, coresBucket, effectiveType }`. **Never** sends raw URLs, slugs, query strings, user IDs, cookies, or reading history.
- Delivery: batched and flushed via `navigator.sendBeacon("/api/rum")` on `visibilitychange` (`hidden`) or `pagehide`.
- Server collector: `src/app/api/rum/route.ts` (`POST` only, `<= 4 KB`, zod allowlist, responds `204`, emits structured `console.warn(JSON.stringify({ type: "rum", ... }))` so `removeConsole` in `next.config.ts` does **not** strip it; Cloudflare Workers Observability ingests it automatically because `observability.enabled: true` is set in `wrangler.jsonc`).

## 2. Workers Observability Queries

In **Cloudflare Dashboard → Workers & Pages → `vnrscans` → Observability / Logs**:

1. **RUM p75 Core Web Vitals by route group**
   - Filter: `message` contains `"type":"rum"`
   - Group by: `routeGroup`, `name` (`LCP`, `INP`, `CLS`, `TTFB`, `FCP`)
   - Aggregate: `p75(value)`
   - Target thresholds: LCP `<= 2500 ms`, INP `<= 200 ms`, CLS `<= 0.1`, TTFB `<= 800 ms`.
2. **Server error rate (5xx)**
   - Filter: `outcome != "ok"` or `status >= 500`
   - Alert only on **sustained 15-minute windows** (`error_rate > 1%` for 15 consecutive minutes).
3. **Worker p95 duration**
   - Group by: route template
   - Alert only when sustained `p95 > 1200 ms` (before R2 cache) or `> 400 ms` (after R2 cache) over 15 minutes.
4. **Public route health probe (synthetic)**
   ```powershell
   node scripts/perf/route-health.mjs --base=https://vnrscans.com
   ```

## 3. Rollback Procedure

```powershell
# 1. List recent Worker deployments and note the previous healthy Version ID
npx wrangler deployments list --config wrangler.jsonc

# 2. Roll back immediately to the previous healthy version
npx wrangler rollback <previous-version-id> --config wrangler.jsonc

# 3. Verify public health and cache headers
node scripts/perf/route-health.mjs --base=https://vnrscans.com
```

## 4. Public `/status` Policy

The public `/status` page intentionally stays lightweight and exposes **no** private infrastructure details, database connection strings, slow SQL, or internal bucket/project IDs. Detailed telemetry belongs in Cloudflare Workers Observability and Supabase Dashboard.
