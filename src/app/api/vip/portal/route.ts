import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/security";
import {
  getAuthenticatedUser,
  getSiteOrigin,
  getStripeGatewayConfig,
  getSupabaseAdmin,
  stripeRequest,
} from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401, headers: NO_STORE_HEADERS });
    }

    const cfg = getStripeGatewayConfig();
    if (!cfg.configured) {
      return NextResponse.json(
        { error: "Stripe payment gateway is not configured." },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const admin = getSupabaseAdmin();
    const { data: sub } = await admin
      .from("vip_subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", user.id)
      .not("stripe_customer_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const customerId = sub?.stripe_customer_id;
    if (!customerId) {
      return NextResponse.json(
        { error: "No active Stripe billing profile found for your account." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const origin = getSiteOrigin(req);
    const portal = await stripeRequest<{ url: string }>("/billing_portal/sessions", "POST", {
      customer: customerId,
      return_url: `${origin}/vip`,
    });

    return NextResponse.json({ url: portal.url }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[api/vip/portal] error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Failed to open billing portal." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
