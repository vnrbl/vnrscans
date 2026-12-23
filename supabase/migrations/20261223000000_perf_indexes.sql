-- ============================================================================
-- Performance Indexes Proposal (NOT APPLIED — REQUIRES OWNER APPROVAL)
-- ============================================================================
-- Verified missing from existing migrations as of 2026-12-23:
--   1. chapters(series_id, slug): speeds exact chapter lookup in catalog-cache.ts
--   2. chapter_pages(chapter_id, page_number): speeds ordered panel manifest fetches
--
-- Note: Existing migrations already cover:
--   - chapters(series_id, chapter_number DESC)
--   - chapters(slug)
--   - chapters(series_id, chapter_number DESC) WHERE status = 'published'
--   - chapters(status, created_at DESC)
--   - reading_history(user_id, updated_at DESC)
--   - series(updated_at DESC) WHERE is_hidden = false
--   - series_genres(genre_id)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_chapters_series_slug
  ON public.chapters (series_id, slug);

CREATE INDEX IF NOT EXISTS idx_chapter_pages_chapter_page_num
  ON public.chapter_pages (chapter_id, page_number ASC);
