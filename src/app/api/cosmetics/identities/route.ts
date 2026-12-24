import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { NO_STORE_HEADERS } from "@/lib/security";
import {
  normalizeVipTier,
  displayedLabels,
  frameToCommentDecorationId,
  sanitizeEquippedForEligibility,
  type EquippedCosmeticsState,
} from "@/lib/cosmetics/catalog";
import { isPrestigeSchemaMissing } from "@/lib/cosmetics/server";

// Public compact identities. Restrict the projection before returning any data,
// even though the server can read private profiles.
export async function GET(req: NextRequest) {
  const parsed = z
    .array(z.string().uuid())
    .min(1)
    .max(32)
    .safeParse(req.nextUrl.searchParams.getAll("id"));
  if (!parsed.success) return NextResponse.json({}, { status: 400, headers: NO_STORE_HEADERS });
  const ids = parsed.data;
  const db = supabaseAdmin as any;
  const [profiles, equipment, grants, awards, catalog, adminRoles, access] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("user_id,show_statistics,show_achievements,is_vip,vip_tier,vip_expires_at,reader_settings")
      .eq("is_banned", false)
      .eq("profile_visibility", "public")
      .in("user_id", ids),
    db.from("user_equipped_cosmetics").select("*").in("user_id", ids),
    db
      .from("cosmetic_entitlements")
      .select("user_id,cosmetic_id,status,grant_source,expires_at")
      .in("user_id", ids),
    db
      .from("user_achievements")
      .select("user_id,achievement_type,achievements(slug)")
      .not("achievement_type", "like", "quest-%")
      .in("user_id", ids),
    db.from("cosmetic_catalog").select("id").eq("is_active", true),
    supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin").in("user_id", ids),
    db.rpc("prestige_access", { ids }),
  ]);
  if (
    [profiles, equipment, grants, awards, catalog, adminRoles].some((r) => r.error) ||
    (access.error && !isPrestigeSchemaMissing(access.error))
  )
    return NextResponse.json({}, { status: 503, headers: NO_STORE_HEADERS });
  const accessData: Record<string, { ids?: string[]; labels?: Record<string, string> }> =
    access.error ? {} : (access.data ?? {});
  const result: Record<string, EquippedCosmeticsState> = {};
  const active = new Set(catalog.data.map((r: { id: string }) => r.id));
  const adminIds = new Set((adminRoles.data ?? []).map((r: { user_id: string }) => r.user_id));
  for (const p of profiles.data ?? []) {
    const id = p.user_id;
    const row = equipment.data.find((r: { user_id: string }) => r.user_id === id);
    if (!row) continue;
    const unlockedAchievementSlugs = new Set<string>(),
      explicitEntitlementIds = new Set<string>(),
      revokedEntitlementIds = new Set<string>();
    for (const a of awards.data)
      if (a.user_id === id)
        unlockedAchievementSlugs.add(a.achievements?.slug || a.achievement_type);
    for (const e of grants.data) {
      if (e.user_id !== id) continue;
      if (e.status === "revoked") revokedEntitlementIds.add(e.cosmetic_id);
      if (
        e.status === "active" &&
        e.grant_source !== "vip" &&
        (!e.expires_at || Date.parse(e.expires_at) > Date.now())
      )
        explicitEntitlementIds.add(e.cosmetic_id);
    }
    const valid = (key: string) => (active.has(key) ? key : null);
    const validFrameId = valid(row.profile_frame_id);
    const rsEq = ((p as any).reader_settings?.equippedCosmetics ?? {}) as Record<string, any>;
    const rawCommentDeco =
      typeof rsEq.commentDecorationId === "string"
        ? rsEq.commentDecorationId
        : frameToCommentDecorationId(validFrameId);
    const { sanitized } = sanitizeEquippedForEligibility(
      {
        avatarDecorationId: valid(row.avatar_decoration_id),
        profileFrameId: validFrameId,
        commentDecorationId: rawCommentDeco,
        nameplateId: valid(row.nameplate_id),
        nameStyleId: valid(row.name_style_id),
        tagId: valid(row.tag_id),
        titleId: valid(row.title_id),
        profileEffectId: null,
        featuredBadgeIds:
          p.show_achievements !== true || row.hide_optional_badges
            ? []
            : row.featured_badge_ids.filter(
                (k: string) =>
                  active.has(k) || adminIds.has(id) || unlockedAchievementSlugs.has(k),
              ),
        hideOptionalBadges: false,
      },
      {
        unlockedAchievementSlugs,
        explicitEntitlementIds,
        revokedEntitlementIds,
        isAdmin: adminIds.has(id),
        prestigeIds: new Set<string>(accessData[id]?.ids ?? []),
        rankLabels: accessData[id]?.labels,
        activeVipTier:
          p.is_vip && (!p.vip_expires_at || Date.parse(p.vip_expires_at) > Date.now())
            ? normalizeVipTier(p.vip_tier)
            : null,
      },
    );
    result[id] = {...sanitized,rankLabels:displayedLabels(sanitized)};
  }
  return NextResponse.json(result, { headers: NO_STORE_HEADERS });
}
