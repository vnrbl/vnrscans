# VNRScans Cosmetics & Achievements — Operations Runbook

> **Migration File:** [supabase/migrations/20261224100000_collectible_cosmetics_and_achievements.sql](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/supabase/migrations/20261224100000_collectible_cosmetics_and_achievements.sql)
> **Status:** **UNAPPLIED** to live Supabase (`rswxfmcpvvllnbzfmmdt`). Do NOT apply without staging verification and explicit owner approval.
> *(Note: Earlier security migration `20261223120000_security_hardening.sql` IS already applied and verified with `0` security advisor errors.)*

---

## 1. Schema Overview (Strictly Additive & Idempotent)

| Table / Change | Purpose | Write Access |
| --- | --- | --- |
| `public.cosmetic_catalog` | Authoritative collectible definitions (slot, rarity, eligibility rule, SVG path, `vip_min_tier`, `permanent_on_vip_end`). | Admin-only via RLS (`has_role(..., 'admin')`). |
| `public.cosmetic_entitlements` | Verifiable ownership ledger (`UNIQUE (user_id, cosmetic_id)`, `grant_source`, `status`: `active`/`expired`/`revoked`, `expires_at`). | Direct client `INSERT`/`UPDATE`/`DELETE` **revoked**. Written server-side via service role or audited RPC. |
| `public.user_equipped_cosmetics` | Validated equipped item per slot (`featured_badge_ids`, `hide_optional_badges`). | Direct client writes **revoked**. Validated by `/api/cosmetics/equip`. |
| `public.cosmetic_audit_log` | Append-only audit trail for manual grants, revocations, and reasons (`min 3 chars`). | Admin read-only. Direct client writes **revoked**. |
| `public.user_progression_stats` | Pre-aggregated per-user progression counts avoiding full-history scans. | Direct client writes **revoked**. Updated atomically by `recompute_user_progression_and_achievements`. |
| `public.achievements` (additive cols) | Adds `slug`, `rule_version`, `is_legacy`, `catalog_status`, `reward_cosmetic_ids`, `eligibility_rules`. | Marks `Bookworm`, `Marathon Reader`, `Week Warrior` as Legacy v1 without deleting rows. |
| `public.user_achievements` (additive cols) | Adds `rule_version`, `progress_value`, `progress_target`, `reward_grant_ref`. | Preserves all original unlock dates. |

---

## 2. Security & Least-Privilege Controls

- **RLS Enabled** on all 5 new tables using `(SELECT auth.uid())` for optimal Postgres initplan evaluation.
- **Public Read Boundary:** `user_equipped_cosmetics` is publicly readable only when the user's `profiles.profile_visibility = 'public'` (or owner/admin). Private entitlement ledgers and progression stats are owner/admin-only.
- **Pinned `search_path`:** Both `recompute_user_progression_and_achievements(uuid)` and `admin_manage_cosmetic_entitlement(uuid, text, text, text)` pin `SET search_path = public, pg_temp`.
- **Execution Grants:**
  - `recompute_user_progression_and_achievements`: `service_role` only (`PUBLIC`, `anon`, `authenticated` revoked).
  - `admin_manage_cosmetic_entitlement`: checks `current_setting('role', true)` OR `public.has_role(auth.uid(), 'admin')`, requires documented reason (`>= 3` chars), writes to `cosmetic_audit_log`.
- **API Endpoints (All Server-Validated, `Cache-Control: no-store, private`):**
  - `GET /api/cosmetics/me` — authenticated user's catalog, entitlements, equipped slots, achievements, and real stats.
  - `POST /api/cosmetics/equip` — validates every slot against live eligibility and strips expired/ineligible items.
  - `POST /api/cosmetics/sync-progress` — rate-limited (`10 req / 60s` per `userId:ip` via `createRateLimiter`), runs atomic progression recompute, and idempotently grants newly unlocked rewards.
  - `GET /api/cosmetics/public/[userId]` — public display-only equipped cosmetics (respects profile visibility, leaks no private entitlements).
  - `GET/POST /api/admin/cosmetics` — admin-verified catalog & manual grant/revoke console backed by `admin_manage_cosmetic_entitlement`.

---

## 3. VIP Expiry Reconciliation Policy

- **Active Membership Cosmetics (`permanent_on_vip_end = false`):** All items in **Jade Insignia**, **Crimson Regent**, **Sovereign of the Archive**, and **`badge-vip-patron-seal`** require an active DB VIP tier meeting `vip_min_tier`.
- **Graceful Downgrade:** When a user's VIP expires or downgrades, `sanitizeEquippedForEligibility()` automatically strips only subscription-gated equipped items back to clean defaults (`deco-none`, `frame-none`, `nameplate-none`, `namestyle-default`, `effect-none`) while keeping every earned achievement cosmetic intact.
- **Admin Overrides:** Revoked rows in `cosmetic_entitlements` (`status = 'revoked'`) override both achievement and VIP eligibility until explicitly re-granted with an audit log entry.

---

## 4. Applying the Migration (When Approved)

> **CRITICAL:** Never run `npx supabase db push` against `rswxfmcpvvllnbzfmmdt` because 36 older migrations are already applied out-of-band. Always execute the single additive migration file with `db query`.

```powershell
# 1. Apply the additive migration files in order (requires explicit approval)
npx supabase db query --remote=rswxfmcpvvllnbzfmmdt --yes -f supabase/migrations/20261224100000_collectible_cosmetics_and_achievements.sql
npx supabase db query --remote=rswxfmcpvvllnbzfmmdt --yes -f supabase/migrations/20261224100001_atelier_equipment.sql

# 1b. Seed the cosmetic catalogue and the 22 achievement definitions (idempotent)
npx supabase db query --remote=rswxfmcpvvllnbzfmmdt --yes -f supabase/atelier-catalog.sql
npx supabase db query --remote=rswxfmcpvvllnbzfmmdt --yes -f supabase/atelier-achievements.sql

# 2. Verify tables, RLS, and advisors immediately after
npx supabase db query --remote=rswxfmcpvvllnbzfmmdt "SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename IN ('cosmetic_catalog','cosmetic_entitlements','user_equipped_cosmetics','cosmetic_audit_log','user_progression_stats') ORDER BY tablename;"
npx supabase db advisors --remote=rswxfmcpvvllnbzfmmdt --type=security --level=error
```

Expected: all 5 tables report `rowsecurity = true`, and security advisors report `No issues found`.

*(Note: Before the migration is applied, the app degrades gracefully: `/api/cosmetics/sync-progress` skips the RPC if absent, `/vip` renders the static handcrafted showcase, and Profile Studio / Public Profile operate cleanly without crashes.)*

---

## 5. Rollback Procedure

1. **Application Rollback (Zero DB Risk):** Revert branch merge or deploy previous Cloudflare Workers Version ID (`e9d46a85-b184-41f9-b331-bcaf2fb0b23c`).
2. **Database Rollback (Only if migration was applied and must be undone):**
   Because the migration is strictly additive, existing v1 features ignore the new tables and columns. If full removal is needed, first back up `cosmetic_entitlements` and `cosmetic_audit_log`, then drop the two new RPCs and 5 new tables in reverse dependency order (`user_equipped_cosmetics`, `cosmetic_entitlements`, `cosmetic_audit_log`, `user_progression_stats`, `cosmetic_catalog`). Leave legacy v1 `user_achievements` rows intact.

---

## 6. Prestige Collections, Leaderboards & Seasonal Releases (Branch `feat/prestige-collections`)

> **Status:** APPLIED to hosted Supabase on 2026-12-24: a temporary signed-in test account verified the live leaderboard, quests, collections and admin on vnrscans.com (account deleted after). The hosted project received `20261224100003_prestige.sql` and `prestige-seed.sql`; the earlier atelier migrations and seeds were already present. See [docs/prestige/README.md](docs/prestige/README.md) for the full design, inventory, validation results, measurements, owner approvals and rollback steps.

- **Apply order:** `20261224100000_collectible_cosmetics_and_achievements.sql`, `20261224100001_atelier_equipment.sql`, `20261224100002_admin_full_cosmetics_access.sql`, `20261224100003_prestige.sql`, then seeds `atelier-catalog.sql`, `atelier-achievements.sql`, `prestige-seed.sql`. Never run `supabase db push` on `rswxfmcpvvllnbzfmmdt`; run the single file with `supabase db query --remote=rswxfmcpvvllnbzfmmdt --yes -f <file>`.
- **Production safe-update rule:** hosted PostgREST enforces the safe-update guard (`SQLSTATE 21000`), so every `UPDATE` and `DELETE` inside an RPC function needs a `WHERE` clause. A missing clause in `prestige_manage` (`refresh`) was fixed in `20261224100003_prestige.sql` and applied on 2026-12-24. Test admin refresh after any function change.
- **Defaults:** events, store products, Top Supporters and Top Popular boards are disabled until the owner approves the proposed policies and prices. Do not enable them during migration.
- **Admin console:** `/admin/cosmetics` -> Prestige administration. All operations need a reason and write to `cosmetic_audit_log`. Admin gifting no longer applies to prestige editions.
- **Payments:** store checkout is Stripe test sandbox only (`PRESTIGE_SANDBOX=1`, `sk_test_` key, `whsec_` secret, loopback site URL). No live keys.
- **Rollback:** disable boards/events/products first, then revert the app; database removal needs a reviewed follow-up migration and a backup. Preserve achievement unlock dates and entitlement rows.
