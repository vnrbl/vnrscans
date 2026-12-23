import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/security";
import {
  activateVipFromStripeSession,
  getStripeGatewayConfig,
  stripeRequest,
  syncVipFromStripeSubscription,
  verifyStripeWebhookSignature,
} from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const cfg = getStripeGatewayConfig();
    if (!cfg.webhookConfigured) {
      return NextResponse.json(
        { error: "STRIPE_WEBHOOK_SECRET is not configured." },
        { status: 503 }
      );
    }

    const rawBody = await req.text();
    const sigHeader = req.headers.get("stripe-signature");
    const valid = await verifyStripeWebhookSignature(rawBody, sigHeader, cfg.webhookSecret);
    if (!valid) {
      return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
    }

    const event: any = JSON.parse(rawBody);
    const type = String(event?.type || "");
    const obj = event?.data?.object;

    if (type === "checkout.session.completed" && obj?.id) {
      let session = obj;
      if (cfg.configured && typeof obj.subscription === "string") {
        session = await stripeRequest(
          `/checkout/sessions/${encodeURIComponent(obj.id)}?expand[]=subscription`,
          "GET"
        );
      }
      await activateVipFromStripeSession(session);
    } else if (type === "invoice.paid" && obj?.subscription && cfg.configured) {
      const subId =
        typeof obj.subscription === "string" ? obj.subscription : obj.subscription?.id;
      if (subId) {
        const sub = await stripeRequest(`/subscriptions/${encodeURIComponent(subId)}`, "GET");
        await syncVipFromStripeSubscription(sub);
      }
    } else if (
      (type === "customer.subscription.updated" || type === "customer.subscription.deleted") &&
      obj?.id
    ) {
      await syncVipFromStripeSubscription(obj);
    }

    return NextResponse.json({ received: true }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[api/vip/webhook] error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Stripe webhook handler failed." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
