import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  COSMETIC_CATALOG,displayedLabels,
  DEFAULT_EQUIPPED_COSMETICS,
  normalizeVipTier,
} from "@/lib/cosmetics/catalog";
import { loadUserCosmeticsState } from "@/lib/cosmetics/server";

export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

export async function GET(_req: NextRequest, context: { params: Promise<{ userId: string }> }) {
  const { userId } = await context.params;
  const parsed = UuidSchema.safeParse(userId);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  const { data: prof } = await supabaseAdmin
    .from("profiles")
    .select(
      "user_id, profile_visibility, show_achievements, show_statistics, is_vip, vip_tier, vip_expires_at",
    )
    .eq("is_banned", false)
    .eq("user_id", parsed.data)
    .maybeSingle();

  if (!prof || prof.profile_visibility !== "public") {
    return NextResponse.json(
      {
        public: false,
        equipped: DEFAULT_EQUIPPED_COSMETICS,
        roles: [],
        vipTier: null,
        featuredBadges: [],
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const visible = prof.show_statistics === true;
  const [state,{data:path}] = await Promise.all([loadUserCosmeticsState(parsed.data),
    visible ? (supabaseAdmin.rpc as any)("cultivation_progress",{uid:userId}) : {data:null}]);
  const {
    uniqueChapters,
    uniqueSeries,
    completedSeries,
    distinctActiveDays,
    distinctGenres,
    accountAgeDays,
    snapshotAt,
    dataAvailable,
  } = state.stats;
  const expOk = !prof.vip_expires_at || new Date(prof.vip_expires_at).getTime() > Date.now();

  return NextResponse.json(
    {
      public: true,
      path: path ? {season:path.season,admin:path.admin,tier:path.tier,level:path.level,qi:path.qi,seasonChapters:path.chapters,seasonDays:path.days}:null,
      equipped: {
        ...state.equipped,
        rankLabels: displayedLabels({...state.equipped,featuredBadgeIds:prof.show_achievements&&!state.equipped.hideOptionalBadges?state.equipped.featuredBadgeIds:[]}),
        featuredBadgeIds:
          prof.show_achievements !== true || state.equipped.hideOptionalBadges
            ? []
            : state.equipped.featuredBadgeIds,
      },
      roles: state.roles,
      vipTier: prof.is_vip && expOk ? normalizeVipTier(prof.vip_tier) : null,
      featuredBadges:
        prof.show_achievements !== true || state.equipped.hideOptionalBadges
          ? []
          : state.equipped.featuredBadgeIds,
      stats:
        prof.show_statistics !== true
          ? null
          : {
              uniqueChapters,
              uniqueSeries,
              completedSeries,
              distinctActiveDays,
              distinctGenres,
              accountAgeDays,
              snapshotAt,
              dataAvailable,
            },
      eligibleAwards:prof.show_achievements?state.stats.eligibleAwards:undefined,
      achievementScore:prof.show_achievements?state.stats.achievementScore:undefined,
      achievements:
        prof.show_achievements !== true
          ? []
          : [
              ...state.achievements
                .filter((a) => a.unlocked && !a.newlyUnlocked)
                .map((a) => ({
                  slug: a.definition.slug,
                  name: a.definition.name,
                  rarity: a.definition.rarity,
                  isLegacy: a.definition.isLegacy,
                  unlockedAt: a.unlockedAt,
                })),
              ...COSMETIC_CATALOG.flatMap((item) => {
                const slug = item.requiredAchievementSlug;
                if (!item.edition || item.slot !== "achievement_badge" || !slug) return [];
                const earned = state.quests[slug]?.earned;
                return earned
                  ? [
                      {
                        slug,
                        name: item.collection,
                        rarity: item.rarity,
                        isLegacy: false,
                        unlockedAt: earned,
                      },
                    ]
                  : [];
              }),
            ],
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
