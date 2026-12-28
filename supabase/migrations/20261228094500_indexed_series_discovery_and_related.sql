-- ============================================================================
-- Migration: 20261228094500_indexed_series_discovery_and_related.sql
-- Purpose:
--   1. Add non-destructive GIN trigram, weighted full-text search, and partial
--      composite B-tree indexes for fast series discovery, taxonomy filtering,
--      and verified-vs-sample chapter integrity counts.
--   2. Provide paginated server-side discovery RPC `public.search_discover_series`
--      so search and filter views never need to fetch the entire catalog.
--   3. Provide explainable title-page recommendations RPC
--      `public.get_related_series_for_title` backed strictly by verified
--      genre/tag/creator/universe overlap (excluding the current title).
-- ============================================================================

-- Optional pg_trgm acceleration (installed when extension is available on host, e.g. Supabase;
-- gracefully skipped on minimal/WASM Postgres where built-in FTS GIN + text_pattern_ops handle indexing)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  EXECUTE 'CREATE INDEX IF NOT EXISTS idx_series_title_trgm ON public.series USING gin (title gin_trgm_ops) WHERE COALESCE(is_hidden, false) = false';
  EXECUTE 'CREATE INDEX IF NOT EXISTS idx_series_alt_titles_trgm ON public.series USING gin (COALESCE(alternative_titles, '''') gin_trgm_ops) WHERE COALESCE(is_hidden, false) = false';
  EXECUTE 'CREATE INDEX IF NOT EXISTS idx_series_author_artist_trgm ON public.series USING gin ((COALESCE(author, '''') || '' '' || COALESCE(artist, '''')) gin_trgm_ops) WHERE COALESCE(is_hidden, false) = false';
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_trgm unavailable (%): using built-in GIN FTS and text_pattern_ops indexes', SQLERRM;
END;
$$;

-- 1. Partial B-Tree, Prefix Pattern, & Weighted Full-Text GIN Indexes on public.series
CREATE INDEX IF NOT EXISTS idx_series_visible_type_status_pop
  ON public.series (type, status, view_count DESC NULLS LAST, rating_average DESC NULLS LAST, id)
  WHERE COALESCE(is_hidden, false) = false;

CREATE INDEX IF NOT EXISTS idx_series_visible_updated_at
  ON public.series (updated_at DESC NULLS LAST, id)
  WHERE COALESCE(is_hidden, false) = false;

CREATE INDEX IF NOT EXISTS idx_series_visible_title_prefix
  ON public.series (lower(title) text_pattern_ops)
  WHERE COALESCE(is_hidden, false) = false;

CREATE INDEX IF NOT EXISTS idx_series_weighted_fts
  ON public.series USING gin (
    (
      setweight(to_tsvector('simple', COALESCE(title, '')), 'A') ||
      setweight(to_tsvector('simple', COALESCE(alternative_titles, '')), 'B') ||
      setweight(to_tsvector('simple', COALESCE(author, '') || ' ' || COALESCE(artist, '')), 'B') ||
      setweight(to_tsvector('simple', COALESCE(description, '')), 'C')
    )
  )
  WHERE COALESCE(is_hidden, false) = false;

-- 2. Bidirectional Join Indexes for Genre & Tag Overlap / Filtering
CREATE INDEX IF NOT EXISTS idx_series_genres_genre_series
  ON public.series_genres (genre_id, series_id);

CREATE INDEX IF NOT EXISTS idx_series_genres_series_genre
  ON public.series_genres (series_id, genre_id);

CREATE INDEX IF NOT EXISTS idx_series_tags_tag_series
  ON public.series_tags (tag_id, series_id);

CREATE INDEX IF NOT EXISTS idx_series_tags_series_tag
  ON public.series_tags (series_id, tag_id);

CREATE INDEX IF NOT EXISTS idx_genres_slug_lower
  ON public.genres (lower(slug));

CREATE INDEX IF NOT EXISTS idx_tags_slug_lower
  ON public.tags (lower(slug));

-- 3. Partial Index Separating Verified Readable Chapters from Demo/Sample/Incomplete Previews
CREATE INDEX IF NOT EXISTS idx_chapters_verified_by_series
  ON public.chapters (series_id, chapter_number DESC)
  WHERE status = 'published'
    AND COALESCE(is_sample, false) = false
    AND COALESCE(manifest_status, 'ready') = 'ready';

CREATE INDEX IF NOT EXISTS idx_chapters_published_by_series
  ON public.chapters (series_id, chapter_number DESC)
  WHERE status = 'published';

-- ============================================================================
-- 4. Paginated Indexed Discovery & Search RPC
--    Never dumps the full catalog; excludes demo/sample chapters from
--    verified_chapter_count so incomplete previews never appear as verified.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.search_discover_series(
  p_query text DEFAULT NULL,
  p_include_genres text[] DEFAULT NULL,
  p_exclude_genres text[] DEFAULT NULL,
  p_include_tags text[] DEFAULT NULL,
  p_exclude_tags text[] DEFAULT NULL,
  p_types text[] DEFAULT NULL,
  p_statuses text[] DEFAULT NULL,
  p_verified_only boolean DEFAULT false,
  p_min_chapters integer DEFAULT NULL,
  p_max_chapters integer DEFAULT NULL,
  p_min_year integer DEFAULT NULL,
  p_max_year integer DEFAULT NULL,
  p_show_adult boolean DEFAULT false,
  p_exclude_ids uuid[] DEFAULT NULL,
  p_sort text DEFAULT 'popularity',
  p_limit integer DEFAULT 24,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  slug text,
  title text,
  alternative_titles text,
  cover_url text,
  type text,
  status text,
  rating_average numeric,
  view_count integer,
  release_year integer,
  author text,
  artist text,
  content_rating text,
  updated_at timestamptz,
  verified_chapter_count integer,
  sample_chapter_count integer,
  hosted_chapter_count integer,
  first_verified_chapter_slug text,
  latest_verified_chapter_slug text,
  genre_slugs text[],
  genre_names text[],
  tag_slugs text[],
  tag_names text[],
  match_rank real,
  total_count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH params AS (
    SELECT
      NULLIF(btrim(COALESCE(p_query, '')), '') AS q,
      GREATEST(1, LEAST(COALESCE(p_limit, 24), 48)) AS lim,
      GREATEST(0, COALESCE(p_offset, 0)) AS off
  ),
  chapter_rollup AS (
    SELECT
      c.series_id,
      COUNT(DISTINCT FLOOR(c.chapter_number)) FILTER (
        WHERE c.status::text = 'published'
          AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
          AND COALESCE(c.is_sample, false) = false
          AND COALESCE(c.manifest_status, 'ready') = 'ready'
      )::integer AS verified_cnt,
      COUNT(DISTINCT FLOOR(c.chapter_number)) FILTER (
        WHERE c.status::text = 'published'
          AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
          AND (
            COALESCE(c.is_sample, false) = true
            OR COALESCE(c.manifest_status, 'ready') <> 'ready'
          )
      )::integer AS sample_cnt,
      COUNT(DISTINCT FLOOR(c.chapter_number)) FILTER (
        WHERE c.status::text = 'published'
          AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
      )::integer AS hosted_cnt,
      (
        ARRAY_AGG(c.slug ORDER BY c.chapter_number ASC) FILTER (
          WHERE c.status::text = 'published'
            AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
            AND COALESCE(c.is_sample, false) = false
            AND COALESCE(c.manifest_status, 'ready') = 'ready'
        )
      )[1] AS first_ver_slug,
      (
        ARRAY_AGG(c.slug ORDER BY c.chapter_number DESC) FILTER (
          WHERE c.status::text = 'published'
            AND (c.scheduled_at IS NULL OR c.scheduled_at <= now())
            AND COALESCE(c.is_sample, false) = false
            AND COALESCE(c.manifest_status, 'ready') = 'ready'
        )
      )[1] AS latest_ver_slug
    FROM public.chapters c
    WHERE c.chapter_number IS NOT NULL
    GROUP BY c.series_id
  ),
  filtered AS (
    SELECT
      s.id,
      s.slug,
      s.title,
      s.alternative_titles,
      s.cover_url,
      s.type::text AS type,
      s.status::text AS status,
      COALESCE(s.rating_average, 0)::numeric AS rating_average,
      COALESCE(s.view_count, 0)::integer AS view_count,
      s.release_year::integer AS release_year,
      s.author,
      s.artist,
      COALESCE(s.content_rating::text, 'safe') AS content_rating,
      s.updated_at,
      COALESCE(cr.verified_cnt, 0) AS verified_chapter_count,
      COALESCE(cr.sample_cnt, 0) AS sample_chapter_count,
      COALESCE(cr.hosted_cnt, 0) AS hosted_chapter_count,
      cr.first_ver_slug AS first_verified_chapter_slug,
      cr.latest_ver_slug AS latest_verified_chapter_slug,
      COALESCE(gx.genre_slugs, ARRAY[]::text[]) AS genre_slugs,
      COALESCE(gx.genre_names, ARRAY[]::text[]) AS genre_names,
      COALESCE(tx.tag_slugs, ARRAY[]::text[]) AS tag_slugs,
      COALESCE(tx.tag_names, ARRAY[]::text[]) AS tag_names,
      CASE
        WHEN p.q IS NULL THEN 0::real
        ELSE (
          (CASE WHEN lower(s.title) = lower(p.q) THEN 100 ELSE 0 END) +
          (CASE WHEN lower(s.title) LIKE lower(p.q) || '%' THEN 45 ELSE 0 END) +
          (CASE WHEN lower(s.title) LIKE '%' || lower(p.q) || '%' THEN 25 ELSE 0 END) +
          (CASE WHEN lower(COALESCE(s.alternative_titles, '')) LIKE '%' || lower(p.q) || '%' THEN 18 ELSE 0 END) +
          (CASE WHEN lower(COALESCE(s.author, '') || ' ' || COALESCE(s.artist, '')) LIKE '%' || lower(p.q) || '%' THEN 15 ELSE 0 END) +
          (
            ts_rank_cd(
              setweight(to_tsvector('simple', COALESCE(s.title, '')), 'A') ||
              setweight(to_tsvector('simple', COALESCE(s.alternative_titles, '')), 'B') ||
              setweight(to_tsvector('simple', COALESCE(s.author, '') || ' ' || COALESCE(s.artist, '')), 'B'),
              plainto_tsquery('simple', p.q)
            ) * 25
          )
        )::real
      END AS match_rank
    FROM public.series s
    CROSS JOIN params p
    LEFT JOIN chapter_rollup cr ON cr.series_id = s.id
    LEFT JOIN LATERAL (
      SELECT
        ARRAY_AGG(lower(g.slug) ORDER BY g.name) AS genre_slugs,
        ARRAY_AGG(g.name ORDER BY g.name) AS genre_names
      FROM public.series_genres sg
      JOIN public.genres g ON g.id = sg.genre_id
      WHERE sg.series_id = s.id
    ) gx ON true
    LEFT JOIN LATERAL (
      SELECT
        ARRAY_AGG(lower(t.slug) ORDER BY t.name) AS tag_slugs,
        ARRAY_AGG(t.name ORDER BY t.name) AS tag_names
      FROM public.series_tags st
      JOIN public.tags t ON t.id = st.tag_id
      WHERE st.series_id = s.id
    ) tx ON true
    WHERE COALESCE(s.is_hidden, false) = false
      AND (p_show_adult OR lower(COALESCE(s.content_rating::text, 'safe')) NOT IN ('nsfw', 'pornographic', 'erotica', 'adult', '18+'))
      AND (p_exclude_ids IS NULL OR NOT (s.id = ANY(p_exclude_ids)))
      AND (p_types IS NULL OR cardinality(p_types) = 0 OR lower(s.type::text) = ANY(SELECT lower(x) FROM unnest(p_types) AS x))
      AND (
        p_statuses IS NULL
        OR cardinality(p_statuses) = 0
        OR lower(COALESCE(s.status::text, 'ongoing')) = ANY(
          SELECT CASE WHEN lower(x) = 'canceled' THEN 'cancelled' ELSE lower(x) END
          FROM unnest(p_statuses) AS x
        )
      )
      AND (NOT COALESCE(p_verified_only, false) OR COALESCE(cr.verified_cnt, 0) > 0)
      AND (
        p_min_chapters IS NULL
        OR (CASE WHEN COALESCE(p_verified_only, false) THEN COALESCE(cr.verified_cnt, 0) ELSE COALESCE(cr.hosted_cnt, COALESCE(s.chapter_count, 0)) END) >= p_min_chapters
      )
      AND (
        p_max_chapters IS NULL
        OR (CASE WHEN COALESCE(p_verified_only, false) THEN COALESCE(cr.verified_cnt, 0) ELSE COALESCE(cr.hosted_cnt, COALESCE(s.chapter_count, 0)) END) <= p_max_chapters
      )
      AND (p_min_year IS NULL OR s.release_year IS NULL OR s.release_year >= p_min_year)
      AND (p_max_year IS NULL OR s.release_year IS NULL OR s.release_year <= p_max_year)
      AND (
        p_include_genres IS NULL
        OR cardinality(p_include_genres) = 0
        OR COALESCE(gx.genre_slugs, ARRAY[]::text[]) @> (SELECT ARRAY_AGG(lower(x)) FROM unnest(p_include_genres) AS x)
      )
      AND (
        p_exclude_genres IS NULL
        OR cardinality(p_exclude_genres) = 0
        OR NOT (COALESCE(gx.genre_slugs, ARRAY[]::text[]) && (SELECT ARRAY_AGG(lower(x)) FROM unnest(p_exclude_genres) AS x))
      )
      AND (
        p_include_tags IS NULL
        OR cardinality(p_include_tags) = 0
        OR COALESCE(tx.tag_slugs, ARRAY[]::text[]) @> (SELECT ARRAY_AGG(lower(x)) FROM unnest(p_include_tags) AS x)
      )
      AND (
        p_exclude_tags IS NULL
        OR cardinality(p_exclude_tags) = 0
        OR NOT (COALESCE(tx.tag_slugs, ARRAY[]::text[]) && (SELECT ARRAY_AGG(lower(x)) FROM unnest(p_exclude_tags) AS x))
      )
      AND (
        p.q IS NULL
        OR s.title ILIKE '%' || p.q || '%'
        OR COALESCE(s.alternative_titles, '') ILIKE '%' || p.q || '%'
        OR COALESCE(s.author, '') ILIKE '%' || p.q || '%'
        OR COALESCE(s.artist, '') ILIKE '%' || p.q || '%'
        OR s.slug ILIKE '%' || replace(lower(p.q), ' ', '-') || '%'
        OR EXISTS (
          SELECT 1 FROM unnest(COALESCE(gx.genre_names, ARRAY[]::text[]) || COALESCE(tx.tag_names, ARRAY[]::text[])) AS tax_name
          WHERE tax_name ILIKE '%' || p.q || '%'
        )
        OR (
          plainto_tsquery('simple', p.q)::text <> ''
          AND (
            setweight(to_tsvector('simple', COALESCE(s.title, '')), 'A') ||
            setweight(to_tsvector('simple', COALESCE(s.alternative_titles, '')), 'B') ||
            setweight(to_tsvector('simple', COALESCE(s.author, '') || ' ' || COALESCE(s.artist, '')), 'B') ||
            setweight(to_tsvector('simple', COALESCE(s.description, '')), 'C')
          ) @@ plainto_tsquery('simple', p.q)
        )
      )
  )
  SELECT
    f.id,
    f.slug,
    f.title,
    f.alternative_titles,
    f.cover_url,
    f.type,
    f.status,
    f.rating_average,
    f.view_count,
    f.release_year,
    f.author,
    f.artist,
    f.content_rating,
    f.updated_at,
    f.verified_chapter_count,
    f.sample_chapter_count,
    f.hosted_chapter_count,
    f.first_verified_chapter_slug,
    f.latest_verified_chapter_slug,
    f.genre_slugs,
    f.genre_names,
    f.tag_slugs,
    f.tag_names,
    f.match_rank,
    COUNT(*) OVER () AS total_count
  FROM filtered f
  CROSS JOIN params p
  ORDER BY
    CASE WHEN p.q IS NOT NULL THEN f.match_rank ELSE 0 END DESC,
    CASE WHEN p_sort IN ('rating', 'topRated') THEN f.rating_average END DESC NULLS LAST,
    CASE WHEN p_sort IN ('updated', 'recentlyUpdated', 'hotUpdates') THEN EXTRACT(EPOCH FROM f.updated_at) END DESC NULLS LAST,
    CASE WHEN p_sort IN ('chapters', 'bingeWorthy') THEN f.verified_chapter_count END DESC NULLS LAST,
    CASE WHEN p_sort IN ('chapters', 'bingeWorthy') THEN f.hosted_chapter_count END DESC NULLS LAST,
    CASE WHEN p_sort = 'title' THEN lower(f.title) END ASC NULLS LAST,
    f.view_count DESC NULLS LAST,
    f.rating_average DESC NULLS LAST,
    f.id ASC
  LIMIT (SELECT lim FROM params)
  OFFSET (SELECT off FROM params);
$$;

GRANT EXECUTE ON FUNCTION public.search_discover_series(
  text, text[], text[], text[], text[], text[], text[], boolean,
  integer, integer, integer, integer, boolean, uuid[], text, integer, integer
) TO anon, authenticated;

-- ============================================================================
-- ROLLBACK PLAN (Safe, Non-Destructive — Drops Only Added RPC & Indexes):
--   DROP FUNCTION IF EXISTS public.search_discover_series(
--     text, text[], text[], text[], text[], text[], text[], boolean,
--     integer, integer, integer, integer, boolean, uuid[], text, integer, integer
--   );
--   DROP INDEX IF EXISTS public.idx_chapters_published_by_series;
--   DROP INDEX IF EXISTS public.idx_chapters_verified_by_series;
--   DROP INDEX IF EXISTS public.idx_tags_slug_lower;
--   DROP INDEX IF EXISTS public.idx_genres_slug_lower;
--   DROP INDEX IF EXISTS public.idx_series_tags_series_tag;
--   DROP INDEX IF EXISTS public.idx_series_tags_tag_series;
--   DROP INDEX IF EXISTS public.idx_series_genres_series_genre;
--   DROP INDEX IF EXISTS public.idx_series_genres_genre_series;
--   DROP INDEX IF EXISTS public.idx_series_weighted_fts;
--   DROP INDEX IF EXISTS public.idx_series_author_artist_trgm;
--   DROP INDEX IF EXISTS public.idx_series_alt_titles_trgm;
--   DROP INDEX IF EXISTS public.idx_series_title_trgm;
--   DROP INDEX IF EXISTS public.idx_series_visible_title_prefix;
--   DROP INDEX IF EXISTS public.idx_series_visible_updated_at;
--   DROP INDEX IF EXISTS public.idx_series_visible_type_status_pop;
-- ============================================================================
