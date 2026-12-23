// Synthetic processor responses, real local PostgREST, signature checks and transactional RPCs.
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { supabaseAdmin } from "../src/integrations/supabase/client.server";
import { checkout, processStoreEvent, sandboxEnabled } from "../src/lib/cosmetics/store";

async function run() {
  const origin = "http://127.0.0.1:55431";
  assert.equal(process.env.SUPABASE_URL, origin);
  assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, origin);
  assert.equal(process.env.PRESTIGE_FIXTURE, "prestige24");
  const secret = "whsec_" + randomUUID(),
    id = "cs_test_" + randomUUID(),
    intent = "pi_" + randomUUID(),
    key = "price_fixture";
  Object.assign(process.env, {
    PRESTIGE_SANDBOX: "1",
    STRIPE_SECRET_KEY: "sk_test_fixture",
    PRESTIGE_TEST_WEBHOOK_SECRET: secret,
  });
  assert.ok(sandboxEnabled());
  const db = supabaseAdmin as any;
  const native = globalThis.fetch;
  let order: string | null = null;
  const account = await db
    .from("profiles")
    .select("user_id")
    .eq("username", "atelier-beta")
    .single();
  const uid = account.data.user_id;
  const event = await db.from("prestige_events").select("*").eq("id", "sovereign").single();
  const product = await db
    .from("prestige_products")
    .select("*")
    .eq("edition", "emerald-dominion")
    .single();
  assert.ok(!event.data.enabled && !product.data.enabled);
  let cents = 1;
  globalThis.fetch = async (url, opts) => {
    const endpoint = new URL(url instanceof Request ? url.url : String(url));
    if (endpoint.origin === origin) return native(url, opts);
    assert.equal(endpoint.origin, "https://api.stripe.com");
    if (opts?.method === "POST") {
      const params = new URLSearchParams(String(opts.body));
      assert.equal(params.get("line_items[0][price]"), key);
      assert.equal(params.get("client_reference_id"), uid);
      order = params.get("metadata[prestige_order]");
      return Response.json({ id, livemode: false, url: "https://checkout.stripe.com/fixture" });
    }
    return Response.json({
      id,
      livemode: false,
      mode: "payment",
      status: "complete",
      payment_status: "paid",
      client_reference_id: uid,
      metadata: { prestige_order: order },
      currency: "usd",
      amount_total: cents,
      payment_intent: {
        id: intent,
        currency: "usd",
        amount_received: cents,
        status: "succeeded",
        latest_charge: {
          paid: true,
          captured: true,
          amount_captured: cents,
          created: Math.floor(Date.now() / 1000),
        },
      },
      line_items: {
        data: [{ quantity: 1, price: { id: key, unit_amount: 1000, currency: "usd" } }],
      },
    });
  };
  const send = async (type: string, eventId: string) => {
    const raw = JSON.stringify({
      id: eventId,
      livemode: false,
      type,
      data: { object: { id, payment_intent: intent, metadata: { prestige_order: order } } },
    });
    const t = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", secret)
      .update(t + "." + raw)
      .digest("hex");
    return processStoreEvent(raw, "t=" + t + ",v1=" + signature);
  };
  const count = async () => {
    const result = await db
      .from("cosmetic_entitlements")
      .select("cosmetic_id")
      .eq("source_record_id", order)
      .eq("status", "active");
    return result.data.length;
  };
  try {
    await db
      .from("prestige_events")
      .update({
        starts: new Date(Date.now() - 60000).toISOString(),
        ends: new Date(Date.now() + 60000).toISOString(),
        enabled: true,
      })
      .eq("id", "sovereign");
    await db
      .from("prestige_products")
      .update({ test_price: key, enabled: true })
      .eq("edition", "emerald-dominion");
    assert.equal(await checkout(uid, "emerald-dominion"), "https://checkout.stripe.com/fixture");
    assert.equal(await count(), 0);
    assert.equal(await processStoreEvent("{}", "invalid"), 400);
    assert.equal(await send("checkout.session.completed", id), 400);
    assert.equal(await count(), 0);
    cents = 1000;
    assert.equal(await send("checkout.session.completed", id), 200);
    assert.equal(await send("checkout.session.completed", id), 200);
    assert.equal(await count(), 8);
    assert.equal(await send("charge.refunded", "refund" + id), 200);
    assert.equal(await send("checkout.session.completed", "late" + id), 200);
    assert.equal(await count(), 0);
    console.log("PASS local checkout, signature, amount, duplicate, refund, delayed success");
  } finally {
    globalThis.fetch = native;
    await db.from("prestige_products").update(product.data).eq("edition", "emerald-dominion");
    await db.from("prestige_events").update(event.data).eq("id", "sovereign");
  }
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
