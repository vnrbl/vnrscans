# VNRScans Security Fixes Summary

**Branch:** `security/audit-hardening-2026-12`  
**Base Commit:** `495e0dd` (`main`)  
**Total Security Commits:** 7 (implementation + tests + CI + docs; final doc commit pending)

---

## 1. Commit Breakdown

| Commit | Scope | Summary |
| --- | --- | --- |
| `0ca34b9` | Shared primitives | Added `src/lib/security.ts` (constant-time compare, bounded rate limiter, `getClientIp`, strict `isSafeInternalRedirect`, `getAllowedSiteOrigin`, `safeJsonLd`, `sanitizeHeaderValue`, `isSafeObjectKey`, `verifySupabaseStaffRequest`, `NO_STORE_HEADERS`). |
| `b2bfd9d` | SSRF, Proxy, Media, XSS | Hardened `src/lib/ssrf-guard.ts` (full IPv6/mapped-IPv4 parsing, `fetchSafePublicUrl` with manual redirect checks & byte cap), `src/app/api/proxy/image/route.ts` (raster-only magic-byte sniffing, sandbox CSP, `nosniff`), `src/lib/media.ts` (magic-byte-exclusive server sniffing), `src/app/api/media/upload/route.ts` (`no-store`), `src/app/media/[...key]/route.ts` (sandbox CSP + safe MIME fallback), `src/lib/html-sanitizer.ts` (allowlist tokenizer replacing regex sanitizer). |
| `0469eee` | Payments & VIP | Hardened `src/lib/stripe-server.ts` (`getAllowedSiteOrigin`, fetch timeouts), `src/lib/payment-server.ts` (fixed `site_settings` `id="global"`, HMAC-signed Khalti `purchase_order_id`, strict eSewa `signed_field_names` + `product_code`, mandatory `ownerId`, DB plan-price floor validation, removed NOWPayments `"sending"`), and all 6 `/api/vip/*` routes (`no-store, private`, admin-only `mode`/`webhookConfigured`, generic 500s). |
| `a4296ab` | Auth, Actions, Webhooks, APIs | Hardened `fandom-import` (staff-only + `https://<wiki>.fandom.com` allowlist + slug regex), `characters` (`force` staff-only + slug regex), `character-fetcher.ts` (`path.resolve` containment), `SeriesCharactersSection.tsx` (staff UI + Bearer token), `webhooks/new-user` (fail-closed 503 + constant-time + strict Zod), `notify-signup` (JWT + email/id match + rate limit), `chapters/auto-unlock` (removed `GET`, added auth/origin/throttle), `auth/page.tsx` (`isSafeInternalRedirect` + JWT header), `admin.actions.ts` (reset redirect allowlist + auth-layer ban sync), `public-profile.actions.ts` (UUID + privacy gate), deleted `example.actions.ts`, hardened `site-settings`, `template/status`, `contact`, `release-schedule`, `gifs/search`, `email.ts`, `chart.tsx`, `Breadcrumbs.tsx`, `page.tsx`, `articles/page.tsx`. |
| `662a30c` | Headers, SQL, Dependencies | Added `Content-Security-Policy-Report-Only` & set `X-XSS-Protection: 0` in `next.config.ts`, removed duplicate `en-thunderscans.com`, fixed duplicate `Cache-Control` in `public/_headers`, added **unapplied** `supabase/migrations/20261223120000_security_hardening.sql`, removed unused `@cloudflare/next-on-pages` (390 packages removed), upgraded `next` `15.4.11` → `15.5.31`, `@opennextjs/cloudflare` `1.11.0` → `1.21.2`, `wrangler` `4.108.0` → `4.177.0`. |
| `47e7d38` | Tests & CI | Added 4 automated security test suites (`tests/security/*.test.ts`, 67 assertions) and `.github/workflows/security.yml`. |
| `57b4b42` | Lint hygiene | Replaced 3 control-character regexes with explicit code-unit loops to satisfy ESLint `no-control-regex`. |

---

## 2. Before vs. After Security Metrics

| Check | Before | After |
| --- | --- | --- |
| `npm audit` total vulnerabilities | **63** (`6` critical, `17` high, `33` moderate, `7` low) | **19** (`1` critical [dev], `5` high, `13` moderate, `0` low) |
| `npm audit --omit=dev` (production) | Not separated (included `next@15.4.11` criticals) | **5** (`0` critical, `2` high [`postcss`, `zod <4.6.6`], `3` moderate) |
| Installed `next` version | `15.4.11` (vulnerable to Dec 2026 advisories) | `15.5.31` (patched 15.x Maintenance LTS) |
| Image proxy MIME enforcement | Reflected upstream `Content-Type` (incl. HTML/SVG) | Magic-byte raster allowlist + `nosniff` + sandbox CSP |
| Server upload magic-byte check | Trusted client MIME before sniffing | Magic-byte exclusive whenever bytes are passed |
| `POST /api/webhooks/new-user` (secret unset) | Failed open (accepted unauthenticated requests) | Fails closed (`503`, `Cache-Control: no-store, private`) |
| `POST /api/notify-signup` (anonymous) | Open relay (could spam Resend) | Requires verified JWT + email/id match (`401`/`403`/`429`) |
| `POST /api/series/*/characters/fandom-import` | Unauthenticated remote scrape + disk write | Staff-only (`401`/`403`) + `*.fandom.com` allowlist |
| `GET /api/chapters/auto-unlock` | Unauthenticated state-changing GET | Removed (`405`); POST requires secret/staff/same-origin throttle |
| HTML sanitizer | Regex blacklist (bypassable via `<svg/onload>`, entities) | Strict allowlist tokenizer with entity decoding |
| Automated security tests | `0` | **`67 / 67` passing** (`npm run test:security`) |
| GitHub Actions security workflow | None | `.github/workflows/security.yml` |
