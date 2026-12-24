import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerUser } from "@/lib/cosmetics/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createRateLimiter, NO_STORE_HEADERS } from "@/lib/security";
const limit = createRateLimiter({ windowMs: 60000, max: 35 });
const schema = z
  .object({
    chapter: z.string().uuid(),
    page_key: z.string().uuid().nullable(),
    step: z.enum(["open", "middle", "finish"]),
  })
  .strict();
export async function POST(req: NextRequest) {
  const user = await authenticateBearerUser(req);
  if (!user) return new NextResponse(null, { status: 401 });
  if (!limit.check(user.userId).allowed) return new NextResponse(null, { status: 429 });
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return new NextResponse(null, { status: 400 });
  const { data, error } = await (supabaseAdmin.rpc as any)("prestige_checkpoint", {
    ...body.data,
    uid: user.userId,
    joined_at: user.joinedAt,
    verified: user.verified,
  });
  const [state, ...earned] = String(error ? "unavailable" : data).split(":");
  return NextResponse.json(
    { state: state === "credited" ? "recorded" : state, qi: state === "credited" ? 50 : 0, earned },
    { status: error ? 503 : 200, headers: NO_STORE_HEADERS },
  );
}
