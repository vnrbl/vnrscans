import {
  getStripeGatewayConfig,
  stripeRequest,
  verifyStripeWebhookSignature,
} from "@/lib/stripe-server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export function sandboxEnabled() {
  const cfg = getStripeGatewayConfig();
  return (
    process.env.PRESTIGE_SANDBOX === "1" &&
    cfg.secretKey.startsWith("sk_test_") &&
    !!process.env.PRESTIGE_TEST_WEBHOOK_SECRET?.startsWith("whsec_") &&
    /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(process.env.NEXT_PUBLIC_SITE_URL || "")
  );
}
export async function checkout(uid: string, edition: string) {
  const db = supabaseAdmin as any;
  const { data: o, error } = await db.rpc("prestige_reserve", { uid, product: edition });
  if (error || !o?.id) return null;
  const origin = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    const session = await stripeRequest("/checkout/sessions", "POST", {
      mode: "payment",
      client_reference_id: uid,
      "metadata[prestige_order]": o.id,
      "line_items[0][price]": o.price,
      "line_items[0][quantity]": 1,
      "payment_method_types[0]": "card",
      success_url: origin + "/collections#" + edition,
      cancel_url: origin + "/collections#" + edition,
    });
    if (
      session.livemode !== false ||
      !session.id ||
      new URL(session.url).origin !== "https://checkout.stripe.com"
    )
      throw Error();
    const saved = await db
      .from("prestige_orders")
      .update({ session_id: session.id })
      .eq("id", o.id)
      .eq("status", "pending")
      .select("id")
      .single();
    if (saved.error) throw Error();
    return session.url as string;
  } catch {
    await db
      .from("prestige_orders")
      .update({ status: "failed" })
      .eq("id", o.id)
      .eq("status", "pending")
      .is("session_id", null);
    return null;
  }
}

export async function processStoreEvent(raw: string, sig: string | null) {
  if (
    !(await verifyStripeWebhookSignature(raw, sig, process.env.PRESTIGE_TEST_WEBHOOK_SECRET || ""))
  )
    return 400;
  const event = JSON.parse(raw),
    object = event.data?.object;
  if (event.livemode !== false || !event.id || !object?.id) return 400;
  const db = supabaseAdmin as any;
  const settle = async (kind: string, ref: string, details: Record<string, unknown> = {}) => {
    const r = await db.rpc("prestige_settle", {
      event_id: event.id,
      kind,
      ref,
      order_key: null,
      session_key: null,
      buyer: null,
      price_key: null,
      amount: null,
      unit: null,
      paid_at: null,
      ...details,
    });
    return r.error ? 503 : 200;
  };
  if (["charge.refunded", "charge.dispute.created"].includes(event.type)) {
    if (!object.payment_intent) return 400;
    return settle("reversed", object.payment_intent);
  }
  if (
    ![
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
      "checkout.session.async_payment_failed",
      "checkout.session.expired",
    ].includes(event.type) ||
    !object.metadata?.prestige_order
  )
    return 200;
  const session = await stripeRequest(
    "/checkout/sessions/" +
      encodeURIComponent(object.id) +
      "?expand[]=line_items&expand[]=payment_intent.latest_charge",
  );
  if (
    session.id !== object.id ||
    session.livemode !== false ||
    session.mode !== "payment" ||
    session.metadata?.prestige_order !== object.metadata.prestige_order
  )
    return 400;
  const order = {
    order_key: session.metadata.prestige_order,
    session_key: session.id,
    buyer: session.client_reference_id,
  };
  if (session.status === "expired") return settle("expired", session.id, order);
  const intent = session.payment_intent,
    charge = intent?.latest_charge;
  if (event.type === "checkout.session.async_payment_failed" && session.payment_status === "unpaid")
    return settle("failed", session.id, order);
  if (
    session.status !== "complete" ||
    session.payment_status !== "paid" ||
    intent?.status !== "succeeded" ||
    !charge?.paid ||
    !charge.captured
  )
    return 409;
  if (charge.amount_refunded || charge.disputed) return settle("reversed", intent.id);
  const lines = session.line_items;
  if (
    lines?.data?.length !== 1 ||
    lines.has_more ||
    lines.data[0].quantity !== 1 ||
    lines.data[0].price?.unit_amount !== 1000 ||
    lines.data[0].price?.currency !== "usd" ||
    intent.currency !== "usd" ||
    intent.amount_received !== 1000 ||
    charge.amount_captured !== 1000
  )
    return 400;
  return settle("paid", intent.id, {
    ...order,
    amount: session.amount_total,
    unit: session.currency,
    price_key: lines.data[0].price.id,
    paid_at: new Date(charge.created * 1000).toISOString(),
  });
}
