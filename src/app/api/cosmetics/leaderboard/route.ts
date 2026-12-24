import { currentSeason } from "@/lib/cosmetics/seasons";
import { NextRequest, NextResponse } from "next/server";
import { authenticateBearerUser } from "@/lib/cosmetics/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { NO_STORE_HEADERS, createRateLimiter, getClientIp } from "@/lib/security";
const limiter = createRateLimiter({ windowMs: 60000, max: 60 });
export async function GET(req: NextRequest) {
  if (!limiter.check(getClientIp(req)).allowed) return new NextResponse(null, { status: 429 });
  const params = req.nextUrl.searchParams,
    category = params.get("category") || "readers",
    page = Number(params.get("page") || 0);
  const season =
    params.get("season") === "all" ? 0 : Number(params.get("season") ?? currentSeason());
  if (
    !Number.isSafeInteger(season) ||
    season < 0 ||
    season > currentSeason() ||
    (season === 0 && params.get("season") !== "all") ||
    (season > 0 && ["popular", "supporter"].includes(category)) ||
    !Number.isSafeInteger(page) ||
    page < 0 ||
    page > 10000 ||
    !["readers", "achievements", "completionists", "popular", "supporter"].includes(category)
  )
    return new NextResponse(null, { status: 400 });
  const user = await authenticateBearerUser(req);
  const { data, error } = await (supabaseAdmin.rpc as any)(
    season ? "season_board" : "prestige_board",
    {
      ...(season ? { num: season } : {}),
      category,
      offset_rows: page * 25,
      viewer: user?.userId ?? null,
    },
  );
  return NextResponse.json(data, {
    status: error ? 503 : data ? 200 : 404,
    headers: NO_STORE_HEADERS,
  });
}
