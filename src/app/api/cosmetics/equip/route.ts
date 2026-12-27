import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { NO_STORE_HEADERS, readBoundedJson } from "@/lib/security";
import { authenticateBearerUser, saveEquippedCosmetics } from "@/lib/cosmetics/server";

export const dynamic = "force-dynamic";

const EquipSchema = z.object({
  avatarDecorationId: z.string().max(80).nullable().optional(),
  profileFrameId: z.string().max(80).nullable().optional(),
  commentDecorationId: z.string().max(80).nullable().optional(),
  nameplateId: z.string().max(80).nullable().optional(),
  nameStyleId: z.string().max(80).nullable().optional(),
  tagId: z.string().max(80).nullable().optional(),
  titleId: z.string().max(80).nullable().optional(),
  profileEffectId: z.string().max(80).nullable().optional(),
  featuredBadgeIds: z.array(z.string().max(80)).max(6).optional(),
  hideOptionalBadges: z.boolean().optional(),
});

export async function PUT(req: NextRequest) {
  const auth = await authenticateBearerUser(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const bodyRes = await readBoundedJson(req, 16 * 1024);
  if (!bodyRes.ok) {
    return NextResponse.json(
      { error: bodyRes.error },
      { status: bodyRes.status, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = EquipSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid equip payload", details: parsed.error.flatten() },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const result = await saveEquippedCosmetics(auth.userId, {
    avatarDecorationId: parsed.data.avatarDecorationId ?? "deco-none",
    profileFrameId: parsed.data.profileFrameId ?? "frame-none",
    commentDecorationId: parsed.data.commentDecorationId ?? "comment-none",
    nameplateId: parsed.data.nameplateId ?? "nameplate-none",
    nameStyleId: parsed.data.nameStyleId ?? "namestyle-default",
    tagId: parsed.data.tagId ?? null,
    titleId: parsed.data.titleId ?? null,
    profileEffectId: parsed.data.profileEffectId ?? "effect-none",
    featuredBadgeIds: parsed.data.featuredBadgeIds ?? [],
    hideOptionalBadges: Boolean(parsed.data.hideOptionalBadges),
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ ok: true, equipped: result.equipped }, { headers: NO_STORE_HEADERS });
}
