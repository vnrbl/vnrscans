import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { NO_STORE_HEADERS } from "@/lib/security";
import { sandboxEnabled } from "@/lib/cosmetics/store";
export async function GET() {
  const db = supabaseAdmin as any;
  const [events, products, items, missions] = await Promise.all([
    db.from("prestige_events").select("id,enabled,starts,ends"),
    db.from("prestige_products").select("edition,cents,currency,enabled,test_price"),
    db.from("cosmetic_catalog").select("id,is_active").eq("rarity", "limited"),
    db.from("achievements").select("slug,is_active,eligibility_rules").eq("rarity", "limited"),
  ]);
  if (events.error || products.error || items.error || missions.error)
    return new NextResponse(null, { status: 503 });
  return NextResponse.json(
    {
      missions: missions.data,
      events: events.data,
      items: items.data,
      now: Date.now(),
      products: products.data.map(
        ({
          edition,
          cents,
          currency,
          enabled,
          test_price,
        }: {
          edition: string;
          cents: number;
          currency: string;
          enabled: boolean;
          test_price: string;
        }) => ({
          edition,
          cents,
          currency,
          available: Boolean(sandboxEnabled() && enabled && test_price),
        }),
      ),
    },
    { headers: NO_STORE_HEADERS },
  );
}
