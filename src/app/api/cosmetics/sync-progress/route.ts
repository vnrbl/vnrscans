import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS, createRateLimiter, getClientIp } from "@/lib/security";
import { authenticateBearerUser, loadUserCosmeticsState } from "@/lib/cosmetics/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const dynamic = "force-dynamic";

const syncLimiter = createRateLimiter({ windowMs: 60_000, max: 10 });

export async function POST(req: NextRequest) {
  const auth = await authenticateBearerUser(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const ip = getClientIp(req);
  const rl = syncLimiter.check(`cosmetics-sync:${auth.userId}:${ip}`);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many sync requests" }, { status: 429, headers: NO_STORE_HEADERS });
  }

  // Trigger atomic SQL recompute when the new migration is present
  try {
    await (supabaseAdmin.rpc as any)("recompute_user_progression_and_achievements", {
      _user_id: auth.userId,
    });
  } catch {
    // Graceful fallback before migration is applied
  }

  const state = await loadUserCosmeticsState(auth.userId);
  const newlyUnlocked = state.achievements.filter((a) => a.newlyUnlocked);

  // Idempotently persist newly earned cosmetic entitlements if migration active
  if (state.migrationActive && newlyUnlocked.length > 0) {
    const grantRows = newlyUnlocked.flatMap((ach) =>
      ach.definition.rewardCosmeticIds.map((cosmeticId) => ({
        user_id: auth.userId,
        cosmetic_id: cosmeticId,
        grant_source: "achievement",
        source_record_id: ach.definition.slug,
        status: "active",
      }))
    );
    if (grantRows.length > 0) {
      await (supabaseAdmin as any)
        .from("cosmetic_entitlements")
        .upsert(grantRows, { onConflict: "user_id,cosmetic_id" });
    }
  }

  return NextResponse.json(
    {
      ok: true,
      newlyUnlocked: newlyUnlocked.map((a) => ({
        slug: a.definition.slug,
        name: a.definition.name,
        rarity: a.definition.rarity,
      })),
      state,
    },
    { headers: NO_STORE_HEADERS }
  );
}
