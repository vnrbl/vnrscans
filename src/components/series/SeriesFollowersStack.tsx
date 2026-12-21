"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { isDemoSeriesId } from "@/data/demo-catalog";
import { ElasticStack, ElasticStackItem } from "@/components/ui/elastic-stack";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Users, Search, ExternalLink, X, Crown, Flame, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatAppDate } from "@/lib/date";

export interface SeriesFollower {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  userLevel: number;
  readingStreak: number;
  isVip: boolean;
  createdAt: string;
}

function rankFollowers(list: SeriesFollower[]): SeriesFollower[] {
  return [...list].sort(
    (a, b) =>
      (b.isVip ? 1 : 0) - (a.isVip ? 1 : 0) ||
      b.userLevel - a.userLevel ||
      b.readingStreak - a.readingStreak ||
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

export function useSeriesTopFollowers(seriesId: string, limit = 24) {
  return useQuery({
    queryKey: ["series-followers", seriesId],
    queryFn: async (): Promise<SeriesFollower[]> => {
      if (!seriesId || !isSupabaseConfigured() || isDemoSeriesId(seriesId)) return [];

      const { data: libraryRows, error: libErr } = await supabase
        .from("user_library")
        .select("user_id, created_at")
        .eq("series_id", seriesId)
        .order("created_at", { ascending: false })
        .limit(Math.max(limit, 24));

      if (libErr || !libraryRows || libraryRows.length === 0) return [];

      const userIds = Array.from(new Set(libraryRows.map((r) => r.user_id)));
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, username, display_name, avatar_url, user_level, reading_streak, is_vip, vip_expires_at")
        .in("user_id", userIds);

      const profileMap = new Map((profiles || []).map((p: any) => [p.user_id, p]));
      const now = Date.now();

      const seen = new Set<string>();
      const mapped: SeriesFollower[] = [];
      for (const row of libraryRows) {
        if (seen.has(row.user_id)) continue;
        seen.add(row.user_id);
        const prof: any = profileMap.get(row.user_id);
        const username = prof?.username || "Reader";
        const vipActive =
          Boolean(prof?.is_vip) &&
          (!prof?.vip_expires_at || new Date(prof.vip_expires_at).getTime() > now);
        mapped.push({
          userId: row.user_id,
          username,
          displayName: prof?.display_name?.trim() || username,
          avatarUrl: prof?.avatar_url || null,
          userLevel: Number(prof?.user_level || 1),
          readingStreak: Number(prof?.reading_streak || 0),
          isVip: vipActive,
          createdAt: row.created_at,
        });
      }

      return rankFollowers(mapped);
    },
    enabled: !!seriesId && isSupabaseConfigured() && !isDemoSeriesId(seriesId),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });
}

interface SeriesFollowersStackProps {
  seriesId: string;
  seriesTitle?: string;
  slug?: string;
  followersCount?: number;
  itemSize?: number;
  className?: string;
  showText?: boolean;
}

export function SeriesFollowersStack({
  seriesId,
  seriesTitle = "Series",
  slug,
  followersCount,
  itemSize = 30,
  className,
  showText = true,
}: SeriesFollowersStackProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");

  const followersQ = useSeriesTopFollowers(seriesId, 50);
  const allFollowers = followersQ.data || [];
  const effectiveTotal = typeof followersCount === "number" ? followersCount : allFollowers.length;

  const MAX_VISIBLE = 4;
  const visibleFollowers = useMemo(() => allFollowers.slice(0, MAX_VISIBLE), [allFollowers]);

  const stackItems: ElasticStackItem[] = useMemo(() => {
    return visibleFollowers.map((f) => ({
      id: f.userId,
      name: f.displayName,
      image: f.avatarUrl,
      href: `/user/${f.username}`,
    }));
  }, [visibleFollowers]);

  const remainingCount = Math.max(0, effectiveTotal - visibleFollowers.length);

  const modalFollowers = useMemo(() => {
    if (!filterQuery.trim()) return allFollowers;
    const q = filterQuery.toLowerCase();
    return allFollowers.filter(
      (f) =>
        f.username.toLowerCase().includes(q) ||
        f.displayName.toLowerCase().includes(q)
    );
  }, [allFollowers, filterQuery]);

  if (effectiveTotal === 0 && allFollowers.length === 0) {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-1)]/70 px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)]",
          className
        )}
      >
        <Users className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
        <span>Be the first to follow this series</span>
      </div>
    );
  }

  const previewNames = visibleFollowers.slice(0, 2).map((f) => f.displayName);

  return (
    <>
      <div className={cn("inline-flex items-center gap-2 flex-wrap text-xs font-sans", className)}>
        {showText && (
          <span className="text-[var(--text-muted)] font-medium select-none">
            Followed by
          </span>
        )}

        {stackItems.length > 0 && (
          <ElasticStack
            items={stackItems}
            itemSize={itemSize}
            className="py-0"
            onItemClick={(item) => {
              if (item.href) router.push(item.href);
            }}
          />
        )}

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium transition-colors cursor-pointer hover:underline underline-offset-2 inline-flex items-center gap-1 text-left"
        >
          {previewNames.length > 0 && (
            <span className="text-[var(--text-primary)] font-semibold">
              {previewNames.join(", ")}
            </span>
          )}
          {remainingCount > 0 ? (
            <span>
              &amp; <strong className="text-[var(--text-primary)] font-mono tabular-nums">{remainingCount.toLocaleString()}</strong> {remainingCount === 1 ? "other" : "others"}
            </span>
          ) : visibleFollowers.length > 2 ? (
            <span>
              &amp; <strong className="text-[var(--text-primary)] font-mono tabular-nums">{visibleFollowers.length - 2}</strong> {visibleFollowers.length - 2 === 1 ? "other" : "others"}
            </span>
          ) : null}
          <span className="ml-0.5 text-[10px] font-mono uppercase tracking-wider text-[var(--accent-primary)]">
            Top Followers
          </span>
        </button>
      </div>

      {/* Top Followers Modal Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md w-[calc(100vw-2rem)] max-h-[85dvh] flex flex-col p-0 overflow-hidden bg-[var(--surface-1)] border border-[var(--border-default)] text-[var(--text-primary)] shadow-2xl">
          <DialogHeader className="p-4 pb-3 border-b border-[var(--border-subtle)] flex flex-row items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="h-8 w-8 rounded-full flex items-center justify-center shrink-0 border border-[var(--border-subtle)]"
                style={{ backgroundColor: "color-mix(in srgb, var(--accent-primary) 16%, transparent)" }}
              >
                <Trophy className="h-4 w-4 text-[var(--accent-primary)]" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-bold text-[var(--text-primary)] leading-none">
                  Top Followers
                </DialogTitle>
                <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-1 font-normal">
                  {seriesTitle} • <span className="font-mono tabular-nums">{effectiveTotal.toLocaleString()}</span> total
                </p>
              </div>
            </div>

            {slug && (
              <Link
                href={`/title/${slug}/followers`}
                onClick={() => setModalOpen(false)}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 transition-colors pr-6 shrink-0"
              >
                <span>Full Page</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </DialogHeader>

          {allFollowers.length > 3 && (
            <div className="px-4 pt-3 pb-2 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs">
                <Search className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Search by display name or @username..."
                  className="bg-transparent text-[var(--text-primary)] outline-none w-full placeholder:text-[var(--text-muted)] font-normal"
                />
                {filterQuery && (
                  <button
                    type="button"
                    onClick={() => setFilterQuery("")}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 space-y-1.5" data-lenis-prevent>
            {followersQ.isLoading ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)] font-sans">
                Loading top followers...
              </div>
            ) : modalFollowers.length > 0 ? (
              modalFollowers.map((follower, index) => {
                const rank = index + 1;
                return (
                  <Link
                    key={follower.userId}
                    href={`/user/${follower.username}`}
                    onClick={() => setModalOpen(false)}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-transparent hover:bg-[var(--surface-2)] transition-colors group"
                    style={
                      rank === 1 && !filterQuery.trim()
                        ? { backgroundColor: "color-mix(in srgb, var(--accent-primary) 10%, var(--surface-2))" }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          "w-6 shrink-0 text-center font-mono text-[11px] font-black tabular-nums",
                          rank === 1
                            ? "text-[var(--accent-highlight)]"
                            : rank <= 3
                              ? "text-[var(--accent-primary)]"
                              : "text-[var(--text-muted)]"
                        )}
                      >
                        #{rank}
                      </span>

                      {follower.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={follower.avatarUrl}
                          alt={follower.displayName}
                          className="h-9 w-9 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="h-9 w-9 rounded-full bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-center font-bold text-xs text-[var(--text-secondary)] shrink-0">
                          {follower.displayName.charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {follower.displayName}
                          </span>
                          {follower.isVip && (
                            <span
                              className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase shrink-0"
                              style={{
                                backgroundColor: "color-mix(in srgb, var(--accent-highlight) 18%, transparent)",
                                color: "var(--accent-highlight)",
                              }}
                            >
                              <Crown className="h-2.5 w-2.5" />
                              VIP
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                          @{follower.username} • Lv. {follower.userLevel}
                          {follower.readingStreak > 0 ? ` • ${follower.readingStreak}d` : ""}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 pl-2">
                      <span className="text-[10px] text-[var(--text-muted)] font-mono">
                        {formatAppDate(follower.createdAt)}
                      </span>
                    </div>
                  </Link>
                );
              })
            ) : (
              <div className="py-8 text-center text-xs text-[var(--text-muted)] font-sans">
                {filterQuery ? `No followers matching "${filterQuery}"` : "No followers recorded yet."}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  TopFollowersWidget — Sidebar card listing ranked top 5 followers   */
/* ------------------------------------------------------------------ */

export function TopFollowersWidget({
  seriesId,
  slug,
  followersCount,
}: {
  seriesId: string;
  slug: string;
  followersCount: number;
}) {
  const followersQ = useSeriesTopFollowers(seriesId, 24);
  const topFive = useMemo(() => (followersQ.data || []).slice(0, 5), [followersQ.data]);
  const effectiveTotal = typeof followersCount === "number" ? followersCount : (followersQ.data?.length || 0);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3.5 shadow-md space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="p-1.5 rounded-lg border border-[var(--border-subtle)] shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--accent-primary) 14%, transparent)",
              color: "var(--accent-primary)",
            }}
          >
            <Trophy className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-primary)] truncate">
              Top Followers
            </h3>
            <p className="text-[10px] text-[var(--text-muted)] font-sans tabular-nums">
              {effectiveTotal.toLocaleString()} {effectiveTotal === 1 ? "follower" : "followers"} live
            </p>
          </div>
        </div>

        <Link
          href={`/title/${slug}/followers`}
          className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-primary)] hover:underline shrink-0"
        >
          See All
        </Link>
      </div>

      {followersQ.isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-11 rounded-lg bg-[var(--surface-2)] animate-pulse" />
          ))}
        </div>
      ) : topFive.length > 0 ? (
        <div className="space-y-1.5">
          {topFive.map((follower, index) => {
            const rank = index + 1;
            const isTop = rank === 1;
            return (
              <Link
                key={follower.userId}
                href={`/user/${follower.username}`}
                className="flex items-center justify-between gap-2.5 rounded-xl p-2 border border-transparent hover:bg-[var(--surface-2)] transition-colors group"
                style={
                  isTop
                    ? {
                        backgroundColor: "color-mix(in srgb, var(--accent-primary) 12%, var(--surface-2))",
                      }
                    : undefined
                }
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={cn(
                      "w-5 text-center font-mono text-[11px] font-black tabular-nums shrink-0",
                      isTop
                        ? "text-[var(--accent-highlight)]"
                        : rank <= 3
                          ? "text-[var(--accent-primary)]"
                          : "text-[var(--text-muted)]"
                    )}
                  >
                    #{rank}
                  </span>

                  {follower.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={follower.avatarUrl}
                      alt={follower.displayName}
                      className="h-8 w-8 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="h-8 w-8 rounded-full bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[11px] font-bold text-[var(--text-secondary)] shrink-0">
                      {follower.displayName.charAt(0).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {follower.displayName}
                      </span>
                      {follower.isVip && (
                        <Crown
                          className="h-3 w-3 shrink-0"
                          style={{ color: "var(--accent-highlight)" }}
                        />
                      )}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] truncate font-sans">
                      @{follower.username}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-mono text-[var(--text-secondary)] tabular-nums">
                  {follower.readingStreak > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[var(--accent-secondary)]">
                      <Flame className="h-2.5 w-2.5" />
                      {follower.readingStreak}d
                    </span>
                  )}
                  <span className="rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 font-bold text-[var(--text-primary)]">
                    Lv.{follower.userLevel}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-2)]/50 px-3 py-5 text-center">
          <Users className="h-5 w-5 mx-auto mb-1.5 text-[var(--text-muted)]" />
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">
            No followers yet
          </p>
          <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
            Follow this series to claim #1!
          </p>
        </div>
      )}
    </div>
  );
}

export default SeriesFollowersStack;
