import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/security";
import {
  PAYMENT_GATEWAY_CATALOG,
  type PaymentGatewayId,
} from "@/lib/payment-gateways";
import {
  createEsewaCheckout,
  createKhaltiCheckout,
  createLemonSqueezyCheckout,
  createNowpaymentsCheckout,
  createPaypalCheckout,
  createRazorpayCheckout,
  getAllGatewaysServerStatus,
  isValidGatewayId,
  loadLivePaymentConfig,
} from "@/lib/payment-server";
import {
  getAuthenticatedUser,
  getSiteOrigin,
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
    const requestedGateway = String(body?.gateway || "").trim().toLowerCase();

    if (!planId) {
      return NextResponse.json({ error: "Missing planId." }, { status: 400 });
    }

    const [paymentConfig, statuses] = await Promise.all([
      loadLivePaymentConfig(),
      Promise.resolve(getAllGatewaysServerStatus()),
    ]);

    const gateway: PaymentGatewayId =
      requestedGateway &&
      isValidGatewayId(requestedGateway) &&
      paymentConfig.enabledGateways.includes(requestedGateway)
        ? requestedGateway
        : paymentConfig.defaultGateway;

    const admin = getSupabaseAdmin();

    // Prevent purchasing a second VIP while Lifetime VIP is active
    const { data: activeSub } = await admin
      .from("vip_subscriptions")
      .select("id, billing_cycle, expires_at")
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle();

    if (activeSub && (activeSub.billing_cycle === "lifetime" || !activeSub.expires_at)) {
      return NextResponse.json(
        { error: "You already have an active Lifetime VIP membership." },
        { status: 409 }
      );
    }

    const { data: plan, error: planErr } = await admin
      .from("vip_plans")
      .select("*")
      .eq("id", planId)
      .eq("is_active", true)
      .maybeSingle();

    if (planErr || !plan) {
      return NextResponse.json({ error: "VIP plan not found or inactive." }, { status: 404 });
    }

    const gwStatus = statuses[gateway];
    if (!gwStatus?.configured) {
      const meta = PAYMENT_GATEWAY_CATALOG[gateway];
      const fallbackUrl =
        billingCycle === "yearly"
          ? plan.checkout_url_yearly || plan.checkout_url_monthly
          : plan.checkout_url_monthly || plan.checkout_url_yearly;
      if (gateway === "stripe" && fallbackUrl && String(fallbackUrl).startsWith("https://")) {
        return NextResponse.json({ url: String(fallbackUrl), gateway, mode: "payment_link" });
      }
      return NextResponse.json(
        {
          error: `${meta.name} is not configured yet. Add ${meta.requiredSecrets.join(", ")} in Cloudflare Worker secrets.`,
          code: "GATEWAY_NOT_CONFIGURED",
          gateway,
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

    if (gateway === "stripe") {
      const interval = billingCycle === "yearly" ? "year" : "month";
      const configuredPriceId =
        billingCycle === "yearly" ? plan.stripe_price_id_yearly : plan.stripe_price_id_monthly;

      const params: Record<string, string | number | boolean | undefined | null> = {
        mode: "subscription",
        allow_promotion_codes: true,
        client_reference_id: user.id,
        customer_email: user.email || undefined,
        success_url: `${origin}/vip?checkout=success&gateway=stripe&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/vip?checkout=cancelled&gateway=stripe`,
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
      if (!session?.url) throw new Error("Stripe did not return a checkout URL.");
      return NextResponse.json({ url: session.url, sessionId: session.id, gateway, mode: gwStatus.mode });
    }

    if (gateway === "paypal") {
      const res = await createPaypalCheckout({
        origin,
        userId: user.id,
        planId: plan.id,
        planName: plan.name,
        billingCycle,
        amountCents,
        currency,
      });
      return NextResponse.json({ ...res, gateway, mode: gwStatus.mode });
    }

    if (gateway === "lemonsqueezy") {
      const res = await createLemonSqueezyCheckout({
        origin,
        userId: user.id,
        userEmail: user.email,
        planId: plan.id,
        billingCycle,
        config: paymentConfig,
      });
      return NextResponse.json({ ...res, gateway, mode: gwStatus.mode });
    }

    if (gateway === "khalti") {
      const res = await createKhaltiCheckout({
        origin,
        userId: user.id,
        userEmail: user.email,
        planId: plan.id,
        planName: plan.name,
        billingCycle,
        amountCents,
        nprRate: paymentConfig.nprRate,
      });
      return NextResponse.json({ ...res, gateway, mode: gwStatus.mode });
    }

    if (gateway === "esewa") {
      const res = await createEsewaCheckout({
        origin,
        userId: user.id,
        planId: plan.id,
        billingCycle,
        amountCents,
        nprRate: paymentConfig.nprRate,
      });
      return NextResponse.json({ ...res, gateway, mode: gwStatus.mode });
    }

    if (gateway === "razorpay") {
      const res = await createRazorpayCheckout({
        origin,
        userId: user.id,
        userEmail: user.email,
        planId: plan.id,
        planName: plan.name,
        billingCycle,
        amountCents,
        inrRate: paymentConfig.inrRate,
      });
      return NextResponse.json({ ...res, gateway, mode: gwStatus.mode });
    }

    if (gateway === "nowpayments") {
      const res = await createNowpaymentsCheckout({
        origin,
        userId: user.id,
        planId: plan.id,
        planName: plan.name,
        billingCycle,
        amountCents,
      });
      return NextResponse.json({ ...res, gateway, mode: gwStatus.mode });
    }

    return NextResponse.json({ error: "Unsupported payment gateway." }, { status: 400, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[api/vip/checkout] error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Failed to start checkout." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
