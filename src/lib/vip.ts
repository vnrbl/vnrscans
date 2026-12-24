import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";

export type VipBillingCycle = "monthly" | "yearly" | "lifetime";
export type VipSubscriptionStatus =
  | "pending"
  | "granted"
  | "active"
  | "expired"
  | "cancelled"
  | "rejected";

export interface VipPlan {
  id: string;
  name: string;
  tagline: string;
  badge_color: string;
  price_monthly_cents: number;
  price_yearly_cents: number;
  original_monthly_cents: number;
  original_yearly_cents: number;
  discount_label: string;
  currency: string;
  perks: string[];
  checkout_url_monthly: string | null;
  checkout_url_yearly: string | null;
  stripe_price_id_monthly: string | null;
  stripe_price_id_yearly: string | null;
  is_popular: boolean;
  is_active: boolean;
  position: number;
}

export interface VipSubscription {
  id: string;
  user_id: string;
  plan_id: string;
  billing_cycle: VipBillingCycle;
  status: VipSubscriptionStatus;
  payment_provider: string;
  payment_reference: string | null;
  stripe_session_id: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  amount_cents: number;
  starts_at: string | null;
  expires_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface VipSubscriptionWithUser extends VipSubscription {
  user: {
    user_id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  };
  plan?: VipPlan | null;
}

export interface MyVipStatus {
  isVip: boolean;
  vipTier: string | null;
  vipExpiresAt: string | null;
  subscriptions: VipSubscription[];
}

export const DEFAULT_VIP_PLANS: VipPlan[] = [
  {
    id: "supporter",
    name: "Supporter VIP",
    tagline: "Ad-free reading & early chapter access",
    badge_color: "#38bdf8",
    price_monthly_cents: 100,
    original_monthly_cents: 200,
    price_yearly_cents: 900,
    original_yearly_cents: 2400,
    discount_label: "50% OFF",
    currency: "USD",
    perks: [
      "Zero ads across all series & chapters",
      "Skip the early-access hold timer",
      "Golden VIP crown badge on profile & comments",
      "Priority offline chapter downloads",
    ],
    checkout_url_monthly: null,
    checkout_url_yearly: null,
    stripe_price_id_monthly: null,
    stripe_price_id_yearly: null,
    is_popular: false,
    is_active: true,
    position: 1,
  },
  {
    id: "empress",
    name: "Empress Patron",
    tagline: "Best value for daily binge readers",
    badge_color: "#fbbf24",
    price_monthly_cents: 250,
    original_monthly_cents: 500,
    price_yearly_cents: 2200,
    original_yearly_cents: 6000,
    discount_label: "50% OFF",
    currency: "USD",
    perks: [
      "Everything in Supporter VIP",
      "Custom animated GIF / video avatar & banner",
      "Exclusive Empress role color in comments",
      "Vote on upcoming series translations",
      "Priority Discord supporter role",
    ],
    checkout_url_monthly: null,
    checkout_url_yearly: null,
    stripe_price_id_monthly: null,
    stripe_price_id_yearly: null,
    is_popular: true,
    is_active: true,
    position: 2,
  },
  {
    id: "founder",
    name: "Royal Founder",
    tagline: "Directly sponsor new manhwa & faster drops",
    badge_color: "#e11d48",
    price_monthly_cents: 400,
    original_monthly_cents: 800,
    price_yearly_cents: 3600,
    original_yearly_cents: 9600,
    discount_label: "50% OFF",
    currency: "USD",
    perks: [
      "Everything in Empress Patron",
      "Founder credit in chapter release notes",
      "Request 1 priority series review per month",
      "Exclusive Founder profile title & crest",
      "Direct feedback channel with Group Leads",
    ],
    checkout_url_monthly: null,
    checkout_url_yearly: null,
    stripe_price_id_monthly: null,
    stripe_price_id_yearly: null,
    is_popular: false,
    is_active: true,
    position: 3,
  },
];

export function getPlanOffer(plan: VipPlan, billing: "monthly" | "yearly") {
  const priceCents =
    billing === "yearly" ? Number(plan.price_yearly_cents || 0) : Number(plan.price_monthly_cents || 0);
  const rawOriginal =
    billing === "yearly"
      ? Number(plan.original_yearly_cents || 0)
      : Number(plan.original_monthly_cents || 0);
  const originalCents = rawOriginal > priceCents ? rawOriginal : Math.max(priceCents * 2, 100);
  const savingsCents = Math.max(0, originalCents - priceCents);
  const discountPct =
    originalCents > 0 ? Math.max(10, Math.round((savingsCents / originalCents) * 100)) : 50;
  const badgeText =
    billing === "yearly"
      ? `${discountPct}% OFF`
      : plan.discount_label?.trim() || `${discountPct}% OFF`;

  return { priceCents, originalCents, savingsCents, discountPct, badgeText };
}

export function formatUsdCents(cents: number, currency = "USD"): string {
  const value = (Number(cents || 0) / 100).toFixed(cents % 100 === 0 ? 0 : 2);
  if (currency.toUpperCase() === "USD") return `$${value}`;
  return `${value} ${currency.toUpperCase()}`;
}

function normalizePlanRow(row: any): VipPlan {
  const perks = Array.isArray(row?.perks)
    ? row.perks.filter((p: unknown): p is string => typeof p === "string" && p.trim().length > 0)
    : [];
  const priceMonthly = Number(row.price_monthly_cents ?? 0);
  const priceYearly = Number(row.price_yearly_cents ?? 0);
  const origMonthly = Number(row.original_monthly_cents ?? 0);
  const origYearly = Number(row.original_yearly_cents ?? 0);
  return {
    id: String(row.id),
    name: String(row.name || row.id),
    tagline: String(row.tagline || ""),
    badge_color: String(row.badge_color || "#fbbf24"),
    price_monthly_cents: priceMonthly,
    price_yearly_cents: priceYearly,
    original_monthly_cents: origMonthly > priceMonthly ? origMonthly : Math.max(priceMonthly * 2, 200),
    original_yearly_cents: origYearly > priceYearly ? origYearly : Math.max(priceYearly * 2, 1800),
    discount_label: String(row.discount_label || "50% OFF").trim() || "50% OFF",
    currency: String(row.currency || "USD"),
    perks,
    checkout_url_monthly: row.checkout_url_monthly ?? null,
    checkout_url_yearly: row.checkout_url_yearly ?? null,
    stripe_price_id_monthly: row.stripe_price_id_monthly ?? null,
    stripe_price_id_yearly: row.stripe_price_id_yearly ?? null,
    is_popular: Boolean(row.is_popular),
    is_active: Boolean(row.is_active),
    position: Number(row.position ?? 1),
  };
}

export async function fetchActiveVipPlans(): Promise<VipPlan[]> {
  if (!isSupabaseConfigured()) return DEFAULT_VIP_PLANS;
  const { data, error } = await supabase
    .from("vip_plans")
    .select("*")
    .eq("is_active", true)
    .order("position", { ascending: true });
  if (error || !data || data.length === 0) return DEFAULT_VIP_PLANS;
  return data.map(normalizePlanRow);
}

export async function fetchMyVipStatus(userId: string): Promise<MyVipStatus> {
  if (!isSupabaseConfigured() || !userId) {
    return { isVip: false, vipTier: null, vipExpiresAt: null, subscriptions: [] };
  }
  const [profRes, subsRes, rolesRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("is_vip, vip_tier, vip_expires_at")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("vip_subscriptions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId),
  ]);

  const subscriptions = (subsRes.data ?? []) as VipSubscription[];
  const isAdminRole = (rolesRes.data ?? []).some((r: any) => r?.role === "admin");
  const activeSub = subscriptions.find((sub) => {
    if (sub.status !== "active") return false;
    if (sub.billing_cycle === "lifetime" || !sub.expires_at) return true;
    const ts = new Date(sub.expires_at).getTime();
    return Number.isFinite(ts) && ts > Date.now();
  });

  const profExpiresAt = profRes.data?.vip_expires_at ?? null;
  const profValid = Boolean(
    profRes.data?.is_vip &&
      (!profExpiresAt || new Date(profExpiresAt).getTime() > Date.now())
  );

  const isVip = Boolean(isAdminRole || profValid || activeSub);
  const vipTier =
    profRes.data?.vip_tier ??
    activeSub?.plan_id ??
    (isAdminRole ? "founder" : null);
  const vipExpiresAt =
    isAdminRole || activeSub?.billing_cycle === "lifetime"
      ? null
      : (profExpiresAt ?? activeSub?.expires_at ?? null);

  return {
    isVip,
    vipTier: isVip ? vipTier : null,
    vipExpiresAt: isVip ? vipExpiresAt : null,
    subscriptions,
  };
}

export async function submitVipRequest(input: {
  userId: string;
  planId: string;
  billingCycle: VipBillingCycle;
  paymentProvider: string;
  paymentReference: string;
  amountCents: number;
  notes?: string;
}): Promise<VipSubscription> {
  const { data, error } = await supabase
    .from("vip_subscriptions")
    .insert({
      user_id: input.userId,
      plan_id: input.planId,
      billing_cycle: input.billingCycle,
      status: "pending",
      payment_provider: input.paymentProvider,
      payment_reference: input.paymentReference.trim() || null,
      amount_cents: Math.max(0, Math.round(input.amountCents)),
      notes: input.notes?.trim() || null,
    })
    .select("*")
    .single();
  if (error || !data) throw error || new Error("Could not submit VIP request");
  return data as VipSubscription;
}

export async function fetchAllVipPlansAdmin(): Promise<VipPlan[]> {
  if (!isSupabaseConfigured()) return DEFAULT_VIP_PLANS;
  const { data, error } = await supabase
    .from("vip_plans")
    .select("*")
    .order("position", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(normalizePlanRow);
}

export async function upsertVipPlanAdmin(plan: VipPlan): Promise<void> {
  const { error } = await supabase.from("vip_plans").upsert({
    id: plan.id,
    name: plan.name.trim(),
    tagline: plan.tagline.trim(),
    badge_color: plan.badge_color.trim() || "#fbbf24",
    price_monthly_cents: Math.max(0, Math.round(plan.price_monthly_cents)),
    price_yearly_cents: Math.max(0, Math.round(plan.price_yearly_cents)),
    original_monthly_cents: Math.max(0, Math.round(plan.original_monthly_cents)),
    original_yearly_cents: Math.max(0, Math.round(plan.original_yearly_cents)),
    discount_label: plan.discount_label.trim() || "50% OFF",
    currency: plan.currency.trim().toUpperCase() || "USD",
    perks: plan.perks.filter((p) => p.trim().length > 0),
    checkout_url_monthly: plan.checkout_url_monthly?.trim() || null,
    checkout_url_yearly: plan.checkout_url_yearly?.trim() || null,
    stripe_price_id_monthly: plan.stripe_price_id_monthly?.trim() || null,
    stripe_price_id_yearly: plan.stripe_price_id_yearly?.trim() || null,
    is_popular: plan.is_popular,
    is_active: plan.is_active,
    position: plan.position,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function fetchAllVipSubscriptionsAdmin(): Promise<VipSubscriptionWithUser[]> {
  if (!isSupabaseConfigured()) return [];
  const [subsRes, plansRes] = await Promise.all([
    supabase
      .from("vip_subscriptions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("vip_plans").select("*").order("position", { ascending: true }),
  ]);
  if (subsRes.error) throw subsRes.error;
  const subs = (subsRes.data ?? []) as VipSubscription[];
  const planMap = new Map((plansRes.data ?? []).map((p: any) => [p.id, normalizePlanRow(p)]));

  // 2-step lookup: vip_subscriptions references auth.users, not public.profiles directly
  const userIds = Array.from(new Set(subs.map((s) => s.user_id).filter(Boolean)));
  const profileMap = new Map<
    string,
    { user_id: string; username: string | null; display_name: string | null; avatar_url: string | null }
  >();
  if (userIds.length > 0) {
    const { data: profs } = await supabase
      .from("profiles")
      .select("user_id, username, display_name, avatar_url")
      .in("user_id", userIds);
    for (const p of profs ?? []) {
      profileMap.set(p.user_id, {
        user_id: p.user_id,
        username: p.username ?? null,
        display_name: p.display_name ?? null,
        avatar_url: p.avatar_url ?? null,
      });
    }
  }

  return subs.map((s) => ({
    ...s,
    user: profileMap.get(s.user_id) ?? {
      user_id: s.user_id,
      username: null,
      display_name: null,
      avatar_url: null,
    },
    plan: planMap.get(s.plan_id) ?? null,
  }));
}

function computeExpiryIso(cycle: VipBillingCycle, from: Date): string | null {
  if (cycle === "lifetime") return null;
  const d = new Date(from.getTime());
  if (cycle === "yearly") {
    d.setFullYear(d.getFullYear() + 1);
  } else {
    d.setMonth(d.getMonth() + 1);
  }
  return d.toISOString();
}

export async function approveVipSubscriptionAdmin(sub: VipSubscription): Promise<void> {
  const { error } = await (supabase.rpc as any)("admin_set_vip_subscription_status", {
    _subscription_id: sub.id,
    _status: "active",
  });
  if (error) throw error;
}

export async function updateVipSubscriptionStatusAdmin(
  sub: VipSubscription,
  status: VipSubscriptionStatus
): Promise<void> {
  const { error } = await (supabase.rpc as any)("admin_set_vip_subscription_status", {
    _subscription_id: sub.id,
    _status: status,
  });
  if (error) throw error;
}

export async function grantVipToUserAdmin(
  userId: string,
  planId: string,
  billingCycle: VipBillingCycle,
  notes?: string
): Promise<string> {
  const { data, error } = await (supabase.rpc as any)("admin_grant_vip_gift", {
    _target_user_id: userId,
    _plan_id: planId,
    _billing_cycle: billingCycle,
    _note: notes?.trim() || "VIP Gift from Admin Studio",
  });
  if (error) throw error;
  return String(data || "");
}

export async function claimVipGift(subscriptionId: string): Promise<{
  subscription_id: string;
  plan_id: string;
  plan_name: string;
  billing_cycle: VipBillingCycle;
  expires_at: string | null;
}> {
  const { data, error } = await (supabase.rpc as any)("claim_vip_gift", {
    _subscription_id: subscriptionId,
  });
  if (error) throw error;
  return data;
}

export interface UnclaimedVipGift extends VipSubscription {
  plan?: VipPlan | null;
}

export async function fetchMyUnclaimedVipGifts(userId: string): Promise<UnclaimedVipGift[]> {
  if (!isSupabaseConfigured() || !userId) return [];
  const [subsRes, plansRes] = await Promise.all([
    supabase
      .from("vip_subscriptions")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "granted")
      .order("created_at", { ascending: false }),
    supabase.from("vip_plans").select("*").order("position", { ascending: true }),
  ]);
  if (subsRes.error || !subsRes.data) return [];
  const planMap = new Map((plansRes.data ?? []).map((p: any) => [p.id, normalizePlanRow(p)]));
  return (subsRes.data as VipSubscription[]).map((s) => ({
    ...s,
    plan: planMap.get(s.plan_id) ?? null,
  }));
}
