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

interface GatewayStatus {
  configured: boolean;
  webhookConfigured: boolean;
  mode: "live" | "test" | "unconfigured";
  provider: "stripe";
}

export default function VipPage() {
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();
  const router = useRouter();
  const qc = useQueryClient();
  const liveSettings = useLiveSiteSettings();

  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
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
    queryFn: async (): Promise<GatewayStatus> => {
      const res = await fetch("/api/vip/gateway-status", { cache: "no-store" });
      if (!res.ok) {
        return { configured: false, webhookConfigured: false, mode: "unconfigured", provider: "stripe" };
      }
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

  // Automatically verify real Stripe Checkout return
  useEffect(() => {
    if (handledCheckoutRef.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const state = params.get("checkout");
    const sessionId = params.get("session_id");

    if (state === "cancelled") {
      handledCheckoutRef.current = true;
      toast.info("Checkout cancelled — you were not charged.");
      router.replace("/vip");
      return;
    }

    if (state === "success" && sessionId && user?.id) {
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
            body: JSON.stringify({ sessionId }),
          });
          const payload: any = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(payload?.error || "Could not verify payment session.");

          await qc.invalidateQueries({ queryKey: ["vip-my-status", user.id] });
          await qc.invalidateQueries({ queryKey: ["profile"] });
          if (payload?.active) {
            toast.success("Payment confirmed! Your VIP membership is now active.");
          } else {
            toast.info("Payment is still processing. Your VIP badge will appear shortly.");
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
        }),
      });
      const payload: any = await res.json().catch(() => ({}));

      if (!res.ok || !payload?.url) {
        throw new Error(
          payload?.error || "Payment gateway is temporarily unavailable. Please try again soon."
        );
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

  const gatewayReady = Boolean(gatewayQ.data?.configured);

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
          Support faster translations, read ad-free with zero hold timers, and unlock exclusive
          profile flair &amp; animated media perks. Instant activation via secure Stripe checkout.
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
        <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-1)] p-1 mt-2">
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
      </div>

      {/* Verifying return banner */}
      {verifying && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 flex items-center justify-center gap-2.5 text-sm font-semibold text-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          Confirming your payment with Stripe and activating VIP...
        </div>
      )}

      {/* Admin-only setup notice when Stripe keys haven't been attached yet */}
      {isAdmin && gatewayQ.isSuccess && !gatewayReady && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Admin Setup:</strong> Stripe live/test checkout is ready in code — connect{" "}
            <code className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              STRIPE_SECRET_KEY
            </code>{" "}
            and{" "}
            <code className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[11px] text-foreground">
              STRIPE_WEBHOOK_SECRET
            </code>{" "}
            to enable instant card checkout.
          </div>
          <Button asChild size="sm" variant="outline" className="text-xs shrink-0">
            <Link href="/admin/vip">Open Stripe Setup</Link>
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
          const isBusy = busyPlanId === plan.id;
          const offer = getPlanOffer(plan, billing);
          const monthlyEq =
            billing === "yearly" ? Math.round(offer.priceCents / 12) : offer.priceCents;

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
                  disabled={isCurrent || Boolean(busyPlanId)}
                  className="h-11 w-full rounded-xl text-xs font-bold gap-2 cursor-pointer"
                  style={
                    !isCurrent && plan.is_popular
                      ? { backgroundColor: plan.badge_color, color: "#09090b" }
                      : undefined
                  }
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Redirecting to Checkout...
                    </>
                  ) : isCurrent ? (
                    "Current Active Plan"
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      {user ? `Subscribe — ${formatUsdCents(offer.priceCents, plan.currency)}/${billing === "yearly" ? "yr" : "mo"}` : "Sign In to Subscribe"}
                    </>
                  )}
                </Button>
                <p className="text-center text-[10px] text-muted-foreground font-mono">
                  Card • Apple Pay • Google Pay • Cancel anytime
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
          Secured by Stripe
        </span>
        <span>Instant automatic activation</span>
        <span>No manual receipt or TX ID needed</span>
        <span>Manage or cancel in 1 click</span>
      </div>

      {/* Key VIP Perks Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            icon: Zap,
            title: "Instant Hold Bypass",
            desc: "Read newly dropped chapters immediately while supporting the scanlation team.",
            color: "var(--accent-primary)",
          },
          {
            icon: ShieldCheck,
            title: "Clean Ad-Free Reader",
            desc: "Distraction-free scrolling across manga, manhwa, manhua, and light novels.",
            color: "var(--accent-secondary)",
          },
          {
            icon: Download,
            title: "Profile & Offline Flair",
            desc: "Golden VIP crown badge, custom role highlight, and priority offline access.",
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
