-- ─────────────────────────────────────────────────────────────────────────────
-- VNRScans Collectible Cosmetics, VIP Tier Sets & Rebalanced Achievements (v2)
-- Migration: 20261224100000_collectible_cosmetics_and_achievements.sql
-- STATUS: UNAPPLIED — TEST AGAINST STAGING & OBTAIN USER APPROVAL BEFORE PROD
--
-- Strictly additive & idempotent. Preserves:
--   - All existing VIP plan IDs/names/pricing (`supporter`, `empress`, `founder`)
--   - All previously earned v1 `user_achievements` rows and original unlock dates
--   - Strict RLS (`(SELECT auth.uid())`), FK indexes, pinned search_path, and
--     pg_advisory_xact_lock concurrency safety.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. Cosmetic Catalog ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.cosmetic_catalog (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  collection text NOT NULL,
  slot text NOT NULL CHECK (slot IN (
    'avatar_decoration', 'profile_frame', 'nameplate', 'name_style',
    'tag', 'title', 'achievement_badge', 'profile_effect'
  )),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  rarity text NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic')),
  eligibility_type text NOT NULL CHECK (eligibility_type IN ('default', 'achievement', 'vip', 'admin_grant')),
  required_achievement_slug text,
  vip_min_tier text CHECK (vip_min_tier IS NULL OR vip_min_tier IN ('supporter', 'empress', 'founder')),
  permanent_on_vip_end boolean NOT NULL DEFAULT false,
  asset_svg text,
  static_fallback_svg text,
  animated boolean NOT NULL DEFAULT false,
  accent_color text NOT NULL DEFAULT '#8E96A4',
  secondary_color text NOT NULL DEFAULT '#27272A',
  display_label text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  unlock_hint text NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cosmetic_catalog_slot_active
  ON public.cosmetic_catalog (slot, is_active);

-- ── 2. Cosmetic Entitlements (Verifiable Ownership Ledger) ───────────────────
CREATE TABLE IF NOT EXISTS public.cosmetic_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cosmetic_id text NOT NULL REFERENCES public.cosmetic_catalog(id) ON DELETE RESTRICT,
  grant_source text NOT NULL CHECK (grant_source IN ('default', 'achievement', 'vip', 'purchase', 'admin_grant')),
  source_record_id text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'revoked')),
  acquired_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, cosmetic_id)
);

CREATE INDEX IF NOT EXISTS idx_cosmetic_entitlements_user_status
  ON public.cosmetic_entitlements (user_id, status);
CREATE INDEX IF NOT EXISTS idx_cosmetic_entitlements_cosmetic_id
  ON public.cosmetic_entitlements (cosmetic_id);

-- ── 3. Equipped Cosmetics per User ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_equipped_cosmetics (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  avatar_decoration_id text REFERENCES public.cosmetic_catalog(id) ON DELETE SET NULL,
  profile_frame_id text REFERENCES public.cosmetic_catalog(id) ON DELETE SET NULL,
  nameplate_id text REFERENCES public.cosmetic_catalog(id) ON DELETE SET NULL,
  name_style_id text REFERENCES public.cosmetic_catalog(id) ON DELETE SET NULL,
  tag_id text REFERENCES public.cosmetic_catalog(id) ON DELETE SET NULL,
  title_id text REFERENCES public.cosmetic_catalog(id) ON DELETE SET NULL,
  profile_effect_id text REFERENCES public.cosmetic_catalog(id) ON DELETE SET NULL,
  featured_badge_ids text[] NOT NULL DEFAULT ARRAY[]::text[],
  hide_optional_badges boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ── 4. Audited Manual Grants / Revocations / Admin Actions ───────────────────
CREATE TABLE IF NOT EXISTS public.cosmetic_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  cosmetic_id text,
  action text NOT NULL,
  reason text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cosmetic_audit_target
  ON public.cosmetic_audit_log (target_user_id, created_at DESC);

-- ── 5. Indexed Progression Stats Snapshot (avoids full-history scans) ────────
CREATE TABLE IF NOT EXISTS public.user_progression_stats (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  unique_chapters integer NOT NULL DEFAULT 0,
  unique_series integer NOT NULL DEFAULT 0,
  distinct_genres integer NOT NULL DEFAULT 0,
  completed_series integer NOT NULL DEFAULT 0,
  distinct_active_days integer NOT NULL DEFAULT 0,
  unique_ratings_given integer NOT NULL DEFAULT 0,
  moments_with_likes integer NOT NULL DEFAULT 0,
  legacy_streak_days integer NOT NULL DEFAULT 0,
  recomputed_at timestamptz NOT NULL DEFAULT now()
);

-- ── 6. Additive versioning columns on existing achievements tables ───────────
ALTER TABLE public.achievements
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS rule_version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_legacy boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS catalog_status text NOT NULL DEFAULT 'active_catalog',
  ADD COLUMN IF NOT EXISTS reward_cosmetic_ids text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS eligibility_rules jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS idx_achievements_slug_unique
  ON public.achievements (slug) WHERE slug IS NOT NULL;

ALTER TABLE public.achievements DROP CONSTRAINT IF EXISTS achievements_rarity_check;
ALTER TABLE public.achievements ADD CONSTRAINT achievements_rarity_check
  CHECK (rarity = ANY (ARRAY['common'::text, 'uncommon'::text, 'rare'::text, 'epic'::text, 'legendary'::text, 'mythic'::text]));

ALTER TABLE public.user_achievements
  ADD COLUMN IF NOT EXISTS rule_version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS progress_value integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS progress_target integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS reward_grant_ref text;

CREATE INDEX IF NOT EXISTS idx_user_achievements_user_ach
  ON public.user_achievements (user_id, achievement_id);

-- Mark superseded v1 achievements as Legacy WITHOUT deleting earned user rows
UPDATE public.achievements
SET is_legacy = true,
    catalog_status = 'legacy',
    slug = CASE
      WHEN lower(name) = 'bookworm' THEN 'legacy-bookworm'
      WHEN lower(name) = 'marathon reader' THEN 'legacy-marathon-reader'
      WHEN lower(name) = 'week warrior' THEN 'legacy-week-warrior'
      ELSE slug
    END
WHERE lower(name) IN ('bookworm', 'marathon reader', 'week warrior')
  AND rule_version = 1;

UPDATE public.achievements
SET slug = 'first-chapter',
    rule_version = 2,
    catalog_status = 'active_catalog',
    reward_cosmetic_ids = ARRAY['deco-inkbound', 'nameplate-inkbound', 'tag-inkbound'],
    eligibility_rules = '{"uniqueChapters":1}'::jsonb
WHERE lower(name) = 'first chapter' AND slug IS NULL;

-- ── 7. Row-Level Security (Strict Least Privilege) ───────────────────────────
ALTER TABLE public.cosmetic_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cosmetic_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_equipped_cosmetics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cosmetic_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_progression_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cosmetic_catalog public read" ON public.cosmetic_catalog;
CREATE POLICY "cosmetic_catalog public read"
  ON public.cosmetic_catalog FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.has_role((SELECT auth.uid()), 'admin'));

DROP POLICY IF EXISTS "cosmetic_catalog admin write" ON public.cosmetic_catalog;
CREATE POLICY "cosmetic_catalog admin write"
  ON public.cosmetic_catalog FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

DROP POLICY IF EXISTS "cosmetic_entitlements own read" ON public.cosmetic_entitlements;
CREATE POLICY "cosmetic_entitlements own read"
  ON public.cosmetic_entitlements FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.has_role((SELECT auth.uid()), 'admin'));

DROP POLICY IF EXISTS "user_equipped_cosmetics public read" ON public.user_equipped_cosmetics;
CREATE POLICY "user_equipped_cosmetics public read"
  ON public.user_equipped_cosmetics FOR SELECT TO anon, authenticated
  USING (
    (SELECT auth.uid()) = user_id
    OR public.has_role((SELECT auth.uid()), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = user_equipped_cosmetics.user_id
        AND p.profile_visibility = 'public'
    )
  );

DROP POLICY IF EXISTS "cosmetic_audit_log admin read" ON public.cosmetic_audit_log;
CREATE POLICY "cosmetic_audit_log admin read"
  ON public.cosmetic_audit_log FOR SELECT TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'));

DROP POLICY IF EXISTS "user_progression_stats own read" ON public.user_progression_stats;
CREATE POLICY "user_progression_stats own read"
  ON public.user_progression_stats FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.has_role((SELECT auth.uid()), 'admin'));

-- Explicitly revoke direct client writes on ownership, audit, and stats tables
REVOKE INSERT, UPDATE, DELETE ON public.cosmetic_entitlements FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.user_equipped_cosmetics FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.cosmetic_audit_log FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.user_progression_stats FROM anon, authenticated;

-- ── 8. Atomic Server-Side RPCs (pinned search_path + advisory lock) ──────────
CREATE OR REPLACE FUNCTION public.recompute_user_progression_and_achievements(_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_unique_chapters integer := 0;
  v_unique_series integer := 0;
  v_distinct_genres integer := 0;
  v_completed_series integer := 0;
  v_distinct_days integer := 0;
  v_ratings integer := 0;
  v_moments_liked integer := 0;
  v_streak integer := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('cosmetics:' || _user_id::text));

  SELECT
    COUNT(DISTINCT (rh.series_id::text || ':' || c.chapter_number::text))::integer,
    COUNT(DISTINCT rh.series_id)::integer,
    COUNT(DISTINCT (rh.updated_at AT TIME ZONE 'UTC')::date)::integer
  INTO v_unique_chapters, v_unique_series, v_distinct_days
  FROM public.reading_history rh
  JOIN public.chapters c ON c.id = rh.chapter_id
  WHERE rh.user_id = _user_id
    AND rh.progress >= 90
    AND c.status = 'published';

  SELECT COUNT(DISTINCT sg.genre_id)::integer
  INTO v_distinct_genres
  FROM public.reading_history rh
  JOIN public.chapters c ON c.id = rh.chapter_id
  JOIN public.series_genres sg ON sg.series_id = rh.series_id
  WHERE rh.user_id = _user_id
    AND rh.progress >= 90
    AND c.status = 'published';

  SELECT COUNT(*)::integer
  INTO v_completed_series
  FROM (
    SELECT s.id
    FROM public.series s
    JOIN public.chapters c ON c.series_id = s.id AND c.status = 'published'
    LEFT JOIN public.reading_history rh
      ON rh.chapter_id = c.id AND rh.user_id = _user_id AND rh.progress >= 90
    WHERE s.status::text = 'completed'
    GROUP BY s.id
    HAVING COUNT(DISTINCT c.chapter_number) > 0
       AND COUNT(DISTINCT CASE WHEN rh.id IS NOT NULL THEN c.chapter_number END) = COUNT(DISTINCT c.chapter_number)
  ) done;

  SELECT COUNT(DISTINCT series_id)::integer INTO v_ratings
  FROM public.ratings WHERE user_id = _user_id;

  SELECT COUNT(*)::integer INTO v_moments_liked
  FROM public.moments m
  WHERE m.user_id = _user_id
    AND EXISTS (SELECT 1 FROM public.moment_likes ml WHERE ml.moment_id = m.id);

  SELECT COALESCE(reading_streak, 0) INTO v_streak
  FROM public.profiles WHERE user_id = _user_id;

  INSERT INTO public.user_progression_stats (
    user_id, unique_chapters, unique_series, distinct_genres, completed_series,
    distinct_active_days, unique_ratings_given, moments_with_likes, legacy_streak_days, recomputed_at
  )
  VALUES (
    _user_id, v_unique_chapters, v_unique_series, v_distinct_genres, v_completed_series,
    v_distinct_days, v_ratings, v_moments_liked, v_streak, now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    unique_chapters = EXCLUDED.unique_chapters,
    unique_series = EXCLUDED.unique_series,
    distinct_genres = EXCLUDED.distinct_genres,
    completed_series = EXCLUDED.completed_series,
    distinct_active_days = EXCLUDED.distinct_active_days,
    unique_ratings_given = EXCLUDED.unique_ratings_given,
    moments_with_likes = EXCLUDED.moments_with_likes,
    legacy_streak_days = EXCLUDED.legacy_streak_days,
    recomputed_at = now();

  RETURN jsonb_build_object(
    'unique_chapters', v_unique_chapters,
    'unique_series', v_unique_series,
    'distinct_genres', v_distinct_genres,
    'completed_series', v_completed_series,
    'distinct_active_days', v_distinct_days,
    'unique_ratings_given', v_ratings,
    'moments_with_likes', v_moments_liked,
    'legacy_streak_days', v_streak
  );
END;
$$;

REVOKE ALL ON FUNCTION public.recompute_user_progression_and_achievements(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recompute_user_progression_and_achievements(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_manage_cosmetic_entitlement(
  _target_user_id uuid,
  _cosmetic_id text,
  _action text,
  _reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_role text := current_setting('role', true);
BEGIN
  IF v_role NOT IN ('postgres', 'service_role', 'supabase_admin')
     AND NOT public.has_role(v_actor, 'admin') THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF _reason IS NULL OR length(trim(_reason)) < 3 THEN
    RAISE EXCEPTION 'A documented reason (min 3 chars) is required';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('cosmetics:' || _target_user_id::text));

  IF _action = 'grant' THEN
    INSERT INTO public.cosmetic_entitlements (user_id, cosmetic_id, grant_source, status, acquired_at, updated_at)
    VALUES (_target_user_id, _cosmetic_id, 'admin_grant', 'active', now(), now())
    ON CONFLICT (user_id, cosmetic_id) DO UPDATE
      SET status = 'active',
          grant_source = 'admin_grant',
          updated_at = now();
  ELSIF _action = 'revoke' THEN
    UPDATE public.cosmetic_entitlements
    SET status = 'revoked', updated_at = now()
    WHERE user_id = _target_user_id AND cosmetic_id = _cosmetic_id;
  ELSE
    RAISE EXCEPTION 'Unsupported action: %', _action;
  END IF;

  INSERT INTO public.cosmetic_audit_log (actor_id, target_user_id, cosmetic_id, action, reason)
  VALUES (v_actor, _target_user_id, _cosmetic_id, _action, trim(_reason));

  RETURN jsonb_build_object('ok', true, 'action', _action, 'cosmetic_id', _cosmetic_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_manage_cosmetic_entitlement(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_manage_cosmetic_entitlement(uuid, text, text, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
