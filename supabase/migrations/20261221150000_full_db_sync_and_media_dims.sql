-- ─────────────────────────────────────────────────────────────────────────────
-- Full Database Sync & Media Dimensions Migration (Idempotent)
-- Adds:
--   1. public.site_settings     (global admin theme/layout/branding/features)
--   2. public.custom_roles      (Discord-style colored roles + permissions)
--   3. public.user_custom_roles (user ↔ custom role assignments)
--   4. Extended public.profiles (media framing, shape, pronouns, title, status,
--      presence, favorite_series_ids, equipped_badge_ids, staff_profile)
--   5. Extended public.chapter_pages (width, height, storage_key for 0.00 CLS)
--   6. Extended public.chapters (workflow_stage, credits JSONB)
--   7. Hot-path & FK covering indexes
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. Global Site Settings Singleton ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.site_settings (
  id TEXT PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
  default_color_theme TEXT NOT NULL DEFAULT 'christmas-noir',
  custom_accent_hex TEXT NOT NULL DEFAULT '',
  custom_secondary_hex TEXT NOT NULL DEFAULT '',
  custom_highlight_hex TEXT NOT NULL DEFAULT '',
  navbar_variant TEXT NOT NULL DEFAULT 'sidenav'
    CHECK (navbar_variant IN ('spotlight', 'sidenav')),
  footer_variant TEXT NOT NULL DEFAULT 'selemen'
    CHECK (footer_variant IN ('selemen', 'markopolo')),
  branding JSONB NOT NULL DEFAULT '{}'::jsonb,
  features JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.site_settings (
  id,
  default_color_theme,
  navbar_variant,
  footer_variant,
  branding,
  features
) VALUES (
  'global',
  'christmas-noir',
  'sidenav',
  'selemen',
  jsonb_build_object(
    'siteName', 'MommyScans',
    'shortName', 'MS',
    'tagline', 'Darker Stories, Sharper Scans',
    'footerNote', 'Curated manhwa, manga, and manhua scanlations crafted by our team.',
    'logoUrl', '/brand/logo-crest.png?v=crimson1',
    'heroBannerUrl', '/brand/mommyscans-hero.jpg?v=manhwa2k',
    'footerBgUrl', '/brand/mommyscans-footer-bg.jpg?v=manhwa2k',
    'siteAmbientBgUrl', '/brand/mommyscans-footer-bg.jpg?v=manhwa2k',
    'enableAmbientBg', true,
    'discordUrl', 'https://discord.com',
    'twitterUrl', 'https://x.com'
  ),
  jsonb_build_object(
    'showHeroBanner', true,
    'showFollowedSection', true,
    'showTrendingSection', true,
    'showLatestSection', true,
    'enableNovels', true,
    'enableRankings', true,
    'enableComments', true,
    'requireLoginToRead', false,
    'enableWatermark', false,
    'enable30MinHold', false,
    'webpQuality', 82,
    'maxImageWidth', 1280,
    'autoPostReleases', false,
    'enableScheduledAutoPublish', true,
    'defaultCreditTemplate', 'TL: @translator • PR: @proofreader • CL/RD: @cleaner • TS: @typesetter • QC: @qc',
    'maintenanceMode', false,
    'maintenanceMessage', 'MommyScans is undergoing scheduled maintenance. We''ll be right back!',
    'registrationMode', 'open',
    'commentSlowmodeSec', 0,
    'antiHotlinkEnabled', true
  )
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read site settings" ON public.site_settings;
CREATE POLICY "Public can read site settings"
  ON public.site_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can insert site settings" ON public.site_settings;
CREATE POLICY "Admins can insert site settings"
  ON public.site_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

DROP POLICY IF EXISTS "Admins can update site settings" ON public.site_settings;
CREATE POLICY "Admins can update site settings"
  ON public.site_settings FOR UPDATE
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

GRANT SELECT ON public.site_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.site_settings TO authenticated;

-- ── 2. Discord-Style Custom Roles ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.custom_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#a855f7',
  icon TEXT,
  position INT NOT NULL DEFAULT 10,
  hoist BOOLEAN NOT NULL DEFAULT false,
  mentionable BOOLEAN NOT NULL DEFAULT false,
  description TEXT NOT NULL DEFAULT '',
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.custom_roles (id, name, color, position, hoist, mentionable, description, permissions) VALUES
  ('role-group-lead', 'Group Lead', '#a855f7', 100, true, true,
    'Owner of the scanlation group with unrestricted access.',
    '{"manageSeries":true,"uploadChapters":true,"publishSchedule":true,"moderateComments":true,"banUsers":true,"manageRoles":true,"viewAnalytics":true,"manageSettings":true}'::jsonb),
  ('role-admin', 'Admin', '#f43f5e', 90, true, true,
    'Full administrative control over catalog, users, and moderation.',
    '{"manageSeries":true,"uploadChapters":true,"publishSchedule":true,"moderateComments":true,"banUsers":true,"manageRoles":true,"viewAnalytics":true,"manageSettings":true}'::jsonb),
  ('role-moderator', 'Moderator', '#38bdf8', 70, true, true,
    'Manages community comments, reports, and user timeouts/bans.',
    '{"manageSeries":false,"uploadChapters":false,"publishSchedule":false,"moderateComments":true,"banUsers":true,"manageRoles":false,"viewAnalytics":true,"manageSettings":false}'::jsonb),
  ('role-translator', 'Translator', '#10b981', 60, true, false,
    'Translates raw Korean/Japanese/Chinese chapters into English.',
    '{"manageSeries":true,"uploadChapters":true,"publishSchedule":false,"moderateComments":false,"banUsers":false,"manageRoles":false,"viewAnalytics":false,"manageSettings":false}'::jsonb),
  ('role-typesetter', 'Typesetter', '#f59e0b', 50, true, false,
    'Places cleaned dialogue and SFX typography on chapter pages.',
    '{"manageSeries":false,"uploadChapters":true,"publishSchedule":false,"moderateComments":false,"banUsers":false,"manageRoles":false,"viewAnalytics":false,"manageSettings":false}'::jsonb),
  ('role-qc', 'Quality Checker', '#ec4899', 45, false, false,
    'Reviews finished chapters before public release.',
    '{"manageSeries":false,"uploadChapters":true,"publishSchedule":true,"moderateComments":false,"banUsers":false,"manageRoles":false,"viewAnalytics":false,"manageSettings":false}'::jsonb),
  ('role-uploader', 'Uploader', '#6366f1', 40, false, false,
    'Uploads chapter archives and manages release scheduling.',
    '{"manageSeries":false,"uploadChapters":true,"publishSchedule":true,"moderateComments":false,"banUsers":false,"manageRoles":false,"viewAnalytics":false,"manageSettings":false}'::jsonb),
  ('role-vip', 'VIP Reader', '#eab308', 20, true, false,
    'Supporter badge with golden profile highlight.',
    '{"manageSeries":false,"uploadChapters":false,"publishSchedule":false,"moderateComments":false,"banUsers":false,"manageRoles":false,"viewAnalytics":false,"manageSettings":false}'::jsonb),
  ('role-member', 'Member', '#94a3b8', 10, false, false,
    'Standard registered community reader.',
    '{"manageSeries":false,"uploadChapters":false,"publishSchedule":false,"moderateComments":false,"banUsers":false,"manageRoles":false,"viewAnalytics":false,"manageSettings":false}'::jsonb)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.custom_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read custom roles" ON public.custom_roles;
CREATE POLICY "Public can read custom roles"
  ON public.custom_roles FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can insert custom roles" ON public.custom_roles;
CREATE POLICY "Admins can insert custom roles"
  ON public.custom_roles FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

DROP POLICY IF EXISTS "Admins can update custom roles" ON public.custom_roles;
CREATE POLICY "Admins can update custom roles"
  ON public.custom_roles FOR UPDATE
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

DROP POLICY IF EXISTS "Admins can delete custom roles" ON public.custom_roles;
CREATE POLICY "Admins can delete custom roles"
  ON public.custom_roles FOR DELETE
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'));

GRANT SELECT ON public.custom_roles TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.custom_roles TO authenticated;

-- ── 3. User ↔ Custom Role Assignments ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_custom_roles (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES public.custom_roles(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

ALTER TABLE public.user_custom_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read user custom roles" ON public.user_custom_roles;
CREATE POLICY "Public can read user custom roles"
  ON public.user_custom_roles FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can assign user custom roles" ON public.user_custom_roles;
CREATE POLICY "Admins can assign user custom roles"
  ON public.user_custom_roles FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

DROP POLICY IF EXISTS "Admins can remove user custom roles" ON public.user_custom_roles;
CREATE POLICY "Admins can remove user custom roles"
  ON public.user_custom_roles FOR DELETE
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'));

GRANT SELECT ON public.user_custom_roles TO anon, authenticated;
GRANT INSERT, DELETE ON public.user_custom_roles TO authenticated;

-- ── 4. Extend public.profiles (User-Editable Display & Framing) ──────────────
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_framing JSONB DEFAULT '{"x":50,"y":50,"zoom":1}'::jsonb,
  ADD COLUMN IF NOT EXISTS cover_framing JSONB DEFAULT '{"x":50,"y":25,"zoom":1,"dim":22}'::jsonb,
  ADD COLUMN IF NOT EXISTS avatar_shape TEXT DEFAULT 'rounded',
  ADD COLUMN IF NOT EXISTS pronouns TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS reader_title TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS custom_status TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS presence TEXT DEFAULT 'online',
  ADD COLUMN IF NOT EXISTS favorite_series_ids UUID[] DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS equipped_badge_ids TEXT[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS staff_profile JSONB DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profiles_avatar_shape_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_avatar_shape_check
      CHECK (avatar_shape IS NULL OR avatar_shape IN ('rounded', 'circle'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profiles_presence_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_presence_check
      CHECK (presence IS NULL OR presence IN ('online', 'idle', 'dnd', 'invisible'));
  END IF;
END $$;

-- Strictly grant ONLY the new user-editable columns (never is_vip/XP/level)
GRANT INSERT (
  avatar_framing,
  cover_framing,
  avatar_shape,
  pronouns,
  reader_title,
  custom_status,
  presence,
  favorite_series_ids,
  equipped_badge_ids,
  staff_profile
) ON public.profiles TO authenticated;

GRANT UPDATE (
  avatar_framing,
  cover_framing,
  avatar_shape,
  pronouns,
  reader_title,
  custom_status,
  presence,
  favorite_series_ids,
  equipped_badge_ids,
  staff_profile
) ON public.profiles TO authenticated;

-- ── 5. Extend public.chapter_pages & public.chapters ─────────────────────────
ALTER TABLE public.chapter_pages
  ADD COLUMN IF NOT EXISTS width INT,
  ADD COLUMN IF NOT EXISTS height INT,
  ADD COLUMN IF NOT EXISTS storage_key TEXT;

ALTER TABLE public.chapters
  ADD COLUMN IF NOT EXISTS workflow_stage TEXT DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS credits JSONB DEFAULT '{}'::jsonb;

-- ── 6. Hot-Path & Foreign-Key Covering Indexes ───────────────────────────────
CREATE INDEX IF NOT EXISTS idx_chapters_status_created_desc
  ON public.chapters (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chapters_series_num_desc
  ON public.chapters (series_id, chapter_number DESC);

CREATE INDEX IF NOT EXISTS idx_series_genres_genre_id
  ON public.series_genres (genre_id);

CREATE INDEX IF NOT EXISTS idx_user_custom_roles_role_id
  ON public.user_custom_roles (role_id);

CREATE INDEX IF NOT EXISTS idx_site_settings_updated_by
  ON public.site_settings (updated_by)
  WHERE updated_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_custom_roles_assigned_by
  ON public.user_custom_roles (assigned_by)
  WHERE assigned_by IS NOT NULL;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
