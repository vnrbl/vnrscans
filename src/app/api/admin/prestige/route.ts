import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerUser } from "@/lib/cosmetics/server";
import { NO_STORE_HEADERS } from "@/lib/security";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
const db = supabaseAdmin as any;
const fail = (status: number) => new NextResponse(null, { status, headers: NO_STORE_HEADERS });
export async function GET(req: NextRequest) {
  if (!(await authenticateBearerUser(req))?.isAdmin) return fail(403);
  const results = await Promise.all([
    db.from("prestige_events").select("*"),
    db.from("prestige_products").select("*"),
    db.from("prestige_boards").select("*"),
    db.from("prestige_scores").select("board,user_id,place,score").lte("place", 3),
    db
      .from("achievements")
      .select(
        "slug,is_active,rule_version,eligibility_rules,reward_cosmetic_ids,user_achievements(count)",
      )
      .like("slug", "quest-%"),
    db
      .from("cosmetic_catalog")
      .select("id,is_active,metadata,asset_svg,rarity,vip_min_tier")
      .eq("version", 3),
    db
      .from("cosmetic_audit_log")
      .select("actor_id,created_at,action,metadata,reason")
      .like("action", "prestige.%")
      .order("created_at", { ascending: false })
      .limit(25),
    db.from("prestige_settlements").select("subscription,reversed").limit(100),
  ]);
  if (results.some((r) => r.error)) return fail(503);
  const [events, products, boards, top, quests, assets, log, receipts] = results.map((r) => r.data);
  return NextResponse.json(
    { events, products, boards, top, quests, assets, log, receipts },
    { headers: NO_STORE_HEADERS },
  );
}
const payload = z
  .object({
    op: z.enum(["event", "product", "edition", "review", "rules", "refresh", "reconcile"]),
    target: z.string().min(1).max(100),
    reason_text: z.string().trim().min(6).max(280),
    settings: z
      .object({
        enabled: z.boolean().optional(),
        kind: z.enum(["engagement", "contribution"]).optional(),
        starts: z.string().datetime().nullable().optional(),
        ends: z.string().datetime().nullable().optional(),
        price: z
          .string()
          .regex(/^price_[a-zA-Z0-9]+$/)
          .nullable()
          .optional(),
        rules: z
          .record(
            z.string(),
            z.union([z.number().int().positive().max(100000), z.enum(["sovereign", "winter"])]),
          )
          .optional(),
      })
      .strict(),
  })
  .strict();
export async function POST(req: NextRequest) {
  const user = await authenticateBearerUser(req);
  if (!user?.isAdmin) return fail(403);
  const parsed = payload.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400);
  const { error } = await db.rpc("prestige_manage", { actor: user.userId, ...parsed.data });
  return error ? fail(409) : NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
