import {
  ALL_PAYMENT_GATEWAY_IDS,
  DEFAULT_PAYMENT_CONFIG,
  normalizePaymentConfig,
  type GatewayRuntimeStatus,
  type PaymentConfig,
  type PaymentGatewayId,
} from "@/lib/payment-gateways";
import { getStripeGatewayConfig, getSupabaseAdmin } from "@/lib/stripe-server";
import { timingSafeEqualStr } from "@/lib/security";

export { timingSafeEqualStr };

export function getAllGatewaysServerStatus(): Record<PaymentGatewayId, GatewayRuntimeStatus> {
  const stripe = getStripeGatewayConfig();

  const paypalId = (process.env.PAYPAL_CLIENT_ID || "").trim();
  const paypalSecret = (process.env.PAYPAL_CLIENT_SECRET || "").trim();
  const paypalMode = (process.env.PAYPAL_MODE || "live").trim().toLowerCase();

  const lemonKey = (process.env.LEMONSQUEEZY_API_KEY || "").trim();
  const lemonStore = (process.env.LEMONSQUEEZY_STORE_ID || "").trim();
  const lemonWebhook = (process.env.LEMONSQUEEZY_WEBHOOK_SECRET || "").trim();

  const khaltiKey = (process.env.KHALTI_SECRET_KEY || "").trim();
  const khaltiMode = (process.env.KHALTI_MODE || "live").trim().toLowerCase();

  const esewaCode = (process.env.ESEWA_PRODUCT_CODE || "").trim();
  const esewaSecret = (process.env.ESEWA_SECRET_KEY || "").trim();
  const esewaMode = (process.env.ESEWA_MODE || "live").trim().toLowerCase();

  const rzpId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const rzpSecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();

  const npKey = (process.env.NOWPAYMENTS_API_KEY || "").trim();

  return {
    stripe: {
      configured: stripe.configured,
      webhookConfigured: stripe.webhookConfigured,
      mode: stripe.mode,
    },
    paypal: {
      configured: Boolean(paypalId && paypalSecret),
      webhookConfigured: true,
      mode: paypalId && paypalSecret ? (paypalMode === "sandbox" ? "test" : "live") : "unconfigured",
    },
    lemonsqueezy: {
      configured: Boolean(lemonKey && lemonStore),
      webhookConfigured: Boolean(lemonWebhook),
      mode: lemonKey && lemonStore ? "live" : "unconfigured",
    },
    khalti: {
      configured: Boolean(khaltiKey),
      webhookConfigured: true,
      mode: khaltiKey ? (khaltiMode === "sandbox" ? "test" : "live") : "unconfigured",
    },
    esewa: {
      configured: Boolean(esewaCode && esewaSecret),
      webhookConfigured: true,
      mode: esewaCode && esewaSecret ? (esewaMode === "sandbox" ? "test" : "live") : "unconfigured",
    },
    razorpay: {
      configured: Boolean(rzpId && rzpSecret),
      webhookConfigured: true,
      mode:
        rzpId && rzpSecret
          ? rzpId.startsWith("rzp_live_")
            ? "live"
            : "test"
          : "unconfigured",
    },
    nowpayments: {
      configured: Boolean(npKey),
      webhookConfigured: true,
      mode: npKey ? "live" : "unconfigured",
    },
  };
}

export async function loadLivePaymentConfig(): Promise<PaymentConfig> {
  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("site_settings")
      .select("payment_config")
      .eq("id", "global")
      .maybeSingle();
    if (error || !data?.payment_config) return DEFAULT_PAYMENT_CONFIG;
    return normalizePaymentConfig(data.payment_config);
  } catch {
    return DEFAULT_PAYMENT_CONFIG;
  }
}

async function getPlanExpectedAmountCents(
  planId: string,
  billingCycle: "monthly" | "yearly"
): Promise<number | null> {
  const admin = getSupabaseAdmin();
  const { data: plan, error } = await admin
    .from("vip_plans")
    .select("price_monthly_cents, price_yearly_cents, is_active")
    .eq("id", planId)
    .maybeSingle();
  if (error || !plan) return null;
  const cents =
    billingCycle === "yearly"
      ? Number(plan.price_yearly_cents || 0)
      : Number(plan.price_monthly_cents || 0);
  return Number.isFinite(cents) && cents >= 0 ? cents : null;
}

async function getCheckoutSigningSecret(fallbackSecret?: string): Promise<string> {
  const secret = (
    fallbackSecret ||
    process.env.VIP_ORDER_SIGNING_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  if (!secret) {
    throw new Error("Order signing secret is not configured.");
  }
  return secret;
}

export async function signCheckoutState(payload: string, secret: string): Promise<string> {
  const hex = await hmacSha256Hex(payload, secret);
  return hex.slice(0, 24);
}

export async function verifyCheckoutState(
  payload: string,
  sig: string,
  secret: string
): Promise<boolean> {
  if (!payload || !sig || !secret) return false;
  const expected = await signCheckoutState(payload, secret);
  return timingSafeEqualStr(sig.toLowerCase(), expected.toLowerCase());
}

export async function isAdminUser(userId: string): Promise<boolean> {
  try {
    const admin = getSupabaseAdmin();
    const { data } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}

function computeExpiryIso(cycle: "monthly" | "yearly" | "lifetime"): string | null {
  if (cycle === "lifetime") return null;
  const d = new Date();
  if (cycle === "yearly") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString();
}

export async function activateVipFromGatewayOrder(params: {
  userId: string;
  planId: string;
  billingCycle: "monthly" | "yearly" | "lifetime";
  provider: PaymentGatewayId;
  gatewayOrderId: string;
  amountCents: number;
  customerId?: string | null;
  subscriptionId?: string | null;
}): Promise<{ expiresAt: string | null }> {
  const admin = getSupabaseAdmin();

  const { data: rpcData, error: rpcErr } = await admin.rpc("upsert_paid_vip_subscription", {
    _user_id: params.userId,
    _plan_id: params.planId,
    _billing_cycle: params.billingCycle,
    _provider: params.provider,
    _payment_reference: params.subscriptionId || params.gatewayOrderId,
    _amount_cents: Math.max(0, Math.round(params.amountCents)),
    _stripe_session_id: null,
    _stripe_customer_id: params.customerId ?? null,
    _stripe_subscription_id: params.subscriptionId ?? null,
    _gateway_order_id: `${params.provider}:${params.gatewayOrderId}`,
  });
  if (rpcErr) throw rpcErr;

  return {
    expiresAt: (rpcData as any)?.expires_at ?? computeExpiryIso(params.billingCycle),
  };
}

function bytesToBase64(bytes: ArrayBuffer): string {
  const arr = new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < arr.length; i++) binary += String.fromCharCode(arr[i]);
  return btoa(binary);
}

export async function hmacSha256Base64(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return bytesToBase64(sig);
}

export async function hmacSha256Hex(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// timingSafeEqualStr re-exported at top of module

/* ---------------- PayPal ---------------- */

function getPaypalBase() {
  return (process.env.PAYPAL_MODE || "live").trim().toLowerCase() === "sandbox"
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com";
}

export async function getPaypalAccessToken(): Promise<string> {
  const clientId = (process.env.PAYPAL_CLIENT_ID || "").trim();
  const secret = (process.env.PAYPAL_CLIENT_SECRET || "").trim();
  if (!clientId || !secret) throw new Error("PayPal credentials are not configured.");
  const res = await fetch(`${getPaypalBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${secret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(15_000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.error_description || "Failed to authenticate with PayPal.");
  }
  return String(data.access_token);
}

export async function createPaypalCheckout(opts: {
  origin: string;
  userId: string;
  planId: string;
  planName: string;
  billingCycle: "monthly" | "yearly";
  amountCents: number;
  currency: string;
}) {
  const token = await getPaypalAccessToken();
  const value = (opts.amountCents / 100).toFixed(2);
  const customId = `${opts.userId}|${opts.planId}|${opts.billingCycle}|${opts.amountCents}`;

  const res = await fetch(`${getPaypalBase()}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          description: `${opts.planName} (${opts.billingCycle})`,
          custom_id: customId,
          amount: {
            currency_code: opts.currency.toUpperCase() || "USD",
            value,
          },
        },
      ],
      application_context: {
        brand_name: "MommyScans",
        user_action: "PAY_NOW",
        return_url: `${opts.origin}/vip?checkout=success&gateway=paypal`,
        cancel_url: `${opts.origin}/vip?checkout=cancelled&gateway=paypal`,
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data: any = await res.json().catch(() => ({}));
  const approveLink = Array.isArray(data?.links)
    ? data.links.find((l: any) => l.rel === "approve")?.href
    : null;
  if (!res.ok || !approveLink) {
    throw new Error(data?.message || "PayPal did not return an approval URL.");
  }
  return { url: String(approveLink), orderId: String(data.id) };
}

export async function verifyPaypalOrder(orderId: string, expectedUserId: string) {
  const token = await getPaypalAccessToken();
  const res = await fetch(`${getPaypalBase()}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(15_000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || "Could not capture PayPal order.");
  }
  const status = String(data?.status || "").toUpperCase();
  if (status !== "COMPLETED") return { active: false, status };

  const unit = data?.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];
  const custom = String(capture?.custom_id || unit?.custom_id || "").split("|");
  const [ownerId = "", planId = "", cycleRaw = "monthly"] = custom;
  if (!ownerId || ownerId !== expectedUserId) {
    throw new Error("PayPal order does not belong to your account.");
  }
  if (!planId) {
    throw new Error("PayPal order missing plan identifier.");
  }
  const billingCycle = cycleRaw === "yearly" ? "yearly" : "monthly";
  const expectedCents = await getPlanExpectedAmountCents(planId, billingCycle);
  if (expectedCents === null) {
    throw new Error("Referenced VIP plan not found.");
  }
  const paidCents = Math.round(Number(capture?.amount?.value ?? unit?.amount?.value ?? 0) * 100);
  if (expectedCents > 0 && paidCents < Math.floor(expectedCents * 0.95)) {
    throw new Error("PayPal captured amount does not match plan price.");
  }

  const resAct = await activateVipFromGatewayOrder({
    userId: expectedUserId,
    planId,
    billingCycle,
    provider: "paypal",
    gatewayOrderId: orderId,
    amountCents: paidCents,
  });
  return { active: true, planId, billingCycle, expiresAt: resAct.expiresAt };
}

/* ---------------- Lemon Squeezy ---------------- */

export async function createLemonSqueezyCheckout(opts: {
  origin: string;
  userId: string;
  userEmail?: string | null;
  planId: string;
  billingCycle: "monthly" | "yearly";
  config: PaymentConfig;
}) {
  const apiKey = (process.env.LEMONSQUEEZY_API_KEY || "").trim();
  const storeId = (process.env.LEMONSQUEEZY_STORE_ID || "").trim();
  if (!apiKey || !storeId) throw new Error("Lemon Squeezy credentials are not configured.");

  const variantId =
    opts.billingCycle === "yearly"
      ? opts.config.lemonVariantYearly[opts.planId]
      : opts.config.lemonVariantMonthly[opts.planId];
  if (!variantId) {
    throw new Error(
      `Set a Lemon Squeezy ${opts.billingCycle} Variant ID for "${opts.planId}" in /admin/vip.`
    );
  }

  const res = await fetch("https://api.lemonsqueezy.com/v1/checkouts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
    },
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          product_options: {
            redirect_url: `${opts.origin}/vip?checkout=success&gateway=lemonsqueezy`,
          },
          checkout_data: {
            email: opts.userEmail || undefined,
            custom: {
              user_id: opts.userId,
              plan_id: opts.planId,
              billing_cycle: opts.billingCycle,
            },
          },
        },
        relationships: {
          store: { data: { type: "stores", id: storeId } },
          variant: { data: { type: "variants", id: variantId } },
        },
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data: any = await res.json().catch(() => ({}));
  const url = data?.data?.attributes?.url;
  if (!res.ok || !url) {
    throw new Error(data?.errors?.[0]?.detail || "Failed to create Lemon Squeezy checkout.");
  }
  return { url: String(url) };
}

/* ---------------- Khalti (Nepal) ---------------- */

function getKhaltiBase() {
  return (process.env.KHALTI_MODE || "live").trim().toLowerCase() === "sandbox"
    ? "https://a.khalti.com/api/v2"
    : "https://khalti.com/api/v2";
}

export async function createKhaltiCheckout(opts: {
  origin: string;
  userId: string;
  userEmail?: string | null;
  planId: string;
  planName: string;
  billingCycle: "monthly" | "yearly";
  amountCents: number;
  nprRate: number;
}) {
  const secretKey = (process.env.KHALTI_SECRET_KEY || "").trim();
  if (!secretKey) throw new Error("KHALTI_SECRET_KEY is not configured.");

  const amountPaisa = Math.max(1000, Math.round((opts.amountCents / 100) * opts.nprRate * 100));
  const unsignedOrderId = `vip_${opts.userId}_${opts.planId}_${opts.billingCycle}_${Date.now()}`;
  const signingSecret = await getCheckoutSigningSecret(secretKey);
  const sig = await signCheckoutState(unsignedOrderId, signingSecret);
  const purchaseOrderId = `${unsignedOrderId}_${sig}`;

  const res = await fetch(`${getKhaltiBase()}/epayment/initiate/`, {
    method: "POST",
    headers: {
      Authorization: `Key ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      return_url: `${opts.origin}/vip?checkout=success&gateway=khalti`,
      website_url: opts.origin,
      amount: amountPaisa,
      purchase_order_id: purchaseOrderId,
      purchase_order_name: `${opts.planName} (${opts.billingCycle})`,
      customer_info: opts.userEmail ? { email: opts.userEmail } : undefined,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.payment_url) {
    throw new Error(data?.detail || "Failed to initiate Khalti payment.");
  }
  return { url: String(data.payment_url), pidx: String(data.pidx) };
}

export async function verifyKhaltiPayment(
  pidx: string,
  purchaseOrderId: string | null,
  expectedUserId: string
) {
  const secretKey = (process.env.KHALTI_SECRET_KEY || "").trim();
  if (!secretKey) throw new Error("KHALTI_SECRET_KEY is not configured.");

  if (!purchaseOrderId) {
    throw new Error("Missing Khalti purchase order identifier.");
  }

  const orderMatch = String(purchaseOrderId).match(
    /^(vip_([0-9a-f-]{36})_([a-z0-9-]+)_(monthly|yearly)_(\d+))_([0-9a-f]{24})$/i
  );
  if (!orderMatch) {
    throw new Error("Invalid Khalti purchase order format.");
  }
  const [, unsignedOrderId, ownerId, planId, cycleRaw, , sig] = orderMatch;
  const signingSecret = await getCheckoutSigningSecret(secretKey);
  const sigValid = await verifyCheckoutState(unsignedOrderId, sig, signingSecret);
  if (!sigValid) {
    throw new Error("Invalid Khalti purchase order signature.");
  }
  if (!ownerId || ownerId !== expectedUserId) {
    throw new Error("Khalti payment does not belong to your account.");
  }

  const billingCycle: "monthly" | "yearly" = cycleRaw === "yearly" ? "yearly" : "monthly";
  const [expectedCents, liveCfg] = await Promise.all([
    getPlanExpectedAmountCents(planId, billingCycle),
    loadLivePaymentConfig(),
  ]);
  if (expectedCents === null) {
    throw new Error("Referenced VIP plan not found.");
  }

  const res = await fetch(`${getKhaltiBase()}/epayment/lookup/`, {
    method: "POST",
    headers: {
      Authorization: `Key ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ pidx }),
    signal: AbortSignal.timeout(15_000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || "Khalti lookup failed.");
  if (String(data?.status || "") !== "Completed") {
    return { active: false, status: data?.status };
  }

  const nprRate = Number(liveCfg.nprRate || 135);
  const expectedMinPaisa = Math.max(
    1000,
    Math.floor((expectedCents / 100) * nprRate * 100 * 0.95)
  );
  const amountPaisa = Number(data?.total_amount || 0);
  if (expectedCents > 0 && amountPaisa < expectedMinPaisa) {
    throw new Error("Khalti paid amount does not match plan price.");
  }

  const resAct = await activateVipFromGatewayOrder({
    userId: expectedUserId,
    planId,
    billingCycle,
    provider: "khalti",
    gatewayOrderId: pidx,
    amountCents: Math.round(amountPaisa / nprRate),
  });
  return { active: true, planId, billingCycle, expiresAt: resAct.expiresAt };
}

/* ---------------- eSewa ePay v2 (Nepal) ---------------- */

function getEsewaFormUrl() {
  return (process.env.ESEWA_MODE || "live").trim().toLowerCase() === "sandbox"
    ? "https://rc-epay.esewa.com.np/api/epay/main/v2/form"
    : "https://epay.esewa.com.np/api/epay/main/v2/form";
}

export async function createEsewaCheckout(opts: {
  origin: string;
  userId: string;
  planId: string;
  billingCycle: "monthly" | "yearly";
  amountCents: number;
  nprRate: number;
}) {
  const productCode = (process.env.ESEWA_PRODUCT_CODE || "").trim();
  const secretKey = (process.env.ESEWA_SECRET_KEY || "").trim();
  if (!productCode || !secretKey) {
    throw new Error("ESEWA_PRODUCT_CODE / ESEWA_SECRET_KEY are not configured.");
  }

  const totalNpr = Math.max(10, Math.round((opts.amountCents / 100) * opts.nprRate));
  const transactionUuid = `vip-${opts.userId}-${opts.planId}-${opts.billingCycle}-${Date.now()}`;
  const message = `total_amount=${totalNpr},transaction_uuid=${transactionUuid},product_code=${productCode}`;
  const signature = await hmacSha256Base64(message, secretKey);

  return {
    formAction: getEsewaFormUrl(),
    formFields: {
      amount: String(totalNpr),
      tax_amount: "0",
      total_amount: String(totalNpr),
      transaction_uuid: transactionUuid,
      product_code: productCode,
      product_service_charge: "0",
      product_delivery_charge: "0",
      success_url: `${opts.origin}/vip?checkout=success&gateway=esewa`,
      failure_url: `${opts.origin}/vip?checkout=cancelled&gateway=esewa`,
      signed_field_names: "total_amount,transaction_uuid,product_code",
      signature,
    },
  };
}

export async function verifyEsewaResponse(dataB64: string, expectedUserId: string) {
  const productCode = (process.env.ESEWA_PRODUCT_CODE || "").trim();
  const secretKey = (process.env.ESEWA_SECRET_KEY || "").trim();
  if (!productCode || !secretKey) {
    throw new Error("ESEWA_PRODUCT_CODE / ESEWA_SECRET_KEY are not configured.");
  }

  let decoded: Record<string, unknown>;
  try {
    decoded = JSON.parse(atob(dataB64)) as Record<string, unknown>;
  } catch {
    throw new Error("Malformed eSewa verification payload.");
  }
  if (String(decoded?.status || "").toUpperCase() !== "COMPLETE") {
    return { active: false, status: decoded?.status };
  }

  const fields = String(decoded?.signed_field_names || "")
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean);
  const requiredFields = [
    "transaction_code",
    "status",
    "total_amount",
    "transaction_uuid",
    "product_code",
  ];
  for (const requiredField of requiredFields) {
    if (!fields.includes(requiredField)) {
      throw new Error(`eSewa signed_field_names missing required field: ${requiredField}`);
    }
  }

  const message = fields.map((f) => `${f}=${decoded[f]}`).join(",");
  const expectedSig = await hmacSha256Base64(message, secretKey);
  if (!timingSafeEqualStr(String(decoded?.signature || ""), expectedSig)) {
    throw new Error("Invalid eSewa signature.");
  }

  if (String(decoded?.product_code || "") !== productCode) {
    throw new Error("eSewa product code mismatch.");
  }

  const txUuid = String(decoded?.transaction_uuid || "");
  // vip-<uuid (5 segments)>-<planId>-<cycle>-<ts>
  const match = txUuid.match(/^vip-([0-9a-f-]{36})-([a-z0-9_-]+)-(monthly|yearly)-(\d+)$/i);
  if (!match) {
    throw new Error("Invalid eSewa transaction identifier.");
  }
  const [, ownerId, planId, cycleRaw] = match;
  if (!ownerId || ownerId !== expectedUserId) {
    throw new Error("eSewa transaction does not belong to your account.");
  }
  const billingCycle: "monthly" | "yearly" = cycleRaw === "yearly" ? "yearly" : "monthly";

  const [expectedCents, liveCfg] = await Promise.all([
    getPlanExpectedAmountCents(planId, billingCycle),
    loadLivePaymentConfig(),
  ]);
  if (expectedCents === null) {
    throw new Error("Referenced VIP plan not found.");
  }

  const nprRate = Number(liveCfg.nprRate || 135);
  const expectedMinNpr = Math.max(10, Math.floor((expectedCents / 100) * nprRate * 0.95));
  const totalNpr = Number(String(decoded?.total_amount || "0").replace(/,/g, ""));
  if (expectedCents > 0 && (!Number.isFinite(totalNpr) || totalNpr < expectedMinNpr)) {
    throw new Error("eSewa paid amount does not match plan price.");
  }

  const resAct = await activateVipFromGatewayOrder({
    userId: expectedUserId,
    planId,
    billingCycle,
    provider: "esewa",
    gatewayOrderId: String(decoded?.transaction_code || txUuid),
    amountCents: Math.round((totalNpr / nprRate) * 100),
  });
  return { active: true, planId, billingCycle, expiresAt: resAct.expiresAt };
}

/* ---------------- Razorpay (India) ---------------- */

export async function createRazorpayCheckout(opts: {
  origin: string;
  userId: string;
  userEmail?: string | null;
  planId: string;
  planName: string;
  billingCycle: "monthly" | "yearly";
  amountCents: number;
  inrRate: number;
}) {
  const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keyId || !keySecret) throw new Error("Razorpay credentials are not configured.");

  const amountPaise = Math.max(100, Math.round((opts.amountCents / 100) * opts.inrRate * 100));
  const res = await fetch("https://api.razorpay.com/v1/payment_links", {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      description: `${opts.planName} (${opts.billingCycle})`,
      customer: opts.userEmail ? { email: opts.userEmail } : undefined,
      notes: {
        user_id: opts.userId,
        plan_id: opts.planId,
        billing_cycle: opts.billingCycle,
        usd_cents: String(opts.amountCents),
      },
      callback_url: `${opts.origin}/vip?checkout=success&gateway=razorpay`,
      callback_method: "get",
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.short_url) {
    throw new Error(data?.error?.description || "Failed to create Razorpay payment link.");
  }
  return { url: String(data.short_url), paymentLinkId: String(data.id) };
}

export async function verifyRazorpayPaymentLink(paymentLinkId: string, expectedUserId: string) {
  const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keyId || !keySecret) throw new Error("Razorpay credentials are not configured.");

  const res = await fetch(
    `https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLinkId)}`,
    {
      headers: { Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}` },
      signal: AbortSignal.timeout(15_000),
    }
  );
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.description || "Razorpay verification failed.");
  if (String(data?.status || "").toLowerCase() !== "paid") {
    return { active: false, status: data?.status };
  }
  const ownerId = String(data?.notes?.user_id || "").trim();
  if (!ownerId || ownerId !== expectedUserId) {
    throw new Error("Razorpay payment does not belong to your account.");
  }
  const planId = String(data?.notes?.plan_id || "").trim();
  if (!planId) throw new Error("Razorpay payment missing plan identifier.");
  const billingCycle = data?.notes?.billing_cycle === "yearly" ? "yearly" : "monthly";
  const [expectedCents, liveCfg] = await Promise.all([
    getPlanExpectedAmountCents(planId, billingCycle),
    loadLivePaymentConfig(),
  ]);
  if (expectedCents === null) throw new Error("Referenced VIP plan not found.");

  const inrRate = Number(liveCfg.inrRate || 84);
  const expectedMinPaise = Math.max(100, Math.floor((expectedCents / 100) * inrRate * 100 * 0.95));
  const amountPaise = Number(data?.amount_paid ?? data?.amount ?? 0);
  if (expectedCents > 0 && amountPaise < expectedMinPaise) {
    throw new Error("Razorpay paid amount does not match plan price.");
  }

  const resAct = await activateVipFromGatewayOrder({
    userId: expectedUserId,
    planId,
    billingCycle,
    provider: "razorpay",
    gatewayOrderId: paymentLinkId,
    amountCents: Math.round(amountPaise / inrRate),
  });
  return { active: true, planId, billingCycle, expiresAt: resAct.expiresAt };
}

/* ---------------- NOWPayments (Crypto) ---------------- */

export async function createNowpaymentsCheckout(opts: {
  origin: string;
  userId: string;
  planId: string;
  planName: string;
  billingCycle: "monthly" | "yearly";
  amountCents: number;
}) {
  const apiKey = (process.env.NOWPAYMENTS_API_KEY || "").trim();
  if (!apiKey) throw new Error("NOWPAYMENTS_API_KEY is not configured.");

  const orderId = `vip|${opts.userId}|${opts.planId}|${opts.billingCycle}|${opts.amountCents}|${Date.now()}`;
  const res = await fetch("https://api.nowpayments.io/v1/invoice", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      price_amount: Number((opts.amountCents / 100).toFixed(2)),
      price_currency: "usd",
      order_id: orderId,
      order_description: `${opts.planName} (${opts.billingCycle})`,
      success_url: `${opts.origin}/vip?checkout=success&gateway=nowpayments`,
      cancel_url: `${opts.origin}/vip?checkout=cancelled&gateway=nowpayments`,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data?.invoice_url) {
    throw new Error(data?.message || "Failed to create NOWPayments crypto invoice.");
  }
  return { url: String(data.invoice_url), invoiceId: String(data.id) };
}

export async function verifyNowpaymentsPayment(paymentId: string, expectedUserId: string) {
  const apiKey = (process.env.NOWPAYMENTS_API_KEY || "").trim();
  if (!apiKey) throw new Error("NOWPAYMENTS_API_KEY is not configured.");

  const res = await fetch(
    `https://api.nowpayments.io/v1/payment/${encodeURIComponent(paymentId)}`,
    {
      headers: { "x-api-key": apiKey },
      signal: AbortSignal.timeout(15_000),
    }
  );
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || "NOWPayments lookup failed.");
  const status = String(data?.payment_status || "").toLowerCase();
  const ok = status === "finished" || status === "confirmed";
  if (!ok) return { active: false, status };

  const parts = String(data?.order_id || "").split("|");
  const ownerId = (parts[1] || "").trim();
  const planId = (parts[2] || "").trim();
  const billingCycle = parts[3] === "yearly" ? "yearly" : "monthly";
  if (!ownerId || ownerId !== expectedUserId) {
    throw new Error("Crypto payment does not belong to your account.");
  }
  if (!planId) throw new Error("Crypto payment missing plan identifier.");

  const expectedCents = await getPlanExpectedAmountCents(planId, billingCycle);
  if (expectedCents === null) throw new Error("Referenced VIP plan not found.");

  const paidCents = Math.round(Number(data?.price_amount || 0) * 100);
  if (expectedCents > 0 && paidCents < Math.floor(expectedCents * 0.95)) {
    throw new Error("Crypto payment amount does not match plan price.");
  }

  const resAct = await activateVipFromGatewayOrder({
    userId: expectedUserId,
    planId,
    billingCycle,
    provider: "nowpayments",
    gatewayOrderId: paymentId,
    amountCents: paidCents,
  });
  return { active: true, planId, billingCycle, expiresAt: resAct.expiresAt };
}

export function isValidGatewayId(value: string): value is PaymentGatewayId {
  return ALL_PAYMENT_GATEWAY_IDS.includes(value as PaymentGatewayId);
}
