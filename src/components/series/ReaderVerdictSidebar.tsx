"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ThumbsUp, Minus, ArrowRight } from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { isDemoSeriesId } from "@/data/demo-catalog";
import { PRAISE_TAGS, COMPLAINT_TAGS, parseReviewTags } from "@/lib/review-tags";

interface GenreLite {
  id?: string;
  name?: string;
  slug?: string;
}

interface ReaderVerdictSidebarProps {
  seriesId: string;
  slug: string;
  seriesTitle: string;
  seriesType?: string | null;
  genres?: GenreLite[];
  onJumpToReviews: (reviewId?: string) => void;
}

interface VerdictReview {
  id: string;
  userId: string;
  authorName: string;
  rating: number | null;
  body: string;
  reactions: number;
  tagIds: string[];
  createdAt: string;
}

interface CollectionCard {
  id: string;
  name: string;
  creator: string;
  count: number;
  covers: string[];
  href: string;
  kind: "user" | "curated";
}

function getVerdictLabel(pct: number, total: number): string {
  if (total === 0) return "No ratings yet";
  if (pct >= 80) return "Positive";
  if (pct >= 65) return "Mostly positive";
  if (pct >= 45) return "Mixed";
  return "Critical";
}

function formatTypePlural(raw?: string | null): string {
  const t = String(raw || "series").toLowerCase();
  if (t === "manhwa") return "manhwa";
  if (t === "manhua") return "manhua";
  if (t === "manga") return "manga";
  if (t === "novel") return "novels";
  return "series";
}

export function ReaderVerdictSidebar({
  seriesId,
  slug,
  seriesTitle,
  seriesType,
  genres = [],
  onJumpToReviews,
}: ReaderVerdictSidebarProps) {
  const isLive = Boolean(seriesId) && isSupabaseConfigured() && !isDemoSeriesId(seriesId);

  const verdictQ = useQuery({
    queryKey: ["reader-verdict", seriesId],
    enabled: isLive,
    staleTime: 1000 * 30,
    queryFn: async () => {
      const [ratingsRes, commentsRes] = await Promise.all([
        supabase
          .from("ratings")
          .select("user_id, rating")
          .eq("series_id", seriesId),
        (supabase.from("comments") as any)
          .select("id, user_id, content, created_at")
          .eq("series_id", seriesId)
          .is("chapter_id", null)
          .is("parent_id", null)
          .eq("is_hidden", false)
          .order("created_at", { ascending: false })
          .limit(200),
      ]);

      const ratingRows = (ratingsRes.data ?? []) as Array<{ user_id: string; rating: number }>;
      const ratingByUser = new Map<string, number>();
      const histogram = new Array<number>(10).fill(0);
      let recommended = 0;
      let mixed = 0;
      let notRecommended = 0;

      for (const r of ratingRows) {
        const rawNum = Number(r.rating);
        if (!Number.isFinite(rawNum) || rawNum <= 0) continue;
        const val = Math.max(1, Math.min(10, Math.round(rawNum)));
        ratingByUser.set(r.user_id, val);
        histogram[val - 1] += 1;
        if (val >= 7) recommended += 1;
        else if (val >= 5) mixed += 1;
        else notRecommended += 1;
      }

      const rawComments = ((commentsRes.data ?? []) as Array<{
        id: string;
        user_id: string;
        content: string;
        created_at: string;
      }>).filter((c) => !c.content?.startsWith("[RECOMMENDATION:"));

      const userIds = Array.from(new Set(rawComments.map((c) => c.user_id).filter(Boolean)));
      const commentIds = rawComments.map((c) => c.id);

      const [profilesRes, reactionsRes] = await Promise.all([
        userIds.length > 0
          ? supabase
              .from("profiles")
              .select("user_id, display_name, username")
              .in("user_id", userIds.slice(0, 100))
          : Promise.resolve({ data: [] as Array<{ user_id: string; display_name?: string | null; username?: string | null }> }),
        commentIds.length > 0
          ? (supabase.from("comment_reactions") as any)
              .select("comment_id")
              .in("comment_id", commentIds.slice(0, 200))
          : Promise.resolve({ data: [] as Array<{ comment_id: string }> }),
      ]);

      const nameMap = new Map<string, string>();
      for (const p of (profilesRes.data ?? []) as Array<{
        user_id: string;
        display_name?: string | null;
        username?: string | null;
      }>) {
        nameMap.set(p.user_id, p.display_name || p.username || "Reader");
      }

      const reactionCounts = new Map<string, number>();
      for (const rx of (reactionsRes.data ?? []) as Array<{ comment_id: string }>) {
        reactionCounts.set(rx.comment_id, (reactionCounts.get(rx.comment_id) || 0) + 1);
      }

      const tagCounts = new Map<string, number>();
      const reviews: VerdictReview[] = rawComments.map((c) => {
        const parsed = parseReviewTags(c.content);
        for (const tid of parsed.tagIds) {
          tagCounts.set(tid, (tagCounts.get(tid) || 0) + 1);
        }
        return {
          id: c.id,
          userId: c.user_id,
          authorName: nameMap.get(c.user_id) || "Reader",
          rating: ratingByUser.get(c.user_id) ?? null,
          body: parsed.cleanBody.replace(/\[(GIF|Meme)\]/gi, "").trim(),
          reactions: reactionCounts.get(c.id) || 0,
          tagIds: parsed.tagIds,
          createdAt: c.created_at,
        };
      });

      const positiveReviews = reviews
        .filter((r) => r.body.length > 0 && r.rating !== null && r.rating >= 7)
        .sort((a, b) => b.reactions - a.reactions || b.createdAt.localeCompare(a.createdAt));

      const criticalReviews = reviews
        .filter((r) => r.body.length > 0 && r.rating !== null && r.rating < 7)
        .sort((a, b) => b.reactions - a.reactions || b.createdAt.localeCompare(a.createdAt));

      return {
        totalRatings: ratingRows.length,
        recommended,
        mixed,
        notRecommended,
        histogram,
        tagCounts: Array.from(tagCounts.entries()),
        reviewCount: reviews.length,
        topPositive: positiveReviews[0] ?? null,
        topCritical: criticalReviews[0] ?? null,
      };
    },
  });

  const primaryGenre = genres.find((g) => g?.slug || g?.name) || null;

  const collectionsQ = useQuery({
    queryKey: ["series-featured-collections", seriesId, primaryGenre?.slug || "", seriesType || ""],
    enabled: isLive,
    staleTime: 1000 * 60 * 3,
    queryFn: async (): Promise<CollectionCard[]> => {
      // 1. Real user-created public collections containing this series
      const { data: itemsData } = await (supabase.from("collection_items") as any)
        .select("collection_id")
        .eq("series_id", seriesId)
        .limit(24);

      const colIds = Array.from(
        new Set(((itemsData ?? []) as Array<{ collection_id: string }>).map((x) => x.collection_id).filter(Boolean)),
      );

      if (colIds.length > 0) {
        const { data: colsData } = await (supabase.from("reading_collections") as any)
          .select("id, name, user_id, item_count, cover_url")
          .in("id", colIds)
          .eq("is_public", true)
          .order("item_count", { ascending: false })
          .limit(3);

        const cols = (colsData ?? []) as Array<{
          id: string;
          name: string;
          user_id: string;
          item_count: number;
          cover_url: string | null;
        }>;

        if (cols.length > 0) {
          const creatorIds = Array.from(new Set(cols.map((c) => c.user_id).filter(Boolean)));
          const [profRes, previewItemsRes] = await Promise.all([
            supabase
              .from("profiles")
              .select("user_id, display_name, username")
              .in("user_id", creatorIds),
            (supabase.from("collection_items") as any)
              .select("collection_id, series:series_id(cover_url)")
              .in(
                "collection_id",
                cols.map((c) => c.id),
              )
              .limit(30),
          ]);

          const creatorMap = new Map<string, string>();
          for (const p of (profRes.data ?? []) as Array<{
            user_id: string;
            display_name?: string | null;
            username?: string | null;
          }>) {
            creatorMap.set(p.user_id, p.display_name || p.username || "Curator");
          }

          const coverBuckets = new Map<string, string[]>();
          for (const pi of (previewItemsRes.data ?? []) as Array<{
            collection_id: string;
            series?: { cover_url?: string | null } | null;
          }>) {
            const url = pi.series?.cover_url;
            if (!url) continue;
            const list = coverBuckets.get(pi.collection_id) || [];
            if (list.length < 3 && !list.includes(url)) list.push(url);
            coverBuckets.set(pi.collection_id, list);
          }

          return cols.map((c) => {
            const covers = coverBuckets.get(c.id) || (c.cover_url ? [c.cover_url] : []);
            return {
              id: c.id,
              name: c.name,
              creator: creatorMap.get(c.user_id) || "Reader",
              count: Number(c.item_count || covers.length || 1),
              covers,
              href: "/library",
              kind: "user" as const,
            };
          });
        }
      }

      // 2. Honest catalog collection fallback (real DB counts & real series covers)
      const cards: CollectionCard[] = [];
      if (primaryGenre?.id && primaryGenre.slug && primaryGenre.name) {
        const { data: sgRows } = await supabase
          .from("series_genres")
          .select("series_id")
          .eq("genre_id", primaryGenre.id)
          .limit(60);

        const sIds = (sgRows ?? []).map((r) => r.series_id).filter(Boolean);
        if (sIds.length > 0) {
          const { data: genreSeries, count } = await supabase
            .from("series")
            .select("id, cover_url", { count: "exact" })
            .in("id", sIds)
            .eq("is_hidden", false)
            .order("view_count", { ascending: false })
            .limit(3);

          const covers = ((genreSeries ?? []) as Array<{ cover_url: string | null }>)
            .map((s) => s.cover_url)
            .filter((u): u is string => Boolean(u));

          if (covers.length > 0 && (count ?? 0) > 0) {
            cards.push({
              id: `genre-${primaryGenre.slug}`,
              name: `Best ${primaryGenre.name} ${formatTypePlural(seriesType)}`,
              creator: "Curated catalog",
              count: count ?? covers.length,
              covers,
              href: `/browse?genre=${encodeURIComponent(primaryGenre.slug)}${seriesType ? `&type=${encodeURIComponent(seriesType)}` : ""}`,
              kind: "curated",
            });
          }
        }
      }

      return cards;
    },
  });

  const stats = verdictQ.data;
  const totalRatings = stats?.totalRatings ?? 0;
  const recPct = totalRatings > 0 ? Math.round(((stats?.recommended ?? 0) / totalRatings) * 100) : 0;
  const mixPct = totalRatings > 0 ? Math.round(((stats?.mixed ?? 0) / totalRatings) * 100) : 0;
  const negPct = totalRatings > 0 ? Math.max(0, 100 - recPct - mixPct) : 0;
  const maxHist = Math.max(1, ...(stats?.histogram ?? [1]));

  const tagCountMap = useMemo(
    () => new Map<string, number>(stats?.tagCounts ?? []),
    [stats?.tagCounts],
  );

  const praiseList = useMemo(
    () =>
      PRAISE_TAGS.map((t) => ({ ...t, count: tagCountMap.get(t.id) || 0 }))
        .filter((t) => t.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
    [tagCountMap],
  );

  const complaintList = useMemo(
    () =>
      COMPLAINT_TAGS.map((t) => ({ ...t, count: tagCountMap.get(t.id) || 0 }))
        .filter((t) => t.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 4),
    [tagCountMap],
  );

  return (
    <div className="space-y-5">
      {/* 1. Reader Verdict */}
      <section
        aria-label="Reader verdict"
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-4"
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-lg font-extrabold tracking-tight text-foreground">Reader verdict</h3>
            <span
              className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-mono text-[var(--muted-foreground)]"
              title="All star ratings (1★=2/10 .. 5★=10/10) and written reviews share a unified 1–10 scale"
            >
              1–10 scale ·{" "}
              {totalRatings === 0
                ? "0 votes"
                : totalRatings < 5
                  ? `Early (${totalRatings})`
                  : `Verified (${totalRatings})`}
            </span>
          </div>

          {verdictQ.isLoading ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-5 w-40 rounded bg-[var(--surface-2)]" />
              <div className="h-2 w-full rounded-full bg-[var(--surface-2)]" />
            </div>
          ) : (
            <>
              <div className="flex items-baseline gap-2 flex-wrap">
                {totalRatings > 0 ? (
                  <>
                    <span className="text-xl font-black tabular-nums text-[var(--status-success)]">
                      {recPct}%
                    </span>
                    <span className="text-xs text-[var(--muted-foreground)]">recommend</span>
                    <span className="text-sm font-bold text-[var(--status-success)]">
                      {getVerdictLabel(recPct, totalRatings)}
                    </span>
                  </>
                ) : (
                  <span className="text-xs font-medium text-[var(--muted-foreground)]">
                    No ratings yet — be the first to rate {seriesTitle}
                  </span>
                )}
              </div>

              {/* Segmented Verdict Bar */}
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-3)]">
                {totalRatings > 0 && (
                  <>
                    {recPct > 0 && (
                      <div
                        className="h-full bg-[var(--status-success)]"
                        style={{ width: `${recPct}%` }}
                      />
                    )}
                    {mixPct > 0 && (
                      <div
                        className="h-full bg-[var(--status-warning)]"
                        style={{ width: `${mixPct}%` }}
                      />
                    )}
                    {negPct > 0 && (
                      <div
                        className="h-full bg-[var(--status-danger)]"
                        style={{ width: `${negPct}%` }}
                      />
                    )}
                  </>
                )}
              </div>

              {/* 3-dot Legend */}
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-[var(--muted-foreground)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--status-success)]" />
                  Recommended <strong className="text-foreground tabular-nums">{stats?.recommended ?? 0}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--status-warning)]" />
                  Mixed <strong className="text-foreground tabular-nums">{stats?.mixed ?? 0}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--status-danger)]" />
                  Not recommended <strong className="text-foreground tabular-nums">{stats?.notRecommended ?? 0}</strong>
                </span>
              </div>
            </>
          )}
        </div>

        {/* Readers Praise Pills */}
        {praiseList.length > 0 && (
          <div className="space-y-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Readers praise
            </div>
            <div className="flex flex-wrap gap-1.5">
              {praiseList.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-success)]/30 bg-[var(--status-success)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-success)]"
                >
                  {tag.label}
                  <span className="tabular-nums opacity-80">{tag.count}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Common Complaints Pills */}
        {complaintList.length > 0 && (
          <div className="space-y-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Common complaints
            </div>
            <div className="flex flex-wrap gap-1.5">
              {complaintList.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-danger)]/30 bg-[var(--status-danger)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-danger)]"
                >
                  {tag.label}
                  <span className="tabular-nums opacity-80">{tag.count}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Reviewer Scores 1-10 Histogram */}
        <div className="space-y-2 pt-1">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Reviewer scores
          </div>
          <div className="grid grid-cols-10 items-end gap-1 h-14 border-b border-[var(--border)] pb-1">
            {(stats?.histogram ?? new Array<number>(10).fill(0)).map((count, idx) => {
              const heightPct = count > 0 ? Math.max(16, Math.round((count / maxHist) * 100)) : 4;
              return (
                <div
                  key={idx + 1}
                  title={`Score ${idx + 1}/10: ${count} rating${count === 1 ? "" : "s"}`}
                  className="flex h-full items-end justify-center"
                >
                  <div
                    className={`w-full rounded-t-[2px] transition-all ${
                      count > 0 ? "bg-[var(--accent-secondary,var(--primary))]" : "bg-[var(--surface-3)]"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-10 text-center text-[10px] font-mono text-[var(--muted-foreground)] tabular-nums">
            {Array.from({ length: 10 }, (_, idx) => (
              <span key={idx + 1}>{idx + 1}</span>
            ))}
          </div>
        </div>

        {/* Top Positive Review Excerpt */}
        {stats?.topPositive && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--status-success)]">
              <ThumbsUp className="h-3.5 w-3.5" />
              Top positive review
            </div>
            <p className="text-xs leading-relaxed text-foreground/90 line-clamp-3">
              &ldquo;{stats.topPositive.body}&rdquo;
            </p>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--muted-foreground)] truncate max-w-[160px]">
                {stats.topPositive.authorName}
              </span>
              <button
                type="button"
                onClick={() => onJumpToReviews(stats.topPositive?.id)}
                className="font-semibold text-[var(--accent-text,var(--primary))] hover:underline cursor-pointer shrink-0"
              >
                Read review
              </button>
            </div>
          </div>
        )}

        {/* Top Critical Review Excerpt */}
        {stats?.topCritical && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--status-warning)]">
              <Minus className="h-3.5 w-3.5" />
              Top critical review
            </div>
            <p className="text-xs leading-relaxed text-foreground/90 line-clamp-3">
              &ldquo;{stats.topCritical.body}&rdquo;
            </p>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--muted-foreground)] truncate max-w-[160px]">
                {stats.topCritical.authorName}
              </span>
              <button
                type="button"
                onClick={() => onJumpToReviews(stats.topCritical?.id)}
                className="font-semibold text-[var(--accent-text,var(--primary))] hover:underline cursor-pointer shrink-0"
              >
                Read review
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => onJumpToReviews()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold text-foreground hover:border-[var(--accent-border)] hover:text-[var(--accent-text)] transition-colors cursor-pointer"
        >
          {(stats?.reviewCount ?? 0) > 0
            ? `Read all ${stats?.reviewCount} review${stats?.reviewCount === 1 ? "" : "s"}`
            : "Write a review"}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* 2. Featured in Collections */}
      {(collectionsQ.isLoading || (collectionsQ.data && collectionsQ.data.length > 0)) && (
        <section
          aria-label="Featured in collections"
          className="space-y-3"
        >
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-base font-extrabold tracking-tight text-foreground">
              Featured in collections
            </h3>
            <Link
              href={`/browse?sort=views`}
              className="text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-foreground"
            >
              Explore
            </Link>
          </div>

          {collectionsQ.isLoading ? (
            <div className="h-20 rounded-xl bg-[var(--surface-1)] border border-[var(--border)] animate-pulse" />
          ) : (
            <div className="space-y-2.5">
              {(collectionsQ.data ?? []).map((col) => (
                <Link
                  key={col.id}
                  href={col.href}
                  className="group flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5 hover:bg-[var(--surface-2)] transition-colors"
                >
                  {/* Stacked preview covers */}
                  <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-[var(--surface-2)]">
                    {col.covers.length === 0 ? (
                      <div className="grid h-full w-full place-items-center text-[var(--muted-foreground)]">
                        <BookOpen className="h-5 w-5 opacity-40" />
                      </div>
                    ) : (
                      col.covers.slice(0, 3).map((cover, idx) => (
                        <div
                          key={cover + idx}
                          className="absolute inset-y-0 w-11 overflow-hidden rounded-md border border-black/30 shadow-sm"
                          style={{
                            left: `${idx * 18}px`,
                            zIndex: 3 - idx,
                          }}
                        >
                          <Image
                            src={cover}
                            alt=""
                            fill
                            unoptimized
                            sizes="48px"
                            className="object-cover"
                          />
                        </div>
                      ))
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-sm font-bold leading-snug text-foreground line-clamp-2 group-hover:text-[var(--accent-text)] transition-colors">
                      {col.name}
                    </div>
                    <div className="text-[11px] text-[var(--muted-foreground)] truncate">
                      {col.kind === "user" ? `by ${col.creator}` : col.creator}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--muted-foreground)] tabular-nums">
                      {col.count} title{col.count === 1 ? "" : "s"}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
