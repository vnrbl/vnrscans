# VNRScans Security Coverage Matrix

**Last Updated:** 2026-12-23  
**Branch:** `security/audit-hardening-2026-12`

---

## 1. Framework & Standards Mapping

### OWASP Top 10:2025 Coverage

| Category | Status | Scope Audited & Controls Applied | Gaps / Notes |
| --- | :---: | --- | --- |
| **A01:2025 – Broken Access Control** *(incl. SSRF)* | Hardened | Audited all 27 route handlers, 6 Server Action files, `user_library` / `profiles` / `vip_*` / `site_settings` RLS. Enforced staff auth on `fandom-import`, `force=true` character refresh, `site-settings PUT`, `template/status` checks, `gateway-status` admin fields; fixed privacy bypass in `$getPublicReadingPreferences`; hardened SSRF guard (full IPv6 + IPv4-mapped + manual redirect check + byte cap); fixed open-redirect helper (`isSafeInternalRedirect`). | Live `user_library` RLS fix awaits user approval to apply `supabase/migrations/20261223120000_security_hardening.sql`. |
| **A02:2025 – Security Misconfiguration** | Hardened | Added `Content-Security-Policy-Report-Only`, changed `X-XSS-Protection` to `0`, deduped `public/_headers` `/brand/opt/*`, removed duplicate `remotePatterns`, gated internal env flags behind admin auth on `/api/template/status` and `/api/vip/gateway-status`, added `no-store, private` on private/auth/payment APIs. | CSP starts in Report-Only pending 7-day soak. Admin MFA & Cloudflare WAF rules require dashboard action. |
| **A03:2025 – Software Supply Chain Failures** | Partially Remediated | Upgraded `next` `15.4.11` → `15.5.31`, `@opennextjs/cloudflare` `1.11.0` → `1.21.2`, `wrangler` `4.108.0` → `4.177.0`; removed unused `@cloudflare/next-on-pages` (dropping 390 transitive packages); cut `npm audit` from `63` → `19` total (`5` prod-only, `0` critical in prod); added `.github/workflows/security.yml` with `npm ci`, least-privilege `contents: read`, secret scan, and audit. | `zod@3.25.76` requires major v4 migration for `GHSA-mrhx-c7xc-m3w5`; dev-only advisories tracked honestly in `SECURITY-TEST-REPORT.md`. |
| **A04:2025 – Cryptographic Failures** | Verified / Hardened | Constant-time comparisons (`timingSafeEqualStr`) on Stripe, Lemon Squeezy, eSewa, Khalti order signatures, Cron, Revalidate, and New-User Webhook secrets. HMAC-SHA256 signing added for Khalti `purchase_order_id`. HSTS (`max-age=63072000; includeSubDomains; preload`) active. | Verify `WEBHOOK_SECRET`, `CRON_SECRET`, and optional `VIP_ORDER_SIGNING_SECRET` are set in Cloudflare Worker secrets. |
| **A05:2025 – Injection** | Hardened | Parameterized Supabase queries; strict allowlist HTML tokenizer replacing regex sanitizer (`src/lib/html-sanitizer.ts`); `safeJsonLd()` escaping `</script>` across `page.tsx`, `articles/page.tsx`, `Breadcrumbs.tsx`; CSS token sanitization in `ChartStyle`; email header CRLF stripping + `escapeHtml` on `mailto:`/`userId`; path-traversal containment in `character-fetcher.ts` and `media.ts`; Zod schemas on `site-settings`, `webhooks/new-user`, `notify-signup`, `fandom-import`, `rum`. | Not tested: dynamic fuzzing against live Supabase Postgres RPCs (MCP restricted). |
| **A06:2025 – Insecure Design** | Hardened | Removed state-changing `GET` on `/api/chapters/auto-unlock`; removed dead `src/lib/api/example.actions.ts`; added DB-level `price_monthly_cents`/`price_yearly_cents` check on all non-Stripe payment verifications; enforced auth on `/api/notify-signup`; auth-layer ban sync in `$setUserBan`. | In-memory rate limiters are per-isolate on Workers; pair with Cloudflare WAF Rate Limiting for global limits. |
| **A07:2025 – Authentication Failures** | Hardened / Partial | Verified PKCE flow, `getUser(token)` server-side JWT validation (never decoding unsigned JWTs), fail-closed missing auth/env checks, strict `Origin` allowlist in `getAllowedSiteOrigin` and `$generateResetPasswordLink`. | Supabase Auth MFA (TOTP) and login Turnstile/CAPTCHA must be verified in the Supabase Dashboard. |
| **A08:2025 – Software or Data Integrity Failures** | Hardened | Magic-byte-exclusive upload validation (`detectMediaMime` ignores client MIME/ext when bytes are provided); magic-byte verification in `/api/proxy/image`; sandbox CSP + `nosniff` on `/media/[...key]`; `idempotency` unique index + `pg_advisory_xact_lock` in unapplied SQL migration for VIP stacking. | Live DB migration not yet applied; `npm install-scripts` warns on `esbuild`/`workerd` postinstall scripts. |
| **A09:2025 – Security Logging and Alerting Failures** | Documented | Structured RUM telemetry (`POST /api/rum`) contains zero PII; sanitized server error logs avoid echoing secrets/raw DB errors; alerting rules & incident playbook defined in `SECURITY-OPERATIONS.md`. | Alert notifications (email/Slack/Discord on Cloudflare Logpush/WAF spikes) are not yet wired automatically. |
| **A10:2025 – Mishandling of Exceptional Conditions** | Hardened | Fail-closed behavior on unset `WEBHOOK_SECRET` (503), missing auth config (503), malformed eSewa JSON, invalid IPv6 literals, missing `ownerId` in payment verifications, and generic 500 error responses (no raw `err.message` leaks). | Outage simulation was tested for unset env vars and malformed inputs; live Supabase/R2 outage failover was **not tested**. |

### OWASP API Security Top 10 (2023)

| ID | Risk | Status |
| --- | --- | :---: |
| API1:2023 | Broken Object Level Authorization (BOLA/IDOR) | Hardened (`ownerId` mandatory across PayPal/Khalti/eSewa/Razorpay/NOWPayments, user-scoped upload prefixes, `$getPublicReadingPreferences` privacy check, `user_library` RLS fix prepared) |
| API2:2023 | Broken Authentication | Hardened (server-side JWT validation on `/api/notify-signup`, `fandom-import`, `site-settings`, `media/upload`, `vip/*`, `admin.actions.ts`) |
| API3:2023 | Broken Object Property Level Authorization | Hardened (strict Zod allowlists on `site-settings PUT`, `webhooks/new-user`; column-level `REVOKE` prepared for `vip_tier`, `vip_expires_at`, `username_changed_at`) |
| API4:2023 | Unrestricted Resource Consumption | Hardened (10 MB proxy cap, 25 MB upload cap, bounded rate limiters, bounded LRU maps, query length caps, global 30s throttle on `auto-unlock`) |
| API5:2023 | Broken Function Level Authorization | Hardened (staff-only `fandom-import`, admin-only `site-settings PUT`, `gateway-status PUT`, `admin.actions.ts`, `template/status` checks) |
| API6:2023 | Unrestricted Access to Sensitive Business Flows | Hardened (`notify-signup` JWT + rate limits, VIP payment amount verification vs DB, single-active/lifetime lock) |
| API7:2023 | Server-Side Request Forgery (SSRF) | Hardened (`fetchSafePublicUrl`, full IPv6/mapped-IPv4 blocking, manual redirect validation, Fandom hostname allowlist) |
| API8:2023 | Security Misconfiguration | Hardened (CSP Report-Only, `nosniff`, `X-XSS-Protection: 0`, `no-store, private` on private APIs, deduped `_headers`) |
| API9:2023 | Improper Inventory Management | Hardened (removed dead `example.actions.ts`, removed unused `@cloudflare/next-on-pages`, inventoried all 27 routes & 5 action files) |
| API10:2023 | Unsafe Consumption of APIs | Hardened (strict magic-byte & content-type verification on image proxy; `AbortSignal.timeout` on all upstream payment/webhook fetches; strict eSewa/Khalti/PayPal/Razorpay/NOWPayments validation) |

---

## 2. Route × Role × Test Matrix

| Route / Server Action | Auth Level | Tested Automated (`node --test`) | Tested Local HTTP Smoke | Notes / Reason if Skipped |
| --- | --- | :---: | :---: | --- |
| `GET /api/proxy/image` | Public (SSRF + raster guard) | Yes (`400`, `403`, redirect/size unit) | Pending local smoke | External live hotlink test not run in CI |
| `POST /api/media/upload` | Auth / Staff-only prefixes | Unit tested `detectMediaMime` / `validateMediaKey` | Not run (no synthetic R2) | R2 binding requires `wrangler dev` / staging |
| `GET/HEAD /media/[...key]` | Public immutable media | Unit tested `validateMediaKey` | Not run (no synthetic R2) | Sandbox CSP + safe MIME fallback added |
| `POST /api/series/[slug]/characters/fandom-import` | Staff (`admin`/`mod`/`uploader`) | Yes (`401`/`503` unauth) | Pending local smoke | Positive test requires live staff JWT |
| `GET /api/series/[slug]/characters` | Public (`force` staff-only) | Code reviewed | Pending local smoke | Slug regex + cache containment enforced |
| `POST /api/webhooks/new-user` | `WEBHOOK_SECRET` (fail-closed) | Yes (`503` unset, `401` wrong) | Pending local smoke | Constant-time comparison |
| `POST /api/notify-signup` | Auth Bearer JWT + rate limit | Yes (`401`/`503` unauth) | Pending local smoke | Email/userId match enforced |
| `POST /api/chapters/auto-unlock` | `CRON_SECRET` / Staff / same-origin throttled | Yes (no `GET`, `401` bad origin) | Pending local smoke (`405` on GET) | Returns count only |
| `GET /api/cron/cleanup-guests` | `CRON_SECRET` (≥ 32 chars) | Code reviewed | Not run | Already fail-closed with constant-time compare |
| `GET/PUT /api/site-settings` | Public GET / Admin PUT | Code reviewed | Pending local smoke | Strict Zod + hex + URL checks + `no-store` |
| `GET /api/template/status` | Public summary / Admin `checks` | Yes (no `checks` anon) | Pending local smoke | Internal env flags gated |
| `GET/PUT /api/vip/gateway-status` | Public flags / Admin full config | Code reviewed | Pending local smoke | Fixed `id = "global"` bug |
| `POST /api/vip/checkout` | Auth Bearer JWT | Code reviewed | Not run (requires auth) | Validated `Origin`, `no-store`, generic 500 |
| `POST /api/vip/verify-session` | Auth Bearer JWT | Yes (Khalti/eSewa forgery unit) | Not run (requires auth) | Mandatory `ownerId` + DB price check |
| `POST /api/vip/portal` | Auth Bearer JWT | Code reviewed | Not run (requires auth) | Validated `Origin`, `no-store`, generic 500 |
| `POST /api/vip/webhook` | `STRIPE_WEBHOOK_SECRET` | Code reviewed | Not run | HMAC-SHA256 + 300s timestamp replay window |
| `POST /api/vip/webhooks/lemonsqueezy` | `LEMONSQUEEZY_WEBHOOK_SECRET` | Code reviewed | Not run | HMAC-SHA256 constant-time check |
| `POST /api/contact` | Public (rate-limited) | Unit tested rate limiter + IP | Not run | Bounded Map + generic 500 |
| `GET /api/gifs/search` | Public | Code reviewed | Not run | Query capped at 80 chars |
| `GET /api/series/release-schedule` | Public | Code reviewed | Not run | Title capped at 120 chars, cache capped at 150 |
| `GET /api/home/latest-updates` | Public cached | Code reviewed | Not run | Limit clamped safely |
| `POST /api/rum` | Public (4 KB strict Zod) | Yes (`400` empty/bad, `413` big) | Not run | No PII logged |
| `src/lib/api/admin.actions.ts` | Admin Bearer JWT | Code reviewed | Not run (requires admin JWT) | Origin check on reset link + auth-layer ban sync |
| `src/lib/api/public-profile.actions.ts` | Public (privacy-gated) | Code reviewed | Not run | UUID check + visibility check before history read |
| `src/lib/api/scraper/comick/comix.actions.ts` | Disabled stubs | Code reviewed | Not applicable | Already return disabled errors |
| `src/lib/api/example.actions.ts` | Removed | Deleted | Not applicable | Unused dead action deleted |
| `GET /sitemap*.xml` | Public XML | Code reviewed | Not run | Public published rows only |
| `supabase/migrations/*.sql` | Postgres RLS / RPC | Read-only anon probe | Not applied | Live Supabase MCP returned permission denied |

## 3. Items Not Tested / Out of Scope (Honest Disclosure)
- **Active/intrusive production testing** (DoS, brute force, cache poisoning, exploit payloads against `vnrscans.com`): deliberately skipped per safety policy.
- **External scanners (Semgrep, OSV-Scanner, Gitleaks, OWASP ZAP):** not installed in this Windows workspace; manual source review + `npm audit` + custom redacted secret regex scan + automated `node --test` suite were executed instead.
- **Live authenticated two-user (Reader A vs. Reader B) E2E tests against Supabase:** skipped because no dedicated synthetic staging Supabase instance or test user credentials were available in this session.
- **Live Supabase SQL Advisors / migration execution:** `supabase_mcp` `execute_sql` returned `You do not have permission to perform this action`; read-only public PostgREST probes were run against the publishable key only.
