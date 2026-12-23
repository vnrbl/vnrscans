# VNRScans Security Operations Runbook

**Last Updated:** 2026-12-23  
**Applies To:** `vnrscans.com` (Cloudflare Workers + R2 + Supabase)

---

## 1. Security Logging & Telemetry

### What Is Logged (Safe Structured Fields Only)
- **API / Route errors:** Event prefix (e.g., `[ImageProxy]`, `[api/vip/webhook]`, `[api/site-settings]`, `[api/contact]`) + sanitized `err.message` or error class — **never** request bodies, JWTs, `Authorization` headers, cookies, secret values, or raw SQL parameters.
- **RUM telemetry (`POST /api/rum`):** Strictly schema-validated Web Vitals (`LCP`, `INP`, `CLS`, `TTFB`, `FCP`), coarse route group enum (no dynamic slugs/usernames), device memory/core buckets, and effective network type. Emitted via `console.warn` for Cloudflare Workers Observability (`head_sampling_rate: 1`).
- **Auth & VIP audit trail:** Supabase Auth logs sign-ins, password resets, and bans; `vip_subscriptions` records `payment_provider`, `payment_reference`, `gateway_order_id`, `stripe_session_id`, `amount_cents`, `status`, and timestamps.

### What Must NEVER Be Logged
- Passwords, password hashes, reset/recovery links (`action_link`).
- `SUPABASE_SERVICE_ROLE_KEY`, payment secret keys, `WEBHOOK_SECRET`, `CRON_SECRET`, `RESEND_API_KEY`.
- Full `Authorization: Bearer ...` tokens or `Cookie` headers.
- Personal reading history mapped to identities in public telemetry or `/status`.

---

## 2. Monitoring & Alerting Rules

Configure alerts using **existing free-tier Cloudflare Workers Observability, Cloudflare WAF, and Supabase Log Explorer**:

| Signal | Threshold / Trigger | Action |
| --- | --- | --- |
| Sustained `5xx` rate on Workers | `> 2%` over 5 min | Check `wrangler tail` for route prefix; prepare rollback (`wrangler rollback`). |
| Spike in `401`/`403` on `/api/vip/*`, `/api/site-settings`, `/api/webhooks/*` | `> 50` in 5 min from single ASN/IP | Inspect Cloudflare WAF events; consider temporary rate-limit rule. |
| Spike in `403`/`415` on `/api/proxy/image` | `> 30` in 5 min | Likely SSRF probing or non-image proxy abuse; verify no bypass in logs. |
| Spike in `429` on `/api/contact` or `/api/notify-signup` | `> 20` in 10 min | Bot spam attempt; tighten Cloudflare WAF rule on those paths. |
| Unusual Supabase Auth failed logins | `> 30` failures in 5 min | Verify Supabase Auth rate limits & CAPTCHA/Turnstile on `/auth`. |
| Unexpected `vip_subscriptions` active count jump without matching gateway revenue | Any anomalous burst | Freeze manual grants, audit `user_roles`, inspect `vip_subscriptions`. |
| CSP Report-Only violations (after configuring report endpoint) | Unexpected third-party `script-src` | Investigate before promoting CSP to enforced mode. |

---

## 3. Continuous Security Checks & Update Cadence

- **Automated CI (`.github/workflows/security.yml`):** Runs on every push to `main` / `security/**`, every PR to `main`, and weekly Monday `06:00 UTC`:
  - Frozen lockfile install (`npm ci`)
  - TypeScript typecheck (`npx tsc --noEmit`)
  - Automated security regression suite (`npm run test:security`)
  - Redacted secret regex scan across tracked files
  - `npm audit --omit=dev --audit-level=high` report
- **Monthly maintenance:**
  - Review Dependabot / `npm outdated` / Next.js & React security release notes.
  - Check Supabase Database Advisors (`ERROR` and `WARN` findings) in the Supabase Dashboard.
  - Review Cloudflare WAF firewall logs and R2 storage usage for cost anomalies.
- **Quarterly maintenance:**
  - Audit `user_roles` and `user_custom_roles` (least privilege — revoke stale admin/moderator accounts).
  - Verify Supabase backups and perform a **staging restore drill**.
  - Rotate high-value shared secrets (`WEBHOOK_SECRET`, `CRON_SECRET`, `REVALIDATE_SECRET`) and test rollover.

---

## 4. Incident Response Playbook

### Severity Levels
- **SEV-1 (Critical):** Suspected secret leak, active privilege escalation, account takeover, unauthorized payment activation, or database exposure. **Target triage: immediate (< 15 min).**
- **SEV-2 (High):** Working SSRF/XSS bypass, broken auth on a mutation route, sustained availability outage, or mass email/bandwidth cost abuse. **Target triage: < 1 hour.**
- **SEV-3 (Medium/Low):** Isolated error spikes, non-exploitable header regression, or dependency advisory without active exposure. **Target triage: next business day.**

### Response Steps
1. **Contain:**
   - For bad deploy: run `wrangler rollback` (or deploy previous known-good version ID from Cloudflare Dashboard).
   - For compromised secret: rotate immediately via `wrangler secret put <NAME>` and revoke the old key in the provider dashboard (Supabase / Stripe / PayPal / Resend).
   - For abused account: ban via Admin Team panel (now also sets `ban_duration: "876000h"` in Supabase Auth).
   - For abused public endpoint: add a temporary Cloudflare WAF rate-limit or block rule.
2. **Preserve Evidence:** Export relevant Cloudflare Worker logs, WAF events, and Supabase Auth/Postgres logs (sanitized, stored privately — never committed to Git).
3. **Remediate & Verify:** Reproduce safely in local/staging, patch root cause on a branch, add a regression test in `tests/security/`, verify build + tests pass, deploy after review.
4. **Recover & Postmortem:** Confirm metrics normalized, verify data integrity (`vip_subscriptions`, `user_roles`, `profiles`), document root cause and preventive control.

---

## 5. Backup, Restore & Rollback Verification

- **Database (Supabase):** Verify daily backups / PITR status in Supabase Dashboard → Settings → Database → Backups. Never run destructive migrations without a fresh snapshot.
- **Media (Cloudflare R2):** `vnrscans-media` contains covers, chapter pages, avatars, banners, and moments. Periodically confirm lifecycle rules and verify no accidental public write access.
- **Application Rollback (Cloudflare Workers):** Record the deployed Worker Version ID on every release. Roll back in < 1 minute via Cloudflare Dashboard → Workers & Pages → `vnrscans` → Deployments → Rollback, or `wrangler rollback --config wrangler.jsonc`.
- **Database Migration Rollback:** Every migration in `supabase/migrations/` is written idempotently; prepare matching `DOWN` statements in `REVIEW-AND-DEPLOY.md` prior to applying to production.
