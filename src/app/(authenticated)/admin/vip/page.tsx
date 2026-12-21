"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  CreditCard,
  Crown,
  Globe2,
  Save,
  UserPlus,
  X,
} from "lucide-react";
import {
  ALL_PAYMENT_GATEWAY_IDS,
  COUNTRY_PAYMENT_PRESETS,
  DEFAULT_PAYMENT_CONFIG,
  PAYMENT_GATEWAY_CATALOG,
  type CountryPresetId,
  type GatewayRuntimeStatus,
  type PaymentConfig,
  type PaymentGatewayId,
} from "@/lib/payment-gateways";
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
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const [gatewayStatuses, setGatewayStatuses] = useState<Record<PaymentGatewayId, GatewayRuntimeStatus> | null>(null);
  const [savingGateways, setSavingGateways] = useState(false);

  const loadGatewayStatus = async () => {
    try {
      const res = await fetch("/api/vip/gateway-status", { cache: "no-store" });
      if (res.ok) {
        const data: any = await res.json();
        if (data?.paymentConfig) setPaymentConfig(data.paymentConfig);
        if (data?.gateways) setGatewayStatuses(data.gateways);
      }
    } catch {}
  };

  const handleApplyCountryPreset = (countryId: CountryPresetId) => {
    const preset = COUNTRY_PAYMENT_PRESETS.find((c) => c.id === countryId);
    if (!preset) return;
    setPaymentConfig((prev) => ({
      ...prev,
      country: preset.id,
      defaultGateway: preset.defaultGateway,
      enabledGateways: [...preset.enabledGateways],
    }));
    toast.info(`Preset applied: ${preset.label}. Click "Save Payment Settings" to publish.`);
  };

  const handleToggleGateway = (gwId: PaymentGatewayId, enabled: boolean) => {
    setPaymentConfig((prev) => {
      const next = enabled
        ? Array.from(new Set([...prev.enabledGateways, gwId]))
        : prev.enabledGateways.filter((id) => id !== gwId);
      if (next.length === 0) {
        toast.error("Keep at least 1 payment gateway enabled.");
        return prev;
      }
      const defaultGateway = next.includes(prev.defaultGateway) ? prev.defaultGateway : next[0];
      return { ...prev, enabledGateways: next, defaultGateway };
    });
  };

  const handleSavePaymentConfig = async () => {
    setSavingGateways(true);
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token;
      if (!token) throw new Error("Please sign in again.");

      const res = await fetch("/api/vip/gateway-status", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(paymentConfig),
      });
      const payload: any = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload?.error || "Failed to save payment settings.");
      if (payload?.paymentConfig) setPaymentConfig(payload.paymentConfig);
      if (payload?.gateways) setGatewayStatuses(payload.gateways);
      toast.success("Country & payment gateway settings saved live!");
    } catch (err: any) {
      toast.error(err?.message || "Could not save payment settings.");
    } finally {
      setSavingGateways(false);
    }
  };

  const missingSecretsForEnabled = useMemo(() => {
    if (!gatewayStatuses) return [] as Array<{ gateway: PaymentGatewayId; name: string; secrets: string[]; webhookPath?: string }>;
    return paymentConfig.enabledGateways
      .filter((gw) => !gatewayStatuses[gw]?.configured)
      .map((gw) => ({
        gateway: gw,
        name: PAYMENT_GATEWAY_CATALOG[gw].name,
        secrets: PAYMENT_GATEWAY_CATALOG[gw].requiredSecrets,
        webhookPath: PAYMENT_GATEWAY_CATALOG[gw].webhookPath,
      }));
  }, [paymentConfig.enabledGateways, gatewayStatuses]);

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
    const active = new Set(subs.filter((s) => s.status === "active").map((s) => s.user_id)).size;
    const pending = subs.filter((s) => s.status === "pending" || s.status === "granted").length;
    const activePlans = plans.filter((p) => p.is_active).length;
    return { active, pending, activePlans };
  }, [subs, plans]);

  const selectedUserActiveSub = useMemo(
    () =>
      grantUserId
        ? subs.find((s) => s.user_id === grantUserId && s.status === "active") || null
        : null,
    [grantUserId, subs]
  );
  const selectedUserIsLifetime = Boolean(
    selectedUserActiveSub &&
      (selectedUserActiveSub.billing_cycle === "lifetime" || !selectedUserActiveSub.expires_at)
  );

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

      {/* Country & Multi-Gateway Payment Studio */}
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Globe2 className="h-4 w-4" style={{ color: "var(--accent-secondary)" }} />
              <h2 className="text-sm font-bold text-white">Country &amp; Payment Gateways</h2>
            </div>
            <p className="text-xs text-neutral-400">
              Choose your country preset or toggle any payment gateways you want readers to use on <span className="font-mono text-white">/vip</span>.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={savingGateways}
            onClick={() => void handleSavePaymentConfig()}
            className="h-9 px-4 text-xs font-bold gap-1.5"
          >
            <Save className="h-3.5 w-3.5" />
            {savingGateways ? "Saving..." : "Save Payment Settings"}
          </Button>
        </div>

        {/* Country Preset Picker */}
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] items-end rounded-xl border border-white/10 bg-black/30 p-3.5">
          <div className="space-y-1">
            <Label className="text-[11px] text-neutral-300">Operating Country / Region Preset</Label>
            <select
              value={paymentConfig.country}
              onChange={(e) => handleApplyCountryPreset(e.target.value as CountryPresetId)}
              className="h-10 w-full rounded-lg border border-white/15 bg-black/50 px-3 text-xs text-white"
            >
              {COUNTRY_PAYMENT_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id} className="bg-[var(--surface-2)]">
                  {preset.label} — {preset.description}
                </option>
              ))}
            </select>
          </div>
          <div className="text-[11px] font-mono text-neutral-400 pb-2">
            Default: <span className="text-white font-bold uppercase">{PAYMENT_GATEWAY_CATALOG[paymentConfig.defaultGateway].name}</span>
          </div>
        </div>

        {/* All 7 Gateway Toggle Cards */}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ALL_PAYMENT_GATEWAY_IDS.map((gwId) => {
            const meta = PAYMENT_GATEWAY_CATALOG[gwId];
            const enabled = paymentConfig.enabledGateways.includes(gwId);
            const isDefault = paymentConfig.defaultGateway === gwId;
            const status = gatewayStatuses?.[gwId];

            return (
              <div
                key={gwId}
                className="rounded-xl border border-white/10 bg-black/30 p-3.5 space-y-2.5"
                style={
                  enabled
                    ? {
                        backgroundColor: "color-mix(in srgb, var(--accent-secondary) 8%, rgba(0,0,0,0.35))",
                      }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <CreditCard className="h-3.5 w-3.5 shrink-0" style={{ color: enabled ? "var(--accent-secondary)" : "var(--text-muted)" }} />
                      <span className="text-xs font-bold text-white">{meta.name}</span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-mono text-neutral-300">
                        {meta.currencyHint}
                      </span>
                    </div>
                    <div className="text-[10px] text-neutral-400 mt-0.5">{meta.regions}</div>
                  </div>
                  <Switch
                    checked={enabled}
                    onCheckedChange={(checked) => handleToggleGateway(gwId, checked)}
                  />
                </div>

                <p className="text-[11px] text-neutral-300 leading-snug">{meta.description}</p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span
                    className="rounded-full px-2 py-0.5 text-[9px] font-mono font-bold uppercase"
                    style={{
                      backgroundColor: status?.configured
                        ? "color-mix(in srgb, var(--accent-secondary) 20%, transparent)"
                        : "color-mix(in srgb, var(--accent-highlight) 16%, transparent)",
                      color: status?.configured ? "var(--accent-secondary)" : "var(--accent-highlight)",
                    }}
                  >
                    {status?.configured ? `Ready (${status.mode})` : "Needs Secrets"}
                  </span>

                  {enabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentConfig((prev) => ({ ...prev, defaultGateway: gwId }))}
                      className={`rounded-full px-2 py-0.5 text-[9px] font-mono font-bold uppercase cursor-pointer transition-colors ${
                        isDefault
                          ? "bg-[var(--accent-primary)] text-[var(--text-on-primary)]"
                          : "bg-white/10 text-neutral-300 hover:text-white"
                      }`}
                    >
                      {isDefault ? "Default" : "Set Default"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Regional Currency Rates & Lemon Squeezy Variants */}
        {(paymentConfig.enabledGateways.includes("khalti") ||
          paymentConfig.enabledGateways.includes("esewa") ||
          paymentConfig.enabledGateways.includes("razorpay")) && (
          <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-white/10 bg-black/25 p-3.5">
            {(paymentConfig.enabledGateways.includes("khalti") ||
              paymentConfig.enabledGateways.includes("esewa")) && (
              <div className="space-y-1">
                <Label className="text-[11px] text-neutral-300">NPR Exchange Rate (1 USD = ? NPR)</Label>
                <Input
                  type="number"
                  min="1"
                  step="0.5"
                  value={paymentConfig.nprRate}
                  onChange={(e) =>
                    setPaymentConfig((prev) => ({ ...prev, nprRate: Number(e.target.value) || 135 }))
                  }
                  className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                />
              </div>
            )}
            {paymentConfig.enabledGateways.includes("razorpay") && (
              <div className="space-y-1">
                <Label className="text-[11px] text-neutral-300">INR Exchange Rate (1 USD = ? INR)</Label>
                <Input
                  type="number"
                  min="1"
                  step="0.5"
                  value={paymentConfig.inrRate}
                  onChange={(e) =>
                    setPaymentConfig((prev) => ({ ...prev, inrRate: Number(e.target.value) || 84 }))
                  }
                  className="h-9 bg-black/40 border-white/15 text-xs font-mono"
                />
              </div>
            )}
          </div>
        )}

        {paymentConfig.enabledGateways.includes("lemonsqueezy") && (
          <div className="rounded-xl border border-white/10 bg-black/25 p-3.5 space-y-2.5">
            <div className="text-[11px] font-bold text-white">Lemon Squeezy Variant IDs (per plan)</div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {plans.map((p) => (
                <div key={p.id} className="space-y-1.5 rounded-lg bg-black/35 p-2.5 border border-white/5">
                  <div className="text-[11px] font-semibold text-neutral-200">{p.name}</div>
                  <Input
                    value={paymentConfig.lemonVariantMonthly[p.id] || ""}
                    onChange={(e) =>
                      setPaymentConfig((prev) => ({
                        ...prev,
                        lemonVariantMonthly: { ...prev.lemonVariantMonthly, [p.id]: e.target.value },
                      }))
                    }
                    placeholder="Monthly Variant ID"
                    className="h-8 bg-black/40 border-white/15 text-[11px] font-mono"
                  />
                  <Input
                    value={paymentConfig.lemonVariantYearly[p.id] || ""}
                    onChange={(e) =>
                      setPaymentConfig((prev) => ({
                        ...prev,
                        lemonVariantYearly: { ...prev.lemonVariantYearly, [p.id]: e.target.value },
                      }))
                    }
                    placeholder="Yearly Variant ID"
                    className="h-8 bg-black/40 border-white/15 text-[11px] font-mono"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Dynamic Secret Setup Box for enabled gateways still missing secrets */}
        {missingSecretsForEnabled.length > 0 && (
          <div className="rounded-xl bg-black/40 border border-white/10 p-3.5 space-y-2 font-mono text-[11px] text-neutral-300">
            <div className="text-neutral-400">Add secrets for your enabled gateways in terminal:</div>
            {missingSecretsForEnabled.map((item) => (
              <div key={item.gateway} className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider" style={{ color: "var(--accent-highlight)" }}>
                  {item.name}
                </div>
                {item.secrets.map((sec) => (
                  <div key={sec} className="text-white select-all">
                    npx wrangler secret put {sec} --config wrangler.jsonc
                  </div>
                ))}
                {item.webhookPath && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="text-[10px] text-neutral-400">
                      Webhook: https://vnrscans.com{item.webhookPath}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(`https://vnrscans.com${item.webhookPath}`);
                        toast.success(`Copied ${item.name} webhook URL`);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-white cursor-pointer"
                    >
                      <Copy className="h-2.5 w-2.5" />
                      Copy
                    </button>
                  </div>
                )}
              </div>
            ))}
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
              disabled={granting || !grantUserId || selectedUserIsLifetime}
              className="h-10 px-4 text-xs"
            >
              {granting ? "..." : "Grant"}
            </Button>
          </div>
        </div>
        {selectedUserIsLifetime && (
          <p className="text-[11px] font-mono text-amber-300">
            This member already has an active Lifetime VIP — granting another Lifetime VIP is blocked.
          </p>
        )}
        {selectedUserActiveSub && !selectedUserIsLifetime && (
          <p className="text-[11px] font-mono text-neutral-300">
            This member has an active {selectedUserActiveSub.billing_cycle} VIP — claiming a gift will stack +{grantCycle === "yearly" ? "1 year" : grantCycle === "monthly" ? "1 month" : "upgrade to Lifetime"} onto their single active membership.
          </p>
        )}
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
