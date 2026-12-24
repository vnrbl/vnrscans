# Phase 7 — Database Synchronization, Optimistic Concurrency & Migration Plan

## 1. Live Read-Only Discrepancy Dry-Run Results (24 Dec 2026, `18:16:06 UTC`)

Executed against hosted Supabase project `rswxfmcpvvllnbzfmmdt` (`scratch/phase7-discrepancy-dryrun.mjs`):

| Metric | Authoritative Postgres Value | Discrepancy / Drift Status |
| :--- | :--- | :--- |
| **Hosted Series (`public.series`)** | `20` (`10` manhwa, `5` manga, `5` manhua, `0` novels) | `0` drift after eliminating `studio-store.ts` `DEMO_SERIES` (`5` fake series) |
| **Hosted Chapters (`public.chapters`)** | `400` (`400` published, `0` draft, `0` scheduled) | `0` drift after eliminating `studio-store.ts` (`28` fake chapters / `Solo Leveling Ch. 1–6`) |
| **Verified vs Sample Chapters** | `0` verified · `400` `is_sample = true` (`manifest_status = 'sample'`) | Sample previews explicitly flagged and excluded from verified Qi, achievements, leaderboards, and VIP batch downloads |
| **Counter Drift (`series.chapter_count` vs `chapters`)** | `0` drifted series (`20 / 20` series match actual published count) | Automated repair endpoint `POST /api/admin/operations` (`action: "reconcile_counters"`) + `reconcileSeriesChapterCount()` wired on every chapter mutation |
| **Orphan Page Rows (`chapter_pages`)** | `0` orphan rows | Foreign key & atomic manifest replacement verified |
| **Staff Role Assignments (`user_roles`)** | `2` active staff role assignments | Enforced server-side via `verifySupabaseStaffRequest()` |

## 2. Single Authoritative Entity & Sync Contract

- **Series Workspace (`/api/admin/series` & `/api/admin/series/[id]`):**
  - Core columns write directly to `public.series`.
  - Classification syncs transactionally to `public.series_genres` and `public.series_tags`.
  - Multi-cover gallery syncs to `public.series_covers` (`position 0..N`) and updates `series.cover_url`.
  - Extended CMS metadata (SEO overrides, origin country, publisher, serialization, external trackers, related series, internal staff notes) writes to `series.cms_metadata` (when migration `20261224190000` is applied) AND persists to `public.site_settings` (`id = 'cms_series_meta'`) so 100% of fields work immediately on the live database without downtime.
- **Chapters, Volumes & Revisions (`/api/admin/chapters` & `/api/admin/chapters/[id]`):**
  - Every chapter create, stage transition, replacement, or archive invokes `reconcileSeriesChapterCount(seriesId)`, `invalidateAdminIntegrityCache()`, and `revalidatePublicReaderCache({ seriesSlug, chapterSlug })`.
  - Replacing an existing chapter (`replaceExisting: true`) or editing its page manifest snapshots the prior chapter row + ordered `chapter_pages` into `public.recycle_bin` (`item_type = 'chapter_revision'`) for 1-click rollback.
- **Optimistic Concurrency Control (`409 Conflict`):**
  - `PATCH /api/admin/series/[id]`, `PATCH /api/admin/chapters/[id]`, and `PUT /api/site-settings` compare `expectedUpdatedAt` against the current database row's `updated_at` (`hasOptimisticLockConflict`). Concurrent edits return HTTP `409 Conflict` with `currentUpdatedAt` instead of silently overwriting a colleague's changes.
- **Reversible 30-Day Tombstone Archiving (`public.recycle_bin`):**
  - Series archive (`DELETE /api/admin/series/[id]`), chapter archive (`DELETE /api/admin/chapters/[id]`), comment removal, and announcement removal store complete JSONB snapshots in `public.recycle_bin` with a 30-day retention window and 1-click restore in `Operations → Recycle Bin`.
- **Immutable Staff Audit Trail (`public.admin_activity_logs`):**
  - Every mutating admin API call records `{ actor_id, action, resource_type, resource_id, ip_address, user_agent, details: { previous, next, reason } }` in `public.admin_activity_logs`.

## 3. Additive SQL Migration & Rollback Plan

- **Migration File:** [20261224190000_admin_cms_integrity_and_studio.sql](file:///c:/Users/Mohan%20Thapa%20Magar/Downloads/vnrscans-main/supabase/migrations/20261224190000_admin_cms_integrity_and_studio.sql)
- **Contents:**
  - `ALTER TABLE public.series ADD COLUMN IF NOT EXISTS cms_metadata jsonb, row_version integer, archived_at timestamptz`
  - `ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS volume_number integer, volume_title text, language_code text, row_version integer`
  - `bump_cms_row_version()` trigger (`SECURITY INVOKER`)
  - `public.series_relations`, `public.chapter_revisions`, `public.admin_webhook_outbox` (all with `ENABLE ROW LEVEL SECURITY` and `TO authenticated` role-verified policies)
  - `public.v_series_chapter_integrity WITH (security_invoker = true)`
  - Composite B-tree indexes for admin pagination and audit log queries
- **Backup & Rollback Procedure:**
  1. Take a logical backup or Supabase Point-in-Time snapshot prior to applying DDL in Supabase SQL Editor.
  2. Apply `20261224190000_admin_cms_integrity_and_studio.sql` (100% additive, zero table locks on reader paths beyond fast metadata `ADD COLUMN IF NOT EXISTS`).
  3. If rollback is ever needed, execute the `ROLLBACK PLAN` SQL block at the bottom of `20261224190000_admin_cms_integrity_and_studio.sql`; the application continues operating seamlessly via `site_settings` (`id = 'cms_series_meta'`) and `recycle_bin` revision snapshots.
