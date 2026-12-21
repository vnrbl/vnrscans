import { NextResponse } from "next/server";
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
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const cfg = getStripeGatewayConfig();
    if (!cfg.configured) {
      return NextResponse.json(
        { error: "Stripe payment gateway is not configured." },
        { status: 503 }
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
        { status: 404 }
      );
    }

    const origin = getSiteOrigin(req);
    const portal = await stripeRequest<{ url: string }>("/billing_portal/sessions", "POST", {
      customer: customerId,
      return_url: `${origin}/vip`,
    });

    return NextResponse.json({ url: portal.url });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to open billing portal." },
      { status: 500 }
    );
  }
}
