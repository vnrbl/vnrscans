/**
 * Authoritative server-side cosmetics & achievements engine.
 *
 * - Reads real data from Supabase Postgres (zero fake stats / zero client trust)
 * - Gracefully handles pre-migration deployments where the new cosmetic tables
 *   haven't been applied yet (still derives real VIP + profile + reading counts
 *   from live `profiles`, `vip_subscriptions`, `reading_history`, `ratings`,
 *   `moments`, `series`, `series_genres`, and `user_achievements`).
 * - Stores equipped cosmetics in `user_equipped_cosmetics` when available, and
 *   always keeps `profiles.reader_settings.equippedCosmetics`,
 *   `profiles.avatar_frame`, `profiles.reader_title`, and
 *   `profiles.equipped_badge_ids` synchronized cleanly.
 */

import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  COSMETIC_CATALOG,
  COSMETIC_MAP,
  DEFAULT_EQUIPPED_COSMETICS,
  evaluateCosmeticEligibility,
  isReservedStaffLabel,
  normalizeVipTier,
  sanitizeEquippedForEligibility,
  type CosmeticItem,
  type EligibilityContext,
  type EquippedCosmeticsState,
  type VipTierId,
} from "@/lib/cosmetics/catalog";
import {
  ACHIEVEMENT_CATALOG,
  countUniqueCompletedChapters,
  evaluateAchievementsForStats,
  type EvaluatedAchievement,
  type VerifiedProgressionStats,
} from "@/lib/achievements/catalog";

function getAnonAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function authenticateBearerUser(
  req: NextRequest
): Promise<{ userId: string; isAdmin: boolean } | null> {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return null;

  const client = getAnonAuthClient();
  if (!client) return null;

  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user?.id) return null;

  const { data: roles } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", data.user.id);

  const isAdmin = (roles ?? []).some((r: { role: string }) => r.role === "admin");
  return { userId: data.user.id, isAdmin };
}

export interface FullUserCosmeticsPayload {
  userId: string;
  migrationActive: boolean;
  vip: {
    isVip: boolean;
    tier: VipTierId | null;
    expiresAt: string | null;
  };
  stats: VerifiedProgressionStats;
  equipped: EquippedCosmeticsState;
  strippedOnLoad: string[];
  catalog: Array<
    CosmeticItem & {
      eligible: boolean;
      reason: string;
      source: string | null;
    }
  >;
  achievements: EvaluatedAchievement[];
  roles: string[];
}

export async function loadVerifiedProgressionStats(
  userId: string,
  profileCreatedAt?: string | null,
  legacyStreakDays = 0
): Promise<VerifiedProgressionStats> {
  const nowIso = new Date().toISOString();
  const createdMs = profileCreatedAt ? new Date(profileCreatedAt).getTime() : Date.now();
  const accountAgeDays = Math.max(0, Math.floor((Date.now() - createdMs) / 86_400_000));

  try {
    const [histRes, ratingsRes, momentsRes, completedSeriesRes] = await Promise.all([
      supabaseAdmin
        .from("reading_history")
        .select("series_id, chapter_id, progress, updated_at, chapters!inner(chapter_number, status)")
        .eq("user_id", userId)
        .limit(5000),
      supabaseAdmin
        .from("ratings")
        .select("series_id")
        .eq("user_id", userId)
        .limit(1000),
      supabaseAdmin
        .from("moments")
        .select("id")
        .eq("user_id", userId)
        .limit(500),
      supabaseAdmin
        .from("series")
        .select("id, status, chapters(id, chapter_number, status)")
        .eq("status", "completed")
        .limit(200),
    ]);

    const histRows = (histRes.data ?? []) as Array<{
      series_id: string;
      chapter_id: string;
      progress: number | null;
      updated_at: string | null;
      chapters?: { chapter_number?: number; status?: string } | null;
    }>;

    const completedRows = histRows.filter(
      (r) =>
        (r.progress === null || Number(r.progress) >= 90) &&
        (!r.chapters?.status || r.chapters.status === "published")
    );

    const { uniqueChapters, uniqueSeries } = countUniqueCompletedChapters(
      completedRows.map((r) => ({
        seriesId: r.series_id,
        chapterNumber: r.chapters?.chapter_number ?? r.chapter_id,
        progress: r.progress,
      }))
    );

    const activeDaySet = new Set<string>();
    for (const r of completedRows) {
      if (r.updated_at) activeDaySet.add(r.updated_at.slice(0, 10));
    }

    // Distinct genres across completed series
    const seriesIds = Array.from(new Set(completedRows.map((r) => r.series_id).filter(Boolean)));
    const genreSet = new Set<string>();
    if (seriesIds.length > 0) {
      const { data: sgRows } = await supabaseAdmin
        .from("series_genres")
        .select("genre_id")
        .in("series_id", seriesIds.slice(0, 200));
      for (const sg of sgRows ?? []) {
        if (sg.genre_id) genreSet.add(String(sg.genre_id));
      }
    }

    // Completed series check (only series whose real status is 'completed')
    const completedChapterNumsBySeries = new Map<string, Set<string>>();
    for (const r of completedRows) {
      const num = String(Number(r.chapters?.chapter_number ?? 0));
      if (!completedChapterNumsBySeries.has(r.series_id)) {
        completedChapterNumsBySeries.set(r.series_id, new Set());
      }
      completedChapterNumsBySeries.get(r.series_id)!.add(num);
    }

    let completedSeries = 0;
    for (const s of (completedSeriesRes.data ?? []) as Array<{
      id: string;
      chapters?: Array<{ chapter_number: number; status?: string }> | null;
    }>) {
      const publishedNums = new Set(
        (s.chapters ?? [])
          .filter((c) => !c.status || c.status === "published")
          .map((c) => String(Number(c.chapter_number)))
      );
      if (publishedNums.size === 0) continue;
      const readNums = completedChapterNumsBySeries.get(s.id);
      if (!readNums) continue;
      let allRead = true;
      for (const n of publishedNums) {
        if (!readNums.has(n)) {
          allRead = false;
          break;
        }
      }
      if (allRead) completedSeries += 1;
    }

    const uniqueRatingsGiven = new Set(
      (ratingsRes.data ?? []).map((r: { series_id: string }) => r.series_id).filter(Boolean)
    ).size;

    const momentIds = (momentsRes.data ?? []).map((m: { id: string }) => m.id).filter(Boolean);
    let momentsWithLikes = 0;
    if (momentIds.length > 0) {
      const { data: likedRows } = await supabaseAdmin
        .from("moment_likes")
        .select("moment_id")
        .in("moment_id", momentIds.slice(0, 200));
      momentsWithLikes = new Set(
        (likedRows ?? []).map((l: { moment_id: string }) => l.moment_id)
      ).size;
    }

    return {
      uniqueChapters,
      uniqueSeries,
      distinctGenres: genreSet.size,
      completedSeries,
      distinctActiveDays: activeDaySet.size,
      accountAgeDays,
      uniqueRatingsGiven,
      momentsWithLikes,
      legacyStreakDays: Math.max(0, Number(legacyStreakDays || 0)),
      dataAvailable: true,
      snapshotAt: nowIso,
    };
  } catch {
    return {
      uniqueChapters: 0,
      uniqueSeries: 0,
      distinctGenres: 0,
      completedSeries: 0,
      distinctActiveDays: 0,
      accountAgeDays,
      uniqueRatingsGiven: 0,
      momentsWithLikes: 0,
      legacyStreakDays: 0,
      dataAvailable: false,
      snapshotAt: nowIso,
    };
  }
}

export async function loadUserCosmeticsState(userId: string): Promise<FullUserCosmeticsPayload> {
  const [profileRes, rolesRes, userAchRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select(
        "user_id, created_at, reading_streak, is_vip, vip_tier, vip_expires_at, avatar_frame, reader_title, equipped_badge_ids, reader_settings"
      )
      .eq("user_id", userId)
      .maybeSingle(),
    supabaseAdmin.from("user_roles").select("role").eq("user_id", userId),
    supabaseAdmin
      .from("user_achievements")
      .select("achievement_type, unlocked_at, achievements(name)")
      .eq("user_id", userId),
  ]);

  const prof = profileRes.data as Record<string, any> | null;
  const expiresAt = (prof?.vip_expires_at as string | null) ?? null;
  const notExpired = !expiresAt || new Date(expiresAt).getTime() > Date.now();
  const activeVipTier = prof?.is_vip && notExpired ? normalizeVipTier(prof?.vip_tier) : null;

  const stats = await loadVerifiedProgressionStats(
    userId,
    prof?.created_at ?? null,
    Number(prof?.reading_streak ?? 0)
  );

  // Map existing unlocked achievements (including legacy v1 names)
  const existingUnlocks = new Map<string, string>();
  for (const row of (userAchRes.data ?? []) as Array<{
    achievement_type?: string | null;
    unlocked_at?: string | null;
    achievements?: { name?: string } | null;
  }>) {
    const dt = row.unlocked_at || stats.snapshotAt;
    const slug = String(row.achievement_type || "").toLowerCase();
    const nm = String(row.achievements?.name || "").toLowerCase();
    if (slug) existingUnlocks.set(slug, dt);
    if (nm === "first chapter") existingUnlocks.set("first-chapter", dt);
    if (nm === "bookworm") existingUnlocks.set("legacy-bookworm", dt);
    if (nm === "marathon reader") existingUnlocks.set("legacy-marathon-reader", dt);
    if (nm === "week warrior") existingUnlocks.set("legacy-week-warrior", dt);
  }

  // Real total users denominator check for measured rarity (null unless >= 25)
  let rarityStats: { totalUsers: number; unlockCounts: Map<string, number> } | undefined;
  const { count: totalUsers } = await supabaseAdmin
    .from("profiles")
    .select("user_id", { count: "exact", head: true });
  if (typeof totalUsers === "number" && totalUsers >= 25) {
    rarityStats = { totalUsers, unlockCounts: new Map<string, number>() };
  }

  const achievements = evaluateAchievementsForStats(stats, existingUnlocks, ACHIEVEMENT_CATALOG, rarityStats);
  const unlockedAchievementSlugs = new Set<string>(
    achievements.filter((a) => a.unlocked).map((a) => a.definition.slug)
  );

  // Check if new migration tables exist (graceful fallback if not yet applied in prod)
  let migrationActive = false;
  const explicitEntitlementIds = new Set<string>();
  const revokedEntitlementIds = new Set<string>();
  let equippedRow: EquippedCosmeticsState | null = null;

  try {
    const [entRes, eqRes] = await Promise.all([
      (supabaseAdmin as any)
        .from("cosmetic_entitlements")
        .select("cosmetic_id, status, expires_at")
        .eq("user_id", userId),
      (supabaseAdmin as any)
        .from("user_equipped_cosmetics")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    if (!entRes.error && !eqRes.error) {
      migrationActive = true;
      for (const e of entRes.data ?? []) {
        const expOk = !e.expires_at || new Date(e.expires_at).getTime() > Date.now();
        if (e.status === "active" && expOk) explicitEntitlementIds.add(e.cosmetic_id);
        if (e.status === "revoked") revokedEntitlementIds.add(e.cosmetic_id);
      }
      if (eqRes.data) {
        equippedRow = {
          avatarDecorationId: eqRes.data.avatar_decoration_id ?? "deco-none",
          profileFrameId: eqRes.data.profile_frame_id ?? "frame-none",
          nameplateId: eqRes.data.nameplate_id ?? "nameplate-none",
          nameStyleId: eqRes.data.name_style_id ?? "namestyle-default",
          tagId: eqRes.data.tag_id ?? null,
          titleId: eqRes.data.title_id ?? null,
          profileEffectId: eqRes.data.profile_effect_id ?? "effect-none",
          featuredBadgeIds: Array.isArray(eqRes.data.featured_badge_ids)
            ? eqRes.data.featured_badge_ids
            : [],
          hideOptionalBadges: Boolean(eqRes.data.hide_optional_badges),
        };
      }
    }
  } catch {
    migrationActive = false;
  }

  const rs = (prof?.reader_settings ?? {}) as Record<string, any>;
  const fallbackEquipped: EquippedCosmeticsState = {
    ...DEFAULT_EQUIPPED_COSMETICS,
    ...(rs.equippedCosmetics && typeof rs.equippedCosmetics === "object"
      ? rs.equippedCosmetics
      : {}),
  };

  const eligibilityCtx: EligibilityContext = {
    unlockedAchievementSlugs,
    explicitEntitlementIds,
    revokedEntitlementIds,
    activeVipTier,
  };

  const { sanitized, strippedIds } = sanitizeEquippedForEligibility(
    equippedRow ?? fallbackEquipped,
    eligibilityCtx
  );

  const catalog = COSMETIC_CATALOG.map((item) => {
    const res = evaluateCosmeticEligibility(item, eligibilityCtx);
    return {
      ...item,
      eligible: res.eligible,
      reason: res.reason,
      source: res.source,
    };
  });

  return {
    userId,
    migrationActive,
    vip: {
      isVip: Boolean(activeVipTier),
      tier: activeVipTier,
      expiresAt: activeVipTier ? expiresAt : null,
    },
    stats,
    equipped: sanitized,
    strippedOnLoad: strippedIds,
    catalog,
    achievements,
    roles: (rolesRes.data ?? []).map((r: { role: string }) => r.role),
  };
}

export async function saveEquippedCosmetics(
  userId: string,
  next: EquippedCosmeticsState
): Promise<{ ok: true; equipped: EquippedCosmeticsState } | { ok: false; status: number; error: string }> {
  const current = await loadUserCosmeticsState(userId);
  const ctx: EligibilityContext = {
    unlockedAchievementSlugs: new Set(
      current.achievements.filter((a) => a.unlocked).map((a) => a.definition.slug)
    ),
    explicitEntitlementIds: new Set(
      current.catalog.filter((c) => c.source === "admin_grant").map((c) => c.id)
    ),
    revokedEntitlementIds: new Set(
      current.catalog.filter((c) => c.reason === "locked" && !c.eligible).map((c) => c.id)
    ),
    activeVipTier: current.vip.tier,
  };

  const slots: Array<{ key: keyof EquippedCosmeticsState; value: string | null }> = [
    { key: "avatarDecorationId", value: next.avatarDecorationId },
    { key: "profileFrameId", value: next.profileFrameId },
    { key: "nameplateId", value: next.nameplateId },
    { key: "nameStyleId", value: next.nameStyleId },
    { key: "tagId", value: next.tagId },
    { key: "titleId", value: next.titleId },
    { key: "profileEffectId", value: next.profileEffectId },
  ];

  for (const slot of slots) {
    if (!slot.value) continue;
    const item = COSMETIC_MAP.get(slot.value);
    if (!item) {
      return { ok: false, status: 400, error: `Unknown cosmetic item: ${slot.value}` };
    }
    if (item.displayLabel && isReservedStaffLabel(item.displayLabel)) {
      return { ok: false, status: 403, error: "Reserved staff labels cannot be equipped as cosmetics." };
    }
    const elig = evaluateCosmeticEligibility(item, ctx);
    if (!elig.eligible) {
      return {
        ok: false,
        status: 403,
        error: `You do not currently own or qualify for "${item.name}".`,
      };
    }
  }

  for (const badgeId of next.featuredBadgeIds.slice(0, 6)) {
    const item = COSMETIC_MAP.get(badgeId);
    if (item) {
      const elig = evaluateCosmeticEligibility(item, ctx);
      if (!elig.eligible) {
        return { ok: false, status: 403, error: `Ineligible badge: ${item.name}` };
      }
    }
  }

  const cleaned: EquippedCosmeticsState = {
    avatarDecorationId: next.avatarDecorationId || "deco-none",
    profileFrameId: next.profileFrameId || "frame-none",
    nameplateId: next.nameplateId || "nameplate-none",
    nameStyleId: next.nameStyleId || "namestyle-default",
    tagId: next.tagId || null,
    titleId: next.titleId || null,
    profileEffectId: next.profileEffectId || "effect-none",
    featuredBadgeIds: Array.from(new Set(next.featuredBadgeIds)).slice(0, 6),
    hideOptionalBadges: Boolean(next.hideOptionalBadges),
  };

  if (current.migrationActive) {
    await (supabaseAdmin as any).from("user_equipped_cosmetics").upsert({
      user_id: userId,
      avatar_decoration_id: cleaned.avatarDecorationId,
      profile_frame_id: cleaned.profileFrameId,
      nameplate_id: cleaned.nameplateId,
      name_style_id: cleaned.nameStyleId,
      tag_id: cleaned.tagId,
      title_id: cleaned.titleId,
      profile_effect_id: cleaned.profileEffectId,
      featured_badge_ids: cleaned.featuredBadgeIds,
      hide_optional_badges: cleaned.hideOptionalBadges,
      updated_at: new Date().toISOString(),
    });
  }

  // Always keep profiles.reader_settings.equippedCosmetics + avatar_frame / reader_title synced
  const { data: existingProf } = await supabaseAdmin
    .from("profiles")
    .select("reader_settings")
    .eq("user_id", userId)
    .maybeSingle();

  const mergedReaderSettings = {
    ...((existingProf?.reader_settings as Record<string, unknown>) || {}),
    equippedCosmetics: cleaned,
  };

  const titleLabel = cleaned.titleId ? COSMETIC_MAP.get(cleaned.titleId)?.displayLabel ?? null : null;

  await supabaseAdmin
    .from("profiles")
    .update({
      reader_settings: mergedReaderSettings as any,
      avatar_frame: cleaned.avatarDecorationId || "none",
      reader_title: titleLabel,
      equipped_badge_ids: cleaned.featuredBadgeIds,
    })
    .eq("user_id", userId);

  return { ok: true, equipped: cleaned };
}
