import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { COSMETIC_CATALOG } from "../../src/lib/cosmetics/catalog";
import { ACHIEVEMENT_CATALOG } from "../../src/lib/achievements/catalog";
import { editions } from "../../src/lib/cosmetics/prestige";
import { pathSteps } from "../../src/lib/cosmetics/path";

export const SYNTHETIC_IDS = {
  users: {
    admin: "00000000-0000-4000-8000-000000000001",
    readerAlpha: "00000000-0000-4000-8000-000000000002",
    readerBeta: "00000000-0000-4000-8000-000000000003",
    readerPrivate: "00000000-0000-4000-8000-000000000004",
    readerUnverified: "00000000-0000-4000-8000-000000000005",
    moderator: "00000000-0000-4000-8000-000000000006",
  },
  series: {
    verifiedCompleted: "11111111-1111-4111-8111-111111111101",
    mixedOngoing: "11111111-1111-4111-8111-111111111102",
    longCompleted: "11111111-1111-4111-8111-111111111103",
    hiddenSeries: "11111111-1111-4111-8111-111111111104",
  },
  genres: {
    action: "22222222-2222-4222-8222-222222222201",
    fantasy: "22222222-2222-4222-8222-222222222202",
    martialArts: "22222222-2222-4222-8222-222222222203",
    adventure: "22222222-2222-4222-8222-222222222204",
    mystery: "22222222-2222-4222-8222-222222222205",
  },
  chapters: {
    verCh1: "33333333-3333-4333-8333-333333333301",
    verCh1AltGroup: "33333333-3333-4333-8333-333333333302",
    verCh2: "33333333-3333-4333-8333-333333333303",
    verCh3: "33333333-3333-4333-8333-333333333304",
    demoSharedSample: "33333333-3333-4333-8333-333333333305",
    crossHashCollision: "33333333-3333-4333-8333-333333333306",
    incompleteEmpty: "33333333-3333-4333-8333-333333333307",
    draftUnpublished: "33333333-3333-4333-8333-333333333308",
    scheduledFuture: "33333333-3333-4333-8333-333333333309",
    hiddenSeriesCh1: "33333333-3333-4333-8333-333333333310",
  },
} as const;

const BASE_BOOTSTRAP_SQL = `
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin') THEN
    CREATE ROLE supabase_admin NOLOGIN SUPERUSER;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE SCHEMA IF NOT EXISTS auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY,
  email text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  email_confirmed_at timestamptz
);
GRANT SELECT ON auth.users TO service_role;

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION auth.role()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text);
$$;

GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE,
  display_name text,
  avatar_url text,
  banner_url text,
  avatar_frame text,
  accent_color text,
  reader_title text,
  equipped_badge_ids text[] NOT NULL DEFAULT ARRAY[]::text[],
  reader_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  experience_points integer NOT NULL DEFAULT 0,
  user_level integer NOT NULL DEFAULT 1,
  reading_streak integer NOT NULL DEFAULT 0,
  profile_visibility text NOT NULL DEFAULT 'public',
  show_reading_history boolean NOT NULL DEFAULT true,
  show_achievements boolean NOT NULL DEFAULT true,
  show_statistics boolean NOT NULL DEFAULT true,
  is_vip boolean NOT NULL DEFAULT false,
  vip_tier text,
  vip_expires_at timestamptz,
  username_changed_at timestamptz,
  is_banned boolean NOT NULL DEFAULT false,
  ban_reason text,
  banned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'moderator', 'uploader', 'user')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, text) TO PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  alternative_titles text,
  description text,
  cover_url text,
  type text NOT NULL DEFAULT 'manhwa',
  status text NOT NULL DEFAULT 'ongoing',
  author text,
  artist text,
  release_year integer,
  is_featured boolean NOT NULL DEFAULT false,
  is_trending boolean NOT NULL DEFAULT false,
  is_hidden boolean NOT NULL DEFAULT false,
  content_rating text NOT NULL DEFAULT 'safe',
  chapter_count integer NOT NULL DEFAULT 0,
  rating_average numeric NOT NULL DEFAULT 0,
  view_count integer NOT NULL DEFAULT 0,
  estimated_next_release_at timestamptz,
  release_cadence text,
  universe text,
  universe_role text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  chapter_number numeric NOT NULL,
  title text,
  slug text NOT NULL,
  chapter_type text NOT NULL DEFAULT 'image',
  novel_content text,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'scheduled', 'published')),
  scheduled_at timestamptz,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  scanlation_group text,
  source_url text,
  workflow_stage text,
  credits jsonb NOT NULL DEFAULT '{}'::jsonb,
  view_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.chapter_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  page_number integer NOT NULL,
  image_url text NOT NULL,
  storage_key text,
  width integer,
  height integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.genres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE
);

CREATE TABLE public.series_genres (
  series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  genre_id uuid NOT NULL REFERENCES public.genres(id) ON DELETE CASCADE,
  PRIMARY KEY (series_id, genre_id)
);

CREATE TABLE public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  color text,
  icon text
);

CREATE TABLE public.series_tags (
  series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  PRIMARY KEY (series_id, tag_id)
);

CREATE TABLE public.reading_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  progress numeric NOT NULL DEFAULT 0,
  xp_awarded boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, chapter_id)
);

CREATE TABLE public.user_library (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  reading_status text NOT NULL DEFAULT 'reading' CHECK (reading_status IN ('reading', 'completed', 'plan_to_read', 'dropped')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, series_id)
);

CREATE TABLE public.ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_id uuid NOT NULL REFERENCES public.series(id) ON DELETE CASCADE,
  rating numeric NOT NULL CHECK (rating >= 1 AND rating <= 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, series_id)
);

CREATE TABLE public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_id uuid REFERENCES public.series(id) ON DELETE CASCADE,
  chapter_id uuid REFERENCES public.chapters(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.comments(id) ON DELETE CASCADE,
  content text NOT NULL,
  is_spoiler boolean NOT NULL DEFAULT false,
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.moments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  series_id uuid REFERENCES public.series(id) ON DELETE CASCADE,
  chapter_id uuid REFERENCES public.chapters(id) ON DELETE CASCADE,
  visibility text NOT NULL DEFAULT 'public',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.moment_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  moment_id uuid NOT NULL REFERENCES public.moments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (moment_id, user_id)
);

CREATE TABLE public.series_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.xp_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount integer NOT NULL,
  source text NOT NULL,
  reference_id uuid,
  reference_type text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_xp_transactions_unique_ref
  ON public.xp_transactions (user_id, source, reference_id)
  WHERE reference_id IS NOT NULL;

CREATE TABLE public.achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'reading',
  rarity text NOT NULL DEFAULT 'common',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_id uuid REFERENCES public.achievements(id) ON DELETE CASCADE,
  achievement_type text,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, achievement_id)
);

CREATE TABLE public.vip_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id text NOT NULL,
  billing_cycle text NOT NULL DEFAULT 'monthly',
  status text NOT NULL DEFAULT 'active',
  amount_cents integer NOT NULL DEFAULT 0,
  payment_provider text NOT NULL DEFAULT 'stripe',
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.site_settings (
  id text PRIMARY KEY,
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.admin_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id text,
  ip_address text,
  user_agent text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.recycle_bin (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id text NOT NULL,
  item_type text NOT NULL,
  original_table text NOT NULL,
  title text NOT NULL,
  deleted_by uuid,
  deleted_by_username text,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- Baseline _grant_xp() function (created in 20260615000000, replaced in 20261224100009 & 20261224100011)
CREATE OR REPLACE FUNCTION public._grant_xp(
  _user_id uuid,
  _amount integer,
  _source text,
  _reference_id uuid DEFAULT NULL,
  _reference_type text DEFAULT NULL,
  _description text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN 0;
END;
$$;

-- Baseline cleanup_old_data() function required by 20261224100011 retention patch
CREATE OR REPLACE FUNCTION public.cleanup_old_data()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- XP transactions > 90 days (totals are on profiles, safe to delete history)
  DELETE FROM xp_transactions WHERE created_at < now() - interval '90 days';
END;
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_public_select" ON public.profiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "profiles_own_update" ON public.profiles FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.profiles TO anon;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
`;

function sqlStr(val: string | null | undefined): string {
  if (val === null || val === undefined) return "NULL";
  return `'${String(val).replace(/'/g, "''")}'`;
}

function buildNonPrestigeCatalogSeedSql(): string {
  const lines: string[] = [];
  for (const item of COSMETIC_CATALOG) {
    if (item.slot === "comment_decoration" || item.edition) continue;
    lines.push(`
      INSERT INTO public.cosmetic_catalog (
        id, slug, collection, slot, name, description, rarity, eligibility_type,
        required_achievement_slug, vip_min_tier, permanent_on_vip_end, asset_svg,
        static_fallback_svg, animated, accent_color, secondary_color, display_label,
        metadata, unlock_hint, version, is_active
      ) VALUES (
        ${sqlStr(item.id)}, ${sqlStr(item.slug)}, ${sqlStr(item.collection)}, ${sqlStr(item.slot)},
        ${sqlStr(item.name)}, ${sqlStr(item.description)}, ${sqlStr(item.rarity)}, ${sqlStr(item.eligibilityType)},
        ${sqlStr(item.requiredAchievementSlug ?? null)}, ${sqlStr(item.vipMinTier ?? null)},
        ${item.permanentOnVipEnd ? "true" : "false"}, ${sqlStr(item.assetSvg ?? null)},
        ${sqlStr(item.staticFallbackSvg ?? null)}, ${item.animated ? "true" : "false"},
        ${sqlStr(item.accentColor)}, ${sqlStr(item.secondaryColor)}, ${sqlStr(item.displayLabel ?? null)},
        '{}'::jsonb, ${sqlStr(item.unlockHint)}, ${item.version}, ${item.isActive ? "true" : "false"}
      ) ON CONFLICT (id) DO NOTHING;
    `);
  }

  for (const ach of ACHIEVEMENT_CATALOG) {
    const rewardArr =
      ach.rewardCosmeticIds.length > 0
        ? `ARRAY[${ach.rewardCosmeticIds.map(sqlStr).join(",")}]::text[]`
        : "ARRAY[]::text[]";
    lines.push(`
      INSERT INTO public.achievements (
        slug, name, description, category, rarity, rule_version, is_legacy,
        catalog_status, is_active, reward_cosmetic_ids, eligibility_rules
      ) VALUES (
        ${sqlStr(ach.slug)}, ${sqlStr(ach.name)}, ${sqlStr(ach.description)},
        ${sqlStr(ach.category)}, ${sqlStr(ach.rarity)}, ${ach.ruleVersion},
        ${ach.isLegacy ? "true" : "false"}, ${sqlStr(ach.catalogStatus)}, true,
        ${rewardArr}, ${sqlStr(JSON.stringify(ach.rules))}::jsonb
      ) ON CONFLICT (slug) WHERE slug IS NOT NULL DO NOTHING;
    `);
  }
  return lines.join("\n");
}

function buildPrestigeCatalogSeedSql(): string {
  const lines: string[] = [];
  const pathTrackByEdition = new Map(pathSteps.map((p) => [p.id, p.track]));

  for (const item of COSMETIC_CATALOG) {
    if (item.slot === "comment_decoration" || !item.edition) continue;
    const track = pathTrackByEdition.get(item.edition);
    const meta: Record<string, unknown> = { edition: item.edition };
    if (track) meta.path = track;
    if (item.rank) meta.rank = item.rank;
    if (item.motion) meta.motion = item.motion;

    lines.push(`
      INSERT INTO public.cosmetic_catalog (
        id, slug, collection, slot, name, description, rarity, eligibility_type,
        required_achievement_slug, vip_min_tier, permanent_on_vip_end, asset_svg,
        static_fallback_svg, animated, accent_color, secondary_color, display_label,
        metadata, unlock_hint, version, is_active
      ) VALUES (
        ${sqlStr(item.id)}, ${sqlStr(item.slug)}, ${sqlStr(item.collection)}, ${sqlStr(item.slot)},
        ${sqlStr(item.name)}, ${sqlStr(item.description)}, ${sqlStr(item.rarity)}, ${sqlStr(item.eligibilityType)},
        ${sqlStr(item.requiredAchievementSlug ?? null)}, ${sqlStr(item.vipMinTier ?? null)},
        ${item.permanentOnVipEnd ? "true" : "false"}, ${sqlStr(item.assetSvg ?? null)},
        ${sqlStr(item.staticFallbackSvg ?? null)}, ${item.animated ? "true" : "false"},
        ${sqlStr(item.accentColor)}, ${sqlStr(item.secondaryColor)}, ${sqlStr(item.displayLabel ?? null)},
        ${sqlStr(JSON.stringify(meta))}::jsonb, ${sqlStr(item.unlockHint)}, ${item.version}, ${item.isActive ? "true" : "false"}
      ) ON CONFLICT (id) DO NOTHING;
    `);
  }

  for (const ed of editions) {
    if (!ed.rule) continue;
    const slug = `quest-${ed.id}`;
    const rulesObj: Record<string, unknown> = { ...ed.rule };
    if (ed.event) rulesObj.event = ed.event;
    const rewardIds = COSMETIC_CATALOG.filter(
      (c) => c.edition === ed.id && c.slot !== "comment_decoration"
    ).map((c) => c.id);
    const rewardArr = `ARRAY[${rewardIds.map(sqlStr).join(",")}]::text[]`;
    // Christmas Sovereign & First Dawn 2027 are seeded by 20261224100005 / 20261224100006
    if (ed.id === "christmas-sovereign" || ed.id === "first-dawn-2027") continue;

    lines.push(`
      INSERT INTO public.achievements (
        slug, name, description, category, rarity, rule_version, is_legacy,
        catalog_status, is_active, reward_cosmetic_ids, eligibility_rules
      ) VALUES (
        ${sqlStr(slug)}, ${sqlStr(ed.name)}, ${sqlStr(ed.hint)},
        'quest', ${sqlStr(ed.rarity)}, 3, false, 'active_catalog', true,
        ${rewardArr}, ${sqlStr(JSON.stringify(rulesObj))}::jsonb
      ) ON CONFLICT (slug) WHERE slug IS NOT NULL DO NOTHING;
    `);
  }

  return lines.join("\n");
}

function buildCultivationStepsSeedSql(): string {
  const s1Tiers: Array<[string, number, number, number]> = [
    ["bronze-sparrow", 1, 3, 1],
    ["silver-crane", 2, 12, 3],
    ["golden-tiger", 3, 30, 6],
    ["jade-viper", 4, 65, 12],
    ["star-phoenix", 5, 140, 21],
    ["empyrean-dragon", 6, 300, 35],
  ];
  const realmSteps: Array<[string, number, number]> = [
    ["qi-gathering", 1, 1],
    ["foundation", 2, 11],
    ["golden-core", 3, 21],
    ["nascent-soul", 4, 31],
    ["spirit-severing", 5, 41],
    ["void-refinement", 6, 51],
    ["dao-integration", 7, 61],
    ["tribulation", 8, 71],
    ["true-immortal", 9, 81],
    ["celestial-sovereign", 10, 91],
  ];

  const rows: string[] = [];
  for (const [ed, st, ch, dy] of s1Tiers) {
    rows.push(`(${sqlStr(ed)}, 'tier', ${st}, ${ch}, ${dy}, 1)`);
  }
  for (const [ed, st, lv] of realmSteps) {
    rows.push(`(${sqlStr(ed)}, 'realm', ${st}, 0, 0, ${lv})`);
  }
  rows.push(`('primordial-dao-ancestor', 'ancestor', 1, 0, 0, 100)`);

  return `
    INSERT INTO public.cultivation_steps (edition, track, step, chapters, days, min_level)
    VALUES ${rows.join(",\n")}
    ON CONFLICT (edition) DO NOTHING;
  `;
}

function readMigration(filename: string): string {
  const full = path.resolve(process.cwd(), "supabase", "migrations", filename);
  return fs.readFileSync(full, "utf8").replace(/^\uFEFF/, "");
}

export async function createStagingDatabase(opts?: {
  applyRemediationMigration?: string | null;
  seedSyntheticData?: boolean;
}) {
  const pg = new PGlite();

  await pg.exec(BASE_BOOTSTRAP_SQL);
  await pg.exec(readMigration("20261224100000_collectible_cosmetics_and_achievements.sql"));
  await pg.exec(buildNonPrestigeCatalogSeedSql());
  await pg.exec(readMigration("20261224100001_atelier_equipment.sql"));
  await pg.exec(readMigration("20261224100002_admin_full_cosmetics_access.sql"));
  // Create prestige items before 20261224100003? Note 20261224100003 alters rarity/eligibility checks FIRST, so seed prestige items right AFTER 20261224100003!
  await pg.exec(readMigration("20261224100003_prestige.sql"));
  await pg.exec(buildPrestigeCatalogSeedSql());
  await pg.exec(readMigration("20261224100004_admin_all_prestige_and_paid_unlocked.sql"));
  await pg.exec(readMigration("20261224100005_christmas_winter_event_hub.sql"));
  await pg.exec(readMigration("20261224100006_new_year_preview_and_leaderboard_sync.sql"));
  await pg.exec(readMigration("20261224100007_mommyscans_seasons.sql"));
  await pg.exec(readMigration("20261224100008_cultivation_path.sql"));
  await pg.exec(buildCultivationStepsSeedSql());
  await pg.exec(readMigration("20261224100009_verified_qi.sql"));
  await pg.exec(`
    DROP TRIGGER IF EXISTS trg_guard_profile_privileged_columns ON public.profiles;
    CREATE TRIGGER trg_guard_profile_privileged_columns
      BEFORE INSERT OR UPDATE ON public.profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.guard_profile_privileged_columns();
  `);
  await pg.exec(readMigration("20261224100010_sync_season_and_winter_reads_with_history.sql"));
  await pg.exec(readMigration("20261224100011_progression_integrity.sql"));
  await pg.exec(readMigration("20261224100012_admin_max_everything_and_free_gifting.sql"));
  await pg.exec(readMigration("20261224100013_leaderboard_admin_infinity_and_live_motions.sql"));
  await pg.exec(readMigration("20261224100014_content_and_manifest_integrity.sql"));
  await pg.exec(readMigration("20261224151000_rename_dr_doom_collection.sql"));
  await pg.exec(readMigration("20261224190000_admin_cms_integrity_and_studio.sql"));

  if (opts?.seedSyntheticData !== false) {
    await seedSyntheticFixtures(pg);
  }

  if (opts?.applyRemediationMigration) {
    await pg.exec(readMigration(opts.applyRemediationMigration));
  }

  return pg;
}

export async function seedSyntheticFixtures(pg: PGlite) {
  const U = SYNTHETIC_IDS.users;
  const S = SYNTHETIC_IDS.series;
  const G = SYNTHETIC_IDS.genres;
  const C = SYNTHETIC_IDS.chapters;

  await pg.exec(`
    -- 1. Synthetic Users (Admin, Regular Alpha, Regular Beta, Private Reader, Unverified Reader, Moderator)
    INSERT INTO auth.users (id, email, created_at, email_confirmed_at) VALUES
      ('${U.admin}', 'admin@staging.vnrscans.test', now() - interval '400 days', now() - interval '400 days'),
      ('${U.readerAlpha}', 'alpha@staging.vnrscans.test', now() - interval '120 days', now() - interval '120 days'),
      ('${U.readerBeta}', 'beta@staging.vnrscans.test', now() - interval '95 days', now() - interval '95 days'),
      ('${U.readerPrivate}', 'private@staging.vnrscans.test', now() - interval '60 days', now() - interval '60 days'),
      ('${U.readerUnverified}', 'unverified@staging.vnrscans.test', now() - interval '5 days', NULL),
      ('${U.moderator}', 'mod@staging.vnrscans.test', now() - interval '200 days', now() - interval '200 days');

    INSERT INTO public.profiles (user_id, username, display_name, profile_visibility, show_statistics, show_achievements, show_reading_history, created_at) VALUES
      ('${U.admin}', 'StagingAdmin', 'Staging Admin', 'public', true, true, true, now() - interval '400 days'),
      ('${U.readerAlpha}', 'ReaderAlpha', 'Reader Alpha', 'public', true, true, true, now() - interval '120 days'),
      ('${U.readerBeta}', 'ReaderBeta', 'Reader Beta', 'public', true, true, true, now() - interval '95 days'),
      ('${U.readerPrivate}', 'ReaderPrivate', 'Reader Private', 'public', false, false, false, now() - interval '60 days'),
      ('${U.readerUnverified}', 'ReaderUnverified', 'Reader Unverified', 'public', true, true, true, now() - interval '5 days'),
      ('${U.moderator}', 'StagingMod', 'Staging Moderator', 'public', true, true, true, now() - interval '200 days');

    INSERT INTO public.user_roles (user_id, role) VALUES
      ('${U.admin}', 'admin'),
      ('${U.moderator}', 'moderator');

    INSERT INTO public.prestige_accounts (user_id, joined, confirmed, excluded) VALUES
      ('${U.admin}', now() - interval '400 days', true, false),
      ('${U.readerAlpha}', now() - interval '120 days', true, false),
      ('${U.readerBeta}', now() - interval '95 days', true, false),
      ('${U.readerPrivate}', now() - interval '60 days', true, false),
      ('${U.readerUnverified}', now() - interval '5 days', false, false),
      ('${U.moderator}', now() - interval '200 days', true, false);

    -- 2. Genres & Synthetic Series
    INSERT INTO public.genres (id, name, slug) VALUES
      ('${G.action}', 'Action', 'action'),
      ('${G.fantasy}', 'Fantasy', 'fantasy'),
      ('${G.martialArts}', 'Martial Arts', 'martial-arts'),
      ('${G.adventure}', 'Adventure', 'adventure'),
      ('${G.mystery}', 'Mystery', 'mystery');

    INSERT INTO public.series (id, slug, title, type, status, is_hidden, chapter_count) VALUES
      ('${S.verifiedCompleted}', 'synthetic-blade', 'Synthetic Blade', 'manhwa', 'completed', false, 3),
      ('${S.mixedOngoing}', 'synthetic-chronicle', 'Synthetic Chronicle', 'manga', 'ongoing', false, 3),
      ('${S.longCompleted}', 'synthetic-odyssey', 'Synthetic Odyssey', 'manhwa', 'completed', false, 0),
      ('${S.hiddenSeries}', 'synthetic-hidden', 'Synthetic Hidden Vault', 'manhwa', 'ongoing', true, 1);

    INSERT INTO public.series_genres (series_id, genre_id) VALUES
      ('${S.verifiedCompleted}', '${G.action}'),
      ('${S.verifiedCompleted}', '${G.fantasy}'),
      ('${S.verifiedCompleted}', '${G.martialArts}'),
      ('${S.mixedOngoing}', '${G.adventure}'),
      ('${S.mixedOngoing}', '${G.mystery}');

    -- 3. Synthetic Chapters covering every publication & manifest state:
    --    a) Verified published chapters (Ch 1, Ch 1 Alt Group, Ch 2, Ch 3)
    --    b) Shared-sample / demo placeholder chapter
    --    c) Cross-series SHA-256 hash collision chapter
    --    d) Incomplete / 0-page published chapter
    --    e) Draft unpublished chapter
    --    f) Future-scheduled chapter
    --    g) Hidden-series chapter
    INSERT INTO public.chapters (id, series_id, chapter_number, title, slug, chapter_type, status, scheduled_at, scanlation_group) VALUES
      ('${C.verCh1}', '${S.verifiedCompleted}', 1, 'The First Cut', 'chapter-1', 'image', 'published', NULL, 'MommyScans'),
      ('${C.verCh1AltGroup}', '${S.verifiedCompleted}', 1, 'The First Cut (Alt TL)', 'chapter-1-alt', 'image', 'published', NULL, 'GuestScans'),
      ('${C.verCh2}', '${S.verifiedCompleted}', 2, 'Tempering Iron', 'chapter-2', 'image', 'published', NULL, 'MommyScans'),
      ('${C.verCh3}', '${S.verifiedCompleted}', 3, 'Final Horizon', 'chapter-3', 'image', 'published', NULL, 'MommyScans'),
      ('${C.demoSharedSample}', '${S.mixedOngoing}', 1, 'Placeholder Sample', 'chapter-1', 'image', 'published', NULL, 'SeedBot'),
      ('${C.crossHashCollision}', '${S.mixedOngoing}', 2, 'Disguised Reused Hash', 'chapter-2', 'image', 'published', NULL, 'SeedBot'),
      ('${C.incompleteEmpty}', '${S.mixedOngoing}', 3, 'Empty Manifest', 'chapter-3', 'image', 'published', NULL, 'MommyScans'),
      ('${C.draftUnpublished}', '${S.mixedOngoing}', 4, 'QC Draft Chapter', 'chapter-4', 'image', 'draft', NULL, 'MommyScans'),
      ('${C.scheduledFuture}', '${S.mixedOngoing}', 5, 'Locked Scheduled Release', 'chapter-5', 'image', 'scheduled', now() + interval '4 hours', 'MommyScans'),
      ('${C.hiddenSeriesCh1}', '${S.hiddenSeries}', 1, 'Hidden Series Ch 1', 'chapter-1', 'image', 'published', NULL, 'MommyScans');

    -- Populate 6 unique verified pages for verCh1 (with exact dimensions & unique SHA-256)
    INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page)
    SELECT '${C.verCh1}', g, '/media/chapters/synthetic-blade/ch1/page-0' || g || '.webp', 800, 1280,
           encode(sha256(convert_to('synthetic-blade:ch1:p' || g, 'UTF8')), 'hex'), false
    FROM generate_series(1, 6) AS g;

    -- Populate 6 unique verified pages for verCh1AltGroup + 1 explicit shared credit page
    INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page)
    SELECT '${C.verCh1AltGroup}', g, '/media/chapters/synthetic-blade/ch1-alt/page-0' || g || '.webp', 800, 1280,
           encode(sha256(convert_to('synthetic-blade:ch1-alt:p' || g, 'UTF8')), 'hex'), false
    FROM generate_series(1, 6) AS g;

    -- Populate 8 unique verified pages for verCh2
    INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page)
    SELECT '${C.verCh2}', g, '/media/chapters/synthetic-blade/ch2/page-0' || g || '.webp', 800, 1400,
           encode(sha256(convert_to('synthetic-blade:ch2:p' || g, 'UTF8')), 'hex'), false
    FROM generate_series(1, 8) AS g;

    -- Populate 5 unique verified pages for verCh3
    INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page)
    SELECT '${C.verCh3}', g, '/media/chapters/synthetic-blade/ch3/page-0' || g || '.webp', 800, 1200,
           encode(sha256(convert_to('synthetic-blade:ch3:p' || g, 'UTF8')), 'hex'), false
    FROM generate_series(1, 5) AS g;

    -- Populate 4 shared sample pages (/media/chapters/shared/page-01..04.webp) for demoSharedSample
    INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page)
    SELECT '${C.demoSharedSample}', g, '/media/chapters/shared/page-0' || g || '.webp', 800, 1200,
           encode(sha256(convert_to('shared-sample:' || g, 'UTF8')), 'hex'), false
    FROM generate_series(1, 4) AS g;

    -- Populate 4 pages on crossHashCollision where page 2 reuses verCh1 page 1's SHA-256 across series!
    INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page) VALUES
      ('${C.crossHashCollision}', 1, '/media/chapters/synthetic-chronicle/ch2/p1.webp', 800, 1200, encode(sha256(convert_to('unique-chron-p1', 'UTF8')), 'hex'), false),
      ('${C.crossHashCollision}', 2, '/media/chapters/synthetic-chronicle/ch2/p2.webp', 800, 1200, encode(sha256(convert_to('synthetic-blade:ch1:p1', 'UTF8')), 'hex'), false),
      ('${C.crossHashCollision}', 3, '/media/chapters/synthetic-chronicle/ch2/p3.webp', 800, 1200, encode(sha256(convert_to('unique-chron-p3', 'UTF8')), 'hex'), false),
      ('${C.crossHashCollision}', 4, '/media/chapters/synthetic-chronicle/ch2/p4.webp', 800, 1200, encode(sha256(convert_to('unique-chron-p4', 'UTF8')), 'hex'), false);

    -- incompleteEmpty intentionally has 0 rows in chapter_pages -> recompute_chapter_manifest_status marks it 'incomplete'
    SELECT public.recompute_chapter_manifest_status('${C.incompleteEmpty}');

    -- draftUnpublished & scheduledFuture have unique pages
    INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page)
    SELECT '${C.draftUnpublished}', g, '/media/chapters/synthetic-chronicle/ch4/p' || g || '.webp', 800, 1200,
           encode(sha256(convert_to('draft-ch4:' || g, 'UTF8')), 'hex'), false
    FROM generate_series(1, 4) AS g;

    INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page)
    SELECT '${C.scheduledFuture}', g, '/media/chapters/synthetic-chronicle/ch5/p' || g || '.webp', 800, 1200,
           encode(sha256(convert_to('sched-ch5:' || g, 'UTF8')), 'hex'), false
    FROM generate_series(1, 4) AS g;

    INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page)
    SELECT '${C.hiddenSeriesCh1}', g, '/media/chapters/synthetic-hidden/ch1/p' || g || '.webp', 800, 1200,
           encode(sha256(convert_to('hidden-ch1:' || g, 'UTF8')), 'hex'), false
    FROM generate_series(1, 4) AS g;

    -- Admin follows 3 series (+45 social Qi, 0 verified chapters read — mirrors live production admin state!)
    INSERT INTO public.user_library (user_id, series_id, reading_status) VALUES
      ('${U.admin}', '${S.verifiedCompleted}', 'reading'),
      ('${U.admin}', '${S.mixedOngoing}', 'reading'),
      ('${U.admin}', '${S.longCompleted}', 'plan_to_read');
    INSERT INTO public.xp_transactions (user_id, amount, source, reference_id, reference_type, description) VALUES
      ('${U.admin}', 15, 'follow_series', '${S.verifiedCompleted}', 'series', 'Followed Synthetic Blade'),
      ('${U.admin}', 15, 'follow_series', '${S.mixedOngoing}', 'series', 'Followed Synthetic Chronicle'),
      ('${U.admin}', 15, 'follow_series', '${S.longCompleted}', 'series', 'Followed Synthetic Odyssey');
    SELECT public.sync_progress_cache('${U.admin}');
  `);
}
