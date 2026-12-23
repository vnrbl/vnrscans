# VNRScans Comprehensive Application Security Audit

**Audit Date:** 2026-12-23  
**Target:** VNRScans (`https://vnrscans.com` / `www.vnrscans.com`)  
**Repository Branch:** `security/audit-hardening-2026-12` (branched from `main` @ `495e0dd`)  
**Methodology:** Manual source-code & SQL migration review, lockfile/advisory analysis, read-only public HTTP/RLS checks against production, redacted secret scanning, automated unit/route regression testing (`node --test`), clean Next.js + OpenNext builds, and local smoke/journey testing.

> **Important disclaimer:** No security review can guarantee an application is "100% secure" or free of all vulnerabilities. Findings below reflect the exact tested scope, verified stack, and honest residual limitations listed in [`SECURITY-TEST-REPORT.md`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/SECURITY-TEST-REPORT.md).

---

## 1. Verified Architecture & Stack

| Component | Exact Installed Version / Resource |
| --- | --- |
| Runtime (local verification) | Node.js `v24.22.0` |
| Framework | `next` `15.4.11` → **`15.5.31`** (upgraded on branch) |
| React / RSC | `react` `19.2.7`, `react-dom` `19.2.7` |
| Hosting / Adapter | Cloudflare Workers (`vnrscans`), `@opennextjs/cloudflare` `1.11.0` → **`1.21.2`**, `wrangler` `4.108.0` → **`4.177.0`** |
| Object Storage | Cloudflare R2 bucket `vnrscans-media` (binding `MEDIA`) |
| Auth & Database | Supabase (`rswxfmcpvvllnbzfmmdt`), `@supabase/supabase-js` `2.108.1`, `@supabase/ssr` `0.12.0` |
| Key Libraries | `zod` `3.25.76`, `resend` `6.17.1`, `fflate` `0.8.4`, `mammoth` `1.12.3`, `eslint` `9.39.4`, `typescript` `5.9.3`, `playwright-core` `1.66.1` |
| Middleware | **None** (`src/middleware.ts` does not exist; authorization enforced at handler/data/RLS layers) |
| Attack Surface | 27 route handlers (`src/app/**/route.ts`), 5 active Server Action files (`src/lib/api/*.actions.ts`, 1 removed), 50+ SQL migrations |

---

## 2. Real-World Advisory Research Applicability

| Advisory / Reference | Date | Root Cause | Applicability to VNRScans | Action / Status |
| --- | --- | --- | --- | --- |
| **OWASP Top 10:2025** (`https://top10.owasp.org/2025/`) | 2025 | Updated taxonomy adding A03 Supply Chain & A10 Mishandling of Exceptional Conditions; SSRF merged into A01 | Applicable across entire codebase | Mapped in `SECURITY-COVERAGE.md` |
| **CVE-2025-29927** (`GHSA-f82v-jwr5-mffw`) | Mar 2025 | Next.js middleware `x-middleware-subrequest` bypass | **Not vulnerable** (patched in Next `15.2.3+`; repo has no `src/middleware.ts`) | Verified & documented |
| **CVE-2025-55182 / CVE-2025-55183 / CVE-2025-55184 / CVE-2025-67779** (RSC) | Dec 2025 | React2Shell RCE, RSC source exposure, RSC DoS | **Not vulnerable** (fixed in React `19.2.4+` / Next `15.4.10+`; installed `react@19.2.7`, `next@15.4.11`→`15.5.31`) | Verified & documented |
| **Next.js December 2026 Security Release** (`GHSA-4f2j-f7g9-g3gf`, `GHSA-rq6j-fh97-5944`) | Dec 15, 2026 | Server Action redirect header disclosure & unsafe `distDir` exposure; 15.x fixes rolled into `15.5.31` | **Applicable** (`next@15.4.11` was unpatched) | **Fixed:** upgraded to `next@15.5.31` |
| **PortSwigger Web Cache & Race Research** | Ongoing | Shared-cache leaks & concurrent double-spend/stacking | Applicable to `/api/vip/*`, `/api/site-settings`, `vip_subscriptions` | Added `no-store, private` + advisory locks in SQL migration |
| **Cloudflare Cache Security / Cache Deception Armor** | Ongoing | Private paths entering edge cache | Applicable | Verified `no-store, private` on private APIs; dashboard check in `REVIEW-AND-DEPLOY.md` |
| **Supabase Secure Data & Production Checklist** | Ongoing | Broad RLS `USING (true)`, unpinned `search_path`, client-writable privileged columns | Applicable | Hardened in code + unapplied SQL migration |

---

## 3. Ranked Findings Register (`VNR-SEC-001` – `VNR-SEC-018`)

| ID | Severity | Status | Component / File | Summary |
| --- | :---: | :---: | --- | --- |
| **VNR-SEC-001** | **Critical** | **Fixed (confirmed)** | `src/app/api/proxy/image/route.ts` | Reflected upstream `Content-Type` (incl. `text/html`, `image/svg+xml`) without magic bytes, `nosniff`, or CSP — enables same-origin XSS / token theft. |
| **VNR-SEC-002** | **Critical** | **Fixed (confirmed)** | `src/lib/payment-server.ts`, `src/app/api/vip/verify-session/route.ts` | Khalti accepted unsigned client `purchaseOrderId`; eSewa didn't enforce full `signed_field_names` or `product_code`; several verifiers skipped `ownerId` check when empty and lacked DB plan-price floor validation; NOWPayments accepted `"sending"`. |
| **VNR-SEC-003** | **High** | **Partially Fixed (confirmed)** | `package.json`, `package-lock.json` | `next@15.4.11` unpatched for Dec 2026 advisories; unused `@cloudflare/next-on-pages` pulled 390 legacy packages (`63` total advisories → `19` total / `5` prod-only). |
| **VNR-SEC-004** | **High** | **Fixed (confirmed)** | `src/lib/media.ts`, `src/app/api/media/upload/route.ts`, `src/app/media/[...key]/route.ts` | `detectMediaMime` trusted client MIME/extension before magic-byte sniffing, allowing HTML/SVG polyglot uploads disguised as images; `/media/[...key]` lacked sandbox CSP. |
| **VNR-SEC-005** | **High** | **Fixed (confirmed)** | `src/lib/ssrf-guard.ts` | IPv6 check missed normalized IPv4-mapped hex (`::ffff:7f00:1`, `::ffff:a9fe:a9fe`), NAT64, octal IPv4, embedded credentials, non-standard ports, and HTTP redirect hops. |
| **VNR-SEC-006** | **High** | **Fixed (confirmed)** | `src/lib/stripe-server.ts` | `getSiteOrigin` reflected any `https://` `Origin` header into Stripe/PayPal/eSewa/Razorpay checkout callback URLs. |
| **VNR-SEC-007** | **High** | **Fixed (confirmed)** | `src/app/api/series/[slug]/characters/fandom-import/route.ts`, `route.ts`, `src/lib/character-fetcher.ts` | Unauthenticated `POST fandom-import` allowed remote scraping & disk writes with unvalidated `slug`/`fandomUrl`; public `force=true` bypassed cache. |
| **VNR-SEC-008** | **High** | **Fixed (confirmed)** | `src/app/api/webhooks/new-user/route.ts`, `src/app/api/notify-signup/route.ts` | `new-user` webhook failed open when `WEBHOOK_SECRET` was unset and accepted raw invalid payloads; `notify-signup` allowed unauthenticated email spam. |
| **VNR-SEC-009** | **Medium** | **Fixed (confirmed)** | `src/app/api/chapters/auto-unlock/route.ts` | Unauthenticated state-changing `GET` and `POST` updated DB rows and leaked internal `unlocked` array & raw error messages. |
| **VNR-SEC-010** | **Medium** | **Fixed (confirmed)** | `src/lib/html-sanitizer.ts` | Regex-based blacklist sanitizer bypassed by `<svg/onload>`, `<img/src=x/onerror>`, entity-encoded `javascript:`, `<style>`, and malformed tags. |
| **VNR-SEC-011** | **Medium** | **Mitigated / Migration Ready (confirmed live)** | `supabase/migrations/20261223120000_security_hardening.sql` | Live anon PostgREST probe confirmed `user_library` returns rows (`user_id`, `series_id`) publicly; `vip_tier`/`vip_expires_at`/`username_changed_at` missing explicit revoke & guard checks; `vip_subscriptions.stripe_session_id` lacked unique index & advisory lock; 4 legacy functions lacked pinned `search_path`. **SQL migration created, awaiting user approval to apply.** |
| **VNR-SEC-012** | **Medium** | **Fixed (confirmed)** | `src/lib/api/public-profile.actions.ts`, `src/lib/api/admin.actions.ts`, `example.actions.ts` | `$getPublicReadingPreferences` bypassed `profile_visibility`/`show_reading_history` via `service_role`; `$generateResetPasswordLink` lacked `redirectTo` origin check; `$setUserBan` didn't revoke Auth sessions; unused `example.actions.ts` removed. |
| **VNR-SEC-013** | **Medium** | **Fixed (confirmed)** | `next.config.ts`, `public/_headers` | Missing CSP header; deprecated `X-XSS-Protection: 1; mode=block`; duplicate `Cache-Control` on `/brand/opt/*`; duplicate `remotePatterns` entry. |
| **VNR-SEC-014** | **Medium** | **Fixed (confirmed)** | `src/app/api/site-settings/route.ts`, `src/lib/payment-server.ts`, `src/app/api/vip/gateway-status/route.ts` | `payment-server.ts` & `gateway-status PUT` queried `site_settings.id = "default"` instead of `"global"` (`CHECK (id = 'global')`); `site-settings PUT` lacked strict Zod schema, hex/URL validation, and `no-store`. |
| **VNR-SEC-015** | **Low** | **Fixed (confirmed)** | `src/app/api/template/status/route.ts`, `src/app/api/vip/gateway-status/route.ts` | Exposed server secret presence flags (`serviceRoleConfigured`, `resendConfigured`, `webhookConfigured`, `mode`, Lemon variants) anonymously. |
| **VNR-SEC-016** | **Low** | **Fixed (confirmed)** | `src/app/api/contact/route.ts`, `release-schedule/route.ts`, `gifs/search/route.ts`, `src/lib/email.ts` | Unbounded in-memory rate-limit/cache maps; spoofable IP header priority; raw error leaks; missing `escapeHtml` on `mailto:`/`userId` and CRLF stripping on email `subject`. |
| **VNR-SEC-017** | **Low** | **Fixed (confirmed)** | `src/components/ui/chart.tsx`, `src/app/page.tsx`, `src/app/articles/page.tsx`, `src/components/Breadcrumbs.tsx` | Raw `JSON.stringify` inside `<script type="application/ld+json">` and unsanitized CSS token interpolation in `ChartStyle`. |
| **VNR-SEC-018** | **Low** | **Fixed (confirmed)** | `src/app/auth/page.tsx` | Inline redirect check did not block `/\evil.com` backslash redirects or ASCII control characters. |

### Informational / Clean Checks
- **No tracked real secrets:** Redacted regex scan across all tracked files found only 1 hit — placeholder value in `.env.example:48`. `.env.local` is untracked and gitignored.
- **Read-only live anon PostgREST checks:** `vip_subscriptions`, `user_notifications`, `reading_history`, `user_roles`, `profile_integrations`, `series_requests`, `comments`, and `chapter_reactions` all returned `[]` (`HTTP 200`) to anonymous queries.
- **Disabled importer/scraper Server Actions:** `scraper.actions.ts`, `comick-import.actions.ts`, and `comix-import.actions.ts` already return disabled stubs.

---

## 4. Detailed Findings & Remediation Records

### VNR-SEC-001 — Image Proxy XSS / Open Arbitrary Content Relay (`CRITICAL`)
- **CWE / OWASP:** CWE-79, CWE-434, CWE-918 / A01:2025, A05:2025 / API10:2023 / ASVS V12.3
- **File:** `src/app/api/proxy/image/route.ts:44-53`
- **Root Cause:** Returned upstream bytes with upstream's raw `Content-Type` header (including `text/html` / `image/svg+xml`) and no `X-Content-Type-Options: nosniff` or sandbox CSP, with unbounded `arrayBuffer()` size.
- **Prerequisite:** Unauthenticated GET request.
- **Impact:** Same-origin script execution on `vnrscans.com` (session token theft from `localStorage`), memory exhaustion via large upstream payloads.
- **Fix:** Switched to `fetchSafePublicUrl` (manual redirect SSRF validation + 10 MB cap + 15s timeout), parsed-hostname `Referer` matching, strict raster-only allowlist + `sniffMagicMime()` verification, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Content-Disposition: inline`, and generic 502 error message.
- **Tests:** `tests/security/ssrf-and-proxy.test.ts` + local smoke test.
- **Status:** **Fixed**.

### VNR-SEC-002 — Payment Verification Forgery & Underpayment (`CRITICAL`)
- **CWE / OWASP:** CWE-345, CWE-472, CWE-639 / A04:2025, A06:2025, A08:2025 / API1:2023, API6:2023
- **Files:** `src/lib/payment-server.ts`, `src/app/api/vip/verify-session/route.ts`
- **Root Cause:** Khalti relied on client-supplied unsigned `purchaseOrderId`; eSewa skipped mandatory field completeness & `product_code` checks; Khalti/eSewa/Razorpay/NOWPayments bypassed `ownerId` checks when parsed ID was empty; none cross-checked paid amounts against `vip_plans`; NOWPayments accepted non-final `"sending"` status.
- **Prerequisite:** Authenticated user + gateway checkout return.
- **Impact:** Unauthorized VIP activation, cross-account receipt claiming, or plan-tier tampering (e.g., paying for Monthly Supporter and claiming Yearly Founder).
- **Fix:** Added HMAC-SHA256 signing/verification on Khalti `purchase_order_id`, required all 5 signed eSewa fields + `product_code` match, enforced non-empty `ownerId === expectedUserId` across all 5 non-Stripe verifiers, validated paid amount ≥ 95% of DB `vip_plans` price (FX tolerance), restricted NOWPayments to `finished`/`confirmed`, and added 15s timeouts.
- **Tests:** `tests/security/auth-webhooks-and-payments.test.ts` (unsigned Khalti, incomplete eSewa `signed_field_names`, mismatched eSewa `product_code`).
- **Status:** **Fixed**.

### VNR-SEC-003 — Vulnerable Dependencies & Dead Legacy Adapter (`HIGH`)
- **CWE / OWASP:** CWE-1395 / A03:2025
- **Files:** `package.json`, `package-lock.json`
- **Root Cause:** `next@15.4.11` predated Dec 2026 security release `15.5.31`; unused `@cloudflare/next-on-pages` retained 390 obsolete packages.
- **Fix:** Removed `@cloudflare/next-on-pages` (and unused `overrides`), upgraded `next` → `15.5.31`, `@opennextjs/cloudflare` → `1.21.2`, `wrangler` → `4.177.0`.
- **Evidence:** `npm audit` dropped from `63` total (`6` crit, `17` high) to `19` total (`1` crit dev, `5` high); production-only `npm audit --omit=dev` is `5` (`0` crit, `2` high, `3` mod).
- **Status:** **Partially Fixed** (deferred `zod@4` major upgrade documented honestly).

### VNR-SEC-004 — Upload MIME Spoofing / Missing Sandbox CSP on `/media` (`HIGH`)
- **CWE / OWASP:** CWE-434, CWE-79 / A05:2025, A08:2025 / ASVS V12.1
- **Files:** `src/lib/media.ts`, `src/app/api/media/upload/route.ts`, `src/app/media/[...key]/route.ts`
- **Fix:** Made `detectMediaMime` strictly magic-byte-only whenever `bytes` are provided (`sniffMagicMime`), returned `""` on unrecognized signatures (HTTP `415`), added `no-store, private` to upload responses, and added `Content-Security-Policy: default-src 'none'; sandbox` + safe MIME fallback on `/media/[...key]`.
- **Tests:** `tests/security/media-and-sanitizer.test.ts`.
- **Status:** **Fixed**.

### VNR-SEC-005 — SSRF Guard IPv6/Redirect Bypass (`HIGH`)
- **CWE / OWASP:** CWE-918 / A01:2025 / API7:2023
- **File:** `src/lib/ssrf-guard.ts`
- **Fix:** Full 8-hextet IPv6 parser covering `::1`, `::`, `::ffff:0:0/96` (both dotted & hex), `64:ff9b::/96`, `100::/64`, `2001:db8::/32`, `2002::/16`, `fc00::/7`, `fe80::/10`, `ff00::/8`, octal IPv4 rejection, credential rejection, port allowlist, and `fetchSafePublicUrl` with manual redirect validation (max 3 hops) + streaming byte cap.
- **Tests:** `tests/security/ssrf-and-proxy.test.ts` (36 blocked URL cases + redirect trap + oversized response).
- **Status:** **Fixed**.

### VNR-SEC-006 – VNR-SEC-018 — Summary
All remaining findings (`VNR-SEC-006` through `VNR-SEC-018`) are fully documented with commit hashes and file lists in [`SECURITY-FIXES.md`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/SECURITY-FIXES.md) and test matrices in [`SECURITY-COVERAGE.md`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/SECURITY-COVERAGE.md).
