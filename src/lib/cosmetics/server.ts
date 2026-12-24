/**
 * Authoritative server-side cosmetics & achievements engine.
 *
 * - Server-only progress and grant queries. Client reading history is not proof.
 * - Stores equipped cosmetics in `user_equipped_cosmetics` and
 *   always keeps `profiles.reader_settings.equippedCosmetics`,
 *   `profiles.avatar_frame`, `profiles.reader_title`, and
 *   `profiles.equipped_badge_ids` synchronized cleanly.
 */

import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  COSMETIC_CATALOG,
  SLOT_FIELD,
  VIP_TIER_RANK,
  DEFAULT_EQUIPPED_COSMETICS,
  evaluateCosmeticEligibility,
  frameToCommentDecorationId,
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
  req: NextRequest,
): Promise<{ userId: string; isAdmin: boolean; joinedAt: string; verified: boolean } | null> {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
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
  return {
    userId: data.user.id,
    isAdmin,
    joinedAt: data.user.created_at,
    verified: !!data.user.email_confirmed_at,
  };
}

export interface FullUserCosmeticsPayload {
  previewSeason?:number;
  editions?:Record<string,number[]>;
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
  quests: Record<
    string,
    { version: number; rules: Record<string, number | string>; active: boolean; earned?: string }
  >;
}

const MISSING_PRESTIGE_CODES = new Set(["PGRST202", "PGRST205", "42P01", "42883"]);
export function isPrestigeSchemaMissing(error: { code?: string } | null | undefined): boolean {
  return !!error?.code && MISSING_PRESTIGE_CODES.has(error.code);
}

export async function loadVerifiedProgressionStats(
  userId: string,
): Promise<VerifiedProgressionStats> {
  const { data, error } = await (supabaseAdmin.rpc as any)("prestige_stats", { uid: userId });
  if (error && isPrestigeSchemaMissing(error)) {
    // The prestige migration is not applied yet. Keep older cosmetics and profile
    // pages working; quests and new leaderboards stay unavailable until it is.
    return {
      contributions: 0,
      events: {},
      capacity: {},
      uniqueChapters: 0,
      uniqueSeries: 0,
      distinctGenres: 0,
      completedSeries: 0,
      distinctActiveDays: 0,
      accountAgeDays: 0,
      uniqueRatingsGiven: 0,
      momentsWithLikes: 0,
      legacyStreakDays: 0,
      dataAvailable: false,
      snapshotAt: new Date().toISOString(),
    };
  }
  if (error || !data) throw new Error("Verified progress unavailable");
  return data;
}

export async function loadUserCosmeticsState(userId: string): Promise<FullUserCosmeticsPayload> {
  const [profileRes, rolesRes, userAchRes, vipSubsRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select(
        "user_id, created_at, reading_streak, is_vip, vip_tier, vip_expires_at, avatar_frame, reader_title, equipped_badge_ids, reader_settings",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    supabaseAdmin.from("user_roles").select("role").eq("user_id", userId),
    supabaseAdmin
      .from("user_achievements")
      .select("achievement_type, rule_version, unlocked_at, achievements(name,slug)")
      .eq("user_id", userId),
    supabaseAdmin
      .from("vip_subscriptions")
      .select("plan_id, billing_cycle, status, expires_at")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  if (profileRes.error || !profileRes.data || userAchRes.error)
    throw new Error("Profile or achievements unavailable");
  const prof = profileRes.data as Record<string, any> | null;
  const isAdminUser = (rolesRes.data ?? []).some((r: any) => r?.role === "admin");
  const activeSub = ((vipSubsRes.data ?? []) as Array<Record<string, any>>).find((sub) => {
    if (sub.billing_cycle === "lifetime" || !sub.expires_at) return true;
    const ts = new Date(sub.expires_at).getTime();
    return Number.isFinite(ts) && ts > Date.now();
  });
  const expiresAt = (prof?.vip_expires_at as string | null) ?? null;
  const notExpired = !expiresAt || new Date(expiresAt).getTime() > Date.now();
  const activeVipTier = isAdminUser
    ? normalizeVipTier(prof?.vip_tier || activeSub?.plan_id || "founder")
    : prof?.is_vip && notExpired
      ? normalizeVipTier(prof?.vip_tier || activeSub?.plan_id)
      : activeSub
        ? normalizeVipTier(activeSub.plan_id || prof?.vip_tier)
        : null;

  const [stats, access, quests] = await Promise.all([
    loadVerifiedProgressionStats(userId),
    (supabaseAdmin.rpc as any)("prestige_access", { ids: [userId] }),
    (supabaseAdmin as any)
      .from("achievements")
      .select("slug,rule_version,eligibility_rules,is_active")
      .like("slug", "quest-%"),
  ]);
  const accessMissing = isPrestigeSchemaMissing(access.error);
  if ((access.error && !accessMissing) || quests.error || rolesRes.error)
    throw new Error("Eligibility unavailable");
  const rights = accessMissing ? undefined : access.data?.[userId];

  // Map existing unlocked achievements (including legacy v1 names)
  const existingUnlocks = new Map<string, string>();
  const earnedVersions = new Map<string, number>();
  for (const row of (userAchRes.data ?? []) as Array<{
    achievement_type?: string | null;
    rule_version?: number | null;
    unlocked_at?: string | null;
    achievements?: { name?: string; slug?: string } | null;
  }>) {
    const dt = row.unlocked_at || "";
    const slug = String(row.achievements?.slug || row.achievement_type || "").toLowerCase();
    const nm = String(row.achievements?.name || "").toLowerCase();
    if (slug) existingUnlocks.set(slug, dt);
    if (slug && row.rule_version) earnedVersions.set(slug, row.rule_version);
    if (nm === "first chapter") existingUnlocks.set("first-chapter", dt);
    if (nm === "bookworm") existingUnlocks.set("legacy-bookworm", dt);
    if (nm === "marathon reader") existingUnlocks.set("legacy-marathon-reader", dt);
    if (nm === "week warrior") existingUnlocks.set("legacy-week-warrior", dt);
  }

  const achievements = evaluateAchievementsForStats(
    stats,
    existingUnlocks,
    ACHIEVEMENT_CATALOG,
  );
  const unlockedAchievementSlugs = new Set<string>(
    achievements.filter((a) => a.unlocked && !a.newlyUnlocked).map((a) => a.definition.slug),
  );

  // A failed grant query must never bypass revocation checks.
  let migrationActive = false;
  const explicitEntitlementIds = new Set<string>();
  const revokedEntitlementIds = new Set<string>();
  let equippedRow: EquippedCosmeticsState | null = null;

  const unavailable = new Set<string>();
  {
    const [entRes, eqRes, catRes] = await Promise.all([
      (supabaseAdmin as any)
        .from("cosmetic_entitlements")
        .select("cosmetic_id, status, expires_at, grant_source")
        .eq("user_id", userId),
      (supabaseAdmin as any)
        .from("user_equipped_cosmetics")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      (supabaseAdmin as any)
        .from("cosmetic_catalog")
        .select("id,is_active,slot,eligibility_type,required_achievement_slug,vip_min_tier"),
    ]);
    if (entRes.error || eqRes.error || catRes.error) throw new Error("Cannot verify inventory");
    for (const item of COSMETIC_CATALOG) {
      if (item.slot === "comment_decoration") continue;
      const row = catRes.data?.find((c: { id: string }) => c.id === item.id);
      if (
        !row?.is_active ||
        row.slot !== item.slot ||
        row.eligibility_type !== item.eligibilityType ||
        row.vip_min_tier != (item.vipMinTier ?? null) ||
        row.required_achievement_slug != (item.requiredAchievementSlug ?? null)
      ) {
        unavailable.add(item.id);
        revokedEntitlementIds.add(item.id);
      }
    }
    {
      migrationActive = true;
      for (const e of entRes.data ?? []) {
        const expOk = !e.expires_at || new Date(e.expires_at).getTime() > Date.now();
        if (e.status === "active" && expOk && e.grant_source !== "vip")
          explicitEntitlementIds.add(e.cosmetic_id);
        if (e.status === "revoked") revokedEntitlementIds.add(e.cosmetic_id);
      }
      if (eqRes.data) {
        const rsEq = ((prof?.reader_settings as any)?.equippedCosmetics ?? {}) as Record<string, any>;
        const rawCommentDeco =
          typeof rsEq.commentDecorationId === "string"
            ? rsEq.commentDecorationId
            : frameToCommentDecorationId(eqRes.data.profile_frame_id);
        equippedRow = {
          avatarDecorationId: eqRes.data.avatar_decoration_id ?? "deco-none",
          profileFrameId: eqRes.data.profile_frame_id ?? "frame-none",
          commentDecorationId: rawCommentDeco ?? "comment-none",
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
  }

  const rs = (prof?.reader_settings ?? {}) as Record<string, any>;
  const fallbackEquipped: EquippedCosmeticsState = {
    ...DEFAULT_EQUIPPED_COSMETICS,
    ...(rs.equippedCosmetics && typeof rs.equippedCosmetics === "object"
      ? rs.equippedCosmetics
      : {}),
  };

  const roles = (rolesRes.data ?? []).map((r: { role: string }) => r.role);
  const isAdmin = roles.includes("admin");

  const eligibilityCtx: EligibilityContext = {
    unlockedAchievementSlugs,
    explicitEntitlementIds,
    revokedEntitlementIds,
    activeVipTier,
    isAdmin,
    unavailable,
    prestigeIds: new Set<string>(rights?.ids ?? []),
    rankLabels: rights?.labels ?? undefined,
  };

  const { sanitized, strippedIds } = sanitizeEquippedForEligibility(
    equippedRow ?? fallbackEquipped,
    eligibilityCtx,
  );

  const priorTier = !notExpired ? normalizeVipTier(prof?.vip_tier) : null;
  const catalog = COSMETIC_CATALOG.map((item) => {
    const res = evaluateCosmeticEligibility(item, eligibilityCtx);
    // A lapsed subscription alone does not imply access to a higher tier.
    const wasIncluded =
      priorTier && item.vipMinTier && VIP_TIER_RANK[priorTier] >= VIP_TIER_RANK[item.vipMinTier];
    return {
      ...item,
      eligible: res.eligible,
      reason: unavailable.has(item.id)
        ? "retired"
        : res.reason === "expired_vip" && !wasIncluded
          ? "locked"
          : res.reason,
      source: res.source,
    };
  });

  return {
    userId,
    migrationActive,editions:rights?.editions,previewSeason:rights?.previewSeason,
    vip: {
      isVip: Boolean(activeVipTier),
      tier: activeVipTier,
      expiresAt,
    },
    stats,
    equipped: sanitized,
    strippedOnLoad: strippedIds,
    catalog,
    quests: Object.fromEntries(
      quests.data.map(
        (q: {
          slug: string;
          rule_version: number;
          eligibility_rules: object;
          is_active: boolean;
        }) => [
          q.slug,
          {
            version: earnedVersions.get(q.slug) ?? q.rule_version,
            rules: q.eligibility_rules,
            active: q.is_active,
            earned: existingUnlocks.get(q.slug),
          },
        ],
      ),
    ),
    achievements,
    roles,
  };
}

export async function saveEquippedCosmetics(
  userId: string,
  next: EquippedCosmeticsState,
): Promise<
  { ok: true; equipped: EquippedCosmeticsState } | { ok: false; status: number; error: string }
> {
  const current = await loadUserCosmeticsState(userId);
  const isAdmin = current.roles.includes("admin");
  for (const [slot, key] of Object.entries(SLOT_FIELD)) {
    const id = next[key];
    if (!id) continue;
    const item = current.catalog.find((i) => i.id === id);
    if (!item || item.slot !== slot)
      return { ok: false, status: 400, error: "Invalid cosmetic slot." };
    if (!item.eligible || isReservedStaffLabel(item.displayLabel))
      return { ok: false, status: 403, error: "This piece is not available." };
  }
  for (const id of next.featuredBadgeIds) {
    const badge = current.catalog.some(
      (i) => i.id === id && i.slot === "achievement_badge" && i.eligible,
    );
    if (
      !badge &&
      !isAdmin &&
      !current.achievements.some((a) => a.definition.slug === id && a.unlocked && !a.newlyUnlocked)
    )
      return { ok: false, status: 403, error: "Badge not earned." };
  }

  const cleaned: EquippedCosmeticsState = {
    avatarDecorationId: next.avatarDecorationId || "deco-none",
    profileFrameId: next.profileFrameId || "frame-none",
    commentDecorationId: next.commentDecorationId || "comment-none",
    nameplateId: next.nameplateId || "nameplate-none",
    nameStyleId: next.nameStyleId || "namestyle-default",
    tagId: next.tagId || null,
    titleId: next.titleId || null,
    profileEffectId: next.profileEffectId || "effect-none",
    featuredBadgeIds: Array.from(new Set(next.featuredBadgeIds)).slice(0, 6),
    hideOptionalBadges: Boolean(next.hideOptionalBadges),
  };

  const { error } = await (supabaseAdmin.rpc as any)("save_atelier_equipment", {
    _user_id: userId,
    _equipment: cleaned,
    _earned: current.achievements.filter((a) => a.newlyUnlocked).map((a) => a.definition.slug),
  });
  if (error)
    return {
      ok: false,
      status: 409,
      error: "Could not save equipment. Refresh your inventory and try again.",
    };
  return { ok: true, equipped: { ...cleaned, rankLabels: current.equipped.rankLabels } };
}
