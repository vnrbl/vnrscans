-- ============================================================================
-- Migration: 20261224190000_admin_cms_integrity_and_studio.sql
-- Purpose:   Additive schema enhancements for VNRScans Enterprise Admin Studio
--            (admin.vnrscans.com): optimistic concurrency versioning, structured
--            series CMS metadata, chapter volume/revision snapshots, series
--            relationships, webhook outbox, security_invoker discrepancy view,
--            and performance indexes.
-- Safety:    100% additive (IF NOT EXISTS). Does not drop or overwrite data.
-- ============================================================================

BEGIN;

-- 1. Additive CMS & Optimistic Concurrency columns on public.series
ALTER TABLE public.series
  ADD COLUMN IF NOT EXISTS cms_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS row_version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

-- 2. Additive Volume, Language & Concurrency columns on public.chapters
ALTER TABLE public.chapters
  ADD COLUMN IF NOT EXISTS volume_number integer,
  ADD COLUMN IF NOT EXISTS volume_title text,
  ADD COLUMN IF NOT EXISTS language_code text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS row_version integer NOT NULL DEFAULT 1;

-- 3. Automatic row_version & updated_at trigger for optimistic locking
CREATE OR REPLACE FUNCTION public.bump_cms_row_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.row_version := COALESCE(OLD.row_version, 1) + 1;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_series_bump_row_version ON public.series;
CREATE TRIGGER trg_series_bump_row_version
  BEFORE UPDATE ON public.series
  FOR EACH ROW
  EXECUTE FUNCTION public.bump_cms_row_version();

DROP TRIGGER IF EXISTS trg_chapters_bump_row_version ON public.chapters;
CREATE TRIGGER trg_chapters_bump_row_version
  BEFORE UPDATE ON public.chapters
  FOR EACH ROW
  EXECUTE FUNCTION public.bump_cms_row_version();

-- 4. Series Relationships (sequel, prequel, spin-off, adaptation, novel/comic counterpart)
CREATE TABLE IF NOT EXISTS public.series_relations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  target_series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  relation_type text NOT NULL CHECK (
    relation_type IN ('sequel', 'prequel', 'spin_off', 'side_story', 'adaptation', 'novel_counterpart', 'shared_universe')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  CONSTRAINT uq_series_relation UNIQUE (source_series_id, target_series_id, relation_type),
  CONSTRAINT chk_no_self_relation CHECK (source_series_id <> target_series_id)
);

ALTER TABLE public.series_relations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "series_relations_public_read" ON public.series_relations;
CREATE POLICY "series_relations_public_read"
  ON public.series_relations
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "series_relations_staff_write" ON public.series_relations;
CREATE POLICY "series_relations_staff_write"
  ON public.series_relations
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role IN ('admin', 'moderator', 'uploader')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role IN ('admin', 'moderator', 'uploader')
    )
  );

-- 5. Chapter Revision History (atomic page-manifest & prose rollback snapshots)
CREATE TABLE IF NOT EXISTS public.chapter_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  revision_number integer NOT NULL,
  reason text,
  snapshot jsonb NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_chapter_revision_num UNIQUE (chapter_id, revision_number)
);

ALTER TABLE public.chapter_revisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chapter_revisions_staff_read" ON public.chapter_revisions;
CREATE POLICY "chapter_revisions_staff_read"
  ON public.chapter_revisions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role IN ('admin', 'moderator', 'uploader')
    )
  );

DROP POLICY IF EXISTS "chapter_revisions_staff_insert" ON public.chapter_revisions;
CREATE POLICY "chapter_revisions_staff_insert"
  ON public.chapter_revisions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role IN ('admin', 'moderator', 'uploader')
    )
  );

-- 6. Idempotent Webhook Outbox (prevents duplicate Discord release pings)
CREATE TABLE IF NOT EXISTS public.admin_webhook_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  event_type text NOT NULL,
  resource_id uuid,
  target_channel text NOT NULL DEFAULT 'discord_release',
  payload jsonb NOT NULL,
  delivery_status text NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_webhook_outbox ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "webhook_outbox_admin_only" ON public.admin_webhook_outbox;
CREATE POLICY "webhook_outbox_admin_only"
  ON public.admin_webhook_outbox
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'admin'
    )
  );

-- 7. Security-Invoker Series & Chapter Counter Discrepancy View
CREATE OR REPLACE VIEW public.v_series_chapter_integrity
WITH (security_invoker = true)
AS
SELECT
  s.id AS series_id,
  s.slug,
  s.title,
  s.type,
  s.status AS original_run_status,
  s.is_hidden,
  COALESCE(s.chapter_count, 0) AS stored_chapter_count,
  COUNT(c.id) FILTER (WHERE c.status = 'published') AS actual_published_count,
  COUNT(c.id) FILTER (WHERE c.status = 'published' AND COALESCE(c.is_sample, false) = false) AS verified_published_count,
  COUNT(c.id) FILTER (WHERE c.status = 'published' AND COALESCE(c.is_sample, false) = true) AS sample_published_count,
  COUNT(c.id) FILTER (WHERE c.status = 'draft') AS draft_pipeline_count,
  COUNT(c.id) FILTER (WHERE c.status = 'scheduled') AS scheduled_count,
  MIN(c.chapter_number) FILTER (WHERE c.status = 'published') AS min_published_chapter,
  MAX(c.chapter_number) FILTER (WHERE c.status = 'published') AS max_published_chapter,
  (COALESCE(s.chapter_count, 0) <> COUNT(c.id) FILTER (WHERE c.status = 'published')) AS has_count_discrepancy
FROM public.series s
LEFT JOIN public.chapters c ON c.series_id = s.id
GROUP BY s.id;

-- 8. Operational Query Indexes
CREATE INDEX IF NOT EXISTS idx_chapters_series_status_num
  ON public.chapters (series_id, status, chapter_number DESC);

CREATE INDEX IF NOT EXISTS idx_chapters_workflow_stage_updated
  ON public.chapters (status, workflow_stage, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_created_desc
  ON public.admin_activity_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_resource
  ON public.admin_activity_logs (resource_type, resource_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_recycle_bin_deleted_desc
  ON public.recycle_bin (deleted_at DESC);

CREATE INDEX IF NOT EXISTS idx_series_relations_source
  ON public.series_relations (source_series_id);

COMMIT;

-- ============================================================================
-- ROLLBACK PLAN (Execute only if reverting migration 20261224190000):
-- BEGIN;
-- DROP VIEW IF EXISTS public.v_series_chapter_integrity;
-- DROP TABLE IF EXISTS public.admin_webhook_outbox;
-- DROP TABLE IF EXISTS public.chapter_revisions;
-- DROP TABLE IF EXISTS public.series_relations;
-- DROP TRIGGER IF EXISTS trg_chapters_bump_row_version ON public.chapters;
-- DROP TRIGGER IF EXISTS trg_series_bump_row_version ON public.series;
-- DROP FUNCTION IF EXISTS public.bump_cms_row_version();
-- ALTER TABLE public.chapters DROP COLUMN IF EXISTS row_version, DROP COLUMN IF EXISTS language_code, DROP COLUMN IF EXISTS volume_title, DROP COLUMN IF EXISTS volume_number;
-- ALTER TABLE public.series DROP COLUMN IF EXISTS archived_at, DROP COLUMN IF EXISTS row_version, DROP COLUMN IF EXISTS cms_metadata;
-- COMMIT;
-- ============================================================================
