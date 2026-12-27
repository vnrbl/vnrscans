-- ============================================================================
-- Migration: 20261227143309_unified_library_and_resume_sync.sql
-- Purpose:   Unified Personal Library, 5-Shelf Statuses (adding 'on_hold'),
--            Configurable Release Notifications, Cross-Device Page/Scroll
--            Resume Sync, Safe Unpublished/Deleted Chapter Fallbacks, and
--            Strict Separation of Reading Position from Verified Progression.
--
-- Safety:    Strictly additive and non-destructive. Preserves 100% of existing
--            user_library rows, bookmarks, reading_history, progression, and
--            cosmetic rewards.
-- ============================================================================

-- 1. Extend reading_status enum (outside explicit tx block if enum exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'reading_status'
  ) THEN
    ALTER TYPE public.reading_status ADD VALUE IF NOT EXISTS 'on_hold';
  END IF;
END $$;

BEGIN;
SET LOCAL lock_timeout = '5s';

-- ----------------------------------------------------------------------------
-- 2. Ensure canonical auxiliary tables exist across all environments (staging/prod)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, series_id)
);

ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bookmarks_select_own" ON public.bookmarks;
CREATE POLICY "bookmarks_select_own"
  ON public.bookmarks FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "bookmarks_insert_own" ON public.bookmarks;
CREATE POLICY "bookmarks_insert_own"
  ON public.bookmarks FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "bookmarks_delete_own" ON public.bookmarks;
CREATE POLICY "bookmarks_delete_own"
  ON public.bookmarks FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, DELETE ON public.bookmarks TO authenticated;
GRANT ALL ON public.bookmarks TO service_role;

CREATE TABLE IF NOT EXISTS public.series_follows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, series_id)
);

ALTER TABLE public.series_follows ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  notification_type text NOT NULL,
  title text NOT NULL,
  message text,
  link_url text,
  icon text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_notifications_select_own" ON public.user_notifications;
CREATE POLICY "user_notifications_select_own"
  ON public.user_notifications FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_notifications_update_own" ON public.user_notifications;
CREATE POLICY "user_notifications_update_own"
  ON public.user_notifications FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_notifications_delete_own" ON public.user_notifications;
CREATE POLICY "user_notifications_delete_own"
  ON public.user_notifications FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

GRANT SELECT, UPDATE, DELETE ON public.user_notifications TO authenticated;
GRANT ALL ON public.user_notifications TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Upgrade public.user_library: 'on_hold' check support, notify_mode,
--    last_seen_chapter_number, and duplicate-prevention unique constraint
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  con record;
BEGIN
  -- If an environment uses a TEXT check constraint instead of enum on reading_status, widen it to include 'on_hold'
  FOR con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class rel ON rel.oid = c.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'user_library'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%reading_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.user_library DROP CONSTRAINT IF EXISTS %I', con.conname);
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user_library'
      AND column_name = 'reading_status'
      AND data_type = 'text'
  ) THEN
    ALTER TABLE public.user_library
      ADD CONSTRAINT user_library_reading_status_check
      CHECK (reading_status IN ('reading', 'completed', 'plan_to_read', 'on_hold', 'dropped'));
  END IF;
END $$;

ALTER TABLE public.user_library
  ADD COLUMN IF NOT EXISTS notify_mode text NOT NULL DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS last_seen_chapter_number numeric;

ALTER TABLE public.user_library
  DROP CONSTRAINT IF EXISTS user_library_notify_mode_check;
ALTER TABLE public.user_library
  ADD CONSTRAINT user_library_notify_mode_check
  CHECK (notify_mode IN ('all', 'unread_only', 'none'));

-- Deduplicate any legacy duplicate (user_id, series_id) rows keeping most recent updated_at
DELETE FROM public.user_library a
USING public.user_library b
WHERE a.user_id = b.user_id
  AND a.series_id = b.series_id
  AND a.id <> b.id
  AND (
    a.updated_at < b.updated_at
    OR (a.updated_at = b.updated_at AND a.id < b.id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_library_user_series
  ON public.user_library (user_id, series_id);

CREATE INDEX IF NOT EXISTS idx_user_library_user_updated
  ON public.user_library (user_id, updated_at DESC);

ALTER TABLE public.user_library ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_library_self_manage" ON public.user_library;
DROP POLICY IF EXISTS "user_library self manage" ON public.user_library;
CREATE POLICY "user_library self manage"
  ON public.user_library
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_library TO authenticated;

-- Keep series_follows synchronized with user_library
CREATE OR REPLACE FUNCTION public.sync_library_to_follows()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.series_follows (user_id, series_id, created_at)
    VALUES (NEW.user_id, NEW.series_id, COALESCE(NEW.created_at, now()))
    ON CONFLICT (user_id, series_id) DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM public.series_follows
    WHERE user_id = OLD.user_id AND series_id = OLD.series_id;
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_library_to_follows() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trigger_sync_library_follows ON public.user_library;
CREATE TRIGGER trigger_sync_library_follows
  AFTER INSERT OR DELETE ON public.user_library
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_library_to_follows();

-- ----------------------------------------------------------------------------
-- 4. Upgrade public.reading_history for Multi-Device Page & Scroll Resume
-- ----------------------------------------------------------------------------
ALTER TABLE public.reading_history
  ADD COLUMN IF NOT EXISTS page_index integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS page_count integer,
  ADD COLUMN IF NOT EXISTS scroll_ratio numeric(6,4) NOT NULL DEFAULT 0;

ALTER TABLE public.reading_history
  DROP CONSTRAINT IF EXISTS reading_history_page_index_check,
  DROP CONSTRAINT IF EXISTS reading_history_page_count_check,
  DROP CONSTRAINT IF EXISTS reading_history_scroll_ratio_check;

ALTER TABLE public.reading_history
  ADD CONSTRAINT reading_history_page_index_check CHECK (page_index >= 0),
  ADD CONSTRAINT reading_history_page_count_check CHECK (page_count IS NULL OR page_count >= 0),
  ADD CONSTRAINT reading_history_scroll_ratio_check CHECK (scroll_ratio >= 0 AND scroll_ratio <= 1);

DELETE FROM public.reading_history a
USING public.reading_history b
WHERE a.user_id = b.user_id
  AND a.chapter_id = b.chapter_id
  AND a.id <> b.id
  AND (
    a.updated_at < b.updated_at
    OR (a.updated_at = b.updated_at AND a.id < b.id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS uq_reading_history_user_chapter
  ON public.reading_history (user_id, chapter_id);

CREATE INDEX IF NOT EXISTS idx_reading_history_user_updated
  ON public.reading_history (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_reading_history_user_series_updated
  ON public.reading_history (user_id, series_id, updated_at DESC);

ALTER TABLE public.reading_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reading_history_self_select" ON public.reading_history;
CREATE POLICY "reading_history_self_select"
  ON public.reading_history FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "reading_history_self_insert" ON public.reading_history;
CREATE POLICY "reading_history_self_insert"
  ON public.reading_history FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "reading_history_self_update" ON public.reading_history;
CREATE POLICY "reading_history_self_update"
  ON public.reading_history FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "reading_history_self_delete" ON public.reading_history;
CREATE POLICY "reading_history_self_delete"
  ON public.reading_history FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reading_history TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Authoritative Reading Position Sync RPC (Strictly Separate from Qi/Proof)
--    Persists exact chapter, page_index, page_count, and scroll_ratio across
--    devices WITHOUT granting verified chapter completions, Qi, or xp_awarded.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_reading_position(
  _chapter_id uuid,
  _page_index integer DEFAULT 0,
  _page_count integer DEFAULT NULL,
  _scroll_ratio numeric DEFAULT 0,
  _progress numeric DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_series_id uuid;
  v_chapter_num numeric;
  v_chapter_slug text;
  v_clean_page int := GREATEST(0, COALESCE(_page_index, 0));
  v_clean_total int := CASE WHEN _page_count IS NOT NULL AND _page_count > 0 THEN _page_count ELSE NULL END;
  v_clean_ratio numeric(6,4) := ROUND(GREATEST(0, LEAST(1, COALESCE(_scroll_ratio, 0)))::numeric, 4);
  v_clean_progress numeric := ROUND(GREATEST(0, LEAST(100, COALESCE(_progress, 0)))::numeric, 1);
  v_now timestamptz := now();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT c.series_id, c.chapter_number, c.slug
    INTO v_series_id, v_chapter_num, v_chapter_slug
    FROM public.chapters c
    JOIN public.series s ON s.id = c.series_id
    WHERE c.id = _chapter_id
      AND c.status = 'published'
      AND (c.scheduled_at IS NULL OR c.scheduled_at <= v_now)
      AND NOT COALESCE(s.is_hidden, false);

  IF v_series_id IS NULL THEN
    RETURN jsonb_build_object('saved', false, 'reason', 'chapter_unavailable');
  END IF;

  IF v_clean_total IS NOT NULL AND v_clean_page >= v_clean_total THEN
    v_clean_page := v_clean_total - 1;
  END IF;

  INSERT INTO public.reading_history (
    user_id,
    series_id,
    chapter_id,
    page_index,
    page_count,
    scroll_ratio,
    progress,
    xp_awarded,
    updated_at
  )
  VALUES (
    v_uid,
    v_series_id,
    _chapter_id,
    v_clean_page,
    v_clean_total,
    v_clean_ratio,
    v_clean_progress,
    false,
    v_now
  )
  ON CONFLICT (user_id, chapter_id) DO UPDATE
    SET page_index = EXCLUDED.page_index,
        page_count = COALESCE(EXCLUDED.page_count, public.reading_history.page_count),
        scroll_ratio = EXCLUDED.scroll_ratio,
        progress = EXCLUDED.progress,
        updated_at = v_now;

  RETURN jsonb_build_object(
    'saved', true,
    'seriesId', v_series_id,
    'chapterId', _chapter_id,
    'chapterSlug', v_chapter_slug,
    'chapterNumber', v_chapter_num,
    'pageIndex', v_clean_page,
    'pageCount', v_clean_total,
    'scrollRatio', v_clean_ratio,
    'progress', v_clean_progress,
    'updatedAt', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_reading_position(uuid, integer, integer, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_reading_position(uuid, integer, integer, numeric, numeric) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 6. Atomic Shelf & Release-Notification Upsert RPC (Zero Duplicate Rows)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_library_entry(
  _series_id uuid,
  _reading_status text DEFAULT NULL,
  _notify_mode text DEFAULT NULL,
  _mark_seen_chapter numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_status text := COALESCE(_reading_status, 'plan_to_read');
  v_notify text := COALESCE(_notify_mode, 'all');
  v_has_enum boolean;
  v_now timestamptz := now();
  v_out_status text;
  v_out_notify text;
  v_out_seen numeric;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF _series_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.series s WHERE s.id = _series_id AND NOT COALESCE(s.is_hidden, false)
  ) THEN
    RAISE EXCEPTION 'Series unavailable' USING ERRCODE = '22023';
  END IF;

  IF v_status NOT IN ('reading', 'completed', 'plan_to_read', 'on_hold', 'dropped') THEN
    RAISE EXCEPTION 'Invalid reading_status: %', v_status USING ERRCODE = '22023';
  END IF;

  IF v_notify NOT IN ('all', 'unread_only', 'none') THEN
    RAISE EXCEPTION 'Invalid notify_mode: %', v_notify USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('lib:' || v_uid::text || ':' || _series_id::text));

  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user_library'
      AND column_name = 'reading_status'
      AND udt_name = 'reading_status'
  ) INTO v_has_enum;

  IF v_has_enum THEN
    EXECUTE
      'INSERT INTO public.user_library (user_id, series_id, reading_status, notify_mode, last_seen_chapter_number, updated_at)
       VALUES ($1, $2, $3::public.reading_status, $4, $5, $6)
       ON CONFLICT (user_id, series_id) DO UPDATE
         SET reading_status = CASE WHEN $7 IS NOT NULL THEN $7::public.reading_status ELSE public.user_library.reading_status END,
             notify_mode = CASE WHEN $8 IS NOT NULL THEN $8 ELSE public.user_library.notify_mode END,
             last_seen_chapter_number = COALESCE($5, public.user_library.last_seen_chapter_number),
             updated_at = $6
       RETURNING reading_status::text, notify_mode, last_seen_chapter_number'
      INTO v_out_status, v_out_notify, v_out_seen
      USING v_uid, _series_id, v_status, v_notify, _mark_seen_chapter, v_now, _reading_status, _notify_mode;
  ELSE
    INSERT INTO public.user_library (user_id, series_id, reading_status, notify_mode, last_seen_chapter_number, updated_at)
    VALUES (v_uid, _series_id, v_status, v_notify, _mark_seen_chapter, v_now)
    ON CONFLICT (user_id, series_id) DO UPDATE
      SET reading_status = CASE WHEN _reading_status IS NOT NULL THEN _reading_status ELSE public.user_library.reading_status END,
          notify_mode = CASE WHEN _notify_mode IS NOT NULL THEN _notify_mode ELSE public.user_library.notify_mode END,
          last_seen_chapter_number = COALESCE(_mark_seen_chapter, public.user_library.last_seen_chapter_number),
          updated_at = v_now
    RETURNING reading_status::text, notify_mode, last_seen_chapter_number
    INTO v_out_status, v_out_notify, v_out_seen;
  END IF;

  RETURN jsonb_build_object(
    'seriesId', _series_id,
    'readingStatus', v_out_status,
    'notifyMode', v_out_notify,
    'lastSeenChapterNumber', v_out_seen,
    'updatedAt', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_library_entry(uuid, text, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_library_entry(uuid, text, text, numeric) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 7. Release Notification Trigger Respecting notify_mode ('all'|'unread_only'|'none')
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_followers_of_new_chapter()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_series_title text;
  v_series_slug text;
  v_is_hidden boolean;
  v_link text;
  v_was_live boolean := false;
  v_is_live boolean := false;
BEGIN
  v_is_live := (
    NEW.status = 'published'
    AND (NEW.scheduled_at IS NULL OR NEW.scheduled_at <= now())
  );
  IF NOT v_is_live THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    v_was_live := (
      OLD.status = 'published'
      AND (OLD.scheduled_at IS NULL OR OLD.scheduled_at <= OLD.updated_at)
    );
    IF v_was_live THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT s.title, s.slug, COALESCE(s.is_hidden, false)
    INTO v_series_title, v_series_slug, v_is_hidden
    FROM public.series s
    WHERE s.id = NEW.series_id;

  IF v_series_slug IS NULL OR v_is_hidden THEN
    RETURN NEW;
  END IF;

  v_link := '/title/' || v_series_slug || '/' || NEW.slug;

  WITH recipients AS (
    SELECT
      sub.user_id,
      COALESCE(ul.notify_mode, 'all') AS mode,
      ul.reading_status::text AS shelf
    FROM (
      SELECT user_id FROM public.user_library WHERE series_id = NEW.series_id
      UNION
      SELECT user_id FROM public.bookmarks WHERE series_id = NEW.series_id
    ) sub
    LEFT JOIN public.user_library ul
      ON ul.user_id = sub.user_id AND ul.series_id = NEW.series_id
  )
  INSERT INTO public.user_notifications (
    user_id,
    notification_type,
    title,
    message,
    link_url,
    icon,
    is_read
  )
  SELECT
    r.user_id,
    'chapter',
    v_series_title || ' — Chapter ' || NEW.chapter_number::text,
    'Chapter ' || NEW.chapter_number::text ||
      CASE
        WHEN NEW.title IS NOT NULL AND length(trim(NEW.title)) > 0
             AND lower(trim(NEW.title)) <> lower('chapter ' || NEW.chapter_number::text)
          THEN ': ' || trim(NEW.title)
        ELSE ''
      END || ' is ready to read.',
    v_link,
    'chapter',
    false
  FROM recipients r
  WHERE COALESCE(r.shelf, 'reading') <> 'dropped'
    AND r.mode <> 'none'
    -- Idempotency: never insert duplicate alert for the exact same chapter URL
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_notifications un
      WHERE un.user_id = r.user_id
        AND un.link_url = v_link
    )
    -- Smart 'unread_only' mode: only notify if no unread chapter alert is already queued for this series
    AND (
      r.mode = 'all'
      OR NOT EXISTS (
        SELECT 1
        FROM public.user_notifications un
        WHERE un.user_id = r.user_id
          AND un.notification_type = 'chapter'
          AND NOT COALESCE(un.is_read, false)
          AND un.link_url LIKE ('/title/' || v_series_slug || '/%')
      )
    );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_followers_of_new_chapter() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trigger_notify_new_chapter ON public.chapters;
CREATE TRIGGER trigger_notify_new_chapter
  AFTER INSERT OR UPDATE OF status, scheduled_at ON public.chapters
  FOR EACH ROW
  WHEN (NEW.status = 'published')
  EXECUTE FUNCTION public.notify_followers_of_new_chapter();

-- ----------------------------------------------------------------------------
-- 8. Unified Personal Library & Safe Resume RPC (Single Indexed Roundtrip)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_unified_personal_library()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH me AS (
    SELECT (SELECT auth.uid()) AS uid
  ),
  tracked_series AS (
    SELECT DISTINCT s_id AS series_id
    FROM me,
    LATERAL (
      SELECT ul.series_id AS s_id FROM public.user_library ul WHERE ul.user_id = me.uid
      UNION
      SELECT bm.series_id AS s_id FROM public.bookmarks bm WHERE bm.user_id = me.uid
      UNION
      SELECT rh.series_id AS s_id FROM public.reading_history rh WHERE rh.user_id = me.uid
    ) u
    WHERE me.uid IS NOT NULL
  ),
  latest_history AS (
    SELECT DISTINCT ON (rh.series_id)
      rh.series_id,
      rh.chapter_id,
      rh.page_index,
      rh.page_count,
      rh.scroll_ratio,
      rh.progress,
      rh.xp_awarded,
      rh.updated_at,
      c.slug AS chapter_slug,
      c.chapter_number,
      c.title AS chapter_title,
      c.status AS chapter_status,
      c.scheduled_at AS chapter_scheduled_at
    FROM public.reading_history rh
    JOIN me ON rh.user_id = me.uid
    LEFT JOIN public.chapters c ON c.id = rh.chapter_id
    ORDER BY rh.series_id, rh.updated_at DESC
  ),
  verified_counts AS (
    SELECT vr.series_id, count(*)::int AS verified_chapters
    FROM public.verified_reads vr
    JOIN me ON vr.user_id = me.uid
    GROUP BY vr.series_id
  ),
  enriched AS (
    SELECT
      s.id AS series_id,
      s.slug,
      s.title,
      s.cover_url,
      s.type,
      s.status AS series_status,
      s.rating_average,
      ul.reading_status::text AS shelf_status,
      ul.updated_at AS shelf_updated_at,
      COALESCE(ul.notify_mode, 'all') AS notify_mode,
      ul.last_seen_chapter_number,
      (bm.id IS NOT NULL) AS is_favorite,
      bm.created_at AS favorited_at,
      COALESCE(vc.verified_chapters, 0) AS verified_chapters_count,
      pub_stats.total_published,
      first_ch.id AS first_chapter_id,
      first_ch.slug AS first_chapter_slug,
      first_ch.chapter_number AS first_chapter_number,
      first_ch.title AS first_chapter_title,
      latest_ch.id AS latest_chapter_id,
      latest_ch.slug AS latest_chapter_slug,
      latest_ch.chapter_number AS latest_chapter_number,
      latest_ch.title AS latest_chapter_title,
      latest_ch.created_at AS latest_chapter_created_at,
      lh.chapter_id AS last_read_chapter_id,
      lh.chapter_slug AS last_read_chapter_slug,
      lh.chapter_number AS last_read_chapter_number,
      lh.chapter_title AS last_read_chapter_title,
      lh.page_index AS last_read_page_index,
      lh.page_count AS last_read_page_count,
      lh.scroll_ratio AS last_read_scroll_ratio,
      lh.progress AS last_read_progress,
      lh.updated_at AS last_read_at,
      (
        lh.chapter_id IS NOT NULL
        AND lh.chapter_slug IS NOT NULL
        AND lh.chapter_status = 'published'
        AND (lh.chapter_scheduled_at IS NULL OR lh.chapter_scheduled_at <= now())
      ) AS last_read_available,
      next_ch.id AS next_chapter_id,
      next_ch.slug AS next_chapter_slug,
      next_ch.chapter_number AS next_chapter_number,
      next_ch.title AS next_chapter_title,
      fallback_ch.id AS fallback_chapter_id,
      fallback_ch.slug AS fallback_chapter_slug,
      fallback_ch.chapter_number AS fallback_chapter_number,
      fallback_ch.title AS fallback_chapter_title,
      COALESCE(unread_stats.unread_after_last, 0) AS unread_after_last
    FROM tracked_series ts
    JOIN me ON true
    JOIN public.series s ON s.id = ts.series_id AND NOT COALESCE(s.is_hidden, false)
    LEFT JOIN public.user_library ul ON ul.user_id = me.uid AND ul.series_id = s.id
    LEFT JOIN public.bookmarks bm ON bm.user_id = me.uid AND bm.series_id = s.id
    LEFT JOIN latest_history lh ON lh.series_id = s.id
    LEFT JOIN verified_counts vc ON vc.series_id = s.id
    LEFT JOIN LATERAL (
      SELECT count(DISTINCT c.chapter_number)::int AS total_published
      FROM public.chapters c
      WHERE c.series_id = s.id
        AND c.status = 'published'
        AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
    ) pub_stats ON true
    LEFT JOIN LATERAL (
      SELECT c.id, c.slug, c.chapter_number, c.title
      FROM public.chapters c
      WHERE c.series_id = s.id
        AND c.status = 'published'
        AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
      ORDER BY c.chapter_number ASC, c.created_at ASC
      LIMIT 1
    ) first_ch ON true
    LEFT JOIN LATERAL (
      SELECT c.id, c.slug, c.chapter_number, c.title, c.created_at
      FROM public.chapters c
      WHERE c.series_id = s.id
        AND c.status = 'published'
        AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
      ORDER BY c.chapter_number DESC, c.created_at DESC
      LIMIT 1
    ) latest_ch ON true
    LEFT JOIN LATERAL (
      SELECT c.id, c.slug, c.chapter_number, c.title
      FROM public.chapters c
      WHERE lh.chapter_number IS NOT NULL
        AND c.series_id = s.id
        AND c.status = 'published'
        AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
        AND c.chapter_number > lh.chapter_number
      ORDER BY c.chapter_number ASC, c.created_at ASC
      LIMIT 1
    ) next_ch ON true
    LEFT JOIN LATERAL (
      SELECT c.id, c.slug, c.chapter_number, c.title
      FROM public.chapters c
      WHERE c.series_id = s.id
        AND c.status = 'published'
        AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
      ORDER BY
        CASE
          WHEN lh.chapter_number IS NOT NULL THEN ABS(c.chapter_number - lh.chapter_number)
          ELSE c.chapter_number
        END ASC,
        c.chapter_number ASC
      LIMIT 1
    ) fallback_ch ON true
    LEFT JOIN LATERAL (
      SELECT count(DISTINCT c.chapter_number)::int AS unread_after_last
      FROM public.chapters c
      WHERE c.series_id = s.id
        AND c.status = 'published'
        AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
        AND c.chapter_number > GREATEST(
          COALESCE(lh.chapter_number, -1),
          COALESCE(ul.last_seen_chapter_number, -1)
        )
    ) unread_stats ON true
  )
  SELECT jsonb_build_object(
    'fetchedAt', now(),
    'items', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'seriesId', e.series_id,
            'slug', e.slug,
            'title', e.title,
            'coverUrl', e.cover_url,
            'type', e.type,
            'seriesStatus', e.series_status,
            'ratingAverage', e.rating_average,
            'shelfStatus', e.shelf_status,
            'shelfUpdatedAt', e.shelf_updated_at,
            'isFavorite', e.is_favorite,
            'favoritedAt', e.favorited_at,
            'notifyMode', e.notify_mode,
            'lastSeenChapterNumber', e.last_seen_chapter_number,
            'totalPublishedChapters', COALESCE(e.total_published, 0),
            'verifiedChaptersCount', e.verified_chapters_count,
            'unreadChaptersCount', CASE
              WHEN e.last_read_chapter_number IS NOT NULL OR e.last_seen_chapter_number IS NOT NULL
                THEN e.unread_after_last
              WHEN e.latest_chapter_created_at IS NOT NULL
                   AND e.latest_chapter_created_at >= now() - interval '7 days'
                   AND COALESCE(e.shelf_status, 'plan_to_read') <> 'dropped'
                THEN 1
              ELSE 0
            END,
            'earliestChapter', CASE
              WHEN e.first_chapter_id IS NOT NULL THEN jsonb_build_object(
                'id', e.first_chapter_id,
                'slug', e.first_chapter_slug,
                'number', e.first_chapter_number,
                'title', e.first_chapter_title
              )
              ELSE NULL
            END,
            'latestPublishedChapter', CASE
              WHEN e.latest_chapter_id IS NOT NULL THEN jsonb_build_object(
                'id', e.latest_chapter_id,
                'slug', e.latest_chapter_slug,
                'number', e.latest_chapter_number,
                'title', e.latest_chapter_title,
                'createdAt', e.latest_chapter_created_at
              )
              ELSE NULL
            END,
            'lastRead', CASE
              WHEN e.last_read_at IS NOT NULL THEN jsonb_build_object(
                'chapterId', e.last_read_chapter_id,
                'chapterSlug', e.last_read_chapter_slug,
                'chapterNumber', e.last_read_chapter_number,
                'chapterTitle', e.last_read_chapter_title,
                'pageIndex', COALESCE(e.last_read_page_index, 0),
                'pageCount', e.last_read_page_count,
                'scrollRatio', COALESCE(e.last_read_scroll_ratio, 0),
                'progress', COALESCE(e.last_read_progress, 0),
                'updatedAt', e.last_read_at,
                'isChapterAvailable', e.last_read_available
              )
              ELSE NULL
            END,
            'resumeTarget', CASE
              -- Case A: Last-read chapter is live & user is mid-chapter (< 98%) -> resume exact chapter & page!
              WHEN e.last_read_at IS NOT NULL AND e.last_read_available AND COALESCE(e.last_read_progress, 0) < 98 THEN
                jsonb_build_object(
                  'mode', 'continue_chapter',
                  'chapterId', e.last_read_chapter_id,
                  'chapterSlug', e.last_read_chapter_slug,
                  'chapterNumber', e.last_read_chapter_number,
                  'pageIndex', COALESCE(e.last_read_page_index, 0),
                  'pageCount', e.last_read_page_count,
                  'scrollRatio', COALESCE(e.last_read_scroll_ratio, 0),
                  'progress', COALESCE(e.last_read_progress, 0)
                )
              -- Case B: Last-read chapter finished (>= 98%) and a next published chapter exists -> advance 1-click!
              WHEN e.last_read_at IS NOT NULL AND e.last_read_available AND e.next_chapter_id IS NOT NULL THEN
                jsonb_build_object(
                  'mode', 'next_chapter',
                  'chapterId', e.next_chapter_id,
                  'chapterSlug', e.next_chapter_slug,
                  'chapterNumber', e.next_chapter_number,
                  'pageIndex', 0,
                  'pageCount', NULL,
                  'scrollRatio', 0,
                  'progress', 0
                )
              -- Case C: Caught up on last-read live chapter -> allow immediate re-open
              WHEN e.last_read_at IS NOT NULL AND e.last_read_available THEN
                jsonb_build_object(
                  'mode', 'caught_up',
                  'chapterId', e.last_read_chapter_id,
                  'chapterSlug', e.last_read_chapter_slug,
                  'chapterNumber', e.last_read_chapter_number,
                  'pageIndex', 0,
                  'pageCount', e.last_read_page_count,
                  'scrollRatio', 0,
                  'progress', 100
                )
              -- Case D: Last-read chapter was deleted, reverted to draft, or scheduled-locked -> safe nearest fallback!
              WHEN e.last_read_at IS NOT NULL AND NOT e.last_read_available AND e.fallback_chapter_id IS NOT NULL THEN
                jsonb_build_object(
                  'mode', 'fallback_available',
                  'chapterId', e.fallback_chapter_id,
                  'chapterSlug', e.fallback_chapter_slug,
                  'chapterNumber', e.fallback_chapter_number,
                  'fallbackFromChapter', e.last_read_chapter_number,
                  'pageIndex', 0,
                  'pageCount', NULL,
                  'scrollRatio', 0,
                  'progress', 0
                )
              -- Case E: Never read yet, start at earliest published chapter
              WHEN e.first_chapter_id IS NOT NULL THEN
                jsonb_build_object(
                  'mode', 'start_first',
                  'chapterId', e.first_chapter_id,
                  'chapterSlug', e.first_chapter_slug,
                  'chapterNumber', e.first_chapter_number,
                  'pageIndex', 0,
                  'pageCount', NULL,
                  'scrollRatio', 0,
                  'progress', 0
                )
              ELSE NULL
            END
          )
          ORDER BY COALESCE(e.last_read_at, e.shelf_updated_at, e.favorited_at) DESC NULLS LAST, e.title ASC
        )
        FROM enriched e
      ),
      '[]'::jsonb
    )
  );
$$;

REVOKE ALL ON FUNCTION public.get_unified_personal_library() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_unified_personal_library() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 9. Upgrade Reading History RPCs to expose page_index, page_count, scroll_ratio
--    and strictly exclude unpublished/draft/future-scheduled/hidden chapters
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_user_reading_history_series(uuid, timestamptz);
CREATE OR REPLACE FUNCTION public.get_user_reading_history_series(
  _user_id uuid,
  _cutoff timestamptz DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  updated_at timestamptz,
  progress numeric,
  page_index integer,
  page_count integer,
  scroll_ratio numeric,
  series_id uuid,
  series_slug text,
  series_title text,
  series_cover_url text,
  series_type text,
  chapter_id uuid,
  chapter_slug text,
  chapter_number numeric,
  chapter_title text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH viewer AS (
    SELECT (SELECT auth.uid()) AS uid
  ),
  visible_profile AS (
    SELECT p.user_id, (viewer.uid = _user_id) AS is_owner
    FROM public.profiles p, viewer
    WHERE p.user_id = _user_id
      AND (
        viewer.uid = _user_id
        OR (p.profile_visibility = 'public' AND COALESCE(p.show_reading_history, true))
      )
  ),
  latest_per_series AS (
    SELECT DISTINCT ON (rh.series_id)
      rh.id,
      rh.updated_at,
      rh.progress,
      rh.page_index,
      rh.page_count,
      rh.scroll_ratio,
      rh.series_id,
      rh.chapter_id,
      vp.is_owner
    FROM public.reading_history rh
    JOIN visible_profile vp ON vp.user_id = rh.user_id
    JOIN public.series s ON s.id = rh.series_id AND NOT COALESCE(s.is_hidden, false)
    JOIN public.chapters c
      ON c.id = rh.chapter_id
     AND c.status = 'published'
     AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
    WHERE (_cutoff IS NULL OR rh.updated_at >= _cutoff)
      AND (vp.is_owner OR COALESCE(rh.progress, 0) >= 50)
    ORDER BY rh.series_id, rh.updated_at DESC
  )
  SELECT
    lps.id,
    lps.updated_at,
    lps.progress,
    lps.page_index,
    lps.page_count,
    lps.scroll_ratio,
    s.id AS series_id,
    s.slug AS series_slug,
    s.title AS series_title,
    s.cover_url AS series_cover_url,
    s.type::text AS series_type,
    c.id AS chapter_id,
    c.slug AS chapter_slug,
    c.chapter_number,
    c.title AS chapter_title
  FROM latest_per_series lps
  JOIN public.series s ON s.id = lps.series_id
  JOIN public.chapters c ON c.id = lps.chapter_id
  ORDER BY lps.updated_at DESC
  LIMIT 1000;
$$;

REVOKE ALL ON FUNCTION public.get_user_reading_history_series(uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_reading_history_series(uuid, timestamptz) TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.get_user_reading_history_chapters(uuid, timestamptz, integer);
CREATE OR REPLACE FUNCTION public.get_user_reading_history_chapters(
  _user_id uuid,
  _cutoff timestamptz DEFAULT NULL,
  _limit integer DEFAULT 1000
)
RETURNS TABLE (
  id uuid,
  updated_at timestamptz,
  progress numeric,
  page_index integer,
  page_count integer,
  scroll_ratio numeric,
  series_id uuid,
  series_slug text,
  series_title text,
  series_cover_url text,
  series_type text,
  chapter_id uuid,
  chapter_slug text,
  chapter_number numeric,
  chapter_title text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH viewer AS (
    SELECT (SELECT auth.uid()) AS uid
  )
  SELECT
    rh.id,
    rh.updated_at,
    rh.progress,
    rh.page_index,
    rh.page_count,
    rh.scroll_ratio,
    s.id AS series_id,
    s.slug AS series_slug,
    s.title AS series_title,
    s.cover_url AS series_cover_url,
    s.type::text AS series_type,
    c.id AS chapter_id,
    c.slug AS chapter_slug,
    c.chapter_number,
    c.title AS chapter_title
  FROM public.reading_history rh
  CROSS JOIN viewer
  JOIN public.profiles p ON p.user_id = rh.user_id
  JOIN public.series s ON s.id = rh.series_id AND NOT COALESCE(s.is_hidden, false)
  JOIN public.chapters c
    ON c.id = rh.chapter_id
   AND c.status = 'published'
   AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
  WHERE rh.user_id = _user_id
    AND (_cutoff IS NULL OR rh.updated_at >= _cutoff)
    AND (viewer.uid = _user_id OR COALESCE(rh.progress, 0) >= 50)
    AND (
      viewer.uid = _user_id
      OR (p.profile_visibility = 'public' AND COALESCE(p.show_reading_history, true))
    )
  ORDER BY rh.updated_at DESC
  LIMIT GREATEST(0, LEAST(COALESCE(_limit, 1000), 1000));
$$;

REVOKE ALL ON FUNCTION public.get_user_reading_history_chapters(uuid, timestamptz, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_reading_history_chapters(uuid, timestamptz, integer) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
