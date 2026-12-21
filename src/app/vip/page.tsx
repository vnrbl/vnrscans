"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Clock,
  Crown,
  Download,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import {
  DEFAULT_VIP_PLANS,
  fetchActiveVipPlans,
  fetchMyVipStatus,
  formatUsdCents,
  getPlanOffer,
  submitVipRequest,
  type VipBillingCycle,
  type VipPlan,
} from "@/lib/vip";
import { formatAppDate } from "@/lib/date";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const PAYMENT_PROVIDERS = ["Patreon", "Ko-fi", "Stripe", "PayPal", "Crypto", "Bank / Manual"];

export default function VipPage() {
  const { user } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const liveSettings = useLiveSiteSettings();

  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const [selectedPlan, setSelectedPlan] = useState<VipPlan | null>(null);
  const [provider, setProvider] = useState("Patreon");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const plansQ = useQuery({
    queryKey: ["vip-plans-public"],
    queryFn: fetchActiveVipPlans,
    staleTime: 60_000,
  });

  const statusQ = useQuery({
    queryKey: ["vip-my-status", user?.id],
    queryFn: () => fetchMyVipStatus(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  });

  const plans = plansQ.data && plansQ.data.length > 0 ? plansQ.data : DEFAULT_VIP_PLANS;
  const myStatus = statusQ.data;
  const pendingSub = useMemo(
    () => myStatus?.subscriptions.find((s) => s.status === "pending") ?? null,
    [myStatus?.subscriptions]
  );

  const handleOpenSubscribe = (plan: VipPlan) => {
    if (!user) {
      router.push(`/auth?redirect=${encodeURIComponent("/vip")}`);
      return;
    }
    setSelectedPlan(plan);
    setReference("");
    setNotes("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedPlan) return;
    if (!reference.trim()) {
      toast.error("Please enter your payment receipt, email, or transaction reference.");
      return;
    }
    const cycle: VipBillingCycle = billing;
    const amountCents =
      billing === "yearly" ? selectedPlan.price_yearly_cents : selectedPlan.price_monthly_cents;

    setSubmitting(true);
    try {
      await submitVipRequest({
        userId: user.id,
        planId: selectedPlan.id,
        billingCycle: cycle,
        paymentProvider: provider.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
        paymentReference: reference,
        amountCents,
        notes,
      });
      await qc.invalidateQueries({ queryKey: ["vip-my-status", user.id] });
      toast.success("VIP request submitted! An admin will activate your membership shortly.");
      setSelectedPlan(null);
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit VIP subscription request");
    } finally {
      setSubmitting(false);
    }
  };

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
          profile flair &amp; animated media perks.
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

      {/* Active / Pending Status Banner */}
      {user && (myStatus?.isVip || pendingSub) && (
        <div
          className="rounded-2xl border border-[var(--border-subtle)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
          style={{
            background: myStatus?.isVip
              ? "linear-gradient(135deg, color-mix(in srgb, var(--accent-highlight) 16%, var(--surface-1)), var(--surface-1))"
              : "var(--surface-1)",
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
              {myStatus?.isVip ? <Crown className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-foreground">
                {myStatus?.isVip
                  ? `Active VIP Member${myStatus.vipTier ? ` — ${myStatus.vipTier.toUpperCase()}` : ""}`
                  : "VIP Subscription Request Pending Review"}
              </div>
              <div className="text-xs text-muted-foreground">
                {myStatus?.isVip
                  ? myStatus.vipExpiresAt
                    ? `Active through ${formatAppDate(myStatus.vipExpiresAt)}`
                    : "Lifetime VIP access enabled on your account."
                  : `Submitted via ${pendingSub?.payment_provider} (${pendingSub?.billing_cycle}). An admin will verify and activate it shortly.`}
              </div>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="text-xs">
            <Link href="/profile">View Profile</Link>
          </Button>
        </div>
      )}

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {plans.map((plan) => {
          const isCurrent = Boolean(myStatus?.isVip && myStatus.vipTier === plan.id);
          const offer = getPlanOffer(plan, billing);
          const displayPrice = offer.priceCents;
          const monthlyEq =
            billing === "yearly" ? Math.round(offer.priceCents / 12) : offer.priceCents;
          const externalUrl =
            billing === "yearly"
              ? plan.checkout_url_yearly || plan.checkout_url_monthly
              : plan.checkout_url_monthly || plan.checkout_url_yearly;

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
                    {formatUsdCents(displayPrice, plan.currency)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    /{billing === "yearly" ? "year" : "month"}
                  </span>
                </div>
                <p className="text-[11px] font-mono font-semibold" style={{ color: "var(--accent-secondary)" }}>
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
                {externalUrl && (
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: plan.badge_color,
                      color: "#09090b",
                    }}
                  >
                    Pay Externally
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <Button
                  type="button"
                  onClick={() => handleOpenSubscribe(plan)}
                  disabled={isCurrent}
                  variant={externalUrl ? "outline" : "default"}
                  className="h-10 w-full rounded-xl text-xs font-bold"
                >
                  {isCurrent
                    ? "Current Active Plan"
                    : user
                      ? externalUrl
                        ? "Submit Payment Reference"
                        : `Subscribe to ${plan.name}`
                      : "Sign In to Subscribe"}
                </Button>
              </div>
            </div>
          );
        })}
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

      {/* Activate / Request VIP Modal */}
      {selectedPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => !submitting && setSelectedPlan(null)}
        >
          <form
            data-lenis-prevent
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4" style={{ color: selectedPlan.badge_color }} />
                  <h3 className="text-base font-bold text-foreground">
                    Activate {selectedPlan.name}
                  </h3>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {formatUsdCents(
                    billing === "yearly"
                      ? selectedPlan.price_yearly_cents
                      : selectedPlan.price_monthly_cents,
                    selectedPlan.currency
                  )}{" "}
                  / {billing}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Payment Method</Label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 text-sm text-foreground"
              >
                {PAYMENT_PROVIDERS.map((p) => (
                  <option key={p} value={p} className="bg-[var(--surface-2)]">
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Payment Email / Receipt / TX ID *</Label>
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. patreon@email.com or transaction #..."
                required
                className="h-10 bg-[var(--surface-1)] border-[var(--border-subtle)] text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Notes (optional)</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Discord handle or extra details..."
                rows={2}
                className="bg-[var(--surface-1)] border-[var(--border-subtle)] text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedPlan(null)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting ? "Submitting..." : "Submit VIP Request"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
