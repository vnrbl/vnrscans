-- =========================================================
-- MOMENTS + PUBLIC PROFILE ACTIVITY SUPPORT
-- A Moment is a reader-captured panel anchored to a chapter
-- page (`page_number` + `page_offset`, a 0..1 vertical ratio).
-- =========================================================

CREATE TABLE IF NOT EXISTS public.moments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_id UUID NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  page_number INTEGER NOT NULL CHECK (page_number > 0),
  page_offset REAL NOT NULL DEFAULT 0.5 CHECK (page_offset >= 0 AND page_offset <= 1),
  media_key TEXT NOT NULL,
  media_url TEXT NOT NULL,
  width INTEGER NOT NULL DEFAULT 3 CHECK (width > 0),
  height INTEGER NOT NULL DEFAULT 4 CHECK (height > 0),
  caption TEXT CHECK (caption IS NULL OR char_length(caption) <= 280),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  like_count INTEGER NOT NULL DEFAULT 0 CHECK (like_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.moment_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  moment_id UUID NOT NULL REFERENCES public.moments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (moment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_moments_series_created
  ON public.moments (series_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_moments_series_likes
  ON public.moments (series_id, like_count DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_moments_user_created
  ON public.moments (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_moments_chapter_page
  ON public.moments (chapter_id, page_number);

CREATE INDEX IF NOT EXISTS idx_moment_likes_moment
  ON public.moment_likes (moment_id);

CREATE OR REPLACE FUNCTION public.set_moments_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_moments_updated_at ON public.moments;
CREATE TRIGGER trg_moments_updated_at
  BEFORE UPDATE ON public.moments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_moments_updated_at();

-- Keep the denormalized like_count in sync with moment_likes.
CREATE OR REPLACE FUNCTION public.sync_moment_like_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  target_id UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_id := OLD.moment_id;
  ELSE
    target_id := NEW.moment_id;
  END IF;
  UPDATE public.moments
  SET like_count = (
    SELECT COUNT(*)::INTEGER FROM public.moment_likes WHERE moment_id = target_id
  )
  WHERE id = target_id;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_moment_likes_count_insert ON public.moment_likes;
CREATE TRIGGER trg_moment_likes_count_insert
  AFTER INSERT ON public.moment_likes
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_moment_like_count();

DROP TRIGGER IF EXISTS trg_moment_likes_count_delete ON public.moment_likes;
CREATE TRIGGER trg_moment_likes_count_delete
  AFTER DELETE ON public.moment_likes
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_moment_like_count();

ALTER TABLE public.moments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moment_likes ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.moments TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.moments TO authenticated;
GRANT ALL ON public.moments TO service_role;

GRANT SELECT ON public.moment_likes TO anon, authenticated;
GRANT INSERT, DELETE ON public.moment_likes TO authenticated;
GRANT ALL ON public.moment_likes TO service_role;

DROP POLICY IF EXISTS "moments public read" ON public.moments;
CREATE POLICY "moments public read"
  ON public.moments
  FOR SELECT
  TO anon, authenticated
  USING (
    visibility = 'public'
    OR auth.uid() = user_id
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'moderator')
  );

DROP POLICY IF EXISTS "moments self insert" ON public.moments;
CREATE POLICY "moments self insert"
  ON public.moments
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "moments self update" ON public.moments;
CREATE POLICY "moments self update"
  ON public.moments
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'))
  WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));

DROP POLICY IF EXISTS "moments self delete" ON public.moments;
CREATE POLICY "moments self delete"
  ON public.moments
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));

DROP POLICY IF EXISTS "moment likes public read" ON public.moment_likes;
CREATE POLICY "moment likes public read"
  ON public.moment_likes
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "moment likes self insert" ON public.moment_likes;
CREATE POLICY "moment likes self insert"
  ON public.moment_likes
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "moment likes self delete" ON public.moment_likes;
CREATE POLICY "moment likes self delete"
  ON public.moment_likes
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- =========================================================
-- PRIVATE PROFILE STATISTICS RPC
-- Returns aggregate reading/library/rating/comment stats for
-- the signed-in user only. SECURITY DEFINER avoids exposing
-- private rows of other users through direct table queries.
-- =========================================================

CREATE OR REPLACE FUNCTION public.get_my_profile_statistics()
RETURNS TABLE (
  series_read BIGINT,
  chapters_read BIGINT,
  chapters_logged BIGINT,
  books_read BIGINT,
  comments_posted BIGINT,
  replies_received BIGINT,
  moments_captured BIGINT,
  library_total BIGINT,
  library_reading BIGINT,
  library_completed BIGINT,
  library_plan_to_read BIGINT,
  library_dropped BIGINT,
  ratings_given BIGINT,
  average_rating NUMERIC,
  days_active BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH me AS (
    SELECT auth.uid() AS uid
  ),
  my_library AS (
    SELECT ul.*
    FROM public.user_library ul, me
    WHERE ul.user_id = me.uid
  ),
  my_history AS (
    SELECT rh.*
    FROM public.reading_history rh, me
    WHERE rh.user_id = me.uid
  ),
  my_ratings AS (
    SELECT r.*
    FROM public.ratings r, me
    WHERE r.user_id = me.uid
  ),
  my_comments AS (
    SELECT c.*
    FROM public.comments c, me
    WHERE c.user_id = me.uid
  ),
  my_replies AS (
    SELECT c.id
    FROM public.comments c
    JOIN my_comments mc ON c.parent_id = mc.id
  )
  SELECT
    (SELECT COUNT(DISTINCT series_id) FROM my_library) AS series_read,
    (SELECT COUNT(*) FROM my_history) AS chapters_read,
    (SELECT COUNT(*) FROM my_history) AS chapters_logged,
    (SELECT COUNT(DISTINCT series_id) FROM my_library) AS books_read,
    (SELECT COUNT(*) FROM my_comments) AS comments_posted,
    (SELECT COUNT(*) FROM my_replies) AS replies_received,
    (SELECT COUNT(*) FROM public.moments m, me WHERE m.user_id = me.uid) AS moments_captured,
    (SELECT COUNT(*) FROM my_library) AS library_total,
    (SELECT COUNT(*) FROM my_library WHERE reading_status = 'reading') AS library_reading,
    (SELECT COUNT(*) FROM my_library WHERE reading_status = 'completed') AS library_completed,
    (SELECT COUNT(*) FROM my_library WHERE reading_status = 'plan_to_read') AS library_plan_to_read,
    (SELECT COUNT(*) FROM my_library WHERE reading_status = 'dropped') AS library_dropped,
    (SELECT COUNT(*) FROM my_ratings) AS ratings_given,
    (SELECT ROUND(AVG(rating)::numeric, 2) FROM my_ratings) AS average_rating,
    (SELECT COUNT(DISTINCT (updated_at AT TIME ZONE 'UTC')::date) FROM my_history) AS days_active;
$$;

REVOKE ALL ON FUNCTION public.get_my_profile_statistics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_profile_statistics() TO authenticated;

-- =========================================================
-- PROFILE INTEGRATIONS (per-user JSON state for linked apps)
-- =========================================================

CREATE TABLE IF NOT EXISTS public.profile_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profile_integrations ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profile_integrations TO authenticated;
GRANT ALL ON public.profile_integrations TO service_role;

DROP POLICY IF EXISTS "profile integrations self read" ON public.profile_integrations;
CREATE POLICY "profile integrations self read"
  ON public.profile_integrations FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "profile integrations self insert" ON public.profile_integrations;
CREATE POLICY "profile integrations self insert"
  ON public.profile_integrations FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "profile integrations self update" ON public.profile_integrations;
CREATE POLICY "profile integrations self update"
  ON public.profile_integrations FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "profile integrations self delete" ON public.profile_integrations;
CREATE POLICY "profile integrations self delete"
  ON public.profile_integrations FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
