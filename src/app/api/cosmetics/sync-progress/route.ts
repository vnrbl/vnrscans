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
    return NextResponse.json(
      { error: "Too many sync requests" },
      { status: 429, headers: NO_STORE_HEADERS },
    );
  }

  const current = await loadUserCosmeticsState(auth.userId);
  if (!current.stats.dataAvailable)
    return NextResponse.json(
      { error: "Reading history unavailable." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  const newlyUnlocked = current.achievements.filter((a) => a.newlyUnlocked);
  const { error } = await (supabaseAdmin.rpc as any)("save_atelier_equipment", {
    _user_id: auth.userId,
    _equipment: null,
    _earned: newlyUnlocked.map((a) => a.definition.slug),
  });
  if (error)
    return NextResponse.json(
      { error: "Progress could not be recorded." },
      { status: 409, headers: NO_STORE_HEADERS },
    );
  const state = await loadUserCosmeticsState(auth.userId);
  return NextResponse.json(
    {
      ok: true,
      newlyUnlocked: [
        ...Object.entries(state.quests)
          .filter(([id, q]) => q.earned && !current.quests[id]?.earned)
          .map(([slug]) => ({ slug, name: slug })),
        ...newlyUnlocked.filter(a=>state.achievements.some(b=>b.definition.slug===a.definition.slug && b.unlocked && !b.newlyUnlocked)).map((a) => ({
          slug: a.definition.slug,
          name: a.definition.name,
          rarity: a.definition.rarity,
        })),
      ],
      state,
    },
    { headers: NO_STORE_HEADERS },
  );
}
