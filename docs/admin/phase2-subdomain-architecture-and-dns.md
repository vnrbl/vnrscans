# Phase 2 — Standalone `admin.vnrscans.com` Architecture, Auth & DNS/TLS Checklist

## 1. Subdomain & Routing Architecture

```mermaid
flowchart LR
  Reader["Reader Browser\nhttps://vnrscans.com"] --> CF["Cloudflare Edge\nWorker: vnrscans"]
  Staff["Staff Browser\nhttps://admin.vnrscans.com"] --> CF
  CF --> MW["src/middleware.ts\nHost & Security Gate"]
  MW -- "Host: vnrscans.com" --> PublicApp["Public Reader App\nNavbar / Footer / 19 Themes"]
  MW -- "Host: admin.vnrscans.com\nRewrite /<path> -> /admin/<path>\nX-Robots-Tag: noindex\nCache-Control: private, no-store" --> AdminApp["Enterprise Admin Studio\nIsolated Shell, Inter + JetBrains Mono,\nAdmin Dark / Light / System"]
  PublicApp --> DB[("Supabase Postgres\nrswxfmcpvvllnbzfmmdt")]
  AdminApp --> API["/api/admin/*\nverifySupabaseStaffRequest()\nOptimistic Lock + Audit Log"]
  API --> DB
  API --> R2[("Cloudflare R2\nvnrscans-media")]
```

### Key Architectural Guarantees
1. **Single Authoritative Database, Zero Duplicate Schemas:** Both `vnrscans.com` and `admin.vnrscans.com` execute against the single Cloudflare Worker (`vnrscans`) connected to Supabase project `rswxfmcpvvllnbzfmmdt` and R2 bucket `vnrscans-media`.
2. **Complete Visual & Bundle Chrome Isolation:**
   - Pre-paint inline guard in [layout.tsx](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/app/layout.tsx) detects `location.hostname.startsWith("admin.")` or `/admin/*` before first paint, setting `data-admin-workspace="true"` and `data-admin-theme="dark" | "light"`, and stripping reader `data-color-theme`, `data-theme-style`, `data-display-font`, and custom cursors.
   - [Providers.tsx](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/components/Providers.tsx) short-circuits on `isAdminSurface`, skipping `Navbar`, `SimpleSidenav`, `Footer`, `MobileBottomNav`, `SmoothScrollProvider` (Lenis), `ChristmasThemeOverlay` (lazy-loaded via `next/dynamic`), `PathWelcome`, `ReadingRewards`, and `CookieConsentBanner`.
3. **Host-Only Session Scope & Server-Side Authorization:**
   - Supabase Auth (`flowType: "pkce"`) stores tokens in host-only browser storage (`https://admin.vnrscans.com` never shares wildcard `.vnrscans.com` cookies with untrusted subdomains).
   - Subdomain separation is **not** treated as a security boundary: every `/api/admin/**` endpoint calls `requireAdminApiAuth(req, allowedRoles)` (`verifySupabaseStaffRequest` against `public.user_roles` + `isAllowedRequestOrigin` CSRF check).
4. **Search-Engine De-Indexing & Zero Edge Cache Leakage:**
   - [middleware.ts](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/middleware.ts) serves a strict `Disallow: /` `robots.txt` on `admin.vnrscans.com/robots.txt` and attaches `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`, `Cache-Control: private, no-store, no-cache, must-revalidate`, and `X-Frame-Options: DENY` to every admin document and API response.

## 2. Compatibility & Rollback Paths
- **Subdomain Clean URLs:** `https://admin.vnrscans.com/series`, `/series/[id]`, `/chapters`, `/upload`, `/pipeline`, `/novels`, `/media`, `/taxonomy`, `/integrity`, `/presentation`, `/community`, `/progression`, `/commerce`, `/operations`.
- **Legacy Subpath Redirects:** `/catalog` → `/series`, `/team` → `/community`.
- **Fallback Compatibility:** `https://vnrscans.com/admin/**` continues to work seamlessly during transition. Setting `ADMIN_SUBDOMAIN_REDIRECT=true` in Worker `vars` upgrades `vnrscans.com/admin/<path>` to `307` redirect to `https://admin.vnrscans.com/<path>`, while `?rollback=1` bypasses subdomain redirection if emergency DNS rollback is ever required.

## 3. Exact Cloudflare DNS, Custom Domain & TLS Deployment Checklist
- [x] Cloudflare Zone verified: `vnrscans.com` (`zone_id: e514eae05cb80932ba0afc0ecfacd758`).
- [x] Added `{ "pattern": "admin.vnrscans.com", "custom_domain": true }` to [wrangler.jsonc](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/wrangler.jsonc) `routes` alongside `vnrscans.com` and `www.vnrscans.com`.
- [x] Added `https://admin.vnrscans.com` to `DEFAULT_ALLOWED_ORIGINS` in [security.ts](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/src/lib/security.ts).
- [ ] **Post-Deploy Supabase Auth Dashboard Check (1 minute):** In Supabase Dashboard → Authentication → URL Configuration → Redirect URLs, add `https://admin.vnrscans.com/**` if OAuth / password-reset email links will be initiated directly from `admin.vnrscans.com` (standard email/password sign-in works immediately without OAuth redirect changes).
