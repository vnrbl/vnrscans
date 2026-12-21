import { createClient } from "@supabase/supabase-js";

const STRIPE_API_BASE = "https://api.stripe.com/v1";

export function getStripeGatewayConfig() {
  const secretKey = (process.env.STRIPE_SECRET_KEY || "").trim();
  const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
  const configured = secretKey.startsWith("sk_");
  const mode: "live" | "test" | "unconfigured" = !configured
    ? "unconfigured"
    : secretKey.startsWith("sk_live_")
      ? "live"
      : "test";

  return {
    secretKey,
    webhookSecret,
    configured,
    webhookConfigured: webhookSecret.startsWith("whsec_"),
    mode,
    provider: "stripe" as const,
  };
}

export function getSiteOrigin(req: Request): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/+$/, "");
  const headerOrigin = req.headers.get("origin")?.trim().replace(/\/+$/, "");
  if (headerOrigin && (headerOrigin.startsWith("https://") || headerOrigin.startsWith("http://localhost"))) {
    return headerOrigin;
  }
  if (configured) return configured;
  return new URL(req.url).origin;
}

export function getSupabaseAdmin() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) {
    throw new Error("Missing Supabase server credentials (SUPABASE_SERVICE_ROLE_KEY).");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getAuthenticatedUser(
  req: Request
): Promise<{ id: string; email?: string | null } | null> {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  const token = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return null;

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const pubKey = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();
  if (!supabaseUrl || !pubKey) return null;

  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: pubKey,
    },
  });
  if (!res.ok) return null;
  const user: any = await res.json();
  if (!user?.id) return null;
  return { id: String(user.id), email: user.email ?? null };
}

export async function stripeRequest<T = any>(
  path: string,
  method: "GET" | "POST" = "GET",
  params?: Record<string, string | number | boolean | undefined | null>
): Promise<T> {
  const { secretKey, configured } = getStripeGatewayConfig();
  if (!configured) {
    throw new Error("Stripe secret key is not configured.");
  }

  let body: string | undefined;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secretKey}`,
  };

  if (method === "POST" && params) {
    const form = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === "") continue;
      form.append(k, String(v));
    }
    body = form.toString();
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  }

  const res = await fetch(`${STRIPE_API_BASE}${path}`, {
    method,
    headers,
    body,
  });

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Stripe API error (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

function hexFromBytes(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret) return false;

  const parts = signatureHeader.split(",").map((s) => s.trim());
  let timestamp = "";
  const v1Signatures: string[] = [];

  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx);
    const val = part.slice(idx + 1);
    if (key === "t") timestamp = val;
    else if (key === "v1") v1Signatures.push(val);
  }

  if (!timestamp || v1Signatures.length === 0) return false;
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > 300) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(webhookSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signed = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${rawBody}`));
  const expected = hexFromBytes(signed);

  return v1Signatures.some((sig) => timingSafeEqualStr(sig, expected));
}

function computeExpiryFromCycle(cycle: string, periodEndUnix?: number | null): string {
  if (periodEndUnix && Number.isFinite(periodEndUnix) && periodEndUnix > 0) {
    return new Date(periodEndUnix * 1000).toISOString();
  }
  const d = new Date();
  if (cycle === "yearly") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString();
}

export async function activateVipFromStripeSession(session: any): Promise<{
  userId: string;
  planId: string;
  billingCycle: "monthly" | "yearly";
  expiresAt: string;
}> {
  const userId = String(session?.metadata?.user_id || session?.client_reference_id || "").trim();
  const planId = String(session?.metadata?.plan_id || "supporter").trim();
  const billingCycle: "monthly" | "yearly" =
    session?.metadata?.billing_cycle === "yearly" ? "yearly" : "monthly";

  if (!userId) {
    throw new Error("Stripe session missing user_id metadata.");
  }

  const stripeSessionId = String(session.id || "").trim();
  const stripeCustomerId =
    typeof session.customer === "string"
      ? session.customer
      : typeof session.customer?.id === "string"
        ? session.customer.id
        : null;
  const subObj = typeof session.subscription === "object" ? session.subscription : null;
  const stripeSubscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : typeof subObj?.id === "string"
        ? subObj.id
        : null;

  const periodEndUnix = subObj?.current_period_end ? Number(subObj.current_period_end) : null;
  const expiresAt = computeExpiryFromCycle(billingCycle, periodEndUnix);
  const nowIso = new Date().toISOString();
  const amountCents = Number(session.amount_total ?? 0);

  const admin = getSupabaseAdmin();

  const { error: subErr } = await admin.from("vip_subscriptions").upsert(
    {
      user_id: userId,
      plan_id: planId,
      billing_cycle: billingCycle,
      status: "active",
      payment_provider: "stripe",
      payment_reference: stripeSubscriptionId || stripeSessionId,
      stripe_session_id: stripeSessionId || null,
      stripe_customer_id: stripeCustomerId,
      stripe_subscription_id: stripeSubscriptionId,
      amount_cents: Math.max(0, Math.round(amountCents)),
      starts_at: nowIso,
      expires_at: expiresAt,
      updated_at: nowIso,
    },
    { onConflict: "stripe_session_id" }
  );
  if (subErr) throw subErr;

  const { error: profErr } = await admin
    .from("profiles")
    .update({
      is_vip: true,
      vip_tier: planId,
      vip_expires_at: expiresAt,
    })
    .eq("user_id", userId);
  if (profErr) throw profErr;

  return { userId, planId, billingCycle, expiresAt };
}

export async function syncVipFromStripeSubscription(subscription: any): Promise<void> {
  const stripeSubId = String(subscription?.id || "").trim();
  if (!stripeSubId) return;

  const stripeStatus = String(subscription.status || "").toLowerCase();
  const isActive = stripeStatus === "active" || stripeStatus === "trialing";
  const mappedStatus =
    isActive
      ? "active"
      : stripeStatus === "canceled" || stripeStatus === "incomplete_expired"
        ? "cancelled"
        : "expired";

  const periodEndUnix = subscription.current_period_end
    ? Number(subscription.current_period_end)
    : null;
  const expiresAt = periodEndUnix ? new Date(periodEndUnix * 1000).toISOString() : null;
  const nowIso = new Date().toISOString();

  const admin = getSupabaseAdmin();

  const { data: subRow } = await admin
    .from("vip_subscriptions")
    .select("id, user_id, plan_id")
    .eq("stripe_subscription_id", stripeSubId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const userId = String(subRow?.user_id || subscription?.metadata?.user_id || "").trim();
  const planId = String(subRow?.plan_id || subscription?.metadata?.plan_id || "supporter").trim();

  if (subRow?.id) {
    await admin
      .from("vip_subscriptions")
      .update({
        status: mappedStatus,
        expires_at: expiresAt ?? undefined,
        updated_at: nowIso,
      })
      .eq("id", subRow.id);
  }

  if (!userId) return;

  if (isActive) {
    await admin
      .from("profiles")
      .update({
        is_vip: true,
        vip_tier: planId,
        vip_expires_at: expiresAt,
      })
      .eq("user_id", userId);
  } else {
    const { data: others } = await admin
      .from("vip_subscriptions")
      .select("id, plan_id, expires_at")
      .eq("user_id", userId)
      .eq("status", "active")
      .limit(1);

    if (!others || others.length === 0) {
      await admin
        .from("profiles")
        .update({
          is_vip: false,
          vip_tier: null,
          vip_expires_at: null,
        })
        .eq("user_id", userId);
    } else {
      await admin
        .from("profiles")
        .update({
          is_vip: true,
          vip_tier: others[0].plan_id,
          vip_expires_at: others[0].expires_at,
        })
        .eq("user_id", userId);
    }
  }
}
