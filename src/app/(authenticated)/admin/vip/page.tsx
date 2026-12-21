"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  CreditCard,
  Crown,
  Save,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_VIP_PLANS,
  approveVipSubscriptionAdmin,
  fetchAllVipPlansAdmin,
  fetchAllVipSubscriptionsAdmin,
  formatUsdCents,
  grantVipToUserAdmin,
  updateVipSubscriptionStatusAdmin,
  upsertVipPlanAdmin,
  type VipBillingCycle,
  type VipPlan,
  type VipSubscriptionWithUser,
} from "@/lib/vip";
import { formatAppDate } from "@/lib/date";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

interface SimpleUserOption {
  user_id: string;
  username: string | null;
  display_name: string | null;
}

export default function AdminVipPage() {
  const [plans, setPlans] = useState<VipPlan[]>(DEFAULT_VIP_PLANS);
  const [subs, setSubs] = useState<VipSubscriptionWithUser[]>([]);
  const [users, setUsers] = useState<SimpleUserOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [busySubId, setBusySubId] = useState<string | null>(null);

  const [grantUserId, setGrantUserId] = useState("");
  const [grantPlanId, setGrantPlanId] = useState("empress");
  const [grantCycle, setGrantCycle] = useState<VipBillingCycle>("monthly");
  const [granting, setGranting] = useState(false);
  const [gateway, setGateway] = useState<{
    configured: boolean;
    webhookConfigured: boolean;
    mode: "live" | "test" | "unconfigured";
  } | null>(null);

  const loadGatewayStatus = async () => {
    try {
      const res = await fetch("/api/vip/gateway-status", { cache: "no-store" });
      if (res.ok) setGateway(await res.json());
    } catch {}
  };

  const loadAll = async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [p, s, uRes] = await Promise.all([
        fetchAllVipPlansAdmin(),
        fetchAllVipSubscriptionsAdmin(),
        supabase
          .from("profiles")
          .select("user_id, username, display_name")
          .order("created_at", { ascending: false })
          .limit(200),
      ]);
      if (p.length > 0) setPlans(p);
      setSubs(s);
      setUsers((uRes.data ?? []) as SimpleUserOption[]);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load VIP data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    void loadGatewayStatus();
  }, []);

  const kpis = useMemo(() => {
    const active = subs.filter((s) => s.status === "active").length;
    const pending = subs.filter((s) => s.status === "pending" || s.status === "granted").length;
    const activePlans = plans.filter((p) => p.is_active).length;
    return { active, pending, activePlans };
  }, [subs, plans]);

  const handlePlanChange = (id: string, patch: Partial<VipPlan>) => {
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleSavePlan = async (plan: VipPlan) => {
    setSavingPlanId(plan.id);
    try {
      await upsertVipPlanAdmin(plan);
      toast.success(`Saved ${plan.name}`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to save plan");
    } finally {
      setSavingPlanId(null);
    }
  };

  const handleSubAction = async (
    sub: VipSubscriptionWithUser,
    action: "active" | "rejected" | "cancelled"
  ) => {
    setBusySubId(sub.id);
    try {
      if (action === "active") {
        await approveVipSubscriptionAdmin(sub);
        toast.success(`Approved VIP for ${sub.user.display_name || sub.user.username || "user"}`);
      } else {
        await updateVipSubscriptionStatusAdmin(sub, action);
        toast.success(`Marked subscription as ${action}`);
      }
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update subscription");
    } finally {
      setBusySubId(null);
    }
  };

  const handleDirectGrant = async () => {
    if (!grantUserId) {
      toast.error("Select a user to grant VIP");
      return;
    }
    setGranting(true);
    try {
      await grantVipToUserAdmin(grantUserId, grantPlanId, grantCycle);
      setGrantUserId("");
      toast.success("VIP gift sent to member's notifications — awaiting manual claim!");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to grant VIP");
    } finally {
      setGranting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="editorial-eyebrow text-primary">Monetization</span>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Crown className="h-5 w-5" style={{ color: "var(--accent-highlight)" }} />
            VIP &amp; Subscriptions Studio
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Approve member VIP requests, manually grant tiers, and edit plan prices &amp; checkout links.
          </p>
        </div>
      </div>

      {/* Stripe Payment Gateway Status */}
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4" style={{ color: "var(--accent-secondary)" }} />
            <h2 className="text-sm font-bold text-white">Stripe Payment Gateway</h2>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span
              className="rounded-full px-2.5 py-0.5 font-bold uppercase"
              style={{
                backgroundColor: gateway?.configured
                  ? "color-mix(in srgb, var(--accent-secondary) 20%, transparent)"
                  : "color-mix(in srgb, var(--accent-primary) 18%, transparent)",
                color: gateway?.configured ? "var(--accent-secondary)" : "var(--accent-primary)",
              }}
            >
              {gateway?.configured
                ? `Checkout ${gateway.mode.toUpperCase()}`
                : "Needs STRIPE_SECRET_KEY"}
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 font-bold uppercase"
              style={{
                backgroundColor: gateway?.webhookConfigured
                  ? "color-mix(in srgb, var(--accent-secondary) 20%, transparent)"
                  : "color-mix(in srgb, var(--accent-highlight) 18%, transparent)",
                color: gateway?.webhookConfigured
                  ? "var(--accent-secondary)"
                  : "var(--accent-highlight)",
              }}
            >
              {gateway?.webhookConfigured ? "Webhook Active" : "Needs Webhook Secret"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-300">
          <span className="text-neutral-400">Webhook URL:</span>
          <code className="rounded bg-black/50 border border-white/10 px-2 py-1 font-mono text-[11px] text-white">
            https://vnrscans.com/api/vip/webhook
          </code>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-[11px] gap-1"
            onClick={() => {
              navigator.clipboard?.writeText("https://vnrscans.com/api/vip/webhook");
              toast.success("Copied webhook URL");
            }}
          >
            <Copy className="h-3 w-3" />
            Copy
          </Button>
        </div>

        {!gateway?.configured && (
          <div className="rounded-xl bg-black/40 border border-white/10 p-3 space-y-1.5 font-mono text-[11px] text-neutral-300">
            <div className="text-neutral-400">Run in terminal to connect live/test Stripe keys:</div>
            <div className="text-white select-all">npx wrangler secret put STRIPE_SECRET_KEY --config wrangler.jsonc</div>
            <div className="text-white select-all">npx wrangler secret put STRIPE_WEBHOOK_SECRET --config wrangler.jsonc</div>
          </div>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: "Active VIPs", value: kpis.active, color: "var(--accent-highlight)" },
          { label: "Pending Requests", value: kpis.pending, color: "var(--accent-primary)" },
          { label: "Active Plans", value: kpis.activePlans, color: "var(--accent-secondary)" },
        ].map((k) => (
          <div
            key={k.label}
            className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-4 space-y-1"
          >
            <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
              {k.label}
            </div>
            <div className="text-2xl font-black tabular-nums" style={{ color: k.color }}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Direct Grant VIP Bar */}
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <UserPlus className="h-4 w-4 text-primary" />
          Direct Grant VIP to Member
        </div>
        <div className="grid gap-2.5 sm:grid-cols-4">
          <select
            value={grantUserId}
            onChange={(e) => setGrantUserId(e.target.value)}
            className="h-10 rounded-lg border border-white/15 bg-black/40 px-3 text-xs text-white sm:col-span-2"
          >
            <option value="" className="bg-[var(--surface-2)]">
              Select a reader account...
            </option>
            {users.map((u) => (
              <option key={u.user_id} value={u.user_id} className="bg-[var(--surface-2)]">
                {u.display_name || u.username || u.user_id.slice(0, 8)}
                {u.username ? ` (@${u.username})` : ""}
              </option>
            ))}
          </select>
          <select
            value={grantPlanId}
            onChange={(e) => setGrantPlanId(e.target.value)}
            className="h-10 rounded-lg border border-white/15 bg-black/40 px-3 text-xs text-white"
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id} className="bg-[var(--surface-2)]">
                {p.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <select
              value={grantCycle}
              onChange={(e) => setGrantCycle(e.target.value as VipBillingCycle)}
              className="h-10 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 text-xs text-white"
            >
              <option value="monthly" className="bg-[var(--surface-2)]">Monthly</option>
              <option value="yearly" className="bg-[var(--surface-2)]">Yearly</option>
              <option value="lifetime" className="bg-[var(--surface-2)]">Lifetime</option>
            </select>
            <Button
              size="sm"
              onClick={() => void handleDirectGrant()}
              disabled={granting || !grantUserId}
              className="h-10 px-4 text-xs"
            >
              {granting ? "..." : "Grant"}
            </Button>
          </div>
        </div>
      </div>

      {/* Subscriptions Queue */}
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Member Subscriptions &amp; Requests</h2>
          <span className="font-mono text-xs text-neutral-400">{subs.length} total</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-neutral-400">Loading subscriptions...</div>
        ) : subs.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-400">
            No VIP requests yet. Share <span className="font-mono text-white">/vip</span> with your readers or grant one above.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07]">
            {subs.map((sub) => {
              const name = sub.user.display_name || sub.user.username || sub.user_id.slice(0, 8);
              const busy = busySubId === sub.id;
              return (
                <div
                  key={sub.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {sub.user.avatar_url ? (
                      <img
                        src={sub.user.avatar_url}
                        alt={name}
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 rounded-full object-cover bg-black shrink-0"
                      />
                    ) : (
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-xs font-bold text-white shrink-0">
                        {name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white truncate">{name}</span>
                        {sub.user.username && (
                          <span className="font-mono text-[11px] text-neutral-400">
                            @{sub.user.username}
                          </span>
                        )}
                        <Badge variant="outline" className="text-[10px] uppercase font-mono border-white/15">
                          {sub.plan?.name || sub.plan_id} • {sub.billing_cycle}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={`text-[10px] uppercase font-mono ${
                            sub.status === "active"
                              ? "border-emerald-500/40 text-emerald-300"
                              : sub.status === "granted"
                                ? "border-amber-500/50 text-amber-200"
                                : sub.status === "pending"
                                  ? "border-amber-500/40 text-amber-300"
                                  : "border-white/15 text-neutral-400"
                          }`}
                        >
                          {sub.status === "granted" ? "Awaiting Claim" : sub.status}
                        </Badge>
                      </div>
                      <div className="text-[11px] font-mono text-neutral-400 truncate">
                        {sub.payment_provider}
                        {sub.payment_reference ? ` • ${sub.payment_reference}` : ""}
                        {sub.amount_cents > 0 ? ` • ${formatUsdCents(sub.amount_cents)}` : ""}
                        {sub.expires_at ? ` • exp ${formatAppDate(sub.expires_at)}` : " • lifetime"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {sub.status !== "active" && sub.status !== "granted" && (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleSubAction(sub, "active")}
                        className="h-8 text-xs gap-1"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                    )}
                    {sub.status === "granted" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void handleSubAction(sub, "cancelled")}
                        className="h-8 text-xs border-white/15"
                      >
                        Cancel Gift
                      </Button>
                    )}
                    {sub.status === "pending" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void handleSubAction(sub, "rejected")}
                        className="h-8 text-xs border-rose-500/30 text-rose-300"
                      >
                        <X className="h-3.5 w-3.5 mr-1" />
                        Reject
                      </Button>
                    )}
                    {sub.status === "active" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void handleSubAction(sub, "cancelled")}
                        className="h-8 text-xs border-white/15"
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Plans & Checkout URL Editor */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-white">VIP Plans &amp; Payment Checkout Links</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4" style={{ color: plan.badge_color }} />
                  <span className="font-mono text-xs uppercase text-neutral-400">{plan.id}</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-neutral-400">
                  <span>Active</span>
                  <Switch
                    checked={plan.is_active}
                    onCheckedChange={(v) => handlePlanChange(plan.id, { is_active: v })}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Plan Name</Label>
                <Input
                  value={plan.name}
                  onChange={(e) => handlePlanChange(plan.id, { name: e.target.value })}
                  className="h-9 bg-black/40 border-white/15 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Tagline</Label>
                <Input
                  value={plan.tagline}
                  onChange={(e) => handlePlanChange(plan.id, { tagline: e.target.value })}
                  className="h-9 bg-black/40 border-white/15 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Sale Monthly ($)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={(plan.price_monthly_cents / 100).toFixed(2)}
                    onChange={(e) =>
                      handlePlanChange(plan.id, {
                        price_monthly_cents: Math.round(Number(e.target.value || 0) * 100),
                      })
                    }
                    className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Original Monthly ($)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={(plan.original_monthly_cents / 100).toFixed(2)}
                    onChange={(e) =>
                      handlePlanChange(plan.id, {
                        original_monthly_cents: Math.round(Number(e.target.value || 0) * 100),
                      })
                    }
                    className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Sale Yearly ($)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={(plan.price_yearly_cents / 100).toFixed(2)}
                    onChange={(e) =>
                      handlePlanChange(plan.id, {
                        price_yearly_cents: Math.round(Number(e.target.value || 0) * 100),
                      })
                    }
                    className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Original Yearly ($)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={(plan.original_yearly_cents / 100).toFixed(2)}
                    onChange={(e) =>
                      handlePlanChange(plan.id, {
                        original_yearly_cents: Math.round(Number(e.target.value || 0) * 100),
                      })
                    }
                    className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Discount Badge Label</Label>
                <Input
                  value={plan.discount_label || ""}
                  onChange={(e) => handlePlanChange(plan.id, { discount_label: e.target.value })}
                  placeholder="50% OFF"
                  className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Stripe Price ID (Monthly)</Label>
                  <Input
                    value={plan.stripe_price_id_monthly || ""}
                    onChange={(e) =>
                      handlePlanChange(plan.id, { stripe_price_id_monthly: e.target.value })
                    }
                    placeholder="price_... (optional)"
                    className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Stripe Price ID (Yearly)</Label>
                  <Input
                    value={plan.stripe_price_id_yearly || ""}
                    onChange={(e) =>
                      handlePlanChange(plan.id, { stripe_price_id_yearly: e.target.value })
                    }
                    placeholder="price_... (optional)"
                    className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Fallback Monthly Payment Link (optional)</Label>
                <Input
                  value={plan.checkout_url_monthly || ""}
                  onChange={(e) =>
                    handlePlanChange(plan.id, { checkout_url_monthly: e.target.value })
                  }
                  placeholder="https://..."
                  className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Yearly Checkout URL (optional)</Label>
                <Input
                  value={plan.checkout_url_yearly || ""}
                  onChange={(e) =>
                    handlePlanChange(plan.id, { checkout_url_yearly: e.target.value })
                  }
                  placeholder="https://..."
                  className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Perks (one per line)</Label>
                <Textarea
                  rows={4}
                  value={plan.perks.join("\n")}
                  onChange={(e) =>
                    handlePlanChange(plan.id, {
                      perks: e.target.value.split("\n"),
                    })
                  }
                  className="bg-black/40 border-white/15 text-xs"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2 text-[11px] text-neutral-300">
                  <Switch
                    checked={plan.is_popular}
                    onCheckedChange={(v) => handlePlanChange(plan.id, { is_popular: v })}
                  />
                  Popular
                </div>
                <Button
                  size="sm"
                  onClick={() => void handleSavePlan(plan)}
                  disabled={savingPlanId === plan.id}
                  className="h-8 text-xs gap-1"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingPlanId === plan.id ? "Saving..." : "Save Plan"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
