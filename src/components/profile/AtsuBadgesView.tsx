"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  BookOpen,
  Bug,
  Check,
  Crown,
  Flame,
  Heart,
  Layers,
  MessageSquare,
  Moon,
  Pin,
  PinOff,
  Shield,
  Sparkles,
  Star,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import {
  BADGE_CATALOG,
  BADGE_CATEGORIES,
  BADGE_CATEGORY_LABELS,
  BADGES_SYNC_EVENT,
  MAX_EQUIPPED_BADGES,
  loadEquippedBadgeIds,
  toggleEquippedBadge,
  type BadgeCategory,
  type BadgeIconKey,
  type BadgeItem,
} from "@/lib/badges-store";

type SortMode = "highest" | "rarest" | "recent";

export function BadgeGlyph({
  iconKey,
  className = "h-3.5 w-3.5",
}: {
  iconKey: BadgeIconKey;
  className?: string;
}) {
  switch (iconKey) {
    case "crown":
      return <Crown className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "moon":
      return <Moon className={className} />;
    case "book":
      return <BookOpen className={className} />;
    case "flame":
      return <Flame className={className} />;
    case "message":
      return <MessageSquare className={className} />;
    case "star":
      return <Star className={className} />;
    case "layers":
      return <Layers className={className} />;
    case "bug":
      return <Bug className={className} />;
    case "zap":
      return <Zap className={className} />;
    case "trophy":
      return <Trophy className={className} />;
    case "check":
      return <Check className={className} />;
    case "heart":
      return <Heart className={className} />;
    case "shield":
    default:
      return <Shield className={className} />;
  }
}

/**
 * Inline circular SVG tier progress ring (modeled directly on atsu.moe badge pills).
 */
export function BadgeTierRing({
  tier,
  maxTier,
  color,
  size = 14,
  strokeWidth = 2.2,
}: {
  tier: number;
  maxTier: number;
  color: string;
  size?: number;
  strokeWidth?: number;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, maxTier > 0 ? tier / maxTier : 0));
  const dash = ratio * circumference;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="-rotate-90 shrink-0"
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="rgba(255,255,255,0.18)"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circumference}`}
      />
    </svg>
  );
}

/**
 * Reusable tinted rounded-full badge pill with icon, title, and circular tier ring.
 */
export function AtsuBadgePill({
  badge,
  onClick,
  size = "md",
}: {
  badge: BadgeItem;
  onClick?: () => void;
  size?: "sm" | "md";
}) {
  const Tag = onClick ? "button" : "span";
  const padding = size === "sm" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs";

  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      title={`${badge.title} • Tier ${badge.tier}/${badge.maxTier} (${badge.rarityPct})`}
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold tracking-tight transition-all ${padding} ${
        onClick ? "cursor-pointer hover:brightness-115 active:scale-[0.98]" : ""
      }`}
      style={{
        backgroundColor: `color-mix(in srgb, ${badge.color} 18%, transparent)`,
        border: `1px solid color-mix(in srgb, ${badge.color} 45%, transparent)`,
        color: "#f8fafc",
        boxShadow: `0 0 18px color-mix(in srgb, ${badge.color} 14%, transparent)`,
      }}
    >
      <span style={{ color: badge.color }} className="shrink-0">
        <BadgeGlyph iconKey={badge.iconKey} className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} />
      </span>
      <span className="truncate">{badge.title}</span>
      <BadgeTierRing
        tier={badge.tier}
        maxTier={badge.maxTier}
        color={badge.color}
        size={size === "sm" ? 13 : 14}
      />
    </Tag>
  );
}

/**
 * Badge Detail Modal with large tier emblem, metadata, and 3-column tier progression grid.
 */
export function BadgeDetailModal({
  badge,
  isEquipped,
  onToggleEquip,
  onClose,
}: {
  badge: BadgeItem;
  isEquipped: boolean;
  onToggleEquip: (badge: BadgeItem) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const unlockLabel = useMemo(() => {
    try {
      return new Date(badge.unlockedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return badge.unlockedAt;
    }
  }, [badge.unlockedAt]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${badge.title} badge details`}
    >
      <div
        data-lenis-prevent
        className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-white/15 bg-[var(--surface-2)] p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close badge details"
          className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/5 text-neutral-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Top Emblem Header */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
          <div className="relative grid h-20 w-20 shrink-0 place-items-center mx-auto sm:mx-0">
            <BadgeTierRing
              tier={badge.tier}
              maxTier={badge.maxTier}
              color={badge.color}
              size={80}
              strokeWidth={4.5}
            />
            <div
              className="absolute inset-2 grid place-items-center rounded-full"
              style={{
                backgroundColor: `color-mix(in srgb, ${badge.color} 20%, #0b0b10)`,
                color: badge.color,
                boxShadow: `0 0 28px color-mix(in srgb, ${badge.color} 30%, transparent)`,
              }}
            >
              <BadgeGlyph iconKey={badge.iconKey} className="h-7 w-7" />
            </div>
          </div>

          <div className="min-w-0 flex-1 text-center sm:text-left space-y-1.5">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: `color-mix(in srgb, ${badge.color} 18%, transparent)`,
                  color: badge.color,
                  border: `1px solid color-mix(in srgb, ${badge.color} 35%, transparent)`,
                }}
              >
                {BADGE_CATEGORY_LABELS[badge.category]}
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-mono text-neutral-300">
                {badge.rarityPct}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {badge.title}
            </h2>
            <p className="text-xs text-neutral-400 font-mono">
              Tier {badge.tier} of {badge.maxTier} • Unlocked {unlockLabel}
            </p>
          </div>
        </div>

        <p className="text-sm text-neutral-300 leading-relaxed">{badge.description}</p>

        {/* 3-Column Tier Progression Grid */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
            Tier Progression
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {badge.tiers.map((t) => {
              const isCurrent = t.tier === badge.tier;
              return (
                <div
                  key={t.tier}
                  className="rounded-2xl border p-3 space-y-1.5 transition-colors"
                  style={{
                    borderColor: isCurrent
                      ? `color-mix(in srgb, ${badge.color} 55%, transparent)`
                      : t.achieved
                        ? "rgba(255,255,255,0.14)"
                        : "rgba(255,255,255,0.07)",
                    backgroundColor: isCurrent
                      ? `color-mix(in srgb, ${badge.color} 12%, #0e0e14)`
                      : t.achieved
                        ? "rgba(255,255,255,0.03)"
                        : "rgba(0,0,0,0.3)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase text-neutral-400">
                      Tier {t.tier}
                    </span>
                    {t.achieved ? (
                      <span
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${badge.color} 25%, transparent)`,
                          color: badge.color,
                        }}
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    ) : (
                      <span className="text-[9px] font-mono uppercase text-neutral-600">
                        Locked
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-white">{t.label}</div>
                  <div className="text-[11px] text-neutral-400 leading-snug">{t.requirement}</div>
                  <div className="text-[10px] font-mono text-neutral-500 pt-0.5">{t.rarityPct}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => onToggleEquip(badge)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
              isEquipped
                ? "border border-white/15 bg-white/10 text-white hover:bg-white/15"
                : "bg-purple-600 text-white hover:bg-purple-500"
            }`}
          >
            {isEquipped ? (
              <>
                <PinOff className="h-3.5 w-3.5" />
                Remove from Profile Bar
              </>
            ) : (
              <>
                <Pin className="h-3.5 w-3.5" />
                Pin to Profile Bar
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/10 px-4 py-2 text-xs font-medium text-neutral-300 cursor-pointer transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function AtsuBadgesView({ compact = false }: { compact?: boolean }) {
  const [sortMode, setSortMode] = useState<SortMode>("highest");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | BadgeCategory>("ALL");
  const [equippedIds, setEquippedIds] = useState<string[]>([]);
  const [selectedBadge, setSelectedBadge] = useState<BadgeItem | null>(null);

  useEffect(() => {
    setEquippedIds(loadEquippedBadgeIds());
    const sync = () => setEquippedIds(loadEquippedBadgeIds());
    window.addEventListener(BADGES_SYNC_EVENT, sync);
    return () => window.removeEventListener(BADGES_SYNC_EVENT, sync);
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: BADGE_CATALOG.length };
    for (const c of BADGE_CATEGORIES) {
      counts[c] = BADGE_CATALOG.filter((b) => b.category === c).length;
    }
    return counts;
  }, []);

  const visibleBadges = useMemo(() => {
    const filtered =
      categoryFilter === "ALL"
        ? BADGE_CATALOG
        : BADGE_CATALOG.filter((b) => b.category === categoryFilter);

    return [...filtered].sort((a, b) => {
      if (sortMode === "rarest") {
        return a.rarityNum - b.rarityNum;
      }
      if (sortMode === "recent") {
        return new Date(b.unlockedAt).getTime() - new Date(a.unlockedAt).getTime();
      }
      // highest tier first, then rarest
      if (b.tier !== a.tier) return b.tier - a.tier;
      return a.rarityNum - b.rarityNum;
    });
  }, [categoryFilter, sortMode]);

  const handleToggleEquip = (badge: BadgeItem) => {
    const result = toggleEquippedBadge(badge.id);
    if (result.limitReached) {
      toast.error(`You can pin up to ${MAX_EQUIPPED_BADGES} badges on your profile bar.`);
      return;
    }
    setEquippedIds(result.ids);
    toast.success(
      result.equipped
        ? `Pinned "${badge.title}" to your profile bar`
        : `Unpinned "${badge.title}"`
    );
  };

  return (
    <div className={compact ? "w-full space-y-5" : "min-h-screen pb-24"}>
      <div className={`mx-auto w-full ${compact ? "max-w-[780px]" : "max-w-[780px] px-3 sm:px-5 py-6 sm:py-8"} space-y-5`}>
        {!compact && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Profile
              </Link>
              <div className="flex items-center gap-2.5">
                <Award className="h-6 w-6 text-purple-400" />
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Badges
                </h1>
              </div>
              <p className="text-xs sm:text-sm text-neutral-400">
                Collect tier progress across reading, activity, and community milestones. Pin up to {MAX_EQUIPPED_BADGES} to your profile bar.
              </p>
            </div>
            <span className="rounded-full border border-purple-500/35 bg-purple-500/15 px-3 py-1.5 text-xs font-mono font-semibold text-purple-200">
              {equippedIds.length} / {MAX_EQUIPPED_BADGES} pinned
            </span>
          </div>
        )}

        {/* Controls Bar: Segmented Sort + Category Pills */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex items-center rounded-xl border border-white/10 bg-[var(--surface-1)] p-1">
              {(
                [
                  { id: "highest", label: "Highest" },
                  { id: "rarest", label: "Rarest" },
                  { id: "recent", label: "Recent" },
                ] as Array<{ id: SortMode; label: string }>
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortMode(s.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    sortMode === s.id
                      ? "bg-white/14 text-white shadow-sm"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {compact && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-neutral-400">
                  {equippedIds.length} / {MAX_EQUIPPED_BADGES} pinned
                </span>
                <Link
                  href="/profile/badges"
                  className="text-xs font-semibold text-purple-300 hover:text-purple-200 transition-colors"
                >
                  Open full page →
                </Link>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setCategoryFilter("ALL")}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                categoryFilter === "ALL"
                  ? "border-purple-500/60 bg-purple-500/20 text-white"
                  : "border-white/10 bg-[var(--surface-1)] text-neutral-400 hover:text-white"
              }`}
            >
              All ({categoryCounts.ALL})
            </button>
            {BADGE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  categoryFilter === cat
                    ? "border-purple-500/60 bg-purple-500/20 text-white"
                    : "border-white/10 bg-[var(--surface-1)] text-neutral-400 hover:text-white"
                }`}
              >
                {BADGE_CATEGORY_LABELS[cat]} ({categoryCounts[cat] || 0})
              </button>
            ))}
          </div>
        </div>

        {/* Centered Single-Column Stacked Badge Cards (atsu.moe style) */}
        <div className="space-y-3">
          {visibleBadges.map((badge) => {
            const isEquipped = equippedIds.includes(badge.id);
            return (
              <div
                key={badge.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedBadge(badge)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedBadge(badge);
                  }
                }}
                className="editorial-card group rounded-2xl border border-white/10 bg-[var(--surface-1)] hover:border-primary/40 hover:bg-[var(--surface-2)] transition-all p-4 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AtsuBadgePill badge={badge} />
                    <span className="hidden sm:inline text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                      Tier {badge.tier}/{badge.maxTier}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono text-neutral-400">
                      {badge.rarityPct}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleEquip(badge);
                      }}
                      title={isEquipped ? "Unpin from profile bar" : "Pin to profile bar"}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                        isEquipped
                          ? "border-purple-500/45 bg-purple-500/20 text-purple-200 hover:bg-purple-500/30"
                          : "border-white/10 bg-white/[0.04] text-neutral-400 hover:text-white hover:border-white/25"
                      }`}
                    >
                      {isEquipped ? (
                        <>
                          <Check className="h-3 w-3" />
                          Pinned
                        </>
                      ) : (
                        <>
                          <Pin className="h-3 w-3" />
                          Pin
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <p className="mt-2.5 text-xs sm:text-[13px] text-neutral-400 leading-relaxed">
                  {badge.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {selectedBadge && (
        <BadgeDetailModal
          badge={selectedBadge}
          isEquipped={equippedIds.includes(selectedBadge.id)}
          onToggleEquip={handleToggleEquip}
          onClose={() => setSelectedBadge(null)}
        />
      )}
    </div>
  );
}
