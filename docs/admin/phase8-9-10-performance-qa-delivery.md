# Phase 8, 9 & 10 — Performance Benchmarks, Security/Role QA Matrix & Production Delivery

## 1. Before vs. After Performance & DOM Density Measurements

| Measurement | Baseline (`/admin/catalog`) | Post-Redesign (`admin.vnrscans.com/series` & `/`) | Improvement |
| :--- | :--- | :--- | :--- |
| **Series Library DOM Nodes (`1440px`)** | `2,941` nodes | `1,265` nodes (`15` rows/page) | **-57.0% DOM nodes** |
| **Series Library Interactive Buttons** | `151` buttons | `14` buttons | **-90.7% button bloat** |
| **Overview Dashboard DOM Nodes** | Embedded inside reader chrome | `495` nodes (zero reader nav/footer/garland) | **Isolated enterprise shell** |
| **Admin Commerce First Load JS** | Monolithic inline imports | `109 kB` (`5.4 kB` route chunk via `next/dynamic`) | **Dynamic sub-studio splitting** |
| **Admin Progression First Load JS** | `228 kB` eager | `119 kB` (`5.54 kB` route chunk via `next/dynamic`) | **-47.8% initial route JS** |
| **Public Reader Root `Providers.tsx`** | Eager `ChristmasThemeOverlay`, `PathWelcome`, `ReadingRewards` | `next/dynamic` (`ssr: false`) + skipped completely on `isAdminSurface` | **Zero seasonal JS on admin** |

## 2. Controlled Local Staging Ramp Benchmark (`10 → 50 → 100 → 250` VUs)

Executed against local production build (`next start -H 127.0.0.1 -p 3199`, `scratch/phase8-local-ramp-benchmark.mjs`) across mixed public (`/`, `/home`, `/browse`) and subdomain (`admin.localhost:3199/robots.txt`, `/series`, `/api/admin/overview`) workloads (**never run against live production**):

| Concurrent VUs | Total Requests | Throughput (`req/s`) | `p50` Latency | `p95` Latency | `p99` Latency | Error Rate | Admin `no-store` + `noindex` |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **10 VUs** | `30` | `233.3 req/s` | `27.0 ms` | `90.5 ms` | `92.9 ms` | `0.00%` | `15 / 15` (`100%`) |
| **50 VUs** | `150` | `253.5 req/s` | `99.6 ms` | `448.9 ms` | `474.9 ms` | `0.00%` | `73 / 73` (`100%`) |
| **100 VUs** | `300` | `308.7 req/s` | `136.4 ms` | `727.0 ms` | `824.7 ms` | `0.00%` | `150 / 150` (`100%`) |
| **250 VUs** | `750` | `343.9 req/s` | `177.4 ms` | `1,514.0 ms` | `1,956.8 ms` | `0.00%` | `375 / 375` (`100%`) |

## 3. Automated Multi-Role Permission Matrix & Concurrency Verification

Verified against real production handlers with isolated synthetic Supabase Auth sessions (`scratch/phase9-playwright-qa.mjs`, all temporary accounts deleted in `finally`):

| Endpoint / Action | `anonymous` | `reader` | `uploader` | `moderator` | `admin` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `GET /api/admin/me` | `401` | `403` | `200` | `200` | `200` |
| `GET /api/admin/overview` | `401` | `403` | `200` | `200` | `200` |
| `GET /api/admin/series` | `401` | `403` | `200` | `200` | `200` |
| `GET /api/admin/chapters` | `401` | `403` | `200` | `200` | `200` |
| `GET /api/admin/community` | `401` | `403` | `403` | `200` | `200` |
| `GET /api/admin/presentation` | `401` | `403` | `403` | `403` | `200` |
| `GET /api/admin/operations` | `401` | `403` | `403` | `403` | `200` |
| `DELETE /api/admin/series/[id]` (Archive Series) | `401` | `403` | `403` | `403` | `200` |
| `POST /api/admin/community` (`set_role` self-escalate) | `401` | `403` | `403` | `403` | `200` |
| `PATCH /api/admin/series/[id]` (Stale `expectedUpdatedAt`) | `401` | `403` | `409` | `409` | `409` |
| `POST /api/admin/series` (Untrusted `Origin` CSRF) | `403` | `403` | `403` | `403` | `403` |

## 4. Responsive Viewport, Accessibility & Automated Test Suites
- **Automated Test Suites (`105 / 105` passing):**
  - `npm run test:admin` — `9 / 9` passed
  - `npm run test:security` — `67 / 67` passed
  - `npm run test:quality` — `16 / 16` passed
  - `npm run test:cosmetics` — `13 / 13` passed
- **Responsive Matrix (`0px` horizontal overflow, `0` console errors):** Verified at `320px`, `375px`, `430px`, `768px`, `1024px`, `1440px`, `1920px`, and `200%` root font-size zoom.
- **Computed Typography Verified:** `Inter, "Inter Fallback", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` (`30px` desktop page title, `16px` mobile inputs, `tabular-nums` KPIs, `JetBrains Mono` technical IDs).

## 5. Known Limitations & Post-Deploy Operational Notes
1. **Additive SQL Migration Optional Enhancement:** All Admin Studio features operate immediately against the current live Supabase tables (`site_settings` `id = 'cms_series_meta'` + `recycle_bin` revision snapshots + `updated_at` optimistic lock). Running [20261224190000_admin_cms_integrity_and_studio.sql](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/supabase/migrations/20261224190000_admin_cms_integrity_and_studio.sql) in Supabase SQL Editor promotes `cms_metadata` and integer `row_version` columns natively onto `series` and `chapters`.
2. **Figma Starter Plan MCP Quota:** The real Figma file https://www.figma.com/design/uHyjoxsCE3trL1bwEiDM3X was created via API, after which Figma's Starter-plan MCP call limit triggered; import-ready W3C tokens (`docs/admin/figma/admin-design-tokens.w3c.json`) and editable SVG wireframes (`docs/admin/figma/admin-studio-wireframes.svg`) are committed for 1-click Figma import without requiring a paid plan upgrade.
3. **Sample Preview Chapters (`400` seeded chapters):** Clearly separated as `0 verified · 400 sample previews` across Overview, Series Library, Series Workspace, Chapters Explorer, and Content Integrity; replace sample manifests with authorized scans via Upload Studio (`Replace existing chapter` toggle) as real chapter archives are ingested.
