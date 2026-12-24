import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerUser } from "@/lib/cosmetics/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createRateLimiter, NO_STORE_HEADERS } from "@/lib/security";
const limiter = createRateLimiter({ windowMs: 60000, max: 40 });
const schema = z
  .object({ edition: z.string().regex(/^[a-z-]{1,60}$/), season: z.number().int().positive() })
  .strict();
async function respond(req: NextRequest) {
  const json = (body: unknown, status = 200) =>
    NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
  const user = await authenticateBearerUser(req);
  if (!user) return json({ error: "Sign in to see your progress." }, 401);
  if (!limiter.check(user.userId).allowed)
    return json({ error: "Wait a moment and try again." }, 429);
  const args: Record<string, string | number> = { uid: user.userId };
  if (req.method !== "GET") {
    if (!user.verified) return json({ error: "Confirm your email to claim a reward." }, 403);
    const input = schema.safeParse(await req.json().catch(() => null));
    if (!input.success) return json({ error: "Invalid reward." }, 400);
    if (req.method === "PUT") {
      const { data, error } = await (supabaseAdmin.rpc as any)("choose_inscription", {
        uid: user.userId,
        design: input.data.edition,
        earned_season: input.data.season,
      });
      if (error || !data) return json({ error: "Season not earned." }, error ? 503 : 403);
      return json({ ok: true });
    }
    args.claim_id = input.data.edition;
    args.expected_season = input.data.season;
  }
  const { data, error } = await (supabaseAdmin.rpc as any)("cultivation_progress", args);
  if (error) return json({ error: "Progress is unavailable. Please retry." }, 503);
  if (!data)
    return json({ error: "Reward unavailable. Check your current quests and season." }, 409);
  return json(data);
}
export { respond as GET, respond as POST, respond as PUT };
