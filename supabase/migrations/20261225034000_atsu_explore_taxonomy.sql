-- Additive taxonomy enhancements for full atsu.moe/explore parity (21 Genres + 6,249 Tags across 20 Categories)
ALTER TABLE public.genres
  ADD COLUMN IF NOT EXISTS is_adult boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS atsu_id integer;

ALTER TABLE public.tags
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Themes',
  ADD COLUMN IF NOT EXISTS is_adult boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS atsu_id integer,
  ADD COLUMN IF NOT EXISTS global_rank integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_tags_category_rank ON public.tags (category, global_rank DESC);
CREATE INDEX IF NOT EXISTS idx_tags_atsu_id ON public.tags (atsu_id) WHERE atsu_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_genres_atsu_id ON public.genres (atsu_id) WHERE atsu_id IS NOT NULL;

-- Backfill category & is_adult from structured description prefix ("Category: <Group>") when present
UPDATE public.tags
SET
  category = COALESCE(
    NULLIF(TRIM(SPLIT_PART(REPLACE(description, 'Category: ', ''), '·', 1)), ''),
    category
  ),
  is_adult = (description LIKE '%· Adult%') OR is_adult
WHERE description LIKE 'Category: %';
