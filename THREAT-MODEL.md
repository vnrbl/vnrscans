# VNRScans Threat Model

**Last Updated:** 2026-12-23  
**Branch:** `security/audit-hardening-2026-12`  
**Target System:** VNRScans (`https://vnrscans.com` / `www.vnrscans.com`) — Next.js 15.5.31 App Router on Cloudflare Workers (`@opennextjs/cloudflare`), Cloudflare R2 (`vnrscans-media`), and Supabase (Auth + Postgres + RLS).

---

## 1. Critical Assets & Data Classification

| Asset / Data Store | Classification | Confidentiality | Integrity | Availability | Primary Storage |
| --- | --- | --- | --- | --- | --- |
| Supabase `service_role` key & gateway secrets (Stripe, PayPal, Khalti, eSewa, Razorpay, Lemon Squeezy, NOWPayments, Resend, Webhook/Cron secrets) | **Secret / Critical** | Critical | Critical | High | Cloudflare Worker Secrets / `.env.local` (never client/repo) |
| User auth credentials, JWTs, recovery links | **Private / High** | Critical | Critical | High | Supabase Auth (`auth.users`) |
| `user_roles` & `user_custom_roles` | **Privileged / High** | Internal/Public badges | Critical | High | Supabase Postgres (RLS) |
| `vip_subscriptions`, `vip_plans`, `profiles.is_vip`, `vip_tier`, `vip_expires_at` | **Financial / High** | Private (per-user) | Critical | High | Supabase Postgres (RLS + `SECURITY DEFINER` RPCs) |
| User private data (`reading_history`, `user_notifications`, `profile_integrations`, private `moments`, private `user_library`) | **Private / Moderate-High** | High | Moderate | Moderate | Supabase Postgres (RLS) |
| Public catalog (`series`, `chapters`, `chapter_pages`, `genres`, `tags`, `site_settings` public fields) | **Public** | Low | High (staff-only write) | High | Supabase Postgres + R2 + Cloudflare Edge Cache |
| Uploaded media (`covers`, `chapters`, `chapter-pages`, `banners`, `avatars`, `comments`, `moments`) | **Mixed (Public read, authenticated/staff write)** | Low (public assets) | High (no active SVG/HTML) | High | Cloudflare R2 (`vnrscans-media`) |
| Admin Server Actions & site settings | **Admin / Critical** | High | Critical | High | Next.js Server Actions + API Routes |

---

## 2. Trust Boundaries

```text
[Untrusted Internet / Browser / Bots]
        │
        ▼ (HTTPS / TLS — Cloudflare Edge)
[Boundary 1: Cloudflare Workers + Next.js App Router (No middleware.ts)]
        │  - Public SSR/ISR HTML, RSC payloads, static assets
        │  - API Route Handlers (/api/**) & /media/[...key]
        │  - 5 Next.js Server Action files (src/lib/api/*.actions.ts)
        │
        ├──► [Boundary 2: Upstream Third-Party Hosts]
        │      - Image CDNs (wowpic1.store, pinimg.com, etc.) via /api/proxy/image
        │      - Fandom MediaWiki API & AniList GraphQL via character-fetcher
        │      - Payment Gateways (Stripe, PayPal, Khalti, eSewa, Razorpay, Lemon Squeezy, NOWPayments)
        │      - Email (Resend) & optional standalone Cloudflare Worker
        │
        ├──► [Boundary 3: Cloudflare R2 Storage (vnrscans-media)]
        │      - Staff-only prefixes (covers, chapters, chapter-pages, banners)
        │      - User-scoped prefixes (avatars/<uid>, comments/<uid>, moments/<uid>)
        │
        └──► [Boundary 4: Supabase Auth & Postgres]
               - PostgREST API with publishable anon key (strict RLS required!)
               - Service-role client (server-only, bypasses RLS — must enforce auth + privacy in code)
```

> **Architectural note:** VNRScans has **no `src/middleware.ts`**. Consistent with Next.js security guidance (Dec 2026 & CVE-2025-29927), middleware is NOT used as an authorization boundary. Every API route, Server Action, and Postgres RLS policy enforces authorization directly at the data/handler layer.

---

## 3. Role-Permission Matrix

| Resource / Action | Anonymous | Reader A (Auth) | Reader B (Auth) | Uploader | Moderator | Admin | `service_role` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Browse public catalog / read public chapters | Allow | Allow | Allow | Allow | Allow | Allow | Allow |
| Read public `site_settings` | Allow | Allow | Allow | Allow | Allow | Allow | Allow |
| Modify `site_settings` / payment config | Deny | Deny | Deny | Deny | Deny | Allow | Allow |
| Upload `avatars/<uid>`, `comments/<uid>`, `moments/<uid>` | Deny | Own `<uid>` only | Own `<uid>` only | Own `<uid>` only | Own `<uid>` only | Own `<uid>` only | Allow |
| Upload `covers`, `chapters`, `chapter-pages`, `banners` | Deny | Deny | Deny | Allow | Allow | Allow | Allow |
| `POST /api/series/[slug]/characters/fandom-import` | Deny | Deny | Deny | Allow | Allow | Allow | Allow |
| `GET /api/series/[slug]/characters?force=true` | Cache only | Cache only | Cache only | Force OK | Force OK | Force OK | Allow |
| Read/modify own `reading_history` / `user_notifications` / `profile_integrations` | Deny | Own only | Own only | Own only | Own only | Own / Admin view | Allow |
| Read another user's reading preferences (`$getPublicReadingPreferences`) | Only if `public` + `show_reading_history` | Only if `public` + `show_reading_history` | Only if `public` + `show_reading_history` | Only if `public` + `show_reading_history` | Only if `public` + `show_reading_history` | Only if `public` + `show_reading_history` | Allow |
| Purchase / verify own VIP checkout | Deny | Own orders only | Own orders only | Own orders only | Own orders only | Own orders only | Allow |
| Grant/revoke VIP (`admin_grant_vip_gift`, `admin_set_vip_subscription_status`) | Deny | Deny | Deny | Deny | Deny | Allow | Allow |
| Claim VIP gift (`claim_vip_gift`) | Deny | Own granted only | Own granted only | Own granted only | Own granted only | Own granted only | Allow |
| Call `upsert_paid_vip_subscription` RPC | Deny | Deny | Deny | Deny | Deny | Deny | Allow |
| Admin Server Actions (`$listUserEmails`, `$deleteUser`, `$setUserBan`, `$generateResetPasswordLink`) | Deny | Deny | Deny | Deny | Deny | Allow | Allow |
| `POST /api/webhooks/new-user` | Deny (secret required) | Deny | Deny | Deny | Deny | Deny | Secret header |
| `POST /api/notify-signup` | Deny | Own email/id only (rate-limited) | Own email/id only (rate-limited) | Own | Own | Own | Allow |
| `GET /api/cron/cleanup-guests` | Deny (`CRON_SECRET`) | Deny | Deny | Deny | Deny | Deny | `CRON_SECRET` |
| `POST /api/chapters/auto-unlock` | Same-origin throttled | Same-origin throttled | Same-origin throttled | Allow | Allow | Allow | `CRON_SECRET` |
| View `checks` in `/api/template/status` & gateway `mode`/`webhookConfigured` | Deny | Deny | Deny | Deny | Deny | Allow | Allow |

---

## 4. Realistic Abuse Scenarios

1. **Account Takeover via Same-Origin Stored/Reflected XSS in Image Proxy (`VNR-SEC-001`):**
   An attacker links `/api/proxy/image?url=https://attacker.test/xss.html` or `xss.svg`. Previously the proxy reflected upstream `Content-Type` without `nosniff`, CSP, or magic-byte checks, letting attacker-supplied HTML/SVG execute JavaScript on `vnrscans.com` and steal Supabase session tokens from `localStorage`. *Mitigated by strict raster-only allowlist, magic-byte sniffing, `nosniff`, and `Content-Security-Policy: default-src 'none'; sandbox`.*
2. **VIP Membership Forgery / Payment Underpayment / Double-Stacking (`VNR-SEC-002`):**
   An attacker tampers with Khalti `purchaseOrderId`, sends an incomplete eSewa `signed_field_names`, replays a completed order from another account, or submits concurrent webhook + return-URL verification requests to gain free/extended VIP. *Mitigated by HMAC-signed Khalti order IDs, mandatory `ownerId` + `product_code` + `signed_field_names` + DB plan-price validation, unique indexes, and advisory transaction locks in the unapplied SQL migration.*
3. **SSRF Against Cloud Metadata / Internal Services (`VNR-SEC-005`):**
   An attacker sends `http://[::ffff:127.0.0.1]/`, `http://[::ffff:a9fe:a9fe]/`, or a public URL returning `302 Location: http://169.254.169.254/` to `/api/proxy/image` or Fandom import. *Mitigated by full IPv6/IPv4-mapped parsing, manual redirect validation on every hop, and hostname allowlisting on Fandom import.*
4. **Malicious File Upload / Polyglot Serving (`VNR-SEC-004`):**
   An authenticated reader uploads HTML/SVG disguised as `avatar.png` (`Content-Type: image/png`). Previously `detectMediaMime` trusted client MIME before checking magic bytes. *Mitigated by making magic-byte sniffing exclusive whenever raw bytes are present and adding sandbox CSP + `nosniff` on `/media/[...key]`.*
5. **Email Spam / Resend Quota Exhaustion (`VNR-SEC-008`):**
   Anonymous bots flood `/api/notify-signup` or `/api/webhooks/new-user` (which previously failed open when `WEBHOOK_SECRET` was unset). *Mitigated by failing closed (503 when unset), requiring verified Supabase JWTs matching email/userId on `/api/notify-signup`, and sliding-window rate limiting.*
6. **Public Scraping Amplification & Cache Busting (`VNR-SEC-007`, `VNR-SEC-009`):**
   Bots repeatedly call `POST /api/series/*/characters/fandom-import`, `GET /api/series/*/characters?force=true`, or `GET /api/chapters/auto-unlock` to exhaust Worker CPU, trigger third-party IP bans, or write arbitrary files. *Mitigated by staff-only enforcement, strict slug regex + `path.resolve` containment, removing `GET` from `auto-unlock`, and global throttling on same-origin triggers.*
7. **Privacy Leakage via Anon RLS / Service-Role Server Actions (`VNR-SEC-011`, `VNR-SEC-012`):**
   Anonymous callers query `user_library` directly (confirmed live returning rows with `user_id`), or invoke `$getPublicReadingPreferences(userId)` for a user whose profile is private. *Mitigated in code (`$getPublicReadingPreferences` checks visibility first) and prepared in the unapplied SQL migration for `user_library` RLS.*
8. **XSS via Novel HTML Sanitizer, JSON-LD, or Chart Styles (`VNR-SEC-010`, `VNR-SEC-017`):**
   Crafted novel markup (`<svg/onload>`, entity-encoded `javascript:`), untrusted JSON-LD strings containing `</script>`, or unsafe chart colors inject script/CSS. *Mitigated by replacing regex sanitizer with an allowlist tokenizer, `safeJsonLd()`, and CSS token validation in `ChartStyle`.*
9. **Supply-Chain & Outdated Framework Risk (`VNR-SEC-003`):**
   Running `next@15.4.11` (vulnerable to Dec 2026 advisories fixed in `15.5.31`) and carrying dead `@cloudflare/next-on-pages` transitive trees (`63` total npm audit findings). *Mitigated by removing `@cloudflare/next-on-pages` and upgrading to `next@15.5.31`, `@opennextjs/cloudflare@1.21.2`, and `wrangler@4.177.0` (`19` total / `5` prod-only).*
