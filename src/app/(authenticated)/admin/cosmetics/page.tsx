"use client";

import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, Lock, Shield, Sparkles, Sun, Moon } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { COSMETIC_CATALOG, RARITY_META, type CosmeticItem } from "@/lib/cosmetics/catalog";
import { ACHIEVEMENT_CATALOG, REAL_CATALOG_BASELINE } from "@/lib/achievements/catalog";
import { CosmeticThumbnailPreview } from "@/components/cosmetics/CosmeticArt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AuditEntry {
  id: string;
  actor_id: string | null;
  target_user_id: string | null;
  cosmetic_id: string | null;
  action: string;
  reason: string;
  created_at: string;
}

export default function AdminCosmeticsPage() {
  const [previewMode, setPreviewMode] = useState<"dark" | "light">("dark");
  const [migrationActive, setMigrationActive] = useState<boolean | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [targetUserId, setTargetUserId] = useState("");
  const [cosmeticId, setCosmeticId] = useState(COSMETIC_CATALOG[5]?.id || "deco-inkbound");
  const [action, setAction] = useState<"grant" | "revoke">("grant");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const loadAdminData = async () => {
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) return;
      const res = await fetch("/api/admin/cosmetics", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        migrationActive: boolean;
        auditLogs: AuditEntry[];
      };
      setMigrationActive(json.migrationActive);
      setAuditLogs(json.auditLogs || []);
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    void loadAdminData();
  }, []);

  const handleManualGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      toast.error("Provide a documented audit reason (min 3 characters).");
      return;
    }
    setBusy(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) throw new Error("Sign in as admin.");
      const res = await fetch("/api/admin/cosmetics", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ targetUserId: targetUserId.trim(), cosmeticId, action, reason: reason.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      toast.success(`Audited ${action} recorded for ${cosmeticId}.`);
      setReason("");
      await loadAdminData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--accent-text)]" />
            Cosmetics &amp; Achievements Studio
          </h1>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">
            Inspect the canonical catalog, rebalanced v2 achievements (calibrated to {REAL_CATALOG_BASELINE.seriesTotal} series / {REAL_CATALOG_BASELINE.chaptersPublished} chapters), and record audited grants.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPreviewMode((m) => (m === "dark" ? "light" : "dark"))}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 text-xs font-medium text-foreground cursor-pointer self-start"
        >
          {previewMode === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          {previewMode === "dark" ? "Light Preview" : "Dark Preview"}
        </button>
      </div>

      {migrationActive === false && (
        <div className="rounded-xl border border-[var(--status-warning)]/50 bg-[var(--status-warning)]/10 p-4 text-xs text-foreground">
          <strong>Migration pending:</strong> Apply{" "}
          <code className="font-mono">supabase/migrations/20261224100000_collectible_cosmetics_and_achievements.sql</code>{" "}
          after staging review to enable persistent audit logs and normalized entitlement ledger tables. Live read-only eligibility checks are already active.
        </div>
      )}

      {/* Audited Manual Grant / Revoke */}
      <form
        onSubmit={(e) => void handleManualGrant(e)}
        className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Shield className="h-4 w-4 text-[var(--status-info)]" />
          Audited Manual Grant / Revoke (Admin Only)
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Target User UUID</Label>
            <Input
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              placeholder="00000000-0000-..."
              required
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Cosmetic Item</Label>
            <select
              value={cosmeticId}
              onChange={(e) => setCosmeticId(e.target.value)}
              className="h-10 w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-foreground"
            >
              {COSMETIC_CATALOG.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.slot})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Action</Label>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as "grant" | "revoke")}
              className="h-10 w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-foreground"
            >
              <option value="grant">Grant Ownership</option>
              <option value="revoke">Revoke Ownership</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Mandatory Reason</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Community event winner"
              required
              minLength={3}
            />
          </div>
        </div>
        <Button type="submit" disabled={busy || !targetUserId.trim()} size="sm">
          {busy ? "Recording..." : "Submit Audited Change"}
        </Button>
      </form>

      {/* Cosmetic Catalog Preview Grid */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-foreground">
          Canonical Collectible Catalog ({COSMETIC_CATALOG.length} items)
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {COSMETIC_CATALOG.map((item: CosmeticItem) => {
            const r = RARITY_META[item.rarity];
            return (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3 space-y-2"
              >
                <div className="flex h-20 items-center justify-center rounded-lg bg-[var(--surface-2)] p-2">
                  <CosmeticThumbnailPreview item={item} mode={previewMode} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-foreground">{item.name}</span>
                  {item.eligibilityType === "vip" ? (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--status-warning)]" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--status-success)]" />
                  )}
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span style={{ color: r.color }}>{r.label}</span>
                  <span className="text-[var(--muted-foreground)]">{item.eligibilityType}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Achievement v2 Table */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] overflow-x-auto">
        <div className="p-4 border-b border-[var(--border)] flex items-center gap-2 text-sm font-bold text-foreground">
          <Award className="h-4 w-4 text-[var(--accent-text)]" />
          Achievement Definitions ({ACHIEVEMENT_CATALOG.length})
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-[var(--surface-2)] text-[var(--muted-foreground)] font-mono uppercase text-[10px]">
            <tr>
              <th className="px-4 py-2.5">Name</th>
              <th className="px-4 py-2.5">Rarity</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Version</th>
              <th className="px-4 py-2.5">Condition</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {ACHIEVEMENT_CATALOG.map((a) => (
              <tr key={a.slug}>
                <td className="px-4 py-2.5 font-medium text-foreground">{a.name}</td>
                <td className="px-4 py-2.5 font-mono" style={{ color: RARITY_META[a.rarity].color }}>
                  {RARITY_META[a.rarity].label}
                </td>
                <td className="px-4 py-2.5 font-mono text-[var(--muted-foreground)]">{a.catalogStatus}</td>
                <td className="px-4 py-2.5 font-mono tabular-nums">v{a.ruleVersion}</td>
                <td className="px-4 py-2.5 text-[var(--muted-foreground)]">{a.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Audit Log */}
      {auditLogs.length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-2">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Recent Audit Log
          </h3>
          <div className="space-y-1.5 text-xs">
            {auditLogs.map((l) => (
              <div key={l.id} className="flex flex-wrap justify-between gap-2 border-b border-[var(--border)] pb-1.5">
                <span className="text-foreground">
                  <strong>{l.action.toUpperCase()}</strong> {l.cosmetic_id} — {l.reason}
                </span>
                <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
                  {new Date(l.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
