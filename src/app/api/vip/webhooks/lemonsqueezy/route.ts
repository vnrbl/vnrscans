import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/security";
import {
  activateVipFromGatewayOrder,
  hmacSha256Hex,
  timingSafeEqualStr,
} from "@/lib/payment-server";
import { getSupabaseAdmin } from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const secret = (process.env.LEMONSQUEEZY_WEBHOOK_SECRET || "").trim();
    if (!secret) {
      return NextResponse.json(
        { error: "LEMONSQUEEZY_WEBHOOK_SECRET is not configured." },
        { status: 503 }
      );
    }

    const rawBody = await req.text();
    const signature = (req.headers.get("x-signature") || "").trim();
    const expected = await hmacSha256Hex(rawBody, secret);
    if (!signature || !timingSafeEqualStr(signature, expected)) {
      return NextResponse.json({ error: "Invalid Lemon Squeezy signature." }, { status: 400 });
    }

    const payload: any = JSON.parse(rawBody);
    const eventName = String(payload?.meta?.event_name || "");
    const custom = payload?.meta?.custom_data || {};
    const userId = String(custom.user_id || "").trim();
    const planId = String(custom.plan_id || "supporter").trim();
    const billingCycle: "monthly" | "yearly" =
      custom.billing_cycle === "yearly" ? "yearly" : "monthly";
    const orderId = String(payload?.data?.id || "");
    const amountCents = Number(payload?.data?.attributes?.total || 0);

    if (
      userId &&
      orderId &&
      (eventName === "order_created" ||
        eventName === "subscription_created" ||
        eventName === "subscription_payment_success")
    ) {
      await activateVipFromGatewayOrder({
        userId,
        planId,
        billingCycle,
        provider: "lemonsqueezy",
        gatewayOrderId: orderId,
        amountCents,
        subscriptionId: eventName.startsWith("subscription") ? orderId : null,
      });
    } else if (
      userId &&
      (eventName === "subscription_cancelled" || eventName === "subscription_expired")
    ) {
      const admin = getSupabaseAdmin();
      await admin
        .from("vip_subscriptions")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .eq("payment_provider", "lemonsqueezy")
        .eq("payment_reference", orderId);

      const { data: others } = await admin
        .from("vip_subscriptions")
        .select("plan_id, expires_at")
        .eq("user_id", userId)
        .eq("status", "active")
        .limit(1);

      if (!others || others.length === 0) {
        await admin
          .from("profiles")
          .update({ is_vip: false, vip_tier: null, vip_expires_at: null })
          .eq("user_id", userId);
      }
    }

    return NextResponse.json({ received: true }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[api/vip/webhooks/lemonsqueezy] error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Lemon Squeezy webhook failed." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
