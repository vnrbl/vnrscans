# VNRScans Security Audit — Review & Deployment Checklist

**Branch:** `security/audit-hardening-2026-12`  
**Status:** **Ready for Review — NOT Deployed to Production, NO Live DB Migrations Applied**  
**Date:** 2026-12-23

> [!IMPORTANT]
> Per project safeguards, **none** of the following have been executed against production:
> - No push to `main`
> - No `cf:app:deploy` / Cloudflare Workers production deployment
> - No SQL migration applied to live Supabase (`rswxfmcpvvllnbzfmmdt`)
> - No secret rotation or DNS / WAF changes

---

## 1. Approval Required Before Going Live

1. **Review & Merge Branch:** Review commits on `security/audit-hardening-2026-12` and merge to `main`.
2. **Apply Database Migration (Staging → Production):**
   - File: [`supabase/migrations/20261223120000_security_hardening.sql`](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/supabase/migrations/20261223120000_security_hardening.sql)
   - Contents:
     1. `REVOKE UPDATE (vip_tier, vip_expires_at, username_changed_at) ON public.profiles FROM authenticated;`
     2. Strengthen `public.guard_profile_privileged_columns()` (`SET search_path = public, pg_temp`)
     3. Tighten `user_library` `SELECT` RLS policy so private profiles' library rows are hidden from anonymous callers + add aggregate `public.get_series_follower_count(_series_id uuid)` RPC
     4. Add `UNIQUE` partial index `idx_vip_subscriptions_stripe_session_id` + `pg_advisory_xact_lock` in `upsert_paid_vip_subscription()` and `claim_vip_gift()`
     5. Pin `SET search_path = public, pg_temp` on legacy functions (`notify_followers_of_new_chapter`, `sync_library_to_follows`, `get_series_with_latest_chapters`, `set_moments_updated_at`)
   - **Pre-apply check:** Take a Supabase snapshot/backup and confirm no duplicate `stripe_session_id` rows exist in `vip_subscriptions` before creating the unique index:
     ```sql
     SELECT stripe_session_id, count(*)
     FROM public.vip_subscriptions
     WHERE stripe_session_id IS NOT NULL
     GROUP BY stripe_session_id
     HAVING count(*) > 1;
     ```
   - **Post-apply check:** Run Supabase Dashboard → Database → Advisors and verify `0` `ERROR`-level findings. Verify anon `GET /rest/v1/user_library` no longer returns private users' rows.
3. **Manual Cloudflare Worker Secrets Verification (`wrangler secret list`):**
   - Ensure the following secrets are set with **strong random values (≥ 32 chars)** where features are used (values never printed in repo):
     - `WEBHOOK_SECRET` (now **required / fail-closed** for `POST /api/webhooks/new-user` — returns `503` if unset or `< 16` chars!)
     - `CRON_SECRET` (required for `GET /api/cron/cleanup-guests` and privileged `POST /api/chapters/auto-unlock`)
     - `REVALIDATE_SECRET` (if calling `/api/revalidate` from jobs)
     - `VIP_ORDER_SIGNING_SECRET` (optional dedicated HMAC secret for Khalti checkout order signing; falls back to `KHALTI_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY`)
     - Existing `SUPABASE_SERVICE_ROLE_KEY`, payment gateway secrets, and `RESEND_API_KEY`
4. **Manual Supabase Auth Hardening (Dashboard):**
   - Enable **Admin MFA (TOTP)** on all accounts with `role = 'admin'`.
   - Confirm **Email Verification** and **Auth Rate Limits** are enabled.
   - Verify **Site URL & Redirect URLs** allowlist contains only `https://vnrscans.com` and `https://www.vnrscans.com` (remove stale preview/dev URLs from prod project if any).
   - Remove the placeholder `RESEND_API_KEY` example string from `.env.example` if desired (it is a dummy/example format flagged by the secret regex scan; verify `.env.example` contains zero real keys).
5. **Cloudflare Dashboard / WAF Recommendations (Zero Extra Billing):**
   - Add a free **WAF Rate Limiting rule** covering `/api/contact`, `/api/notify-signup`, `/api/proxy/image`, and `/api/vip/checkout`.
   - Confirm **Always Use HTTPS**, **TLS 1.2+**, and **Cache Deception Armor** are enabled in Cloudflare.
   - Verify **`/api/*` and `/auth` are NOT cached publicly** by any custom Cache Rule.
6. **CSP Promotion Plan:**
   - This release ships **`Content-Security-Policy-Report-Only`** in `next.config.ts` so zero pages or third-party artwork break immediately.
   - After deploying, browse `/home`, `/browse`, `/title/[slug]`, reader, `/auth`, `/vip`, `/profile`, and `/admin` in Chrome DevTools Console and review any CSP Report-Only warnings over 7 days.
   - Once clean, rename header to `Content-Security-Policy` (enforced) and tighten `script-src` using nonces in a follow-up PR.

---

## 2. Dependency Changes

| Package | Before | After | Reason |
| --- | --- | --- | --- |
| `next` | `15.4.11` | `15.5.31` | Patched for Next.js December 2026 security release (`GHSA-4f2j-f7g9-g3gf`, `GHSA-rq6j-fh97-5944`, and related 15.x fixes). |
| `@opennextjs/cloudflare` | `1.11.0` | `1.21.2` | Patched Cloudflare adapter compatibility & security advisories. |
| `wrangler` | `4.108.0` | `4.177.0` | Latest patched Wrangler CLI. |
| `@cloudflare/next-on-pages` | `1.13.16` | **Removed** | Unused legacy adapter (zero imports in repo) pulling 390 deprecated/vulnerable transitive packages (`@vercel/*`, etc.). |
| `overrides` block | `@cloudflare/workers-types` override | **Removed** | Only needed for removed `@cloudflare/next-on-pages`. |

**Known Deferred Dependency Items:**
- `zod` (`3.25.76` → `4.x` required by advisory `GHSA-mrhx-c7xc-m3w5`): Major breaking upgrade affecting schemas across the app — schedule as a dedicated migration PR.
- `sharp` (transitive inside `next` image optimization): Re-verify after Next 15.5.31 / OpenNext upgrades.
- Dev-only advisories (`cross-spawn`, `brace-expansion`, `js-yaml`, `ws`, `typescript-eslint`, etc.): Tracked in `SECURITY-AUDIT.md` & `SECURITY-TEST-REPORT.md`.

---

## 3. Rollback Procedures

### Application Rollback (Cloudflare Workers)
1. Previous known-good live Version ID before this branch: `865d15e5-64c0-4ce5-8cc9-8ebc784674cb`.
2. If any issue appears after deploying:
   ```bash
   npx wrangler rollback --config wrangler.jsonc
   ```
   Or revert via Cloudflare Dashboard → Workers & Pages → `vnrscans` → Deployments → Rollback.
3. Git rollback:
   ```bash
   git revert <merge-commit-sha>
   ```

### Database Migration Rollback (If Applied and Issue Occurs)
```sql
-- Restore old user_library policy ONLY if aggregate RPC migration isn't deployed yet
DROP POLICY IF EXISTS "user_library public read" ON public.user_library;
CREATE POLICY "user_library public read"
  ON public.user_library FOR SELECT TO anon, authenticated USING (true);

-- Drop new unique index if needed
DROP INDEX IF EXISTS public.idx_vip_subscriptions_stripe_session_id;
```

---

## 4. Release Checklist

- [ ] Code review completed on `security/audit-hardening-2026-12`
- [ ] `npx tsc --noEmit` exits `0`
- [ ] `npm run test:security` passes all tests
- [ ] Clean `npm run build` exits `0`
- [ ] `npm run cf:app:build` exits `0`
- [ ] Local production smoke tests & Playwright journey check passed
- [ ] `WEBHOOK_SECRET` & `CRON_SECRET` verified in Cloudflare Worker Secrets
- [ ] Supabase backup verified before applying `20261223120000_security_hardening.sql`
- [ ] User explicitly approved production deploy & live migration
- [ ] Post-deploy checks: `/home`, `/browse`, `/title/[slug]`, reader, `/auth`, `/vip`, `/status`, header probe, and `wrangler tail` clean
