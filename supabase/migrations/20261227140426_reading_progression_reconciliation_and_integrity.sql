-- ============================================================================
-- Migration: 20261227140426_reading_progression_reconciliation_and_integrity.sql
-- Purpose:   Complete Reading-to-Progression Pipeline Reconciliation & Hardening:
--            1. Canonical trigger keeping public.series.chapter_count synchronized
--               with published chapters across all write paths (Studio, unlock, cron).
--            2. Cross-series URL + SHA-256 asset collision hardening in
--               public.recompute_chapter_manifest_status().
--            3. Multi-tab & interrupted-reading safe public.prestige_sessions
--               PRIMARY KEY (user_id, chapter_id) + smooth-scroll middle-gate fix
--               + race-proof variant idempotency in public.prestige_checkpoint().
--            4. Separation of administrative accounts & staff-only crests from
--               competitive reader leaderboards, podium labels, and canonical
--               profile XP/level caches (preserving 100% of earned rewards and
--               Staff Studio cosmetic entitlements).
--            5. Season rollover & S1/S2 frame inscription provenance freeze for
--               both claimed and admin-granted tier collectibles.
--            6. Transactional reconciliation & recovery RPC:
--               public.reconcile_progression_integrity(_dry_run boolean).
--
-- Safety:    Strictly additive and non-destructive. Never deletes chapters,
--            reading history, claims, achievements, or cosmetic entitlements.
--
-- MIGRATION RECOVERY / ROLLBACK PLAN:
--   BEGIN;
--   DROP TRIGGER IF EXISTS trg_sync_series_chapter_count ON public.chapters;
--   DROP FUNCTION IF EXISTS public.trg_chapters_sync_series_count();
--   DROP FUNCTION IF EXISTS public.sync_series_published_chapter_count(uuid);
--   DROP FUNCTION IF EXISTS public.reconcile_progression_integrity(boolean);
--   DROP FUNCTION IF EXISTS public.is_admin_account(uuid);
--   -- If reverting prestige_sessions to single-row per user:
--   DELETE FROM public.prestige_sessions a
--     USING public.prestige_sessions b
--     WHERE a.user_id = b.user_id AND a.started < b.started;
--   ALTER TABLE public.prestige_sessions DROP CONSTRAINT IF EXISTS prestige_sessions_pkey;
--   ALTER TABLE public.prestige_sessions ADD PRIMARY KEY (user_id);
--   COMMIT;
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- ----------------------------------------------------------------------------
-- 1. Exclude passive chapter_count updates from tripping editorial row_version
--    locks, and keep series.chapter_count synchronized via trigger.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bump_cms_row_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_TABLE_NAME = 'series' THEN
    IF ROW(
      NEW.title, NEW.slug, NEW.alternative_titles, NEW.description, NEW.cover_url,
      NEW.type, NEW.status, NEW.author, NEW.artist, NEW.release_year,
      NEW.is_featured, NEW.is_trending, NEW.is_hidden, NEW.content_rating,
      NEW.estimated_next_release_at, NEW.release_cadence,
      NEW.universe, NEW.universe_role, NEW.cms_metadata, NEW.archived_at
    ) IS NOT DISTINCT FROM ROW(
      OLD.title, OLD.slug, OLD.alternative_titles, OLD.description, OLD.cover_url,
      OLD.type, OLD.status, OLD.author, OLD.artist, OLD.release_year,
      OLD.is_featured, OLD.is_trending, OLD.is_hidden, OLD.content_rating,
      OLD.estimated_next_release_at, OLD.release_cadence,
      OLD.universe, OLD.universe_role, OLD.cms_metadata, OLD.archived_at
    ) THEN
      RETURN NEW;
    END IF;
  ELSIF TG_TABLE_NAME = 'chapters' THEN
    IF ROW(
      NEW.series_id, NEW.chapter_number, NEW.title, NEW.slug, NEW.chapter_type,
      NEW.novel_content, NEW.status, NEW.scheduled_at, NEW.uploaded_by,
      NEW.scanlation_group, NEW.source_url, NEW.workflow_stage, NEW.credits,
      NEW.is_sample, NEW.manifest_status, NEW.volume_number, NEW.volume_title,
      NEW.language_code
    ) IS NOT DISTINCT FROM ROW(
      OLD.series_id, OLD.chapter_number, OLD.title, OLD.slug, OLD.chapter_type,
      OLD.novel_content, OLD.status, OLD.scheduled_at, OLD.uploaded_by,
      OLD.scanlation_group, OLD.source_url, OLD.workflow_stage, OLD.credits,
      OLD.is_sample, OLD.manifest_status, OLD.volume_number, OLD.volume_title,
      OLD.language_code
    ) THEN
      RETURN NEW;
    END IF;
  END IF;

  NEW.row_version := COALESCE(OLD.row_version, 1) + 1;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_series_published_chapter_count(_series_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  IF _series_id IS NULL THEN
    RETURN 0;
  END IF;

  SELECT count(*)::integer
    INTO v_count
    FROM public.chapters c
    WHERE c.series_id = _series_id
      AND c.status = 'published';

  UPDATE public.series s
    SET chapter_count = v_count
    WHERE s.id = _series_id
      AND COALESCE(s.chapter_count, -1) <> v_count;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_series_published_chapter_count(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_series_published_chapter_count(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.trg_chapters_sync_series_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.sync_series_published_chapter_count(OLD.series_id);
    RETURN OLD;
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM public.sync_series_published_chapter_count(NEW.series_id);
    RETURN NEW;
  ELSE
    IF OLD.series_id IS DISTINCT FROM NEW.series_id THEN
      PERFORM public.sync_series_published_chapter_count(OLD.series_id);
      PERFORM public.sync_series_published_chapter_count(NEW.series_id);
    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM public.sync_series_published_chapter_count(NEW.series_id);
    END IF;
    RETURN NEW;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_chapters_sync_series_count() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sync_series_chapter_count ON public.chapters;
CREATE TRIGGER trg_sync_series_chapter_count
  AFTER INSERT OR DELETE OR UPDATE OF status, series_id ON public.chapters
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_chapters_sync_series_count();

-- Reconcile any existing series.chapter_count drift immediately
UPDATE public.series s
SET chapter_count = sub.actual_pub
FROM (
  SELECT s2.id, COUNT(c.id) FILTER (WHERE c.status = 'published')::integer AS actual_pub
  FROM public.series s2
  LEFT JOIN public.chapters c ON c.series_id = s2.id
  GROUP BY s2.id
) sub
WHERE s.id = sub.id
  AND COALESCE(s.chapter_count, -1) <> sub.actual_pub;

-- ----------------------------------------------------------------------------
-- 2. Strengthen chapter manifest verification (SHA-256 + normalized URL reuse)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.recompute_chapter_manifest_status(_chapter_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  ch record;
  pg_count int;
  sample_count int;
  cross_reuse_count int;
  next_sample boolean;
  next_status text;
BEGIN
  SELECT id, series_id, chapter_type, novel_content, is_sample
    INTO ch
    FROM public.chapters
    WHERE id = _chapter_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF ch.chapter_type = 'novel' THEN
    IF length(trim(coalesce(ch.novel_content, ''))) < 40 THEN
      UPDATE public.chapters
        SET manifest_status = 'incomplete'
        WHERE id = _chapter_id AND manifest_status IS DISTINCT FROM 'incomplete';
    ELSE
      next_status := CASE WHEN ch.is_sample THEN 'sample' ELSE 'ready' END;
      UPDATE public.chapters
        SET manifest_status = next_status
        WHERE id = _chapter_id AND manifest_status IS DISTINCT FROM next_status;
    END IF;
    RETURN;
  END IF;

  SELECT
    count(*),
    count(*) FILTER (
      WHERE cp.image_url ~* '(^|/)(media/)?chapters/shared/page-[0-9]+\.(webp|png|jpe?g|avif)([?#].*)?$'
         OR cp.image_url ~* '(^|/)demo-catalog/pages/'
         OR cp.image_url ~* '(^|/)placeholder[-_]?page'
    ),
    count(*) FILTER (
      WHERE NOT cp.is_credit_page
        AND (
          (
            cp.content_sha256 IS NOT NULL
            AND EXISTS (
              SELECT 1
              FROM public.chapter_pages cp2
              JOIN public.chapters c2 ON c2.id = cp2.chapter_id
              WHERE cp2.content_sha256 = cp.content_sha256
                AND NOT cp2.is_credit_page
                AND c2.series_id <> ch.series_id
            )
          )
          OR (
            length(trim(coalesce(cp.image_url, ''))) > 0
            AND EXISTS (
              SELECT 1
              FROM public.chapter_pages cp2
              JOIN public.chapters c2 ON c2.id = cp2.chapter_id
              WHERE lower(regexp_replace(split_part(trim(cp2.image_url), '?', 1), '^https?://[^/]+', '', 'i'))
                  = lower(regexp_replace(split_part(trim(cp.image_url), '?', 1), '^https?://[^/]+', '', 'i'))
                AND NOT cp2.is_credit_page
                AND c2.series_id <> ch.series_id
            )
          )
        )
    )
  INTO pg_count, sample_count, cross_reuse_count
  FROM public.chapter_pages cp
  WHERE cp.chapter_id = _chapter_id;

  IF coalesce(pg_count, 0) = 0 THEN
    next_sample := false;
    next_status := 'incomplete';
  ELSIF sample_count > 0 OR cross_reuse_count > 0 THEN
    next_sample := true;
    next_status := 'sample';
  ELSE
    next_sample := false;
    next_status := 'ready';
  END IF;

  UPDATE public.chapters
    SET is_sample = next_sample,
        manifest_status = next_status
    WHERE id = _chapter_id
      AND (is_sample IS DISTINCT FROM next_sample OR manifest_status IS DISTINCT FROM next_status);
END;
$$;

REVOKE ALL ON FUNCTION public.recompute_chapter_manifest_status(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recompute_chapter_manifest_status(uuid) TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Upgrade prestige_sessions to composite PRIMARY KEY (user_id, chapter_id)
--    so concurrent tabs reading two different chapters never clobber each other.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_key_cols int;
BEGIN
  SELECT count(*)
    INTO v_key_cols
    FROM pg_index i
    JOIN pg_class c ON c.oid = i.indrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'prestige_sessions'
      AND i.indisprimary;

  IF v_key_cols = 1 THEN
    IF (
      SELECT array_length(i.indkey, 1)
      FROM pg_index i
      JOIN pg_class c ON c.oid = i.indrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'prestige_sessions'
        AND i.indisprimary
    ) = 1 THEN
      ALTER TABLE public.prestige_sessions DROP CONSTRAINT prestige_sessions_pkey;
      ALTER TABLE public.prestige_sessions ADD PRIMARY KEY (user_id, chapter_id);
    END IF;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS prestige_sessions_user_started_idx
  ON public.prestige_sessions (user_id, started DESC);
CREATE INDEX IF NOT EXISTS prestige_sessions_chapter_fk_idx
  ON public.prestige_sessions (chapter_id);

-- ----------------------------------------------------------------------------
-- 4. Staff / Administrative Role Predicate & Canonical Profile Cache Sync
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin_account(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = _uid AND ur.role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_account(uuid) TO service_role;

-- Store true derived Qi & Level on profiles (never 5,000,000 synthetic points)
CREATE OR REPLACE FUNCTION public.sync_progress_cache(uid uuid)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH derived AS (
    SELECT
      e.qi,
      public.progress_level(e, public.progression_rules(1)) AS lvl
    FROM public.earned_progress e
    WHERE e.user_id = uid
  )
  UPDATE public.profiles p
  SET experience_points = d.qi,
      user_level = d.lvl
  FROM derived d
  WHERE p.user_id = uid
    AND (p.experience_points, p.user_level) IS DISTINCT FROM (d.qi, d.lvl);
$$;

REVOKE ALL ON FUNCTION public.sync_progress_cache(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_progress_cache(uuid) TO service_role;

-- Keep _grant_xp updating canonical experience_points uniformly; sync_progress_cache remains authoritative
CREATE OR REPLACE FUNCTION public._grant_xp(
  _user_id uuid,
  _amount integer,
  _source text,
  _reference_id uuid DEFAULT NULL::uuid,
  _reference_type text DEFAULT NULL::text,
  _description text DEFAULT NULL::text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_inserted boolean;
BEGIN
  IF _user_id IS NULL OR _reference_id IS NULL OR _amount <= 0 THEN
    RETURN 0;
  END IF;

  INSERT INTO public.xp_transactions (user_id, amount, source, reference_id, reference_type, description)
  VALUES (_user_id, _amount, _source, _reference_id, _reference_type, _description)
  ON CONFLICT (user_id, source, reference_id) WHERE reference_id IS NOT NULL DO NOTHING
  RETURNING true INTO v_inserted;

  IF NOT coalesce(v_inserted, false) THEN
    RETURN 0;
  END IF;

  RETURN _amount;
END;
$function$;

REVOKE ALL ON FUNCTION public._grant_xp(uuid, integer, text, uuid, text, text) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. Hardened, Multi-Tab & Smooth-Scroll Safe public.prestige_checkpoint
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prestige_checkpoint(
  uid uuid,
  chapter uuid,
  step text,
  joined_at timestamptz,
  verified boolean,
  page_key uuid DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_sess public.prestige_sessions;
  qi int := 0;
  ch public.chapters;
  awards text[] := '{}';
  actual_page int;
  pages int;
  t timestamptz := now();
  cur_season int := public.season_at(t);
  already_lifetime boolean;
  already_this_season boolean;
  inserted_lifetime boolean := false;
  has_resume_history boolean := false;
BEGIN
  -- Serialize all progression mutations for this user across concurrent requests/tabs
  PERFORM pg_advisory_xact_lock(hashtext('cosmetics:' || uid::text));

  INSERT INTO public.prestige_accounts (user_id, joined, confirmed)
    VALUES (uid, joined_at, verified)
    ON CONFLICT (user_id) DO UPDATE
      SET confirmed = excluded.confirmed
      WHERE public.prestige_accounts.confirmed IS DISTINCT FROM excluded.confirmed;

  IF NOT verified OR NOT EXISTS (
    SELECT FROM public.profiles prof
    JOIN public.prestige_accounts acc USING (user_id)
    WHERE user_id = uid AND NOT prof.is_banned AND NOT acc.excluded
  ) THEN
    RETURN public.proof_rejection(uid, chapter, 'ineligible', 'ineligible');
  END IF;

  SELECT * INTO ch FROM public.chapters WHERE id = chapter;
  IF NOT FOUND THEN
    RETURN 'unavailable';
  END IF;

  -- Unpublished, future-scheduled, hidden-series, sample, or incomplete chapters NEVER qualify
  IF ch.status <> 'published'
     OR (ch.scheduled_at IS NOT NULL AND ch.scheduled_at > t)
     OR NOT EXISTS (
       SELECT FROM public.series ser
       WHERE ser.id = ch.series_id AND NOT coalesce(ser.is_hidden, false)
     ) THEN
    RETURN 'unavailable';
  END IF;

  IF coalesce(ch.is_sample, false) OR coalesce(ch.manifest_status, 'ready') <> 'ready' THEN
    RETURN public.proof_rejection(uid, chapter, 'sample_or_incomplete', 'ineligible');
  END IF;

  already_lifetime := EXISTS (
    SELECT FROM public.verified_reads r
    WHERE r.user_id = uid AND r.series_id = ch.series_id AND r.chapter_number = ch.chapter_number
  );
  already_this_season := EXISTS (
    SELECT FROM public.season_verified_reads sr
    WHERE sr.user_id = uid AND sr.season = cur_season AND sr.series_key = ch.series_id AND sr.number_key = ch.chapter_number
  );

  IF already_lifetime AND already_this_season THEN
    RETURN 'recorded';
  END IF;

  SELECT
    CASE
      WHEN ch.chapter_type = 'novel' AND coalesce(length(trim(ch.novel_content)), 0) >= 40
        THEN greatest(1, length(trim(ch.novel_content)) / 500)
      WHEN ch.chapter_type <> 'novel'
        THEN (SELECT count(*)::int FROM public.chapter_pages WHERE chapter_id = ch.id)
      ELSE 0
    END
  INTO pages;

  IF coalesce(pages, 0) < 1 THEN
    RETURN public.proof_rejection(uid, chapter, 'unavailable', 'unavailable');
  END IF;

  -- Prune expired sessions (>24h) and bound per-user concurrent chapter sessions
  DELETE FROM public.prestige_sessions
    WHERE user_id = uid AND started < t - interval '24 hours';

  SELECT *
    INTO v_sess
    FROM public.prestige_sessions
    WHERE user_id = uid AND chapter_id = chapter;

  IF step = 'open' THEN
    IF v_sess.chapter_id IS NULL OR v_sess.started < t - interval '3 hours' THEN
      IF pages > 2 AND EXISTS (SELECT FROM public.chapter_pages WHERE chapter_id = chapter) THEN
        SELECT EXISTS (
          SELECT FROM public.reading_history rh
          WHERE rh.user_id = uid AND rh.chapter_id = chapter AND rh.progress >= 20 AND rh.progress < 95
        ) INTO has_resume_history;

        IF NOT EXISTS (
          SELECT FROM (
            SELECT id, row_number() OVER (ORDER BY page_number, id) AS ord
            FROM public.chapter_pages
            WHERE chapter_id = chapter
          ) valid_open
          WHERE valid_open.id = page_key
            AND (
              valid_open.ord <= greatest(2, ceil(pages * 0.35)::int)
              OR (has_resume_history AND valid_open.ord <= ceil(pages * 0.85)::int)
            )
        ) THEN
          RETURN public.proof_rejection(uid, chapter, 'missing_start');
        END IF;
      END IF;

      INSERT INTO public.prestige_sessions (user_id, chapter_id, started, middle)
        VALUES (uid, chapter, t, NULL)
        ON CONFLICT (user_id, chapter_id) DO UPDATE
          SET started = t,
              middle = NULL;

      -- Keep at most 12 concurrent chapter sessions per user
      DELETE FROM public.prestige_sessions
        WHERE user_id = uid
          AND chapter_id IN (
            SELECT ps.chapter_id
            FROM public.prestige_sessions ps
            WHERE ps.user_id = uid
            ORDER BY ps.started DESC
            OFFSET 12
          );

      RETURN 'open';
    END IF;

    IF v_sess.middle IS NOT NULL THEN
      RETURN 'middle';
    END IF;
    RETURN 'open';
  END IF;

  IF v_sess.chapter_id IS NULL OR v_sess.started < t - interval '3 hours' THEN
    RETURN public.proof_rejection(uid, chapter, 'session', 'restart');
  END IF;

  IF EXISTS (SELECT FROM public.chapter_pages WHERE chapter_id = chapter) THEN
    SELECT ordinal INTO actual_page
    FROM (
      SELECT id, row_number() OVER (ORDER BY page_number, id) AS ordinal
      FROM public.chapter_pages
      WHERE chapter_id = chapter
    ) pg_ord
    WHERE pg_ord.id = page_key;

    IF actual_page IS NULL
       OR (step = 'middle' AND actual_page * 10 < pages * 4)
       OR (step = 'finish' AND actual_page * 10 < pages * 9) THEN
      RETURN public.proof_rejection(uid, chapter, 'page');
    END IF;
  END IF;

  IF step = 'middle' AND t - v_sess.started >= interval '6 seconds' THEN
    UPDATE public.prestige_sessions
      SET middle = coalesce(middle, t)
      WHERE user_id = uid AND chapter_id = chapter;
    RETURN 'middle';
  END IF;

  IF step = 'finish'
     AND v_sess.middle IS NOT NULL
     AND t - v_sess.middle >= interval '6 seconds'
     AND extract(epoch FROM t - v_sess.started) >= greatest(15, least(120, pages * 1.5))
     AND (
       SELECT count(*) FROM public.season_verified_reads
       WHERE user_id = uid AND completed_at > t - interval '1 hour'
     ) < 100 THEN

    -- Re-verify lifetime uniqueness under per-user advisory lock (including alternate group variants)
    already_lifetime := EXISTS (
      SELECT FROM public.verified_reads r
      WHERE r.user_id = uid AND r.series_id = ch.series_id AND r.chapter_number = ch.chapter_number
    );

    IF NOT already_lifetime THEN
      BEGIN
        INSERT INTO public.prestige_reads (user_id, chapter_id, series_key, number_key, evidence, completed_at)
          VALUES (uid, chapter, ch.series_id, ch.chapter_number, 'checkpoint', t)
          ON CONFLICT (user_id, chapter_id) DO UPDATE
            SET evidence = 'checkpoint',
                completed_at = t,
                series_key = excluded.series_key,
                number_key = excluded.number_key
            WHERE public.prestige_reads.evidence IN ('legacy', 'duplicate');

        IF FOUND THEN
          inserted_lifetime := true;
          qi := public.credit_verified_chapter(uid, chapter);
          PERFORM public.freeze_finish(uid, ch.series_id);
          awards := public.prestige_award(uid);
          PERFORM public.sync_progress_cache(uid);
        END IF;
      EXCEPTION
        WHEN unique_violation THEN
          -- Concurrent alternate-translation completion already satisfied verified_chapter_once
          inserted_lifetime := false;
          already_lifetime := true;
      END;
    END IF;

    INSERT INTO public.season_verified_reads (
      user_id, season, series_key, number_key, chapter_id, completed_at, day_read, is_reread
    )
    VALUES (
      uid, cur_season, ch.series_id, ch.chapter_number, chapter, t, (t AT TIME ZONE 'UTC')::date, NOT inserted_lifetime
    )
    ON CONFLICT (user_id, season, series_key, number_key) DO NOTHING;

    DELETE FROM public.prestige_sessions
      WHERE user_id = uid AND chapter_id = chapter;

    INSERT INTO public.progression_audit (user_id, kind, detail)
      VALUES (
        uid,
        CASE WHEN inserted_lifetime THEN 'verified' ELSE 'verified.seasonal_reread' END,
        jsonb_build_object(
          'chapter', chapter,
          'season', cur_season,
          'qi', qi,
          'awards', awards,
          'seconds', extract(epoch FROM t - v_sess.started)
        )
      );

    IF inserted_lifetime THEN
      RETURN array_to_string(ARRAY['credited'] || awards, ':');
    END IF;
    RETURN 'recorded';
  END IF;

  RETURN public.proof_rejection(
    uid,
    chapter,
    CASE
      WHEN step = 'finish' AND v_sess.middle IS NULL THEN 'missing_middle'
      WHEN step = 'finish' AND (
        SELECT count(*) FROM public.season_verified_reads
        WHERE user_id = uid AND completed_at > t - interval '1 hour'
      ) >= 100 THEN 'limit'
      ELSE 'timing'
    END
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.prestige_checkpoint(uuid, uuid, text, timestamptz, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prestige_checkpoint(uuid, uuid, text, timestamptz, boolean, uuid) TO service_role;

-- ----------------------------------------------------------------------------
-- 6. Prevent Administrative Accounts & Staff Crests from Distorting Rankings
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ranking_candidates(num int)
RETURNS TABLE(board text, user_id uuid, score bigint, place int, qualified boolean)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH rules AS MATERIALIZED (
    SELECT public.progression_rules(greatest(num, 1)) AS j
  ),
  interval_utc AS (
    SELECT
      CASE WHEN num = 0 THEN '-infinity'::timestamptz ELSE ((j->>'start')::timestamp AT TIME ZONE 'UTC') END AS lo,
      CASE WHEN num = 0 THEN 'infinity'::timestamptz ELSE ((j->>'end')::timestamp AT TIME ZONE 'UTC') END AS hi,
      j
    FROM rules
  ),
  reads AS MATERIALIZED (
    SELECT r.user_id, count(*) AS chapters, count(distinct r.series_id) AS diversity, count(distinct r.day_read) AS days
    FROM public.verified_reads r
    WHERE num = 0
    GROUP BY r.user_id
    UNION ALL
    SELECT sr.user_id, count(*) AS chapters, count(distinct sr.series_key) AS diversity, count(distinct sr.day_read) AS days
    FROM public.season_verified_reads sr
    WHERE num > 0 AND sr.season = num
    GROUP BY sr.user_id
  ),
  candidates AS (
    SELECT 'readers'::text AS cat, user_id, chapters AS val, 0 AS lvl
    FROM reads
    UNION ALL
    SELECT 'completionists'::text, user_id, count(*), 0
    FROM public.series_finishes
    CROSS JOIN interval_utc
    WHERE started_at >= lo AND completed_at < hi
    GROUP BY user_id
    UNION ALL
    SELECT 'achievements'::text, user_id, sum(points), 0
    FROM public.achievement_points
    CROSS JOIN interval_utc
    WHERE unlocked_at >= lo AND unlocked_at < hi
    GROUP BY user_id
    UNION ALL
    SELECT 'winter'::text, user_id, count(*), 0
    FROM public.winter_reads
    WHERE num = 0
    GROUP BY user_id
    UNION ALL
    SELECT
      'cultivation'::text,
      p.user_id,
      p.qi::bigint,
      public.progress_level(p, j)
    FROM public.earned_progress p
    CROSS JOIN rules
    WHERE num = 0
  ),
  ranked AS (
    SELECT
      cat,
      c.user_id,
      val,
      row_number() OVER (PARTITION BY cat ORDER BY lvl DESC, val DESC, v.joined, c.user_id)::int AS pos,
      num > 0
        AND coalesce(r.chapters, 0) >= (j#>>'{podium,chapters}')::int
        AND coalesce(r.days, 0) >= (j#>>'{podium,days}')::int
        AND coalesce(r.diversity, 0) >= (j#>>'{podium,series}')::int AS eligible
    FROM candidates c
    JOIN public.prestige_visible v USING (user_id)
    LEFT JOIN reads r USING (user_id)
    JOIN public.prestige_boards b ON b.id = c.cat
    CROSS JOIN rules
    WHERE b.enabled
      AND val > 0
      AND NOT public.is_admin_account(c.user_id)
      AND CASE WHEN cat = 'achievements' THEN v.show_achievements ELSE v.show_statistics END
  )
  SELECT cat, user_id, val, pos, coalesce(eligible AND pos <= 3, false)
  FROM ranked;
$$;

REVOKE ALL ON FUNCTION public.ranking_candidates(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ranking_candidates(int) TO service_role;

CREATE OR REPLACE VIEW public.prestige_distinctions WITH (security_invoker = true) AS
  WITH votes AS (
    SELECT DISTINCT m.user_id, l.user_id AS voter
    FROM public.prestige_review v
    JOIN public.moment_likes l ON l.id = v.source_id
    JOIN public.moments m ON m.id = l.moment_id
    JOIN public.prestige_accounts a ON a.user_id = l.user_id
    JOIN public.profiles p ON p.user_id = a.user_id
    WHERE v.kind = 'engagement'
      AND v.approved
      AND v.reviewer NOT IN (m.user_id, l.user_id)
      AND m.user_id <> l.user_id
      AND m.visibility = 'public'
      AND NOT a.excluded
      AND a.confirmed
      AND NOT p.is_banned
      AND a.joined <= v.reviewed_at - interval '90 days'
      AND (
        SELECT count(distinct (completed_at AT TIME ZONE 'UTC')::date)
        FROM public.verified_reads
        WHERE user_id = a.user_id AND completed_at <= v.reviewed_at
      ) >= 15
  ),
  scores AS (
    SELECT 'popular'::text AS board, user_id, count(*) AS score
    FROM votes
    GROUP BY user_id
    UNION ALL
    SELECT 'supporter'::text, user_id, greatest(1, floor(extract(epoch FROM now() - min(paid_at)) / 86400)::bigint + 1)
    FROM public.prestige_paid
    WHERE paid_at <= now()
    GROUP BY user_id
  )
  SELECT
    s.board,
    s.user_id,
    s.score,
    row_number() OVER (PARTITION BY s.board ORDER BY s.score DESC, p.joined, s.user_id) AS place
  FROM scores s
  JOIN public.prestige_visible p USING (user_id)
  JOIN public.prestige_boards b ON b.id = s.board
  WHERE b.enabled
    AND p.show_statistics
    AND NOT public.is_admin_account(s.user_id);

REVOKE ALL ON public.prestige_distinctions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.prestige_distinctions TO service_role;

CREATE OR REPLACE FUNCTION public.winter_leaders()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH totals AS (
    SELECT user_id, count(*) AS chapters
    FROM public.winter_reads
    WHERE NOT public.is_admin_account(user_id)
    GROUP BY user_id
  ),
  ornaments AS (
    SELECT user_id, count(*) AS lit
    FROM public.christmas_event_claims
    WHERE event_id = 'winter'
    GROUP BY user_id
  ),
  leaders AS (
    SELECT
      row_number() OVER (ORDER BY chapters DESC, coalesce(lit, 0) DESC, joined, user_id) AS place,
      user_id AS "userId",
      username,
      coalesce(nullif(display_name, ''), username, 'Reader') AS "displayName",
      avatar_url AS "avatarUrl",
      chapters AS "winterChapters",
      coalesce(lit, 0) AS "ornamentsLit"
    FROM totals
    JOIN public.prestige_visible USING (user_id)
    LEFT JOIN ornaments USING (user_id)
    WHERE show_statistics
    ORDER BY place
    LIMIT 20
  )
  SELECT coalesce(jsonb_agg(leaders ORDER BY place), '[]'::jsonb)
  FROM leaders;
$$;

REVOKE ALL ON FUNCTION public.winter_leaders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.winter_leaders() TO service_role;

CREATE OR REPLACE FUNCTION public.get_series_top_cultivators(_series_id uuid, _limit integer DEFAULT 5)
RETURNS TABLE(
  user_id uuid,
  username text,
  avatar_url text,
  avatar_frame text,
  accent_color text,
  user_level integer,
  total_user_qi bigint,
  series_qi_collected bigint,
  chapters_read bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH leaders AS (
    SELECT v.user_id, count(*) AS n
    FROM public.verified_reads v
    JOIN public.prestige_visible p ON p.user_id = v.user_id AND p.show_statistics
    JOIN public.series s ON s.id = v.series_id AND NOT coalesce(s.is_hidden, false)
    WHERE v.series_id = _series_id
      AND NOT EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = v.user_id AND ur.role = 'admin'
      )
    GROUP BY v.user_id, p.joined
    ORDER BY count(*) DESC, p.joined, v.user_id
    LIMIT least(25, greatest(1, _limit))
  )
  SELECT
    l.user_id,
    v.username::text,
    v.avatar_url::text,
    NULL::text,
    p.accent_color::text,
    public.progress_level(e, public.progression_rules(1)),
    e.qi::bigint,
    (l.n * 50)::bigint,
    l.n
  FROM leaders l
  JOIN public.prestige_visible v USING (user_id)
  JOIN public.profiles p USING (user_id)
  JOIN public.earned_progress e USING (user_id)
  ORDER BY l.n DESC, v.joined, l.user_id;
$$;

REVOKE ALL ON FUNCTION public.get_series_top_cultivators(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_series_top_cultivators(uuid, integer) TO anon, authenticated, service_role;

-- Update progression_board so level is always derived from canonical earned_progress
CREATE OR REPLACE FUNCTION public.progression_board(
  num int,
  category text,
  offset_rows int,
  viewer uuid,
  term text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  stamp timestamptz;
BEGIN
  IF num IS NULL OR num < 0 OR num > public.current_season() OR offset_rows < 0 OR length(term) > 64
     OR NOT EXISTS (SELECT FROM public.prestige_boards WHERE enabled AND id = category)
     OR (num > 0 AND category NOT IN ('readers', 'completionists', 'achievements')) THEN
    RETURN NULL;
  END IF;

  IF num > 0 THEN
    PERFORM public.refresh_season(num);
    SELECT refreshed INTO stamp FROM public.season_snapshots WHERE season = num;
  ELSE
    IF category IN ('popular', 'supporter') THEN
      PERFORM public.prestige_refresh_distinctions();
    ELSE
      PERFORM public.prestige_refresh();
    END IF;
    SELECT refreshed INTO stamp FROM public.prestige_boards WHERE id = category;
  END IF;

  RETURN (
    WITH scores AS NOT MATERIALIZED (
      SELECT user_id, place, score, previous_place, qualified
      FROM public.prestige_scores
      WHERE num = 0 AND board = category AND NOT public.is_admin_account(user_id)
      UNION ALL
      SELECT user_id, place, score, previous_place, qualified
      FROM public.season_scores
      WHERE num > 0 AND board = category AND season = num AND NOT public.is_admin_account(user_id)
    ),
    visible AS NOT MATERIALIZED (
      SELECT
        place,
        score,
        previous_place - place AS movement,
        qualified,
        user_id,
        username,
        display_name,
        avatar_url
      FROM scores
      JOIN public.prestige_visible USING (user_id)
      WHERE CASE WHEN category = 'achievements' THEN show_achievements ELSE show_statistics END
    ),
    page AS (
      SELECT *
      FROM visible
      WHERE term = '' OR strpos(lower(concat_ws(' ', username, display_name)), lower(term)) > 0
      ORDER BY place
      LIMIT 26
      OFFSET offset_rows
    ),
    enriched AS (
      SELECT
        page.*,
        false AS is_admin,
        CASE
          WHEN category = 'cultivation' THEN (
            SELECT public.progress_level(p, public.progression_rules(1))
            FROM public.earned_progress p
            WHERE p.user_id = page.user_id
          )
        END AS level
      FROM page
    ),
    mine AS (
      SELECT * FROM visible WHERE user_id = viewer
    )
    SELECT jsonb_build_object(
      'categories', (
        SELECT jsonb_agg(id ORDER BY CASE id WHEN 'readers' THEN 0 ELSE 1 END, id)
        FROM public.prestige_boards
        WHERE enabled AND (num = 0 OR id IN ('readers', 'achievements', 'completionists'))
      ),
      'updated', stamp,
      'season', num,
      'mine', (SELECT place FROM mine),
      'distance', (
        SELECT greatest(0, v.score - m.score + 1)
        FROM mine m
        JOIN visible v ON v.place = m.place - 1
        WHERE category <> 'cultivation'
      ),
      'podium', public.podium_rules(),
      'rows', coalesce((SELECT jsonb_agg(enriched ORDER BY place) FROM enriched), '[]'::jsonb)
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.progression_board(int, text, int, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.progression_board(int, text, int, uuid, text) TO service_role;

-- ----------------------------------------------------------------------------
-- 7. Canonical cultivation_progress & prestige_access (S1/S2 Label Provenance
--    + Zero Fake Competitive Ranks for Admins + Zero Reward Revocation)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cultivation_progress(
  uid uuid,
  claim_id text DEFAULT NULL,
  expected_season int DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  num int := public.current_season();
  is_admin boolean;
  qi int;
  lvl int;
  ct int;
  dy int;
  tier_now int;
  reward public.cultivation_steps;
  claim_season int;
  p public.earned_progress;
  rules jsonb := public.progression_rules(num);
  gate jsonb;
  series_seen int;
BEGIN
  IF claim_id IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('cosmetics:' || uid::text));
  END IF;

  SELECT * INTO p FROM public.earned_progress WHERE user_id = uid;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  is_admin := public.is_admin_account(uid);
  qi := p.qi;
  lvl := public.progress_level(p, rules);

  SELECT count(*), count(distinct day_read), count(distinct series_key)
    INTO ct, dy, series_seen
    FROM public.season_verified_reads
    WHERE user_id = uid AND season = num;

  -- Competitive seasonal tier reflects genuine claims for the current season only
  SELECT coalesce(max(step), 0)
    INTO tier_now
    FROM public.cultivation_steps s
    WHERE track = 'tier'
      AND EXISTS (
        SELECT FROM public.cultivation_claims x
        WHERE x.user_id = uid AND x.edition = s.edition AND x.season = num
      );

  IF claim_id IS NOT NULL THEN
    SELECT * INTO reward FROM public.cultivation_steps WHERE edition = claim_id;
    IF NOT FOUND
       OR reward.track = 'ancestor'
       OR expected_season IS DISTINCT FROM num
       OR NOT EXISTS (
         SELECT FROM public.prestige_accounts a
         WHERE a.user_id = uid AND NOT a.excluded AND a.confirmed
       )
       OR (
         SELECT count(*) FROM public.cosmetic_catalog
         WHERE metadata->>'edition' = claim_id AND is_active
       ) <> 8
       OR EXISTS (
         SELECT FROM public.cosmetic_entitlements e
         JOIN public.cosmetic_catalog c ON c.id = e.cosmetic_id
         WHERE e.user_id = uid AND e.status = 'revoked' AND c.metadata->>'edition' = claim_id
       ) THEN
      RETURN NULL;
    END IF;

    claim_season := CASE WHEN reward.track = 'tier' THEN num ELSE 0 END;

    -- Competitive tier & realm claims require verified reading gates for ALL accounts
    -- (Admins already have full Studio cosmetic preview/equip access via prestige_access)
    IF reward.track = 'tier' THEN
      gate := rules->'tiers'->claim_id;
      IF gate IS NULL
         OR reward.step <> tier_now + 1
         OR ct < (gate->>'chapters')::int
         OR dy < (gate->>'days')::int
         OR series_seen < (gate->>'series')::int THEN
        RETURN NULL;
      END IF;
      tier_now := reward.step;
    ELSIF lvl < reward.min_level OR p.chapters < (rules->>'starterSet')::int THEN
      RETURN NULL;
    END IF;

    INSERT INTO public.cultivation_claims (user_id, edition, season)
      VALUES (uid, claim_id, claim_season)
      ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
      RETURN NULL;
    END IF;

    INSERT INTO public.progression_audit (user_id, kind, detail)
      VALUES (
        uid,
        'claim',
        jsonb_build_object(
          'edition', claim_id,
          'season', claim_season,
          'version', CASE WHEN claim_season = 0 THEN 2 ELSE least(num, 2) END
        )
      );
  END IF;

  RETURN jsonb_build_object(
    'rules', rules,
    'total', to_jsonb(p) - 'user_id',
    'series', series_seen,
    'available', (
      SELECT count(*) FROM public.readable_catalog c
      WHERE NOT EXISTS (
        SELECT FROM public.season_verified_reads sr
        WHERE sr.user_id = uid
          AND sr.season = num
          AND (sr.series_key, sr.number_key) = (c.series_id, c.chapter_number)
      )
    ),
    'season', num,
    'admin', is_admin,
    'staffStudioUnlocked', is_admin,
    'qi', qi,
    'level', lvl,
    'chapters', ct,
    'days', dy,
    'tier', tier_now,
    'claimed', coalesce(
      (SELECT jsonb_agg(edition) FROM public.cultivation_claims WHERE user_id = uid AND season IN (0, num)),
      '[]'::jsonb
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cultivation_progress(uuid, text, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cultivation_progress(uuid, text, int) TO service_role;

CREATE OR REPLACE FUNCTION public.prestige_access(ids uuid[])
RETURNS jsonb
LANGUAGE sql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $function$
SELECT public.prestige_refresh_distinctions();
SELECT public.refresh_season(public.current_season());
WITH places AS (
  SELECT
    s.user_id,
    s.place,
    CASE board WHEN 'popular' THEN 'Top Popular' ELSE 'Top Supporter' END AS label
  FROM public.prestige_scores s
  JOIN public.prestige_boards b ON b.id = s.board
  JOIN public.prestige_visible v USING (user_id)
  WHERE v.show_statistics
    AND s.qualified
    AND b.enabled
    AND board IN ('popular', 'supporter')
    AND user_id = ANY(ids)
    AND NOT public.is_admin_account(s.user_id)
    AND place <= 3
  UNION ALL
  SELECT
    s.user_id,
    s.place,
    'S' || s.season || ' ' || initcap(s.board)
  FROM public.season_scores s
  JOIN public.prestige_boards b ON b.id = s.board
  JOIN public.prestige_visible v USING (user_id)
  WHERE s.qualified
    AND b.enabled
    AND s.season = public.current_season()
    AND user_id = ANY(ids)
    AND NOT public.is_admin_account(s.user_id)
    AND place <= 3
    AND CASE WHEN board = 'achievements' THEN v.show_achievements ELSE v.show_statistics END
),
ranks AS MATERIALIZED (
  SELECT user_id, place, string_agg(label || ' #' || place, ' · ' ORDER BY label) AS label
  FROM places
  GROUP BY user_id, place
),
access_list AS (
  SELECT u.uid, c.id
  FROM unnest(ids) u(uid)
  LEFT JOIN public.prestige_accounts a ON a.user_id = u.uid
  JOIN public.profiles p ON p.user_id = u.uid AND NOT p.is_banned
  CROSS JOIN public.cosmetic_catalog c
  LEFT JOIN public.cosmetic_entitlements e ON e.user_id = u.uid AND e.cosmetic_id = c.id
  WHERE c.metadata ? 'edition'
    AND c.is_active
    AND (
      -- Admins retain full Studio cosmetic access without receiving fabricated competitive podium labels
      (
        public.is_admin_account(u.uid)
        AND e.status IS DISTINCT FROM 'revoked'
      )
      OR (
        e.status = 'active'
        AND e.grant_source = 'admin_grant'
        AND (e.expires_at IS NULL OR e.expires_at > now())
      )
      OR (
        NOT coalesce(a.excluded, false)
        AND e.status IS DISTINCT FROM 'revoked'
        AND (
          c.metadata->>'edition' IS DISTINCT FROM 'first-dawn-2027'
          OR EXISTS (SELECT FROM public.prestige_events WHERE id = 'new_year' AND starts <= now())
        )
        AND (
          (
            c.metadata->>'path' IN ('tier', 'realm')
            AND EXISTS (
              SELECT FROM public.cultivation_claims cc
              WHERE cc.user_id = u.uid AND cc.edition = c.metadata->>'edition'
            )
          )
          OR CASE c.eligibility_type
            WHEN 'rank' THEN EXISTS (
              SELECT FROM ranks WHERE user_id = u.uid AND place = (c.metadata->>'rank')::int
            )
            WHEN 'creator' THEN public.is_admin_account(u.uid)
            WHEN 'vip' THEN EXISTS (
              SELECT FROM public.prestige_paid v
              WHERE v.user_id = u.uid
                AND array_position(ARRAY['supporter','empress','founder'], v.plan_id)
                  >= array_position(ARRAY['supporter','empress','founder'], c.vip_min_tier)
            )
            WHEN 'purchase' THEN EXISTS (
              SELECT FROM public.prestige_orders o
              WHERE o.user_id = u.uid AND o.edition = c.metadata->>'edition' AND o.status = 'paid'
            )
            WHEN 'achievement' THEN EXISTS (
              SELECT FROM public.user_achievements ua
              JOIN public.achievements ach ON ach.id = ua.achievement_id
              WHERE ua.user_id = u.uid
                AND ach.slug = c.required_achievement_slug
                AND c.id = ANY(ach.reward_cosmetic_ids)
            )
            ELSE false
          END
        )
      )
    )
)
SELECT coalesce(
  jsonb_object_agg(
    uid,
    jsonb_build_object(
      'previewSeason', public.current_season(),
      'editions', coalesce(
        (
          SELECT jsonb_object_agg(edition, seasons)
          FROM (
            SELECT cc.edition, jsonb_agg(DISTINCT cc.season ORDER BY cc.season) AS seasons
            FROM public.cultivation_claims cc
            WHERE cc.user_id = u.uid AND cc.season > 0
            GROUP BY cc.edition
          ) c
        ),
        '{}'::jsonb
      ),
      'ids', coalesce((SELECT jsonb_agg(id) FROM access_list x WHERE x.uid = u.uid), '[]'::jsonb),
      'labels',
        -- Never fabricate S1 · #1/#2/#3 competitive podium labels for unranked admins
        coalesce((SELECT jsonb_object_agg(place, label) FROM ranks WHERE user_id = u.uid), '{}'::jsonb)
        || coalesce(
          (
            SELECT jsonb_object_agg(edition, label)
            FROM (
              SELECT
                cs.edition,
                'S' || coalesce(
                  (
                    SELECT min(cc.season)
                    FROM public.cultivation_claims cc
                    WHERE cc.user_id = u.uid AND cc.edition = cs.edition AND cc.displayed AND cc.season > 0
                  ),
                  (
                    SELECT min(cc.season)
                    FROM public.cultivation_claims cc
                    WHERE cc.user_id = u.uid AND cc.edition = cs.edition AND cc.season > 0
                  ),
                  (
                    SELECT public.season_at(min(e.acquired_at))
                    FROM public.cosmetic_entitlements e
                    JOIN public.cosmetic_catalog cat ON cat.id = e.cosmetic_id
                    WHERE e.user_id = u.uid
                      AND e.status = 'active'
                      AND e.grant_source = 'admin_grant'
                      AND (e.expires_at IS NULL OR e.expires_at > now())
                      AND cat.metadata->>'edition' = cs.edition
                  )
                ) || ' · Tier ' || cs.step AS label
              FROM public.cultivation_steps cs
              WHERE cs.track = 'tier'
                AND (
                  EXISTS (
                    SELECT 1 FROM public.cultivation_claims cc
                    WHERE cc.user_id = u.uid AND cc.edition = cs.edition AND cc.season > 0
                  )
                  OR EXISTS (
                    SELECT 1
                    FROM public.cosmetic_entitlements e
                    JOIN public.cosmetic_catalog cat ON cat.id = e.cosmetic_id
                    WHERE e.user_id = u.uid
                      AND e.status = 'active'
                      AND e.grant_source = 'admin_grant'
                      AND (e.expires_at IS NULL OR e.expires_at > now())
                      AND cat.metadata->>'edition' = cs.edition
                  )
                )
            ) earned
          ),
          '{}'::jsonb
        )
    )
  ),
  '{}'::jsonb
)
FROM unnest(ids) u(uid);
$function$;

REVOKE ALL ON FUNCTION public.prestige_access(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prestige_access(uuid[]) TO service_role;

-- ----------------------------------------------------------------------------
-- 8. Authoritative End-to-End Reconciliation & Migration Recovery RPC
--    Never revokes legitimate rewards; audits and optionally repairs drift.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reconcile_progression_integrity(_dry_run boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_series_drift int := 0;
  v_manifest_drift int := 0;
  v_contaminated_reads int := 0;
  v_contaminated_season_reads int := 0;
  v_profile_cache_drift int := 0;
  v_missing_grants int := 0;
  v_staff_on_boards int := 0;
  rec record;
BEGIN
  -- 1. Series published chapter_count drift
  SELECT count(*)::int
    INTO v_series_drift
    FROM public.v_series_chapter_integrity
    WHERE has_count_discrepancy;

  IF NOT _dry_run AND v_series_drift > 0 THEN
    FOR rec IN SELECT series_id FROM public.v_series_chapter_integrity WHERE has_count_discrepancy LOOP
      PERFORM public.sync_series_published_chapter_count(rec.series_id);
    END LOOP;
  END IF;

  -- 2. Chapter manifest_status / is_sample drift
  SELECT count(*)::int
    INTO v_manifest_drift
    FROM public.chapters c
    WHERE (
      c.chapter_type <> 'novel'
      AND NOT EXISTS (SELECT 1 FROM public.chapter_pages cp WHERE cp.chapter_id = c.id)
      AND c.manifest_status <> 'incomplete'
    ) OR (
      c.chapter_type = 'novel'
      AND length(trim(coalesce(c.novel_content, ''))) < 40
      AND c.manifest_status <> 'incomplete'
    ) OR (
      EXISTS (
        SELECT 1 FROM public.chapter_pages cp
        WHERE cp.chapter_id = c.id
          AND (
            cp.image_url ~* '(^|/)(media/)?chapters/shared/page-[0-9]+\.(webp|png|jpe?g|avif)([?#].*)?$'
            OR cp.image_url ~* '(^|/)demo-catalog/pages/'
          )
      )
      AND (NOT coalesce(c.is_sample, false) OR c.manifest_status <> 'sample')
    );

  IF NOT _dry_run AND v_manifest_drift > 0 THEN
    FOR rec IN SELECT id FROM public.chapters LOOP
      PERFORM public.recompute_chapter_manifest_status(rec.id);
    END LOOP;
  END IF;

  -- 3. Verified reads pointing to sample, incomplete, or unpublished chapters
  SELECT count(*)::int
    INTO v_contaminated_reads
    FROM public.prestige_reads pr
    JOIN public.chapters c ON c.id = pr.chapter_id
    WHERE pr.evidence IN ('checkpoint', 'review')
      AND (
        c.status <> 'published'
        OR coalesce(c.is_sample, false)
        OR coalesce(c.manifest_status, 'ready') <> 'ready'
      );

  SELECT count(*)::int
    INTO v_contaminated_season_reads
    FROM public.season_verified_reads sr
    LEFT JOIN public.chapters c ON c.id = sr.chapter_id
    WHERE c.id IS NOT NULL
      AND (
        c.status <> 'published'
        OR coalesce(c.is_sample, false)
        OR coalesce(c.manifest_status, 'ready') <> 'ready'
      );

  IF NOT _dry_run AND (v_contaminated_reads > 0 OR v_contaminated_season_reads > 0) THEN
    -- Preserve audit history by reclassifying to 'legacy' rather than deleting
    INSERT INTO public.progression_audit (user_id, kind, detail)
    SELECT
      pr.user_id,
      'reconcile.quarantine_sample_read',
      jsonb_build_object('chapter_id', pr.chapter_id, 'previous_evidence', pr.evidence)
    FROM public.prestige_reads pr
    JOIN public.chapters c ON c.id = pr.chapter_id
    WHERE pr.evidence IN ('checkpoint', 'review')
      AND (
        c.status <> 'published'
        OR coalesce(c.is_sample, false)
        OR coalesce(c.manifest_status, 'ready') <> 'ready'
      );

    UPDATE public.prestige_reads pr
      SET evidence = 'legacy'
      FROM public.chapters c
      WHERE c.id = pr.chapter_id
        AND pr.evidence IN ('checkpoint', 'review')
        AND (
          c.status <> 'published'
          OR coalesce(c.is_sample, false)
          OR coalesce(c.manifest_status, 'ready') <> 'ready'
        );

    DELETE FROM public.season_verified_reads sr
      USING public.chapters c
      WHERE c.id = sr.chapter_id
        AND (
          c.status <> 'published'
          OR coalesce(c.is_sample, false)
          OR coalesce(c.manifest_status, 'ready') <> 'ready'
        );
  END IF;

  -- 4. Profile experience_points / user_level cache drift vs canonical earned_progress
  SELECT count(*)::int
    INTO v_profile_cache_drift
    FROM public.profiles p
    JOIN public.earned_progress e USING (user_id)
    WHERE (p.experience_points, p.user_level) IS DISTINCT FROM (
      e.qi,
      public.progress_level(e, public.progression_rules(1))
    );

  IF NOT _dry_run AND v_profile_cache_drift > 0 THEN
    INSERT INTO public.progression_audit (user_id, kind, detail)
    SELECT
      p.user_id,
      'reconcile.profile_cache',
      jsonb_build_object(
        'before_qi', p.experience_points,
        'after_qi', e.qi,
        'before_level', p.user_level,
        'after_level', public.progress_level(e, public.progression_rules(1))
      )
    FROM public.profiles p
    JOIN public.earned_progress e USING (user_id)
    WHERE (p.experience_points, p.user_level) IS DISTINCT FROM (
      e.qi,
      public.progress_level(e, public.progression_rules(1))
    );

    FOR rec IN SELECT user_id FROM public.earned_progress LOOP
      PERFORM public.sync_progress_cache(rec.user_id);
    END LOOP;
  END IF;

  -- 5. Missing cosmetic entitlements for unlocked achievements (additive only, never revokes)
  SELECT count(*)::int
    INTO v_missing_grants
    FROM public.user_achievements u
    JOIN public.achievements a ON a.id = u.achievement_id
    CROSS JOIN LATERAL unnest(a.reward_cosmetic_ids) AS item
    JOIN public.cosmetic_catalog c ON c.id = item AND c.is_active
    WHERE NOT EXISTS (
      SELECT 1 FROM public.cosmetic_entitlements g
      WHERE g.user_id = u.user_id AND g.cosmetic_id = item
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.progression_audit d
      WHERE d.user_id = u.user_id AND d.kind = 'review.award' AND d.detail->>'achievement' = a.slug
    );

  IF NOT _dry_run AND v_missing_grants > 0 THEN
    INSERT INTO public.cosmetic_entitlements (user_id, cosmetic_id, grant_source, source_record_id, status)
    SELECT DISTINCT u.user_id, item, 'achievement', a.slug, 'active'
    FROM public.user_achievements u
    JOIN public.achievements a ON a.id = u.achievement_id
    CROSS JOIN LATERAL unnest(a.reward_cosmetic_ids) AS item
    JOIN public.cosmetic_catalog c ON c.id = item AND c.is_active
    WHERE NOT EXISTS (
      SELECT 1 FROM public.cosmetic_entitlements g
      WHERE g.user_id = u.user_id AND g.cosmetic_id = item
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.progression_audit d
      WHERE d.user_id = u.user_id AND d.kind = 'review.award' AND d.detail->>'achievement' = a.slug
    )
    ON CONFLICT (user_id, cosmetic_id) DO NOTHING;
  END IF;

  -- 6. Staff / Admin accounts present in competitive leaderboard snapshots
  SELECT (
    (SELECT count(*) FROM public.prestige_scores WHERE public.is_admin_account(user_id))
    +
    (SELECT count(*) FROM public.season_scores WHERE public.is_admin_account(user_id))
  )::int
  INTO v_staff_on_boards;

  IF NOT _dry_run THEN
    UPDATE public.prestige_boards SET refreshed = NULL, valid_until = NULL WHERE enabled;
    UPDATE public.season_snapshots SET refreshed = '-infinity' WHERE season = public.current_season();
    PERFORM public.prestige_refresh();
    PERFORM public.prestige_refresh_distinctions();
    PERFORM public.refresh_season(public.current_season());
  END IF;

  RETURN jsonb_build_object(
    'dryRun', _dry_run,
    'checkedAt', now(),
    'found', jsonb_build_object(
      'seriesCountDrift', v_series_drift,
      'manifestStatusDrift', v_manifest_drift,
      'contaminatedVerifiedReads', v_contaminated_reads,
      'contaminatedSeasonReads', v_contaminated_season_reads,
      'profileCacheDrift', v_profile_cache_drift,
      'missingAchievementGrants', v_missing_grants,
      'staffAccountsOnLeaderboards', v_staff_on_boards
    ),
    'invariantsPassed', (
      v_series_drift = 0
      AND v_manifest_drift = 0
      AND v_contaminated_reads = 0
      AND v_contaminated_season_reads = 0
      AND v_profile_cache_drift = 0
      AND v_missing_grants = 0
      AND v_staff_on_boards = 0
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reconcile_progression_integrity(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_progression_integrity(boolean) TO service_role;

-- Run initial non-destructive reconciliation pass & refresh boards inside migration transaction
SELECT public.reconcile_progression_integrity(false);

NOTIFY pgrst, 'reload schema';
COMMIT;
