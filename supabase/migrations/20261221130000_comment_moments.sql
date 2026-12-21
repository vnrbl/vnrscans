-- =========================================================
-- COMMENT MOMENT ATTACHMENTS + SERIES MOMENT STATS
-- =========================================================

ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS moment_id UUID REFERENCES public.moments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_comments_moment
  ON public.comments(moment_id)
  WHERE moment_id IS NOT NULL;

-- Aggregate public Moments counts for a series page.
-- SECURITY INVOKER respects the existing moments RLS policies.
CREATE OR REPLACE FUNCTION public.get_series_moments_stats(_series_id UUID)
RETURNS TABLE (
  moment_count BIGINT,
  reader_count BIGINT,
  chapter_count BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT
    COUNT(*)::BIGINT AS moment_count,
    COUNT(DISTINCT m.user_id)::BIGINT AS reader_count,
    COUNT(DISTINCT m.chapter_id)::BIGINT AS chapter_count
  FROM public.moments m
  WHERE m.series_id = _series_id
    AND m.visibility = 'public';
$$;

REVOKE ALL ON FUNCTION public.get_series_moments_stats(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_series_moments_stats(UUID) TO anon, authenticated;
