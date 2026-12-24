import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateBearerUser } from "@/lib/cosmetics/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { NO_STORE_HEADERS, createRateLimiter } from "@/lib/security";
const limit = createRateLimiter({ windowMs: 60000, max: 12 });
export async function GET(req: NextRequest) {
  const auth = await authenticateBearerUser(req);
  const respond = (body: unknown, status: number) =>
    NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
  if (!auth?.isAdmin) return respond(null, auth ? 403 : 401);
  if (!limit.check(auth.userId).allowed) return respond(null, 429);
  const cursor = z.string().uuid().nullable().safeParse(req.nextUrl.searchParams.get("after"));
  if (!cursor.success) return respond(null, 400);
  const { data, error } = await (supabaseAdmin.rpc as any)("progression_review", {
    after_id: cursor.data,
  });
  return respond(data, error ? 503 : 200);
}
