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
      return NextResponse.json({ error: "Please sign in to subscribe." }, { status: 401 });
    }

    const body: any = await req.json().catch(() => ({}));
    const planId = String(body?.planId || "").trim();
    const billingCycle: "monthly" | "yearly" =
      body?.billingCycle === "yearly" ? "yearly" : "monthly";

    if (!planId) {
      return NextResponse.json({ error: "Missing planId." }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    const { data: plan, error: planErr } = await admin
      .from("vip_plans")
      .select("*")
      .eq("id", planId)
      .eq("is_active", true)
      .maybeSingle();

    if (planErr || !plan) {
      return NextResponse.json({ error: "VIP plan not found or inactive." }, { status: 404 });
    }

    const cfg = getStripeGatewayConfig();
    if (!cfg.configured) {
      const fallbackUrl =
        billingCycle === "yearly"
          ? plan.checkout_url_yearly || plan.checkout_url_monthly
          : plan.checkout_url_monthly || plan.checkout_url_yearly;
      if (fallbackUrl && String(fallbackUrl).startsWith("https://")) {
        return NextResponse.json({
          url: String(fallbackUrl),
          mode: "payment_link",
        });
      }
      return NextResponse.json(
        {
          error:
            "Stripe payment gateway is not configured yet. Add STRIPE_SECRET_KEY in Cloudflare Worker secrets to accept live payments.",
          code: "GATEWAY_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const origin = getSiteOrigin(req);
    const amountCents =
      billingCycle === "yearly"
        ? Number(plan.price_yearly_cents || 0)
        : Number(plan.price_monthly_cents || 0);
    const currency = String(plan.currency || "usd").toLowerCase();
    const interval = billingCycle === "yearly" ? "year" : "month";
    const configuredPriceId =
      billingCycle === "yearly"
        ? plan.stripe_price_id_yearly
        : plan.stripe_price_id_monthly;

    const params: Record<string, string | number | boolean | undefined | null> = {
      mode: "subscription",
      allow_promotion_codes: true,
      client_reference_id: user.id,
      customer_email: user.email || undefined,
      success_url: `${origin}/vip?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/vip?checkout=cancelled`,
      "line_items[0][quantity]": 1,
      "metadata[user_id]": user.id,
      "metadata[plan_id]": plan.id,
      "metadata[billing_cycle]": billingCycle,
      "subscription_data[metadata][user_id]": user.id,
      "subscription_data[metadata][plan_id]": plan.id,
      "subscription_data[metadata][billing_cycle]": billingCycle,
    };

    if (configuredPriceId && String(configuredPriceId).startsWith("price_")) {
      params["line_items[0][price]"] = String(configuredPriceId).trim();
    } else {
      if (amountCents < 50) {
        return NextResponse.json(
          { error: "Plan price must be at least $0.50 USD for Stripe Checkout." },
          { status: 400 }
        );
      }
      params["line_items[0][price_data][currency]"] = currency;
      params["line_items[0][price_data][unit_amount]"] = Math.round(amountCents);
      params["line_items[0][price_data][recurring][interval]"] = interval;
      params["line_items[0][price_data][product_data][name]"] = `${plan.name} (${
        billingCycle === "yearly" ? "Yearly" : "Monthly"
      })`;
      if (plan.tagline) {
        params["line_items[0][price_data][product_data][description]"] = String(plan.tagline).slice(
          0,
          200
        );
      }
    }

    const session = await stripeRequest<{ id: string; url: string }>(
      "/checkout/sessions",
      "POST",
      params
    );

    if (!session?.url) {
      throw new Error("Stripe did not return a checkout URL.");
    }

    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
      mode: cfg.mode,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to start Stripe checkout." },
      { status: 500 }
    );
  }
}
