# VNRScans Security Test Report

**Date:** 2026-12-23  
**Branch:** `security/audit-hardening-2026-12`  
**Environment:** Local Windows workstation (`http://127.0.0.1:3011`, isolated production build — no intrusive testing on `vnrscans.com`)

---

## 1. Exact Tool & Dependency Versions

| Tool / Package | Version |
| --- | --- |
| Node.js | `v24.22.0` |
| TypeScript (`tsc`) | `5.9.3` |
| ESLint | `9.39.4` |
| Next.js (`next`) | `15.5.31` *(upgraded from `15.4.11`)* |
| React / React DOM | `19.2.7` |
| `@opennextjs/cloudflare` | `1.21.2` *(upgraded from `1.11.0`)* |
| Wrangler | `4.177.0` *(upgraded from `4.108.0`)* |
| `@supabase/supabase-js` | `2.108.1` |
| `@supabase/ssr` | `0.12.0` |
| `zod` | `3.25.76` |
| `resend` | `6.17.1` |
| `fflate` | `0.8.4` |
| `mammoth` | `1.12.3` |
| `playwright-core` | `1.66.1` |

*External scanners not installed locally:* Semgrep, OSV-Scanner, Gitleaks, OWASP ZAP. (Substituted with manual source/SQL review, `npm audit`, redacted regex secret scan, and automated `node --test` regression suite.)

---

## 2. Test Commands & Verified Results

| Command | Result | Key Output |
| --- | :---: | --- |
| `npm run test:security` (`npx tsx --test tests/security/*.test.ts`) | **PASS** | `67 / 67` passed, `0` failed, `10` suites (`663.8 ms`) |
| `npx tsc --noEmit` | **PASS** | `TSC_EXIT=0` (zero type errors) |
| `npx eslint <12 hardened files>` | **PASS** | `ESLINT_EXIT=0` (after replacing 3 control-char regexes) |
| `Remove-Item -Recurse -Force .next; npm run build` | **PASS** | `BUILD_EXIT=0` (`135/135` static pages generated, Next.js `15.5.31`) |
| `npm run cf:app:build` (`opennextjs-cloudflare build`) | **PASS** | `CF_BUILD_EXIT=0` (`Worker saved in .open-next\worker.js`) |
| `npm audit --json` (before → after) | **IMPROVED** | `63` (`6` crit, `17` high, `33` mod, `7` low) → `19` (`1` crit dev, `5` high, `13` mod, `0` low) |
| `npm audit --omit=dev --json` (prod only) | **IMPROVED** | `5` (`0` crit, `2` high [`postcss`, `zod <4.6.6`], `3` mod [`next`, `semver`, `terser`]) |
| Redacted secret scan (PowerShell regex over `git ls-files`) | **PASS** | `1` hit — dummy example format in `.env.example:48`; `0` real tracked secrets; `.env.local` untracked |

---

## 3. Local Production HTTP Smoke Evidence (`127.0.0.1:3011`)

### Security Response Headers on `GET /home`
```text
HTTP/1.1 200 OK
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-XSS-Protection: 0
Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; font-src 'self' https://fonts.gstatic.com data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.vnrscans.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self' https://epay.esewa.com.np https://rc-epay.esewa.com.np; object-src 'none'; upgrade-insecure-requests
X-Frame-Options: SAMEORIGIN
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), browsing-topics=()
```

### Live Local Negative Authorization & SSRF Checks
| Probe | Expected | Actual |
| --- | :---: | :---: |
| `GET /api/proxy/image?url=http%3A%2F%2F%5B%3A%3Affff%3A127.0.0.1%5D%2Fx.png` | `403` | **`403`** |
| `GET /api/proxy/image?url=http%3A%2F%2F169.254.169.254%2Flatest%2Fmeta-data%2F` | `403` | **`403`** |
| `GET /api/chapters/auto-unlock` | `405` | **`405`** |
| `POST /api/series/solo-leveling/characters/fandom-import` (unauth) | `401` | **`401`** |
| `POST /api/notify-signup` (unauth) | `401` | **`401`** |
| `PUT /api/site-settings` (unauth) | `401` | **`401`** |
| `GET /api/template/status` contains `"checks"` (anon) | `False` | **`False`** |
| `GET /api/vip/gateway-status` `Cache-Control` | `no-store, private` | **`no-store, private`** |
| `GET /api/vip/gateway-status` contains `"webhookConfigured"` (anon) | `False` | **`False`** |

### Core Public Route Regression Check
| Route | HTTP Status |
| --- | :---: |
| `/` | `200` |
| `/home` | `200` |
| `/browse` | `200` |
| `/title/solo-leveling` | `200` |
| `/auth` | `200` |
| `/vip` | `200` |
| `/status` | `200` |

### Read-Only Production Anon PostgREST RLS Check (Non-Intrusive)
- `vip_subscriptions`, `user_notifications`, `reading_history`, `user_roles`, `profile_integrations`, `series_requests`, `comments`, `chapter_reactions`: all returned `[]` (`HTTP 200`).
- `user_library`: **returned rows publicly** (`user_id`, `series_id`) → logged as **`VNR-SEC-011`**, fix prepared in unapplied migration `supabase/migrations/20261223120000_security_hardening.sql`.
- `profiles`, `user_custom_roles`, `series_follows`, `site_settings`: returned public-facing rows by design.

---

## 4. Residual Risks & Limitations (Honest Disclosure)

1. **Live Supabase migration not yet applied:** `supabase/migrations/20261223120000_security_hardening.sql` awaits user approval before running in staging/prod.
2. **CSP is currently `Report-Only`:** Promote to enforced `Content-Security-Policy` after a clean 7-day soak.
3. **Remaining `npm audit` findings (`5` prod-only / `19` total):**
   - `zod@3.25.76` (`GHSA-mrhx-c7xc-m3w5`, high) requires breaking major upgrade to `zod@4`.
   - `postcss` (high, build-time CSS parser inside Next.js), `next` (moderate upstream range up to `16.3.0-preview.10`), `semver`/`terser` (moderate).
   - Dev-only: `cross-spawn` (critical, transitive in dev tooling), `brace-expansion`, `js-yaml`, `ws`, `typescript-eslint`, `minimatch`.
4. **In-memory rate limiting is per-isolate** on Cloudflare Workers — pair with Cloudflare WAF Rate Limiting rules for globally distributed protection.
5. **Not executed in this session:** Live two-user (Reader A vs. Reader B) authenticated E2E against Supabase, live R2 upload/serving tests with synthetic bucket bindings, and live payment gateway sandbox callbacks.
6. **External `verify-journeys.mjs` Playwright script** was not re-run in this pass (only HTTP `200` checks across the 7 core routes were run on the local server).
