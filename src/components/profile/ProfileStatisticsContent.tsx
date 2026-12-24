"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Flame,
  Loader2,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Star,
  ThumbsUp,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { DEMO_GENRES, DEMO_SERIES } from "@/data/demo-catalog";
import { loadLocalDemoMoments } from "@/lib/moments";

interface StatsKpi {
  label: string;
  value: string | number;
}

interface LibraryStatItem {
  series_id: string;
  title: string;
  slug: string;
  type: string;
  publication: string;
  reading_status: string;
  genres: string[];
  tags: Array<{ name: string; color?: string | null }>;
  rating: number | null;
}

interface StatisticsPayload {
  kpis: StatsKpi[];
  library: LibraryStatItem[];
  demo: boolean;
}

const TYPE_OPTIONS = ["manhwa", "manga", "manhua", "novel"] as const;
const PUBLICATION_OPTIONS = ["ongoing", "completed", "hiatus"] as const;
const STATUS_OPTIONS = ["reading", "completed", "plan_to_read", "dropped"] as const;

const STATUS_LABELS: Record<string, string> = {
  reading: "Reading",
  completed: "Completed",
  plan_to_read: "Plan to Read",
  dropped: "Dropped",
  on_hold: "On Hold",
};

function titleCase(value: string): string {
  return value
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildDemoStatistics(): StatisticsPayload {
  const statusCycle = ["reading", "completed", "plan_to_read", "dropped"] as const;
  const pubCycle = ["ongoing", "completed", "hiatus"] as const;
  const genreNameBySlug = new Map(DEMO_GENRES.map((g) => [g.slug, g.name]));
  const tagColors = ["#a855f7", "#f97316", "#06b6d4", "#f43f5e", "#22c55e", "#eab308"];

  const library: LibraryStatItem[] = DEMO_SERIES.map((series, idx) => {
    const rawType = idx % 5 === 4 ? "novel" : idx % 3 === 1 ? "manga" : idx % 4 === 2 ? "manhua" : "manhwa";
    const reading_status = idx < 3 ? "reading" : statusCycle[idx % statusCycle.length];
    const publication = pubCycle[idx % pubCycle.length];
    const ratingSeed = (idx * 7 + 3) % 10 + 1;
    const rating = idx % 4 === 3 ? null : ratingSeed;
    const genres = (series.genreSlugs || [])
      .map((slug) => genreNameBySlug.get(slug) || titleCase(slug))
      .slice(0, 4);
    const tags = (series.tagSlugs || []).slice(0, 3).map((slug, tagIdx) => ({
      name: titleCase(slug),
      color: tagColors[(idx + tagIdx) % tagColors.length],
    }));
    return {
      series_id: series.id,
      title: series.title,
      slug: series.slug,
      type: rawType,
      publication,
      reading_status,
      genres,
      tags,
      rating,
    };
  });

  const rated = library.filter((item) => item.rating != null);
  const avg =
    rated.length > 0
      ? Math.round(
          (rated.reduce((sum, item) => sum + Number(item.rating), 0) / rated.length) * 100
        ) / 100
      : null;

  return {
    demo: true,
    library,
    kpis: [
      { label: "Series Read", value: 24 },
      { label: "Chapters Read", value: 412 },
      { label: "Library", value: library.length },
      { label: "Ratings Given", value: rated.length },
      { label: "Avg Rating", value: avg != null ? avg.toFixed(2) : "—" },
      { label: "Comments Posted", value: 57 },
      { label: "Replies Received", value: 34 },
      { label: "Moments Captured", value: loadLocalDemoMoments().length + 12 },
      { label: "Days Active", value: 19 },
    ],
  };
}

async function fetchProfileStatistics(userId: string): Promise<StatisticsPayload> {
  if (!isSupabaseConfigured() || userId.startsWith("demo-")) {
    return buildDemoStatistics();
  }

  const statsRes = await supabase.rpc("get_my_profile_statistics" as any);
  if (statsRes.error) throw new Error(statsRes.error.message || "Unable to load your statistics");
  const rawRow: any = Array.isArray(statsRes.data) ? statsRes.data[0] : statsRes.data;
  const statsRow = rawRow || {};

  const [ratingsRes, libraryRes] = await Promise.all([
    (supabase.from("ratings") as any)
      .select("series_id,rating")
      .eq("user_id", userId),
    (supabase.from("user_library") as any)
      .select("series_id,reading_status")
      .eq("user_id", userId),
  ]);
  if (ratingsRes.error) throw new Error(ratingsRes.error.message || "Unable to load your statistics");
  if (libraryRes.error) throw new Error(libraryRes.error.message || "Unable to load your statistics");

  const ratings = (ratingsRes.data || []) as Array<{ series_id: string; rating: number }>;
  const libraryRows = (libraryRes.data || []) as Array<{
    series_id: string;
    reading_status: string;
  }>;
  const ratingBySeries = new Map<string, number>();
  for (const r of ratings) {
    if (r.series_id) ratingBySeries.set(r.series_id, Number(r.rating));
  }

  const seriesIds = Array.from(
    new Set([
      ...libraryRows.map((row) => row.series_id),
      ...ratings.map((r) => r.series_id),
    ].filter(Boolean))
  );

  const seriesById = new Map<string, any>();
  const genreNamesBySeries = new Map<string, string[]>();
  const tagsBySeries = new Map<string, Array<{ name: string; color?: string | null }>>();

  if (seriesIds.length > 0) {
    const [seriesRes, seriesGenresRes, seriesTagsRes] = await Promise.all([
      supabase
        .from("series")
        .select("id,title,slug,type,status")
        .in("id", seriesIds),
      (supabase.from("series_genres") as any)
        .select("series_id,genre_id")
        .in("series_id", seriesIds),
      (supabase.from("series_tags") as any)
        .select("series_id,tag_id")
        .in("series_id", seriesIds),
    ]);
    if (seriesRes.error) throw new Error(seriesRes.error.message || "Unable to load your statistics");
    if (seriesGenresRes.error) throw new Error(seriesGenresRes.error.message || "Unable to load your statistics");
    if (seriesTagsRes.error) throw new Error(seriesTagsRes.error.message || "Unable to load your statistics");

    for (const s of (seriesRes.data || []) as any[]) {
      seriesById.set(s.id, s);
    }

    const genreLinks = (seriesGenresRes.data || []) as Array<{
      series_id: string;
      genre_id: string;
    }>;
    const tagLinks = (seriesTagsRes.data || []) as Array<{
      series_id: string;
      tag_id: string;
    }>;
    const genreIds = Array.from(new Set(genreLinks.map((l) => l.genre_id).filter(Boolean)));
    const tagIds = Array.from(new Set(tagLinks.map((l) => l.tag_id).filter(Boolean)));

    const [genresRes, tagsRes] = await Promise.all([
      genreIds.length > 0
        ? supabase.from("genres").select("id,name").in("id", genreIds)
        : Promise.resolve({ data: [], error: null } as any),
      tagIds.length > 0
        ? supabase.from("tags").select("id,name,color").in("id", tagIds)
        : Promise.resolve({ data: [], error: null } as any),
    ]);
    if (genresRes.error) throw new Error(genresRes.error.message || "Unable to load your statistics");
    if (tagsRes.error) throw new Error(tagsRes.error.message || "Unable to load your statistics");

    const genreNameById = new Map<string, string>(
      ((genresRes.data || []) as any[]).map((g) => [g.id, g.name])
    );
    for (const link of genreLinks) {
      const name = genreNameById.get(link.genre_id);
      if (!name) continue;
      const list = genreNamesBySeries.get(link.series_id) || [];
      list.push(name);
      genreNamesBySeries.set(link.series_id, list);
    }

    const tagMetaById = new Map<string, { name: string; color?: string | null }>(
      ((tagsRes.data || []) as any[]).map((t) => [t.id, { name: t.name, color: t.color }])
    );
    for (const link of tagLinks) {
      const meta = tagMetaById.get(link.tag_id);
      if (!meta) continue;
      const list = tagsBySeries.get(link.series_id) || [];
      list.push(meta);
      tagsBySeries.set(link.series_id, list);
    }
  }

  const library: LibraryStatItem[] = libraryRows.map((row) => {
    const s = seriesById.get(row.series_id);
    return {
      series_id: row.series_id,
      title: s?.title || "Untitled series",
      slug: s?.slug || "",
      type: s?.type || "manhwa",
      publication: s?.status || "ongoing",
      reading_status: row.reading_status || "reading",
      genres: genreNamesBySeries.get(row.series_id) || [],
      tags: tagsBySeries.get(row.series_id) || [],
      rating: ratingBySeries.has(row.series_id)
        ? ratingBySeries.get(row.series_id) ?? null
        : null,
    };
  });

  const num = (value: unknown, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const avgRating =
    statsRow.average_rating != null
      ? num(statsRow.average_rating)
      : ratings.length > 0
        ? ratings.reduce((sum, r) => sum + Number(r.rating || 0), 0) / ratings.length
        : null;

  return {
    demo: false,
    library,
    kpis: [
      { label: "Verified series", value: num(statsRow.series_read) },
      { label: "Verified chapters", value: num(statsRow.chapters_read) },
      { label: "Library", value: num(statsRow.library_total) },
      { label: "Ratings Given", value: num(statsRow.ratings_given, ratings.length) },
      {
        label: "Avg Rating",
        value: avgRating != null ? avgRating.toFixed(2) : "—",
      },
      { label: "Comments Posted", value: num(statsRow.comments_posted) },
      { label: "Replies Received", value: num(statsRow.replies_received) },
      { label: "Moments Captured", value: num(statsRow.moments_captured) },
      { label: "Verified UTC days", value: num(statsRow.days_active) },
    ],
  };
}

function BreakdownBars({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; count: number }>;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  return (
    <div className="rounded-2xl border border-white/10 bg-[#121218] p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-400">
          {title}
        </h3>
        <span className="text-[11px] font-mono text-neutral-500">{total} total</span>
      </div>
      <div className="mt-3 space-y-2">
        {rows.map((row) => (
          <div key={row.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-neutral-200">{row.label}</span>
              <span className="shrink-0 font-mono text-neutral-400">{row.count}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-400"
                style={{ width: `${Math.round((row.count / max) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfileStatisticsContent() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [publicationFilter, setPublicationFilter] = useState("all");
  const [genreFilter, setGenreFilter] = useState("all");

  const statsQ = useQuery({
    queryKey: ["profile-statistics", user?.id],
    queryFn: async () => {
      if (!user?.id) throw new Error("Unable to load your statistics");
      return fetchProfileStatistics(user.id);
    },
    enabled: !!user?.id,
    staleTime: 30_000,
    retry: false,
  });

  const payload = statsQ.data;

  const genreOptions = useMemo(() => {
    const set = new Set<string>();
    (payload?.library || []).forEach((item) =>
      item.genres.forEach((g) => set.add(g))
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [payload]);

  const filteredLibrary = useMemo(() => {
    return (payload?.library || []).filter((item) => {
      if (statusFilter !== "all" && item.reading_status !== statusFilter) return false;
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (publicationFilter !== "all" && item.publication !== publicationFilter) return false;
      if (genreFilter !== "all" && !item.genres.includes(genreFilter)) return false;
      return true;
    });
  }, [payload, statusFilter, typeFilter, publicationFilter, genreFilter]);

  const ratingChart = useMemo(() => {
    const counts = Array.from({ length: 10 }, (_, i) => ({ score: i + 1, count: 0 }));
    for (const item of filteredLibrary) {
      if (item.rating == null || !Number.isFinite(Number(item.rating))) continue;
      const score = Math.max(1, Math.min(10, Math.round(Number(item.rating))));
      counts[score - 1].count += 1;
    }
    return counts;
  }, [filteredLibrary]);

  const maxRatingCount = Math.max(1, ...ratingChart.map((r) => r.count));

  const statusBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    filteredLibrary.forEach((item) =>
      map.set(item.reading_status, (map.get(item.reading_status) || 0) + 1)
    );
    const order = [...STATUS_OPTIONS, "on_hold"];
    return order
      .filter((key) => map.has(key))
      .map((key) => ({ label: STATUS_LABELS[key] || titleCase(key), count: map.get(key) || 0 }));
  }, [filteredLibrary]);

  const typeBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    filteredLibrary.forEach((item) => map.set(item.type, (map.get(item.type) || 0) + 1));
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({ label: titleCase(label), count }));
  }, [filteredLibrary]);

  const publicationBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    filteredLibrary.forEach((item) =>
      map.set(item.publication, (map.get(item.publication) || 0) + 1)
    );
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({ label: titleCase(label), count }));
  }, [filteredLibrary]);

  const standoutTags = useMemo(() => {
    const map = new Map<string, { count: number; color?: string | null }>();
    for (const item of filteredLibrary) {
      for (const tag of item.tags) {
        const prev = map.get(tag.name);
        map.set(tag.name, { count: (prev?.count || 0) + 1, color: tag.color || prev?.color });
      }
    }
    return Array.from(map.entries())
      .map(([name, meta]) => ({ name, ...meta }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 12);
  }, [filteredLibrary]);

  const selectClass =
    "h-9 rounded-xl border border-white/10 bg-black/30 px-2.5 text-xs font-medium text-neutral-200 outline-none transition-colors focus:border-purple-500/60";

  return (
    <div className="min-h-screen pb-24">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to profile
            </Link>
            <h1 className="mt-2 flex items-center gap-2 text-xl sm:text-2xl font-black text-white">
              <BarChart3 className="h-5 w-5 text-purple-300" />
              Statistics
            </h1>
            <p className="mt-1 text-xs text-neutral-400">
              Your reading patterns, ratings and standout tags. Only visible to you.
            </p>
          </div>
          {payload?.demo && (
            <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-amber-200">
              Demo data
            </span>
          )}
        </div>

        {statsQ.isLoading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {Array.from({ length: 9 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl border border-white/5 bg-white/[0.04]"
                />
              ))}
            </div>
            <div className="h-64 animate-pulse rounded-2xl border border-white/5 bg-white/[0.04]" />
          </div>
        ) : statsQ.isError || !payload ? (
          <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 px-4 py-12 text-center">
            <p className="text-sm font-semibold text-rose-200">
              Unable to load your statistics
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              Check your connection and try again in a moment.
            </p>
            <button
              type="button"
              onClick={() => statsQ.refetch()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${statsQ.isFetching ? "animate-spin" : ""}`} />
              Try again
            </button>
          </div>
        ) : (
          <>
            {/* KPI summary */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {payload.kpis.map((kpi, idx) => {
                const icons = [
                  BookOpen,
                  Flame,
                  Sparkles,
                  Star,
                  TrendingUp,
                  MessageSquare,
                  ThumbsUp,
                  Sparkles,
                  Flame,
                ];
                const Icon = icons[idx % icons.length];
                return (
                  <div
                    key={kpi.label}
                    className="rounded-2xl border border-white/10 bg-[#121218] px-3.5 py-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                      <span>{kpi.label}</span>
                      <Icon className="h-3.5 w-3.5 text-purple-300/80" />
                    </div>
                    <div className="mt-1.5 text-xl font-black text-white tabular-nums">
                      {kpi.value}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Filters */}
            <div className="rounded-2xl border border-white/10 bg-[#111116]/90 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-400">
                  Filters
                </h2>
                <span className="text-[11px] font-mono text-neutral-500">
                  Showing {filteredLibrary.length} of {payload.library.length} series
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by reading status"
                  className={selectClass}
                >
                  <option value="all">All statuses</option>
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s] || titleCase(s)}
                    </option>
                  ))}
                </select>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label="Filter by series type"
                  className={selectClass}
                >
                  <option value="all">All types</option>
                  {TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {titleCase(t)}
                    </option>
                  ))}
                </select>
                <select
                  value={publicationFilter}
                  onChange={(e) => setPublicationFilter(e.target.value)}
                  aria-label="Filter by publication status"
                  className={selectClass}
                >
                  <option value="all">All publication</option>
                  {PUBLICATION_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {titleCase(p)}
                    </option>
                  ))}
                </select>
                <select
                  value={genreFilter}
                  onChange={(e) => setGenreFilter(e.target.value)}
                  aria-label="Filter by genre"
                  className={selectClass}
                >
                  <option value="all">All genres</option>
                  {genreOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Ratings by score */}
            <div className="rounded-2xl border border-white/10 bg-[#121218] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                    <Star className="h-4 w-4 text-amber-300" />
                    Ratings by Score
                  </h2>
                  <p className="mt-0.5 text-[11px] text-neutral-400">
                    Distribution of your 1–10 scores across the selected series.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-neutral-500">
                  {filteredLibrary.filter((i) => i.rating != null).length} rated
                </span>
              </div>

              {filteredLibrary.every((i) => i.rating == null) ? (
                <p className="mt-6 rounded-xl border border-dashed border-white/10 bg-black/20 px-4 py-6 text-center text-xs text-neutral-400">
                  No ratings in this selection yet. Rate series in your library to see your score distribution.
                </p>
              ) : (
                <div className="mt-5 flex h-44 items-end gap-1.5 sm:gap-2.5">
                  {ratingChart.map((point) => (
                    <div key={point.score} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                      <span className="text-[10px] font-mono text-neutral-400 tabular-nums">
                        {point.count > 0 ? point.count : ""}
                      </span>
                      <div className="flex h-28 w-full items-end justify-center">
                        <div
                          className="w-full max-w-[34px] rounded-t-lg bg-gradient-to-t from-purple-600 to-fuchsia-400 transition-[height] duration-500"
                          style={{
                            height: `${Math.max(4, Math.round((point.count / maxRatingCount) * 100))}%`,
                            opacity: point.count > 0 ? 1 : 0.2,
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-mono text-neutral-500">
                        {point.score}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Reading-pattern breakdowns */}
            {filteredLibrary.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 bg-black/20 px-4 py-10 text-center text-xs text-neutral-400">
                No series match these filters yet.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-3">
                <BreakdownBars title="Reading Status" rows={statusBreakdown} />
                <BreakdownBars title="Series Type" rows={typeBreakdown} />
                <BreakdownBars title="Publication" rows={publicationBreakdown} />
              </div>
            )}

            {/* Standout tags */}
            <div className="rounded-2xl border border-white/10 bg-[#121218] p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Sparkles className="h-4 w-4 text-purple-300" />
                Standout Tags
              </h2>
              <p className="mt-0.5 text-[11px] text-neutral-400">
                Tags that appear most often across the selected series.
              </p>
              {standoutTags.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-white/10 bg-black/20 px-4 py-6 text-center text-xs text-neutral-400">
                  No standout tags for this selection yet.
                </p>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  {standoutTags.map((tag) => (
                    <span
                      key={tag.name}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-neutral-200"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: tag.color || "#a855f7" }}
                      />
                      {tag.name}
                      <span className="font-mono text-[10px] text-neutral-500">×{tag.count}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
