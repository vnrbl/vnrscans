import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEFAULT_EQUIPPED_COSMETICS, normalizeVipTier } from "@/lib/cosmetics/catalog";
import { loadUserCosmeticsState } from "@/lib/cosmetics/server";

export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const { userId } = await context.params;
  const parsed = UuidSchema.safeParse(userId);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  const { data: prof } = await supabaseAdmin
    .from("profiles")
    .select("user_id, profile_visibility, show_achievements, show_statistics, is_vip, vip_tier, vip_expires_at")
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
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const state = await loadUserCosmeticsState(parsed.data);
  const expOk = !prof.vip_expires_at || new Date(prof.vip_expires_at).getTime() > Date.now();

  return NextResponse.json(
    {
      public: true,
      equipped: {...state.equipped,featuredBadgeIds:prof.show_achievements===false||state.equipped.hideOptionalBadges?[]:state.equipped.featuredBadgeIds},
      roles: state.roles,
      vipTier: prof.is_vip && expOk ? normalizeVipTier(prof.vip_tier) : null,
      featuredBadges:
        prof.show_achievements === false || state.equipped.hideOptionalBadges
          ? []
          : state.equipped.featuredBadgeIds,
      stats: prof.show_statistics === false ? null : state.stats,
      achievements:
        prof.show_achievements === false
          ? []
          : state.achievements
              .filter((a) => a.unlocked)
              .map((a) => ({
                slug: a.definition.slug,
                name: a.definition.name,
                rarity: a.definition.rarity,
                isLegacy: a.definition.isLegacy,
                unlockedAt: a.newlyUnlocked?null:a.unlockedAt,
              })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
