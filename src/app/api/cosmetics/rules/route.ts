import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { currentSeason } from "@/lib/cosmetics/seasons";
import { NO_STORE_HEADERS } from "@/lib/security";
export async function GET() {
  const { data, error } = await (supabaseAdmin.rpc as any)("progression_rules", {
    num: currentSeason(),
  });
  return NextResponse.json(data, { status: error ? 503 : 200, headers: NO_STORE_HEADERS });
}
