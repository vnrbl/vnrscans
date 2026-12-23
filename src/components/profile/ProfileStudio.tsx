"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  Check,
  Crown,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Moon,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  COSMETIC_CATALOG,
  COSMETIC_MAP,
  DEFAULT_EQUIPPED_COSMETICS,
  RARITY_META,
  VIP_TIER_META,
  type CosmeticItem,
  type CosmeticRarity,
  type CosmeticSlot,
  type EquippedCosmeticsState,
  type VipTierId,
} from "@/lib/cosmetics/catalog";
import {
  ACHIEVEMENT_CATALOG,
  type EvaluatedAchievement,
  type VerifiedProgressionStats,
} from "@/lib/achievements/catalog";
import {
  AchievementBadgeMedallion,
  AvatarWithDecoration,
  CosmeticTagChip,
  CosmeticThumbnailPreview,
  CosmeticTitleLine,
  NameplateBanner,
  ProfileFrameShell,
  StaffRoleChip,
  StyledDisplayName,
} from "@/components/cosmetics/CosmeticArt";
import { cn } from "@/lib/utils";

type StudioTab =
  | "all"
  | CosmeticSlot
  | "owned"
  | "achievements"
  | "vip";

interface EnrichedCosmetic extends CosmeticItem {
  eligible: boolean;
  reason: string;
  source: string | null;
}

interface StudioApiPayload {
  userId: string;
  migrationActive: boolean;
  vip: { isVip: boolean; tier: VipTierId | null; expiresAt: string | null };
  stats: VerifiedProgressionStats;
  equipped: EquippedCosmeticsState;
  strippedOnLoad: string[];
  catalog: EnrichedCosmetic[];
  achievements: EvaluatedAchievement[];
  roles: string[];
}

const STUDIO_TABS: Array<{ id: StudioTab; label: string }> = [
  { id: "all", label: "All" },
  { id: "avatar_decoration", label: "Decorations" },
  { id: "profile_frame", label: "Frames" },
  { id: "nameplate", label: "Nameplates" },
  { id: "name_style", label: "Name Styles" },
  { id: "tag", label: "Tags" },
  { id: "title", label: "Titles" },
  { id: "profile_effect", label: "Effects" },
  { id: "owned", label: "Owned" },
  { id: "achievements", label: "Achievements" },
  { id: "vip", label: "VIP Sets" },
];

const SLOT_TO_FIELD: Partial<Record<CosmeticSlot, keyof EquippedCosmeticsState>> = {
  avatar_decoration: "avatarDecorationId",
  profile_frame: "profileFrameId",
  nameplate: "nameplateId",
  name_style: "nameStyleId",
  tag: "tagId",
  title: "titleId",
  profile_effect: "profileEffectId",
};

export function ProfileStudio({
  displayName = "Reader",
  username = "reader",
  avatarUrl,
  onSaved,
}: {
  displayName?: string;
  username?: string;
  avatarUrl?: string | null;
  onSaved?: (equipped: EquippedCosmeticsState) => void;
}) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [data, setData] = useState<StudioApiPayload | null>(null);
  const [draft, setDraft] = useState<EquippedCosmeticsState>(DEFAULT_EQUIPPED_COSMETICS);
  const [savedSnapshot, setSavedSnapshot] = useState<EquippedCosmeticsState>(
    DEFAULT_EQUIPPED_COSMETICS
  );
  const [tab, setTab] = useState<StudioTab>("all");
  const [search, setSearch] = useState("");
  const [rarityFilter, setRarityFilter] = useState<"all" | CosmeticRarity>("all");
  const [ownershipFilter, setOwnershipFilter] = useState<"all" | "owned" | "locked" | "vip">("all");
  const [previewMode, setPreviewMode] = useState<"dark" | "light">("dark");

  const loadState = async () => {
    setLoading(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) {
        setData(null);
        setLoading(false);
        return;
      }
      const res = await fetch("/api/cosmetics/me", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const payload = (await res.json()) as StudioApiPayload;
      setData(payload);
      setDraft(payload.equipped);
      setSavedSnapshot(payload.equipped);
      if (payload.strippedOnLoad.length > 0) {
        toast.info("Expired or ineligible cosmetics were reset to safe defaults.");
      }
    } catch {
      toast.error("Could not load verified cosmetics inventory.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id) {
      void loadState();
    } else {
      setLoading(false);
    }
  }, [user?.id]);

  const handleSyncProgress = async () => {
    setSyncing(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) return;
      const res = await fetch("/api/cosmetics/sync-progress", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      const payload = (await res.json()) as {
        newlyUnlocked: Array<{ name: string }>;
        state: StudioApiPayload;
      };
      setData(payload.state);
      if (payload.newlyUnlocked.length > 0) {
        toast.success(`Unlocked ${payload.newlyUnlocked.length} achievement(s)!`);
      } else {
        toast.success("Progress synced from verified reading records.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) throw new Error("Sign in to save cosmetics.");

      const res = await fetch("/api/cosmetics/equip", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(draft),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        equipped?: EquippedCosmeticsState;
      };
      if (!res.ok || !json.equipped) {
        throw new Error(json.error || "Cannot equip ineligible cosmetic.");
      }
      setSavedSnapshot(json.equipped);
      setDraft(json.equipped);
      onSaved?.(json.equipped);
      toast.success("Profile Studio saved to database.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const catalogList: EnrichedCosmetic[] = useMemo(() => {
    if (data?.catalog) return data.catalog;
    return COSMETIC_CATALOG.map((c) => ({
      ...c,
      eligible: c.eligibilityType === "default",
      reason: c.eligibilityType === "default" ? "default" : "locked",
      source: c.eligibilityType === "default" ? "default" : null,
    }));
  }, [data]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogList.filter((item) => {
      if (tab === "owned" && !item.eligible) return false;
      if (tab === "vip" && item.eligibilityType !== "vip") return false;
      if (
        tab !== "all" &&
        tab !== "owned" &&
        tab !== "vip" &&
        tab !== "achievements" &&
        item.slot !== tab
      ) {
        return false;
      }
      if (rarityFilter !== "all" && item.rarity !== rarityFilter) return false;
      if (ownershipFilter === "owned" && !item.eligible) return false;
      if (ownershipFilter === "locked" && item.eligible) return false;
      if (ownershipFilter === "vip" && item.eligibilityType !== "vip") return false;
      if (q) {
        const hay = `${item.name} ${item.collection} ${item.description} ${item.unlockHint}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalogList, tab, rarityFilter, ownershipFilter, search]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(savedSnapshot);
  const canSaveDraft = useMemo(() => {
    const check = (id: string | null) => {
      if (!id) return true;
      const found = catalogList.find((c) => c.id === id);
      return Boolean(found?.eligible);
    };
    return (
      check(draft.avatarDecorationId) &&
      check(draft.profileFrameId) &&
      check(draft.nameplateId) &&
      check(draft.nameStyleId) &&
      check(draft.tagId) &&
      check(draft.titleId) &&
      check(draft.profileEffectId)
    );
  }, [draft, catalogList]);

  const previewSurface = previewMode === "light" ? "#F7F5F0" : "#0D0E11";
  const previewCardBg = previewMode === "light" ? "#FFFFFF" : "#14161B";
  const previewFg = previewMode === "light" ? "#18191D" : "#F2F3F5";
  const previewMuted = previewMode === "light" ? "#595E6B" : "#969DAB";
  const previewBorder = previewMode === "light" ? "#D8D1C5" : "#2A2F3A";

  const equipOrPreview = (item: EnrichedCosmetic) => {
    if (item.slot === "achievement_badge") {
      setDraft((prev) => {
        const exists = prev.featuredBadgeIds.includes(item.id);
        return {
          ...prev,
          featuredBadgeIds: exists
            ? prev.featuredBadgeIds.filter((id) => id !== item.id)
            : [...prev.featuredBadgeIds.slice(0, 5), item.id],
        };
      });
      return;
    }
    const field = SLOT_TO_FIELD[item.slot];
    if (!field) return;
    setDraft((prev) => ({
      ...prev,
      [field]: prev[field] === item.id ? (DEFAULT_EQUIPPED_COSMETICS[field] as never) : item.id,
    }));
  };

  const isSelected = (item: EnrichedCosmetic): boolean => {
    if (item.slot === "achievement_badge") return draft.featuredBadgeIds.includes(item.id);
    const field = SLOT_TO_FIELD[item.slot];
    return field ? draft[field] === item.id : false;
  };

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-4">
        <div>
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
            Profile Studio
          </h2>
          <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
            Preview any collectible safely without granting ownership. Saves are validated server-side against your real unlocks and VIP tier.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode((m) => (m === "dark" ? "light" : "dark"))}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-medium text-foreground cursor-pointer"
          >
            {previewMode === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {previewMode === "dark" ? "Light Preview" : "Dark Preview"}
          </button>
          {user && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncProgress()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-medium text-foreground cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin")} />
              Sync Progress
            </button>
          )}
        </div>
      </div>

      {/* Live Preview Stage */}
      <div
        className="rounded-xl border p-4 sm:p-6 space-y-4 transition-colors"
        style={{ backgroundColor: previewSurface, borderColor: previewBorder }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider" style={{ color: previewMuted }}>
          <span>Live Profile Preview ({previewMode} surface)</span>
          {!canSaveDraft && (
            <span className="rounded border border-[var(--status-warning)]/60 bg-[var(--status-warning)]/15 px-2 py-0.5 text-[var(--status-warning)]">
              Previewing locked item — unlock to save
            </span>
          )}
        </div>

        <ProfileFrameShell frameId={draft.profileFrameId} effectId={draft.profileEffectId}>
          <div
            className="rounded-2xl border p-5 space-y-4"
            style={{ backgroundColor: previewCardBg, borderColor: previewBorder }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <AvatarWithDecoration decorationId={draft.avatarDecorationId} size={76}>
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center text-lg font-bold"
                    style={{
                      backgroundColor: previewMode === "light" ? "#EFECE5" : "#1C1F26",
                      color: previewFg,
                    }}
                  >
                    {displayName.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </AvatarWithDecoration>

              <NameplateBanner nameplateId={draft.nameplateId} mode={previewMode} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StyledDisplayName
                    name={displayName}
                    styleId={draft.nameStyleId}
                    mode={previewMode}
                    className="text-xl leading-tight"
                  />
                  {data?.roles?.map((r) => (
                    <StaffRoleChip key={r} role={r} />
                  ))}
                  <CosmeticTagChip tagId={draft.tagId} />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs" style={{ color: previewMuted }}>
                  <CosmeticTitleLine titleId={draft.titleId} />
                  <span className="font-mono">@{username}</span>
                </div>
              </NameplateBanner>
            </div>

            {!draft.hideOptionalBadges && draft.featuredBadgeIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {draft.featuredBadgeIds.map((id) => {
                  const item = COSMETIC_MAP.get(id);
                  if (!item) return null;
                  return (
                    <AchievementBadgeMedallion
                      key={id}
                      rarity={item.rarity}
                      name={item.name}
                      svgOverride={item.assetSvg}
                      size={30}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </ProfileFrameShell>

        {/* Compact Comment & Leaderboard Row Previews */}
        <div className="grid gap-3 md:grid-cols-2">
          <div
            className="rounded-lg border p-3 flex items-center gap-3"
            style={{ backgroundColor: previewCardBg, borderColor: previewBorder }}
          >
            <AvatarWithDecoration decorationId={draft.avatarDecorationId} size={34} staticOnly>
              <div
                className="flex h-full w-full items-center justify-center text-[10px] font-bold"
                style={{ backgroundColor: previewSurface, color: previewFg }}
              >
                {displayName.slice(0, 2).toUpperCase()}
              </div>
            </AvatarWithDecoration>
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: previewMuted }}>
                Comment Row (Static)
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <StyledDisplayName
                  name={displayName}
                  styleId={draft.nameStyleId}
                  mode={previewMode}
                  className="text-xs"
                />
                <CosmeticTagChip tagId={draft.tagId} />
              </div>
            </div>
          </div>

          <div
            className="rounded-lg border p-3 flex items-center justify-between gap-3"
            style={{ backgroundColor: previewCardBg, borderColor: previewBorder }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono text-xs font-semibold tabular-nums" style={{ color: previewMuted }}>
                #1
              </span>
              <AvatarWithDecoration decorationId={draft.avatarDecorationId} size={32} staticOnly>
                <div
                  className="flex h-full w-full items-center justify-center text-[10px] font-bold"
                  style={{ backgroundColor: previewSurface, color: previewFg }}
                >
                  {displayName.slice(0, 2).toUpperCase()}
                </div>
              </AvatarWithDecoration>
              <StyledDisplayName
                name={displayName}
                styleId={draft.nameStyleId}
                mode={previewMode}
                className="text-xs truncate"
              />
            </div>
            <span className="font-mono text-[11px] tabular-nums shrink-0" style={{ color: previewMuted }}>
              {data?.stats?.dataAvailable ? `${data.stats.uniqueChapters} chs` : "—"}
            </span>
          </div>
        </div>

        {/* Save / Reset Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: previewMuted }}>
            <input
              type="checkbox"
              checked={draft.hideOptionalBadges}
              onChange={(e) => setDraft((p) => ({ ...p, hideOptionalBadges: e.target.checked }))}
            />
            Hide optional achievement badges publicly
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDraft(savedSnapshot)}
              disabled={!dirty}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-medium text-foreground cursor-pointer disabled:opacity-40"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_EQUIPPED_COSMETICS)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-medium text-foreground cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Default
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!user || !dirty || !canSaveDraft || saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground cursor-pointer disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Apply Equipped"}
            </button>
          </div>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-3">
        {STUDIO_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              tab === t.id
                ? "bg-primary text-primary-foreground"
                : "bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Achievements Tab */}
      {tab === "achievements" ? (
        <div className="space-y-4">
          {data?.stats && !data.stats.dataAvailable && (
            <div className="rounded-lg border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 p-3 text-xs text-foreground">
              Verified reading history is currently unavailable or processing. Zero values are not fabricated.
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(data?.achievements ??
              ACHIEVEMENT_CATALOG.map((def) => ({
                definition: def,
                unlocked: false,
                unlockedAt: null,
                progressPct: 0,
                criteria: [],
                newlyUnlocked: false,
                measuredRarityPct: null,
              }))
            ).map((a) => {
              const rMeta = RARITY_META[a.definition.rarity];
              return (
                <div
                  key={a.definition.slug}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    <AchievementBadgeMedallion
                      rarity={a.definition.rarity}
                      name={a.definition.name}
                      size={40}
                      locked={!a.unlocked}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-semibold text-foreground">{a.definition.name}</span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase"
                          style={{ color: rMeta.color, backgroundColor: `color-mix(in srgb, ${rMeta.color} 16%, transparent)` }}
                        >
                          {rMeta.label}
                        </span>
                        {a.definition.isLegacy && (
                          <span className="rounded bg-[var(--surface-3)] px-1.5 py-0.5 text-[9px] font-mono uppercase text-[var(--muted-foreground)]">
                            Legacy v1
                          </span>
                        )}
                        {a.definition.catalogStatus === "future_catalog" && (
                          <span className="rounded bg-[var(--surface-3)] px-1.5 py-0.5 text-[9px] font-mono uppercase text-[var(--muted-foreground)]">
                            Future Catalog
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                        {a.definition.description}
                      </p>
                    </div>
                  </div>

                  {/* Real Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono text-[var(--muted-foreground)] tabular-nums">
                      <span>{a.unlocked ? "Unlocked" : `${a.progressPct}%`}</span>
                      <span>
                        {a.measuredRarityPct !== null
                          ? `${a.measuredRarityPct}% of readers`
                          : rMeta.label}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-3)]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${a.progressPct}%`, backgroundColor: rMeta.color }}
                      />
                    </div>
                  </div>

                  {a.criteria.length > 0 && (
                    <div className="space-y-0.5 text-[11px] text-[var(--muted-foreground)]">
                      {a.criteria.map((c) => (
                        <div key={c.key} className="flex justify-between tabular-nums">
                          <span>{c.label}</span>
                          <span className={c.met ? "text-[var(--status-success)] font-medium" : ""}>
                            {c.current} / {c.target}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {tab === "vip" && (
            <div className="grid gap-3 md:grid-cols-3">
              {(["supporter", "empress", "founder"] as VipTierId[]).map((tid) => {
                const m = VIP_TIER_META[tid];
                const active = data?.vip?.tier === tid;
                return (
                  <div
                    key={tid}
                    className="rounded-xl border p-4 space-y-2"
                    style={{
                      borderColor: m.accent,
                      backgroundColor: `color-mix(in srgb, ${m.accent} 10%, var(--surface-1))`,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider" style={{ color: m.accent }}>
                        {m.dbName}
                      </span>
                      {active && (
                        <span className="rounded bg-[var(--status-success)]/20 px-1.5 py-0.5 text-[9px] font-mono font-bold text-[var(--status-success)]">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-foreground">{m.collectionName}</div>
                    <p className="text-xs text-[var(--muted-foreground)]">{m.description}</p>
                    <Link
                      href="/vip"
                      className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                      style={{ color: m.accent }}
                    >
                      <Crown className="h-3.5 w-3.5" />
                      {active ? "Manage Membership" : "View VIP Tier"}
                    </Link>
                  </div>
                );
              })}
            </div>
          )}

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cosmetics or collection..."
                className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-1)] pl-9 pr-3 text-xs text-foreground"
              />
            </div>
            <select
              value={rarityFilter}
              onChange={(e) => setRarityFilter(e.target.value as "all" | CosmeticRarity)}
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2.5 text-xs text-foreground"
              aria-label="Filter by rarity"
            >
              <option value="all">All Rarities</option>
              <option value="common">Common</option>
              <option value="uncommon">Uncommon</option>
              <option value="rare">Rare</option>
              <option value="epic">Epic</option>
              <option value="legendary">Legendary</option>
              <option value="mythic">Mythic</option>
            </select>
            <select
              value={ownershipFilter}
              onChange={(e) => setOwnershipFilter(e.target.value as "all" | "owned" | "locked" | "vip")}
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2.5 text-xs text-foreground"
              aria-label="Filter by ownership"
            >
              <option value="all">All Sources</option>
              <option value="owned">Owned / Eligible</option>
              <option value="locked">Locked</option>
              <option value="vip">VIP Exclusive</option>
            </select>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[var(--muted-foreground)]">
              Loading verified inventory...
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredItems.map((item) => {
                const selected = isSelected(item);
                const rMeta = RARITY_META[item.rarity];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => equipOrPreview(item)}
                    className={cn(
                      "flex flex-col gap-2.5 rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                      selected
                        ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-soft)] bg-[var(--surface-2)]"
                        : "border-[var(--border)] bg-[var(--surface-1)] hover:border-[var(--border-strong)]"
                    )}
                  >
                    <div className="flex h-20 items-center justify-center rounded-lg bg-[var(--surface-2)] p-2">
                      <CosmeticThumbnailPreview item={item} mode={previewMode} />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-xs font-semibold text-foreground">{item.name}</span>
                        {item.eligible ? (
                          selected ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
                          ) : (
                            <span className="text-[9px] font-mono uppercase text-[var(--status-success)]">
                              Owned
                            </span>
                          )
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--muted-foreground)]" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] font-mono">
                        <span style={{ color: rMeta.color }}>{rMeta.label}</span>
                        <span className="text-[var(--muted-foreground)]">·</span>
                        <span className="truncate text-[var(--muted-foreground)]">{item.collection}</span>
                      </div>
                      <p className="text-[11px] text-[var(--muted-foreground)] line-clamp-2">
                        {item.eligible ? item.description : item.unlockHint}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {!user && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-4 text-xs text-[var(--muted-foreground)] flex items-center justify-between gap-3">
              <span>Sign in to save equipped cosmetics and unlock achievement rewards.</span>
              <Link href="/auth" className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground">
                Sign In
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
