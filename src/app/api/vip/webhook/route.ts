import { supabaseAdmin } from "@/integrations/supabase/client.server";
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
        { status: 503 },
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

    const db = supabaseAdmin as any;
    const sandbox =
      process.env.PRESTIGE_SANDBOX === "1" &&
      cfg.secretKey.startsWith("sk_test_") &&
      event.livemode === false;
    if (
      sandbox &&
      ["charge.refunded", "charge.dispute.created"].includes(type) &&
      obj?.payment_intent
    ) {
      const result = await db.rpc("prestige_settle", {
        event_id: event.id,
        kind: "reversed",
        ref: obj.payment_intent,
        order_key: null,
        session_key: null,
        buyer: null,
        price_key: null,
        amount: null,
        unit: null,
        paid_at: null,
      });
      if (result.error) throw Error("Reversal not recorded");
    }
    if (
      ["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(type) &&
      obj?.id &&
      obj.mode === "subscription" &&
      ["paid", "no_payment_required"].includes(obj.payment_status)
    ) {
      let session = obj;
      if (cfg.configured && typeof obj.subscription === "string") {
        session = await stripeRequest(
          `/checkout/sessions/${encodeURIComponent(obj.id)}?expand[]=subscription`,
          "GET",
        );
      }
      await activateVipFromStripeSession(session);
    } else if (type === "invoice.paid" && obj?.subscription && cfg.configured) {
      const subId = typeof obj.subscription === "string" ? obj.subscription : obj.subscription?.id;
      if (subId) {
        const sub = await stripeRequest(`/subscriptions/${encodeURIComponent(subId)}`, "GET");
        await syncVipFromStripeSubscription(sub);
        if (sandbox && obj.id && obj.payment_intent) {
          const invoice = await stripeRequest(
            "/invoices/" + encodeURIComponent(obj.id) + "?expand[]=payment_intent.latest_charge",
          );
          const intent = invoice.payment_intent,
            charge = intent?.latest_charge;
          if (
            invoice.status === "paid" &&
            invoice.subscription === subId &&
            invoice.customer === sub.customer &&
            invoice.amount_paid > 0 &&
            intent?.status === "succeeded" &&
            intent.amount_received === invoice.amount_paid &&
            charge?.paid &&
            charge.captured &&
            !charge.amount_refunded &&
            !charge.disputed
          ) {
            const receipt = await db
              .from("vip_subscriptions")
              .select("id")
              .eq("stripe_subscription_id", subId)
              .eq("stripe_customer_id", sub.customer)
              .eq("status", "active")
              .single();
            if (!receipt.data) throw Error("Subscription pending");
            const saved = await db.rpc("prestige_receipt", {
              subscription_id: receipt.data.id,
              ref: intent.id,
              settled: new Date(charge.created * 1000).toISOString(),
            });
            if (saved.error) throw Error("Receipt not recorded");
          }
        }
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
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
