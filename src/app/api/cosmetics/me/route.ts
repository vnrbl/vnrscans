import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/security";
import { authenticateBearerUser, loadUserCosmeticsState } from "@/lib/cosmetics/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await authenticateBearerUser(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  try {
    const state = await loadUserCosmeticsState(auth.userId);
    return NextResponse.json(state, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[/api/cosmetics/me]", err);
    return NextResponse.json(
      { error: "Inventory temporarily unavailable" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
