"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useIsAdmin } from "@/hooks/useAuth";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import {
  DEFAULT_PAYMENT_CONFIG,
  PAYMENT_GATEWAY_CATALOG,
  formatLocalCurrencyEstimate,
  type GatewayRuntimeStatus,
  type PaymentConfig,
  type PaymentGatewayId,
} from "@/lib/payment-gateways";
import {
  DEFAULT_VIP_PLANS,
  claimVipGift,
  fetchActiveVipPlans,
  fetchMyVipStatus,
  formatUsdCents,
  getPlanOffer,
  type VipPlan,
} from "@/lib/vip";
import { formatAppDate } from "@/lib/date";
import { Button } from "@/components/ui/button";
import { VIP_TIER_META, type VipTierId } from "@/lib/cosmetics/catalog";
import { AchievementBadgeMedallion, AvatarWithDecoration } from "@/components/cosmetics/CosmeticArt";

interface MultiGatewayStatusResponse {
  paymentConfig: PaymentConfig;
  gateways: Record<PaymentGatewayId, GatewayRuntimeStatus>;
  configured: boolean;
  webhookConfigured: boolean;
  mode: "live" | "test" | "unconfigured";
  provider: PaymentGatewayId;
}

function submitHiddenPostForm(action: string, fields: Record<string, string>) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = action;
  form.style.display = "none";
  for (const [k, v] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = k;
    input.value = v;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

export default function VipPage() {
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();
  const router = useRouter();
  const qc = useQueryClient();
  const liveSettings = useLiveSiteSettings();

  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const [selectedGateway, setSelectedGateway] = useState<PaymentGatewayId | null>(null);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const handledCheckoutRef = useRef(false);

  const plansQ = useQuery({
    queryKey: ["vip-plans-public"],
    queryFn: fetchActiveVipPlans,
    staleTime: 60_000,
  });

  const gatewayQ = useQuery({
    queryKey: ["vip-gateway-status"],
    queryFn: async (): Promise<MultiGatewayStatusResponse | null> => {
      const res = await fetch("/api/vip/gateway-status", { cache: "no-store" });
      if (!res.ok) return null;
      return res.json();
    },
    staleTime: 30_000,
  });

  const statusQ = useQuery({
    queryKey: ["vip-my-status", user?.id],
    queryFn: () => fetchMyVipStatus(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 15_000,
  });

  const paymentConfig: PaymentConfig = gatewayQ.data?.paymentConfig || DEFAULT_PAYMENT_CONFIG;
  const enabledGateways = paymentConfig.enabledGateways;
  const activeGateway: PaymentGatewayId =
    selectedGateway && enabledGateways.includes(selectedGateway)
      ? selectedGateway
      : paymentConfig.defaultGateway;
  const activeGatewayMeta = PAYMENT_GATEWAY_CATALOG[activeGateway];
  const activeGatewayReady = Boolean(gatewayQ.data?.gateways?.[activeGateway]?.configured);

  useEffect(() => {
    if (!selectedGateway && paymentConfig.defaultGateway) {
      setSelectedGateway(paymentConfig.defaultGateway);
    }
  }, [paymentConfig.defaultGateway, selectedGateway]);

  const plans = plansQ.data && plansQ.data.length > 0 ? plansQ.data : DEFAULT_VIP_PLANS;
  const myStatus = statusQ.data;
  const pendingGifts = useMemo(
    () => (myStatus?.subscriptions || []).filter((s) => s.status === "granted"),
    [myStatus?.subscriptions]
  );
  const hasStripeCustomer = useMemo(
    () => Boolean(myStatus?.subscriptions.some((s) => Boolean(s.stripe_customer_id))),
    [myStatus?.subscriptions]
  );
  const isLifetimeVip = Boolean(myStatus?.isVip && !myStatus.vipExpiresAt);
  const isTimedVip = Boolean(myStatus?.isVip && myStatus.vipExpiresAt);

  const handleClaimGift = async (subscriptionId: string) => {
    setClaimingId(subscriptionId);
    try {
      const res = await claimVipGift(subscriptionId);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["vip-my-status", user?.id] }),
        qc.invalidateQueries({ queryKey: ["my-vip-access", user?.id] }),
        qc.invalidateQueries({ queryKey: ["vip-unclaimed-gifts", user?.id] }),
        qc.invalidateQueries({ queryKey: ["notifications"] }),
        qc.invalidateQueries({ queryKey: ["profile"] }),
      ]);
      toast.success(`Claimed ${res.plan_name || "VIP"}! Your perks are now active.`);
    } catch (err: any) {
      toast.error(err?.message || "Could not claim VIP gift.");
    } finally {
      setClaimingId(null);
    }
  };

  // Automatically verify return from ANY configured payment gateway
  useEffect(() => {
    if (handledCheckoutRef.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const state = params.get("checkout");
    const gateway = (params.get("gateway") || "stripe").toLowerCase();

    if (state === "cancelled") {
      handledCheckoutRef.current = true;
      toast.info("Checkout cancelled — you were not charged.");
      router.replace("/vip");
      return;
    }

    const sessionId = params.get("session_id");
    const paypalToken = params.get("token");
    const pidx = params.get("pidx");
    const purchaseOrderId = params.get("purchase_order_id");
    const esewaData = params.get("data");
    const razorpayLinkId = params.get("razorpay_payment_link_id");
    const npId = params.get("NP_id");

    const hasVerifyToken =
      Boolean(sessionId) ||
      Boolean(paypalToken) ||
      Boolean(pidx) ||
      Boolean(esewaData) ||
      Boolean(razorpayLinkId) ||
      Boolean(npId) ||
      gateway === "lemonsqueezy";

    if (state === "success" && hasVerifyToken && user?.id) {
      handledCheckoutRef.current = true;
      setVerifying(true);
      (async () => {
        try {
          const { data: sessData } = await supabase.auth.getSession();
          const token = sessData?.session?.access_token;
          if (!token) throw new Error("Please sign in to finalize your VIP activation.");

          const res = await fetch("/api/vip/verify-session", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              gateway,
              sessionId,
              orderId: paypalToken,
              pidx,
              purchaseOrderId,
              data: esewaData,
              paymentLinkId: razorpayLinkId,
              paymentId: npId,
            }),
          });
          const payload: any = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(payload?.error || "Could not verify payment session.");

          await Promise.all([
            qc.invalidateQueries({ queryKey: ["vip-my-status", user.id] }),
            qc.invalidateQueries({ queryKey: ["my-vip-access", user.id] }),
            qc.invalidateQueries({ queryKey: ["profile"] }),
          ]);

          if (payload?.active) {
            toast.success("Payment confirmed! Your VIP membership is now active.");
          } else {
            toast.info("Payment received and processing. Your VIP badge will activate shortly.");
          }
        } catch (err: any) {
          toast.error(err?.message || "Payment verification error.");
        } finally {
          setVerifying(false);
          router.replace("/vip");
        }
      })();
    }
  }, [user?.id, qc, router]);

  const handleCheckout = async (plan: VipPlan) => {
    if (!user) {
      router.push(`/auth?redirect=${encodeURIComponent("/vip")}`);
      return;
    }

    setBusyPlanId(plan.id);
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token;
      if (!token) {
        router.push(`/auth?redirect=${encodeURIComponent("/vip")}`);
        return;
      }

      const res = await fetch("/api/vip/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planId: plan.id,
          billingCycle: billing,
          gateway: activeGateway,
        }),
      });
      const payload: any = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          payload?.error || "Payment gateway is temporarily unavailable. Please try again soon."
        );
      }

      if (payload?.formAction && payload?.formFields) {
        submitHiddenPostForm(payload.formAction, payload.formFields);
        return;
      }

      if (!payload?.url) {
        throw new Error("Gateway did not return a checkout URL.");
      }

      window.location.assign(payload.url);
    } catch (err: any) {
      toast.error(err?.message || "Could not start checkout.");
      setBusyPlanId(null);
    }
  };

  const handleManageBilling = async () => {
    setPortalBusy(true);
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token;
      if (!token) throw new Error("Please sign in again.");

      const res = await fetch("/api/vip/portal", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload: any = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.url) {
        throw new Error(payload?.error || "Could not open Stripe billing portal.");
      }
      window.location.assign(payload.url);
    } catch (err: any) {
      toast.error(err?.message || "Failed to open billing portal.");
      setPortalBusy(false);
    }
  };

  const enabledNamesSummary = enabledGateways.map((g) => PAYMENT_GATEWAY_CATALOG[g].name).join(" • ");

  return (
    <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
      {/* Hero Header */}
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-mono font-bold uppercase tracking-[0.16em]"
          style={{
            backgroundColor: "color-mix(in srgb, var(--accent-highlight) 16%, var(--surface-2))",
            color: "var(--accent-highlight)",
          }}
        >
          <Crown className="h-3.5 w-3.5" />
          VIP Membership
        </span>

        <h1 className="text-[clamp(2rem,4.5vw,3.35rem)] font-black tracking-tight text-foreground leading-[1.06]">
          Upgrade Your {liveSettings.siteName} Experience
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
          Unlock offline chapter downloads, animated GIF/video avatars &amp; banners, reader Auto
          Scroll &amp; Double-Page Spread — from just <strong className="text-foreground">$1/mo</strong>.
        </p>

        {/* Always-on discount offer banner */}
        <div
          className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold"
          style={{
            borderColor: "color-mix(in srgb, var(--accent-secondary) 45%, var(--border-subtle))",
            backgroundColor: "color-mix(in srgb, var(--accent-secondary) 14%, var(--surface-1))",
            color: "var(--accent-secondary)",
          }}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>Special Offer Active — Plans from $1/mo • Save up to 63%</span>
        </div>

        {/* Billing Toggle */}
        <div className="flex flex-col items-center gap-3 pt-1">
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-1)] p-1">
            <button
              type="button"
              onClick={() => setBilling("monthly")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                billing === "monthly"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Monthly
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px] font-mono font-bold"
                style={{
                  backgroundColor: "color-mix(in srgb, var(--accent-highlight) 22%, transparent)",
                  color: billing === "monthly" ? "var(--primary-foreground)" : "var(--accent-highlight)",
                }}
              >
                -50%
              </span>
            </button>
            <button
              type="button"
              onClick={() => setBilling("yearly")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                billing === "yearly"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Yearly
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px] font-mono font-bold"
                style={{
                  backgroundColor: "color-mix(in srgb, var(--accent-secondary) 22%, transparent)",
                  color: billing === "yearly" ? "var(--primary-foreground)" : "var(--accent-secondary)",
                }}
              >
                Up to -63%
              </span>
            </button>
          </div>

          {/* Multi-Gateway Payment Method Selector (when admin enabled > 1 gateway) */}
          {enabledGateways.length > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mr-1">
                Pay via:
              </span>
              {enabledGateways.map((gwId) => {
                const meta = PAYMENT_GATEWAY_CATALOG[gwId];
                const isSelected = activeGateway === gwId;
                return (
                  <button
                    key={gwId}
                    type="button"
                    onClick={() => setSelectedGateway(gwId)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      isSelected
                        ? "border-[var(--accent-secondary)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--surface-1)] text-muted-foreground hover:text-foreground"
                    }`}
                    style={
                      isSelected
                        ? { backgroundColor: "color-mix(in srgb, var(--accent-secondary) 16%, var(--surface-1))" }
                        : undefined
                    }
                  >
                    <CreditCard className="h-3 w-3" />
                    <span>{meta.name}</span>
                    {meta.currencyHint !== "USD" && (
                      <span className="text-[9px] font-mono opacity-80">{meta.currencyHint}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Verifying return banner */}
      {verifying && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 flex items-center justify-center gap-2.5 text-sm font-semibold text-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          Confirming your payment and activating VIP...
        </div>
      )}

      {/* Admin-only setup notice when selected gateway needs secrets */}
      {isAdmin && gatewayQ.isSuccess && !activeGatewayReady && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Admin Setup:</strong> Selected gateway{" "}
            <strong className="text-foreground">{activeGatewayMeta.name}</strong> needs secrets (
            <code className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              {activeGatewayMeta.requiredSecrets.join(", ")}
            </code>
            ) or switch your country preset in VIP Studio.
          </div>
          <Button asChild size="sm" variant="outline" className="text-xs shrink-0">
            <Link href="/admin/vip">Manage Gateways</Link>
          </Button>
        </div>
      )}

      {/* Pending VIP Gifts waiting for manual claim */}
      {user && pendingGifts.length > 0 && (
        <div className="space-y-2.5">
          {pendingGifts.map((gift) => {
            const giftPlan = plans.find((p) => p.id === gift.plan_id);
            return (
              <div
                key={gift.id}
                className="rounded-2xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
                style={{
                  borderColor: "color-mix(in srgb, var(--accent-highlight) 50%, var(--border-subtle))",
                  background:
                    "linear-gradient(135deg, color-mix(in srgb, var(--accent-highlight) 18%, var(--surface-1)), var(--surface-1))",
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                    style={{
                      backgroundColor: "color-mix(in srgb, var(--accent-highlight) 22%, var(--surface-2))",
                      color: "var(--accent-highlight)",
                    }}
                  >
                    <Crown className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-foreground">
                      VIP Gift Waiting: {giftPlan?.name || gift.plan_id}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {gift.billing_cycle} plan • Click Claim VIP to activate your membership manually.
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={claimingId === gift.id}
                  onClick={() => void handleClaimGift(gift.id)}
                  className="text-xs font-bold gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent-highlight)",
                    color: "#09090b",
                  }}
                >
                  {claimingId === gift.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Crown className="h-3.5 w-3.5" />
                  )}
                  Claim VIP Gift
                </Button>
              </div>
            );
          })}
        </div>
      )}

      {/* Active VIP Status Banner */}
      {user && myStatus?.isVip && (
        <div
          className="rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
          style={{
            background:
              "linear-gradient(135deg, color-mix(in srgb, var(--accent-highlight) 16%, var(--surface-1)), var(--surface-1))",
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
              style={{
                backgroundColor: "color-mix(in srgb, var(--accent-highlight) 18%, var(--surface-2))",
                color: "var(--accent-highlight)",
              }}
            >
              <Crown className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-foreground">
                Active VIP Member{myStatus.vipTier ? ` — ${myStatus.vipTier.toUpperCase()}` : ""}
              </div>
              <div className="text-xs text-muted-foreground">
                {myStatus.vipExpiresAt
                  ? `Active through ${formatAppDate(myStatus.vipExpiresAt)}`
                  : "Lifetime VIP access enabled on your account."}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasStripeCustomer && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={portalBusy}
                onClick={() => void handleManageBilling()}
                className="text-xs gap-1.5"
              >
                {portalBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CreditCard className="h-3.5 w-3.5" />
                )}
                Manage Billing
                <ExternalLink className="h-3 w-3 opacity-70" />
              </Button>
            )}
            <Button asChild size="sm" variant="outline" className="text-xs">
              <Link href="/profile">View Profile</Link>
            </Button>
          </div>
        </div>
      )}

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {plans.map((plan) => {
          const isCurrent = Boolean(myStatus?.isVip && myStatus.vipTier === plan.id);
          const blockedByLifetime = isLifetimeVip;
          const isBusy = busyPlanId === plan.id;
          const offer = getPlanOffer(plan, billing);
          const monthlyEq =
            billing === "yearly" ? Math.round(offer.priceCents / 12) : offer.priceCents;
          const localEst = formatLocalCurrencyEstimate(offer.priceCents, activeGateway, paymentConfig);

          return (
            <div
              key={plan.id}
              className="relative flex flex-col rounded-3xl border bg-[var(--surface-1)] p-6 space-y-5"
              style={{
                borderColor: plan.is_popular
                  ? `color-mix(in srgb, ${plan.badge_color} 55%, var(--border-subtle))`
                  : "var(--border-subtle)",
                boxShadow: plan.is_popular
                  ? `0 18px 42px color-mix(in srgb, ${plan.badge_color} 12%, transparent)`
                  : undefined,
              }}
            >
              {plan.is_popular && (
                <span
                  className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-black"
                  style={{ backgroundColor: plan.badge_color }}
                >
                  <Sparkles className="h-3 w-3" />
                  Most Popular
                </span>
              )}

              {/* Always-on discount offer badge */}
              <span
                className="absolute top-5 right-5 rounded-full px-2.5 py-1 text-[10px] font-mono font-black uppercase tracking-wider"
                style={{
                  backgroundColor: "color-mix(in srgb, var(--accent-secondary) 18%, transparent)",
                  color: "var(--accent-secondary)",
                }}
              >
                {offer.badgeText}
              </span>

              <div className="space-y-1.5 pt-1 pr-20">
                <div className="flex items-center gap-2">
                  <Crown className="h-5 w-5 shrink-0" style={{ color: plan.badge_color }} />
                  <h2 className="text-lg font-extrabold text-foreground">{plan.name}</h2>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{plan.tagline}</p>
              </div>

              <div className="space-y-1">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-lg font-bold text-muted-foreground line-through tabular-nums">
                    {formatUsdCents(offer.originalCents, plan.currency)}
                  </span>
                  <span className="text-4xl font-black text-foreground tabular-nums">
                    {formatUsdCents(offer.priceCents, plan.currency)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    /{billing === "yearly" ? "year" : "month"}
                  </span>
                </div>
                <p
                  className="text-[11px] font-mono font-semibold"
                  style={{ color: "var(--accent-secondary)" }}
                >
                  {localEst ? `${localEst} • ` : ""}
                  {billing === "yearly"
                    ? `Just ${formatUsdCents(monthlyEq, plan.currency)}/mo • Save ${formatUsdCents(offer.savingsCents, plan.currency)}/yr`
                    : `Save ${formatUsdCents(offer.savingsCents, plan.currency)}/mo — Special offer applied`}
                </p>
              </div>

              <ul className="flex-1 space-y-2.5 text-xs text-foreground/90">
                {plan.perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-2.5">
                    <span
                      className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${plan.badge_color} 20%, transparent)`,
                        color: plan.badge_color,
                      }}
                    >
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                    <span className="leading-snug">{perk}</span>
                  </li>
                ))}
              </ul>

              <div className="space-y-2 pt-2">
                <Button
                  type="button"
                  onClick={() => void handleCheckout(plan)}
                  disabled={blockedByLifetime || Boolean(busyPlanId)}
                  className="h-11 w-full rounded-xl text-xs font-bold gap-2 cursor-pointer"
                  style={
                    !blockedByLifetime && plan.is_popular
                      ? { backgroundColor: plan.badge_color, color: "#09090b" }
                      : undefined
                  }
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Redirecting to {activeGatewayMeta.name}...
                    </>
                  ) : blockedByLifetime ? (
                    isCurrent ? "Lifetime VIP Active" : "Covered by Lifetime VIP"
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      {!user
                        ? "Sign In to Subscribe"
                        : isTimedVip
                          ? `Extend +${billing === "yearly" ? "1 yr" : "1 mo"} — ${formatUsdCents(offer.priceCents, plan.currency)}`
                          : `Pay with ${activeGatewayMeta.name} — ${formatUsdCents(offer.priceCents, plan.currency)}`}
                    </>
                  )}
                </Button>
                <p className="text-center text-[10px] text-muted-foreground font-mono">
                  {isTimedVip
                    ? "Stacks onto your current expiry as 1 active VIP"
                    : `${activeGatewayMeta.shortLabel} • Instant activation • No manual TX ID`}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Secure Payment Trust Bar */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] px-5 py-3.5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] font-mono text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 text-foreground font-semibold">
          <Lock className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
          Supported: {enabledNamesSummary}
        </span>
        <span>Instant automatic verification</span>
        <span>Zero manual receipt pasting</span>
      </div>

      {/* Exclusive VIP Collectible Collections Preview (preserves real DB tier names & pricing) */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-foreground">
            Exclusive VIP Collectible Collections
          </h2>
          <p className="text-xs text-muted-foreground">
            Each active membership tier unlocks its own handcrafted vector avatar decoration, nameplate, tag, title, and crest — active while your membership is valid. VIP never grants staff privileges or skips achievements.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(
            [
              {
                tier: "supporter" as VipTierId,
                deco: "deco-vip-jade-insignia",
                badge: "/cosmetics/svg/badge-vip-jade.svg",
                tag: "SUPPORTER",
                title: "Archive Supporter",
              },
              {
                tier: "empress" as VipTierId,
                deco: "deco-vip-crimson-regent",
                badge: "/cosmetics/svg/badge-vip-crimson.svg",
                tag: "EMPRESS",
                title: "Crimson Regent",
              },
              {
                tier: "founder" as VipTierId,
                deco: "deco-vip-sovereign-archive",
                badge: "/cosmetics/svg/badge-vip-sovereign.svg",
                tag: "ROYAL FOUNDER",
                title: "Sovereign of the Archive",
              },
            ]
          ).map((c) => {
            const meta = VIP_TIER_META[c.tier];
            return (
              <div
                key={c.tier}
                className="rounded-2xl border bg-[var(--surface-1)] p-5 space-y-3"
                style={{ borderColor: meta.accent }}
              >
                <div className="flex items-center justify-between gap-3">
                  <AvatarWithDecoration decorationId={c.deco} size={60}>
                    <div className="flex h-full w-full items-center justify-center bg-[var(--surface-2)] text-xs font-bold text-foreground">
                      VS
                    </div>
                  </AvatarWithDecoration>
                  <AchievementBadgeMedallion
                    rarity={c.tier === "founder" ? "legendary" : c.tier === "empress" ? "epic" : "rare"}
                    name={meta.collectionName}
                    svgOverride={c.badge}
                    size={44}
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider" style={{ color: meta.accent }}>
                    {meta.dbName}
                  </div>
                  <div className="text-base font-bold text-foreground">{meta.collectionName}</div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{meta.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-mono">
                  <span
                    className="rounded border px-1.5 py-0.5 font-semibold"
                    style={{ borderColor: meta.accent, color: "var(--foreground)" }}
                  >
                    {c.tag}
                  </span>
                  <span className="text-muted-foreground">{c.title}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3 text-xs">
          <AchievementBadgeMedallion
            rarity="uncommon"
            name="Archive Patron Seal"
            svgOverride="/cosmetics/svg/badge-vip-patron-seal.svg"
            size={30}
          />
          <span className="text-muted-foreground">
            <strong className="text-foreground">Shared Archive Patron Seal:</strong> included across all three active VIP tiers while subscribed.
          </span>
        </div>
      </section>

      {/* Key VIP Perks Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            icon: Zap,
            title: "Auto Scroll & Spread",
            desc: "Hands-free Auto Scroll (creep/jump) and Double-Page Spread reading modes.",
            color: "var(--accent-primary)",
          },
          {
            icon: ShieldCheck,
            title: "Animated GIF & Video Profile",
            desc: "Upload animated GIF & short MP4 avatars and profile cover banners.",
            color: "var(--accent-secondary)",
          },
          {
            icon: Download,
            title: "Offline Chapter Downloads",
            desc: "Save single or batch chapters offline and read anywhere without internet.",
            color: "var(--accent-highlight)",
          },
        ].map((item) => (
          <div
            key={item.title}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-2"
          >
            <item.icon className="h-5 w-5" style={{ color: item.color }} />
            <h3 className="text-sm font-bold text-foreground">{item.title}</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
