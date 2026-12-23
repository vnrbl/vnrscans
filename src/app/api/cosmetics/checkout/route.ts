import { NextRequest, NextResponse } from "next/server";
import { authenticateBearerUser } from "@/lib/cosmetics/server";
import { checkout, sandboxEnabled } from "@/lib/cosmetics/store";
import { NO_STORE_HEADERS } from "@/lib/security";
import { z } from "zod";
export async function POST(req: NextRequest) {
  if (!sandboxEnabled()) return new NextResponse(null, { status: 404 });
  const user = await authenticateBearerUser(req);
  if (!user?.verified) return new NextResponse(null, { status: 403 });
  const body = z
    .object({ edition: z.enum(["emerald-dominion", "throne-of-doom"]) })
    .strict()
    .safeParse(await req.json().catch(() => null));
  if (!body.success) return new NextResponse(null, { status: 400 });
  const url = await checkout(user.userId, body.data.edition);
  return NextResponse.json({ url }, { status: url ? 200 : 409, headers: NO_STORE_HEADERS });
}
