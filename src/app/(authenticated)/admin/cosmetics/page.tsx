"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Award, CheckCircle2, Crown, Lock, Search, Shield, Sparkles, Sun, Moon, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { COSMETIC_CATALOG, RARITY_META, type CosmeticItem } from "@/lib/cosmetics/catalog";
import { ACHIEVEMENT_CATALOG } from "@/lib/achievements/catalog";
import { useRefreshIdentities } from "@/components/cosmetics/Identity";
import { CosmeticThumbnailPreview } from "@/components/cosmetics/CosmeticArt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AuditEntry {
  id: string;
  actor_id: string | null;
  target_user_id: string | null;
  target_username?: string | null;
  target_display_name?: string | null;
  cosmetic_id: string | null;
  action: string;
  reason: string;
  created_at: string;
}

interface UserSearchHit {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  is_vip: boolean | null;
  vip_tier: string | null;
}

type GrantScope = "single" | "collection" | "all";

import PrestigeAdmin from "@/components/cosmetics/PrestigeAdmin";
const GRANTABLE_ITEMS = COSMETIC_CATALOG.filter((c) => c.isActive && c.eligibilityType !== "default");
const COLLECTIONS = Array.from(new Set(GRANTABLE_ITEMS.map((c) => c.collection)));

export default function AdminCosmeticsPage() {
  const [previewMode, setPreviewMode] = useState<"dark" | "light">("dark");
  const [migrationActive, setMigrationActive] = useState<boolean | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);

  const [userQuery, setUserQuery] = useState("");
  const [userHits, setUserHits] = useState<UserSearchHit[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserSearchHit | null>(null);

  const [grantScope, setGrantScope] = useState<GrantScope>("single");
  const [cosmeticId, setCosmeticId] = useState(GRANTABLE_ITEMS[0]?.id || "deco-inkbound");
  const [selectedCollection, setSelectedCollection] = useState(COLLECTIONS[0] || "Inkbound");
  const [action, setAction] = useState<"grant" | "revoke">("grant");
  const [reason, setReason] = useState("");
  const refreshIdentities = useRefreshIdentities();
  const [busy, setBusy] = useState(false);

  const selectedItem = useMemo(
    () => COSMETIC_CATALOG.find((i) => i.id === cosmeticId) || GRANTABLE_ITEMS[0] || COSMETIC_CATALOG[0],
    [cosmeticId],
  );

  const targetIdsForScope = useMemo(() => {
    if (grantScope === "all") return GRANTABLE_ITEMS.map((i) => i.id);
    if (grantScope === "collection") {
      return GRANTABLE_ITEMS.filter((i) => i.collection === selectedCollection).map((i) => i.id);
    }
    return [cosmeticId];
  }, [grantScope, selectedCollection, cosmeticId]);

  const loadAdminData = useCallback(async (q = "") => {
    setSearchingUsers(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) return;
      const url = q.trim()
        ? `/api/admin/cosmetics?q=${encodeURIComponent(q.trim())}`
        : "/api/admin/cosmetics";
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Catalogue unavailable");
      const json = (await res.json()) as {
        migrationActive: boolean;
        auditLogs: AuditEntry[];
        users?: UserSearchHit[];
      };
      setMigrationActive(json.migrationActive);
      setAuditLogs(json.auditLogs || []);
      setUserHits(json.users || []);
    } catch {
      toast.error("Could not verify audit access. Changes are disabled.");
    } finally {
      setSearchingUsers(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAdminData(userQuery);
    }, userQuery ? 250 : 0);
    return () => clearTimeout(timer);
  }, [userQuery, loadAdminData]);

  const handleManualGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser?.user_id) {
      toast.error("Search and select a user first.");
      return;
    }
    if (reason.trim().length < 3) {
      toast.error("Provide a documented audit reason (min 3 characters).");
      return;
    }
    setBusy(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) throw new Error("Sign in as admin.");
      const body =
        grantScope === "single"
          ? { targetUserId: selectedUser.user_id, cosmeticId, action, reason: reason.trim() }
          : { targetUserId: selectedUser.user_id, cosmeticIds: targetIdsForScope, action, reason: reason.trim() };

      const res = await fetch("/api/admin/cosmetics", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        count?: number;
        failed?: Array<{ id: string; error: string }>;
      };
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);

      const userLabel = selectedUser.display_name || `@${selectedUser.username}` || selectedUser.user_id;
      const count = json.count ?? targetIdsForScope.length;
      toast.success(
        `${action === "grant" ? "Granted" : "Revoked"} ${count} item${count === 1 ? "" : "s"} for ${userLabel}.`,
      );
      if (json.failed && json.failed.length > 0) {
        toast.warning(`${json.failed.length} item(s) could not be updated.`);
      }
      refreshIdentities();
      setReason("");
      await loadAdminData(userQuery);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <PrestigeAdmin/>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--accent-text)]" />
            Cosmetics &amp; Achievements Studio
          </h1>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">
            Gift or revoke any single item, full 8-piece set (including paid Dr. Doomsday, VIP, seasonal, and event sets), or the entire catalog to any user for free.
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

        {/* User Search Picker */}
        <div className="space-y-1.5 relative">
          <Label htmlFor="grant-user-search" className="text-xs">
            Search User by Username or Display Name
          </Label>
          {selectedUser ? (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--accent-border)] bg-[var(--surface-2)] px-3 py-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-full overflow-hidden bg-[var(--surface-3)] shrink-0 grid place-items-center text-xs font-bold text-foreground">
                  {selectedUser.avatar_url ? (
                    <img
                      src={selectedUser.avatar_url}
                      alt={selectedUser.display_name || selectedUser.username || "User"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    (selectedUser.display_name || selectedUser.username || "?").slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground flex items-center gap-1.5 truncate">
                    {selectedUser.display_name || selectedUser.username || "Reader"}
                    {selectedUser.is_vip && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-[var(--status-warning)]/20 px-1.5 py-0.5 text-[10px] font-mono text-[var(--status-warning)]">
                        <Crown className="h-2.5 w-2.5" />
                        {selectedUser.vip_tier || "VIP"}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--muted-foreground)] truncate">
                    @{selectedUser.username || "unnamed"} · {selectedUser.user_id.slice(0, 8)}…
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedUser(null);
                  setShowDropdown(true);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] px-2 text-[11px] text-[var(--muted-foreground)] hover:text-foreground cursor-pointer shrink-0"
              >
                <X className="h-3 w-3" />
                Change
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
              <Input
                id="grant-user-search"
                value={userQuery}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 180)}
                onChange={(e) => {
                  setUserQuery(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="Type @username, display name, or UUID..."
                className="pl-8"
                autoComplete="off"
              />
              {showDropdown && (
                <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--popover)] shadow-xl">
                  {searchingUsers ? (
                    <div className="p-3 text-xs text-[var(--muted-foreground)]">Searching users…</div>
                  ) : userHits.length === 0 ? (
                    <div className="p-3 text-xs text-[var(--muted-foreground)]">No users found matching &ldquo;{userQuery}&rdquo;.</div>
                  ) : (
                    userHits.map((u) => (
                      <button
                        key={u.user_id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setSelectedUser(u);
                          setShowDropdown(false);
                        }}
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-[var(--surface-2)] cursor-pointer border-b last:border-b-0 border-[var(--border-subtle)]"
                      >
                        <div className="h-7 w-7 rounded-full overflow-hidden bg-[var(--surface-3)] shrink-0 grid place-items-center text-[10px] font-bold text-foreground">
                          {u.avatar_url ? (
                            <img
                              src={u.avatar_url}
                              alt={u.display_name || u.username || "User"}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            (u.display_name || u.username || "?").slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-foreground truncate flex items-center gap-1.5">
                            {u.display_name || u.username || "Reader"}
                            {u.is_vip && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[var(--status-warning)]/20 px-1 py-0.5 text-[9px] font-mono text-[var(--status-warning)]">
                                <Crown className="h-2.5 w-2.5" />
                                {u.vip_tier || "VIP"}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--muted-foreground)] truncate">
                            @{u.username || "unnamed"}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="grant-scope" className="text-xs">Grant Scope</Label>
            <select
              id="grant-scope"
              value={grantScope}
              onChange={(e) => setGrantScope(e.target.value as GrantScope)}
              className="h-10 w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-foreground"
            >
              <option value="single">Single Item</option>
              <option value="collection">Entire Collection Set</option>
              <option value="all">All Active Cosmetics ({GRANTABLE_ITEMS.length})</option>
            </select>
          </div>

          <div className="space-y-1">
            {grantScope === "collection" ? (
              <>
                <Label htmlFor="grant-collection" className="text-xs">Collection Set</Label>
                <select
                  id="grant-collection"
                  value={selectedCollection}
                  onChange={(e) => setSelectedCollection(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-foreground"
                >
                  {COLLECTIONS.map((col) => (
                    <option key={col} value={col}>
                      {col} ({GRANTABLE_ITEMS.filter((i) => i.collection === col).length})
                    </option>
                  ))}
                </select>
              </>
            ) : grantScope === "all" ? (
              <>
                <Label className="text-xs">Items Included</Label>
                <div className="h-10 flex items-center rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--muted-foreground)]">
                  All {GRANTABLE_ITEMS.length} non-default cosmetics
                </div>
              </>
            ) : (
              <>
                <Label htmlFor="grant-cosmeticId" className="text-xs">Cosmetic Item</Label>
                <select
                  id="grant-cosmeticId"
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
              </>
            )}
          </div>

          <div className="space-y-1">
            <Label htmlFor="grant-action" className="text-xs">Action</Label>
            <select
              id="grant-action"
              value={action}
              onChange={(e) => setAction(e.target.value as "grant" | "revoke")}
              className="h-10 w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-foreground"
            >
              <option value="grant">Grant Ownership</option>
              <option value="revoke">Revoke Ownership</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="grant-reason" className="text-xs">Mandatory Reason</Label>
            <Input
              id="grant-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Community event winner"
              required
              minLength={3}
            />
          </div>
        </div>

        {grantScope === "single" && selectedItem && (
          <div className="flex flex-wrap items-center gap-6 py-2">
            <div data-tone={previewMode} className="grid h-40 w-56 place-items-center rounded-xl bg-[var(--folio)] text-[var(--foil)]">
              <CosmeticThumbnailPreview item={selectedItem} mode={previewMode} />
            </div>
            <div>
              <strong className="text-foreground">{selectedItem.name}</strong>
              <p className="text-xs text-[var(--muted-foreground)]">{selectedItem.collection} · {selectedItem.id}</p>
            </div>
          </div>
        )}

        <Button type="submit" disabled={busy || !migrationActive || !selectedUser} size="sm">
          {busy
            ? "Recording..."
            : `${action === "grant" ? "Grant" : "Revoke"} ${targetIdsForScope.length} Item${targetIdsForScope.length === 1 ? "" : "s"}`}
        </Button>
      </form>

      {/* Cosmetic Catalog Preview Grid */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-foreground">
          Collection library ({COSMETIC_CATALOG.length} items)
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {COSMETIC_CATALOG.map((item: CosmeticItem) => {
            const r = RARITY_META[item.rarity];
            return (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3 space-y-2"
              >
                <div data-tone={previewMode} style={{ backgroundColor: "var(--folio)", color: "var(--foil)" }} className="flex h-44 items-center justify-center rounded-lg p-3">
                  <CosmeticThumbnailPreview item={item} mode={previewMode} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    className="text-left text-sm font-semibold text-foreground hover:underline cursor-pointer"
                    onClick={() => {
                      setGrantScope("single");
                      setCosmeticId(item.id);
                    }}
                  >
                    {item.name}
                  </button>
                  {item.eligibilityType === "vip" ? (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--status-warning)]" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--status-success)]" />
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{item.collection} · {item.unlockHint}</p>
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
                <td className="px-4 py-2.5 font-medium text-foreground">
                  <img className="inline mr-2" alt="" width={34} height={34} src={"/cosmetics/svg/achievement-" + a.slug + "-compact.svg"} />
                  {a.name}
                </td>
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
                  <strong>{l.action.toUpperCase()}</strong> {l.cosmetic_id}
                  {(l.target_display_name || l.target_username) && (
                    <span className="text-[var(--muted-foreground)]">
                      {" "}→ {l.target_display_name || l.target_username}
                      {l.target_username ? ` (@${l.target_username})` : ""}
                    </span>
                  )}
                  {" "}— {l.reason}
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
