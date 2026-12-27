"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { Link } from "@/lib/router-compat";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BookOpen, Clock, Layers, ListFilter, Infinity as InfinityIcon, Loader2, ArrowUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { OptimizedImage } from "@/components/OptimizedImage";
import { SectionPagination } from "@/components/SectionPagination";
import { formatTimeAgo, formatUserDateTime, getUserTimeZone } from "@/lib/date";
import { CountryFlag, getTypeLabel } from "@/components/CountryFlag";
import { listAllLocalLastRead } from "@/lib/reading-position";

type HistorySection = "followed-chapters" | "reading-history" | "latest-updates";
type Period = "day" | "week" | "month" | "all";

export interface GroupedSeries {
  id: string;
  title: string;
  slug: string;
  cover_url: string | null;
  type?: string;
  totalUpdated?: number;
  latestCreatedAt?: string;
  chapters: Array<{
    id: string;
    slug: string;
    chapter_number: number;
    title: string | null;
    created_at: string;
  }>;
}

export type ChapterItem = {
  id: string;
  slug: string;
  title: string | null;
  chapter_number: number;
  created_at: string;
  progress?: number;
  page_index?: number;
  page_count?: number | null;
  series: { id: string; slug: string; title: string; cover_url: string | null } | null;
};

const SECTION_META: Record<
  HistorySection,
  { title: string; description: string; requiresAuth: boolean; timeLabel: string; accentColor: string }
> = {
  "followed-chapters": {
    title: "New Chapters from Followed",
    description: "Chapter uploads from series in your library and favorites.",
    requiresAuth: true,
    timeLabel: "Uploaded",
    accentColor: "#10B981",
  },
  "reading-history": {
    title: "Reading History",
    description: "Chapters and series you opened, organized by when you read them.",
    requiresAuth: false,
    timeLabel: "Read",
    accentColor: "#8B5CF6",
  },
  "latest-updates": {
    title: "Latest Updates",
    description: "All recently published chapters across the site.",
    requiresAuth: false,
    timeLabel: "Uploaded",
    accentColor: "#8B5CF6",
  },
};

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: "day", label: "1 Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "all", label: "All Time" },
];

const PAGE_SIZE = 20;

export default function HomeHistoryContent({
  section,
  period = "day",
}: {
  section: string;
  period?: string;
}) {
  const { user, loading: authLoading } = useAuth();
  const [currentPage, setCurrentPage] = useState(1);
  const [historyView, setHistoryView] = useState<"series" | "chapters">("series");
  const [historyMode, setHistoryMode] = useState<"paged" | "infinite">("paged");
  const [infiniteCount, setInfiniteCount] = useState(PAGE_SIZE);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const sectionKey = isHistorySection(section) ? section : null;
  const meta = sectionKey ? SECTION_META[sectionKey] : null;
  const defaultPeriod: Period = sectionKey === "reading-history" ? "all" : "day";
  const periodKey = (period === "week" || period === "month" || period === "all" ? period : (period === "day" ? "day" : defaultPeriod)) as Period;

  const queryClient = useQueryClient();

  useEffect(() => {
    setCurrentPage(1);
    setInfiniteCount(PAGE_SIZE);
  }, [sectionKey, periodKey, historyView]);

  // Realtime subscription: synchronize Latest Updates, Followed Chapters, and Reading History with live DB updates
  useEffect(() => {
    const channel = supabase
      .channel("home-history-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chapters" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["home-history"], refetchType: "all" });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reading_history" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["home-history"], refetchType: "all" });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_library" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["home-history"], refetchType: "all" });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookmarks" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["home-history"], refetchType: "all" });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const historyQuery = useQuery({
    queryKey: ["home-history", sectionKey, periodKey, user?.id, historyView],
    queryFn: async () => {
      if (!sectionKey) return [];
      if (sectionKey === "followed-chapters") {
        return fetchFollowedChapters(user!.id, periodKey);
      }
      if (sectionKey === "reading-history") {
        if (!user?.id) {
          const cutoffIso = getCutoffDate(periodKey);
          const cutoffMs = cutoffIso ? Date.parse(cutoffIso) : 0;
          return listAllLocalLastRead("guest")
            .filter((r) => !cutoffMs || (r.timestamp || 0) >= cutoffMs)
            .map((r) => ({
              id: `${r.series_slug}-${r.slug}`,
              slug: r.slug,
              title: r.chapter_title ?? null,
              chapter_number: Number(r.chapter_number),
              created_at: new Date(r.timestamp || Date.now()).toISOString(),
              progress: Number(r.progress ?? 0),
              page_index: Number(r.page_index ?? 0),
              page_count: r.page_count ?? null,
              series: {
                id: r.series_id || r.series_slug || "",
                slug: r.series_slug || "",
                title: r.series_title || r.series_slug || "Series",
                cover_url: r.series_cover_url ?? null,
              },
            }))
            .filter((row) => Boolean(row.series.slug));
        }
        return fetchReadingHistory(user.id, periodKey, historyView);
      }
      return fetchLatestUpdates(periodKey);
    },
    enabled: !!sectionKey && (!meta?.requiresAuth || !!user) && !authLoading,
    staleTime: 1000 * 15, // 15 seconds for responsive syncing
    refetchOnWindowFocus: true,
  });

  const readingHistoryQuery = useQuery({
    queryKey: ["home-history-read-chapters", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const { data, error } = await supabase
        .from("reading_history")
        .select("chapter_id")
        .eq("user_id", user.id)
        .gte("progress", 50);
      if (error) throw error;
      return data?.map((d) => d.chapter_id) ?? [];
    },
    enabled: !!user?.id,
    staleTime: 1000 * 5,
  });

  const readChapterIds = useMemo(
    () => new Set(readingHistoryQuery.data ?? []),
    [readingHistoryQuery.data]
  );

  if (!sectionKey || !meta) {
    return (
      <div className="container mx-auto min-h-screen px-4 py-24">
        <Button asChild variant="ghost" className="mb-6 gap-2">
          <Link to="/home">
            <ArrowLeft className="h-4 w-4" />
            Back home
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">Section not found</h1>
      </div>
    );
  }

  const needsLogin = meta.requiresAuth && !authLoading && !user;

  // Pagination & Infinite scroll calculations
  const totalItems =
    sectionKey === "reading-history"
      ? ((historyQuery.data as ChapterItem[]) ?? []).length
      : ((historyQuery.data as GroupedSeries[]) ?? []).length;

  const paginatedGroupedSeries = useMemo(() => {
    if (sectionKey !== "followed-chapters" && sectionKey !== "latest-updates") return [];
    const list = (historyQuery.data as GroupedSeries[]) ?? [];
    if (historyMode === "infinite") {
      return list.slice(0, infiniteCount);
    }
    const start = (currentPage - 1) * PAGE_SIZE;
    return list.slice(start, start + PAGE_SIZE);
  }, [historyQuery.data, sectionKey, currentPage, historyMode, infiniteCount]);

  const paginatedHistoryData = useMemo(() => {
    if (sectionKey !== "reading-history") return [];
    const list = (historyQuery.data as ChapterItem[]) ?? [];
    if (historyMode === "infinite") {
      return list.slice(0, infiniteCount);
    }
    const start = (currentPage - 1) * PAGE_SIZE;
    return list.slice(start, start + PAGE_SIZE);
  }, [historyQuery.data, sectionKey, currentPage, historyMode, infiniteCount]);

  // Infinite scroll observer hook
  useEffect(() => {
    if (historyMode !== "infinite") return;
    if (infiniteCount >= totalItems) return;

    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isLoadingMore) {
          setIsLoadingMore(true);
          setTimeout(() => {
            setInfiniteCount((prev) => Math.min(prev + PAGE_SIZE, totalItems));
            setIsLoadingMore(false);
          }, 150);
        }
      },
      { rootMargin: "350px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [historyMode, infiniteCount, totalItems, isLoadingMore]);

  return (
    <div className="container mx-auto min-h-screen px-4 py-20 sm:px-6 md:px-8 lg:px-12 xl:px-16">
      <Button asChild variant="ghost" className="mb-6 gap-2">
        <Link to="/home">
          <ArrowLeft className="h-4 w-4" />
          Back home
        </Link>
      </Button>

      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="h-2.5 w-2.5 rounded-full animate-pulse"
              style={{
                backgroundColor: meta.accentColor,
              }}
            />
            <h1 className="text-2xl sm:text-3xl font-bold">{meta.title}</h1>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{meta.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {sectionKey === "reading-history" && (
            <div className="flex items-center rounded-lg border border-border/40 bg-card p-1">
              <Button
                size="sm"
                variant={historyView === "series" ? "default" : "ghost"}
                onClick={() => setHistoryView("series")}
                className="h-7 text-xs px-2.5 gap-1.5 cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" />
                By Series
              </Button>
              <Button
                size="sm"
                variant={historyView === "chapters" ? "default" : "ghost"}
                onClick={() => setHistoryView("chapters")}
                className="h-7 text-xs px-2.5 gap-1.5 cursor-pointer"
              >
                <ListFilter className="h-3.5 w-3.5" />
                All Chapters
              </Button>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {PERIODS.map((item) => (
              <Button
                key={item.value}
                asChild
                size="sm"
                variant={periodKey === item.value ? "default" : "outline"}
                className="h-8 text-xs cursor-pointer"
              >
                <Link
                  to="/home/history/$section"
                  params={{ section: sectionKey }}
                  search={{ period: item.value }}
                >
                  {item.label}
                </Link>
              </Button>
            ))}
          </div>

          {/* Mode Switcher: Pages vs Infinite Scroll */}
          <div className="flex items-center rounded-lg border border-border/40 bg-card p-0.5 shadow-sm">
            <button
              type="button"
              onClick={() => setHistoryMode("paged")}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                historyMode === "paged"
                  ? "bg-purple-600 text-white shadow-sm font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Page navigation"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Pages</span>
            </button>
            <button
              type="button"
              onClick={() => setHistoryMode("infinite")}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                historyMode === "infinite"
                  ? "bg-purple-600 text-white shadow-sm font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Continuous infinite scrolling"
            >
              <InfinityIcon className="h-3.5 w-3.5" />
              <span>Infinite Scroll</span>
            </button>
          </div>
        </div>
      </div>

      {needsLogin ? (
        <div className="rounded-lg border border-border/40 bg-card p-8 text-center text-muted-foreground">
          Sign in to view this history.
        </div>
      ) : historyQuery.isLoading || authLoading ? (
        <HistoryGridSkeleton />
      ) : totalItems > 0 ? (
        <>
          {sectionKey === "latest-updates" || sectionKey === "followed-chapters" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {paginatedGroupedSeries.map((item) => (
                <GroupedSeriesCard
                  key={item.slug}
                  item={item}
                  accentColor={meta.accentColor}
                  readChapterIds={readChapterIds}
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 min-[380px]:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 md:gap-4 lg:grid-cols-5 xl:grid-cols-6">
              {paginatedHistoryData.map((chapter) => (
                <HistoryChapterCard
                  key={chapter.id}
                  chapter={chapter}
                  timeLabel={meta.timeLabel}
                  showProgress={historyView === "series"}
                />
              ))}
            </div>
          )}

          {/* Section Pagination or Infinite Scroll Sentinel */}
          {historyMode === "paged" ? (
            <SectionPagination
              currentPage={currentPage}
              totalItems={totalItems}
              pageSize={PAGE_SIZE}
              onPageChange={(p) => {
                setCurrentPage(p);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              itemLabel={
                sectionKey === "reading-history" && historyView === "chapters"
                  ? "chapters"
                  : "series"
              }
              accentColor={meta.accentColor}
            />
          ) : (
            <div className="mt-8 space-y-4">
              {infiniteCount < totalItems ? (
                <div ref={sentinelRef} className="py-8 flex flex-col items-center justify-center gap-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-purple-300">
                    <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
                    <span>Loading more ({Math.min(infiniteCount, totalItems)} of {totalItems})...</span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setInfiniteCount((prev) => Math.min(prev + PAGE_SIZE, totalItems))}
                    className="h-8 text-xs cursor-pointer border-purple-500/30"
                  >
                    Load More
                  </Button>
                </div>
              ) : (
                <div className="mt-12 flex flex-col sm:flex-row items-center justify-between gap-4 py-6 border-t border-border/30 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
                    <span className="font-medium text-foreground">You've reached the end</span>
                    <span>• All {totalItems} items loaded</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                    className="h-8 text-xs gap-1.5 hover:text-foreground cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                    Back to top
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="rounded-lg border border-border/40 bg-card p-8 text-center text-muted-foreground">
          No entries found for this period.
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// DATA FETCHING HELPERS
// ---------------------------------------------------------------------------

async function fetchLatestUpdates(period: Period): Promise<GroupedSeries[]> {
  const cutoff = getCutoffDate(period);

  // Fetch RPC for latest 5 chapters per series AND all series to guarantee complete coverage
  const [rpcRes, allSeriesRes] = await Promise.all([
    supabase.rpc("get_series_with_latest_chapters", { limit_count: 1000 }),
    supabase.from("series").select("id,slug,title,cover_url,type,updated_at").order("title"),
  ]);
  if (rpcRes.error) throw rpcRes.error;

  const rpcMap = new Map((rpcRes.data ?? []).map((s: any) => [s.id, s]));
  const fullSeriesList = (allSeriesRes.data ?? []).map((s: any) => {
    const existing = rpcMap.get(s.id);
    if (existing) return existing;
    return {
      id: s.id,
      slug: s.slug,
      title: s.title,
      cover_url: s.cover_url,
      type: s.type,
      latest_chapter_created_at: s.updated_at,
      recent_chapters: [],
    };
  });

  const results: GroupedSeries[] = [];

  fullSeriesList.forEach((s: any) => {
    const recentChapters = Array.isArray(s.recent_chapters) ? s.recent_chapters : [];

    // Filter chapters based on period cutoff if selected
    const filteredChapters = cutoff
      ? recentChapters.filter(
          (ch: any) => ch.created_at && new Date(ch.created_at) >= new Date(cutoff)
        )
      : recentChapters;

    // If a cutoff is active and no chapters were created after cutoff, skip series
    if (cutoff && filteredChapters.length === 0) {
      if (
        !s.latest_chapter_created_at ||
        new Date(s.latest_chapter_created_at) < new Date(cutoff)
      ) {
        return;
      }
    }

    const chaptersToUse =
      filteredChapters.length > 0 ? filteredChapters : recentChapters.slice(0, 5);
    const latestDate =
      chaptersToUse[0]?.created_at || s.latest_chapter_created_at || s.updated_at;

    results.push({
      id: s.id,
      title: s.title,
      slug: s.slug,
      cover_url: s.cover_url,
      type: s.type,
      totalUpdated: filteredChapters.length > 0 ? filteredChapters.length : chaptersToUse.length,
      latestCreatedAt: latestDate,
      chapters: chaptersToUse.map((ch: any) => ({
        id: ch.id,
        slug: ch.slug,
        chapter_number: Number(ch.chapter_number),
        title: ch.title,
        created_at: ch.created_at,
      })),
    });
  });

  // Order series by newest chapter release date DESC
  return results.sort((a, b) => {
    const timeA = a.latestCreatedAt ? new Date(a.latestCreatedAt).getTime() : 0;
    const timeB = b.latestCreatedAt ? new Date(b.latestCreatedAt).getTime() : 0;
    return timeB - timeA;
  });
}

async function fetchFollowedChapters(userId: string, period: Period): Promise<GroupedSeries[]> {
  // 1. Fetch followed series IDs from BOTH user_library (excluding dropped) and bookmarks (Favorites)
  const [libRes, bmRes] = await Promise.all([
    supabase.from("user_library" as any).select("series_id, reading_status").eq("user_id", userId),
    supabase.from("bookmarks" as any).select("series_id").eq("user_id", userId),
  ]);
  const libSeries = ((libRes.data ?? []) as any[])
    .filter((r) => r.reading_status !== "dropped")
    .map((r) => r.series_id);
  const bmSeries = ((bmRes.data ?? []) as any[]).map((r) => r.series_id);

  const seriesIdSet = new Set<string>([...libSeries, ...bmSeries].filter(Boolean));
  const seriesIds = Array.from(seriesIdSet);
  if (seriesIds.length === 0) return [];

  const cutoff = getCutoffDate(period);

  // 2. Fetch series metadata, recent chapters, and RPC in parallel
  const [allFollowedSeriesRes, recentRes, rpcRes] = await Promise.all([
    supabase.from("series").select("id,slug,title,cover_url,type,updated_at").in("id", seriesIds),
    supabase
      .from("chapters")
      .select("id,slug,title,chapter_number,created_at,series_id,series:series_id(id,slug,title,cover_url)")
      .in("series_id", seriesIds)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .order("chapter_number", { ascending: false })
      .limit(1000),
    supabase.rpc("get_series_with_latest_chapters", { limit_count: 1000 }),
  ]);

  const seriesMap = new Map<string, GroupedSeries>();

  // Initialize all followed series so none are ever missing when period === "all"
  if (!cutoff) {
    (allFollowedSeriesRes.data ?? []).forEach((s: any) => {
      seriesMap.set(s.id, {
        id: s.id,
        title: s.title,
        slug: s.slug,
        cover_url: s.cover_url,
        totalUpdated: 0,
        latestCreatedAt: s.updated_at,
        chapters: [],
      });
    });
  }

  // Populate latest chapters from RPC (gives reliable top 5 chapters per series)
  const rpcFollowed = (rpcRes.data ?? []).filter((s: any) => seriesIdSet.has(s.id));
  rpcFollowed.forEach((s: any) => {
    const recentList = Array.isArray(s.recent_chapters) ? s.recent_chapters : [];
    const filtered = cutoff
      ? recentList.filter(
          (ch: any) => ch.created_at && new Date(ch.created_at) >= new Date(cutoff)
        )
      : recentList;

    if (cutoff && filtered.length === 0) return;

    const chaptersToUse = filtered.length > 0 ? filtered : recentList.slice(0, 5);
    const existing = seriesMap.get(s.id);
    if (!existing) {
      seriesMap.set(s.id, {
        id: s.id,
        title: s.title,
        slug: s.slug,
        cover_url: s.cover_url,
        totalUpdated: chaptersToUse.length,
        latestCreatedAt: chaptersToUse[0]?.created_at || s.latest_chapter_created_at,
        chapters: chaptersToUse.map((ch: any) => ({
          id: ch.id,
          slug: ch.slug,
          chapter_number: Number(ch.chapter_number),
          title: ch.title,
          created_at: ch.created_at,
        })),
      });
    } else {
      existing.totalUpdated = chaptersToUse.length;
      existing.latestCreatedAt =
        chaptersToUse[0]?.created_at || s.latest_chapter_created_at || existing.latestCreatedAt;
      chaptersToUse.forEach((ch: any) => {
        if (!existing.chapters.some((c) => c.id === ch.id)) {
          existing.chapters.push({
            id: ch.id,
            slug: ch.slug,
            chapter_number: Number(ch.chapter_number),
            title: ch.title,
            created_at: ch.created_at,
          });
        }
      });
    }
  });

  // Merge recent chapter drops to ensure multiple recent drops are captured
  (recentRes.data ?? []).forEach((ch: any) => {
    if (!ch.series?.slug) return;
    if (cutoff && new Date(ch.created_at) < new Date(cutoff)) return;

    let entry = seriesMap.get(ch.series_id);
    if (!entry) {
      entry = {
        id: ch.series.id,
        title: ch.series.title,
        slug: ch.series.slug,
        cover_url: ch.series.cover_url,
        totalUpdated: 0,
        latestCreatedAt: ch.created_at,
        chapters: [],
      };
      seriesMap.set(ch.series_id, entry);
    }

    if (!entry.chapters.some((c) => c.id === ch.id)) {
      entry.chapters.push({
        id: ch.id,
        slug: ch.slug,
        chapter_number: Number(ch.chapter_number),
        title: ch.title,
        created_at: ch.created_at,
      });
      entry.totalUpdated = (entry.totalUpdated || 0) + 1;
      if (new Date(ch.created_at).getTime() > new Date(entry.latestCreatedAt || 0).getTime()) {
        entry.latestCreatedAt = ch.created_at;
      }
    }
  });

  // Sort each series chapters by chapter_number DESC
  seriesMap.forEach((entry) => {
    entry.chapters.sort((a, b) => b.chapter_number - a.chapter_number);
  });

  return Array.from(seriesMap.values()).sort((a, b) => {
    const timeA = a.latestCreatedAt ? new Date(a.latestCreatedAt).getTime() : 0;
    const timeB = b.latestCreatedAt ? new Date(b.latestCreatedAt).getTime() : 0;
    return timeB - timeA;
  });
}

async function fetchReadingHistory(
  userId: string,
  period: Period,
  historyView: "series" | "chapters"
): Promise<ChapterItem[]> {
  const cutoff = getCutoffDate(period);

  if (historyView === "series") {
    // Dedicated RPC groups by series directly at DB level, returning all series read by user
    const { data, error } = await supabase.rpc("get_user_reading_history_series", {
      _user_id: userId,
      _cutoff: cutoff ?? undefined,
    });
    if (!error && Array.isArray(data)) {
      return data.map((row: any) => ({
        id: row.id,
        slug: row.chapter_slug,
        title: row.chapter_title,
        chapter_number: Number(row.chapter_number),
        created_at: row.updated_at,
        progress: Number(row.progress || 0),
        page_index: Number(row.page_index || 0),
        page_count: row.page_count != null ? Number(row.page_count) : null,
        series: {
          id: row.series_id,
          slug: row.series_slug,
          title: row.series_title,
          cover_url: row.series_cover_url,
        },
      }));
    }
  } else {
    // Chapters view: return individual chapter read rows
    const { data, error } = await supabase.rpc("get_user_reading_history_chapters", {
      _user_id: userId,
      _cutoff: cutoff ?? undefined,
      _limit: 1000,
    });
    if (!error && Array.isArray(data)) {
      return data.map((row: any) => ({
        id: row.id,
        slug: row.chapter_slug,
        title: row.chapter_title,
        chapter_number: Number(row.chapter_number),
        created_at: row.updated_at,
        progress: Number(row.progress || 0),
        page_index: Number(row.page_index || 0),
        page_count: row.page_count != null ? Number(row.page_count) : null,
        series: {
          id: row.series_id,
          slug: row.series_slug,
          title: row.series_title,
          cover_url: row.series_cover_url,
        },
      }));
    }
  }

  // Resilient fallback in case of connection or RPC error
  let query = supabase
    .from("reading_history")
    .select(
      "id,updated_at,progress,series_id,series:series_id(id,slug,title,cover_url),chapters:chapter_id(slug,chapter_number,title)"
    )
    .eq("user_id", userId)
    .gte("progress", 50)
    .order("updated_at", { ascending: false })
    .limit(1000);

  if (cutoff) query = query.gte("updated_at", cutoff);

  const { data, error } = await query;
  if (error) throw error;

  return (data ?? [])
    .filter((row: any) => row.series?.slug && row.chapters?.slug && Number(row.progress || 0) >= 50)
    .map((row: any) => ({
      id: row.id,
      slug: row.chapters.slug,
      title: row.chapters.title,
      chapter_number: Number(row.chapters.chapter_number),
      created_at: row.updated_at,
      progress: Number(row.progress || 0),
      series: row.series,
    }));
}

// ---------------------------------------------------------------------------
// UI COMPONENTS
// ---------------------------------------------------------------------------

function GroupedSeriesCard({
  item,
  accentColor,
  readChapterIds,
}: {
  item: GroupedSeries;
  accentColor: string;
  readChapterIds?: Set<string>;
}) {
  const isNewChapter = (createdAt: string) => {
    if (!createdAt) return false;
    const now = new Date();
    const chapterDate = new Date(createdAt);
    const threeHoursInMs = 3 * 60 * 60 * 1000;
    const timeDiff = now.getTime() - chapterDate.getTime();
    return timeDiff < threeHoursInMs && timeDiff >= 0;
  };

  // Show 5 chapters directly on the card with NO inner scroll trap!
  // The mouse wheel will scroll the page naturally.
  const displayChapters = item.chapters.slice(0, 5);
  const remainingCount = Math.max(
    0,
    (item.totalUpdated || item.chapters.length) - displayChapters.length
  );

  return (
    <article className="group overflow-hidden rounded-xl border border-border/40 bg-card/70 backdrop-blur-sm p-4 transition-all hover:shadow-lg hover:shadow-primary/10">
      <div className="flex gap-4 items-stretch">
        {/* Cover Image touching the bottom without cutting any part */}
        <Link
          to="/title/$slug"
          params={{ slug: item.slug }}
          className="shrink-0 self-stretch block"
        >
          <div className="relative h-full w-[130px] sm:w-[135px] md:w-[140px] min-h-[195px] overflow-hidden rounded-lg bg-neutral-950 shadow-md">
            <OptimizedImage
              src={item.cover_url}
              alt={item.title}
              seriesId={item.id}
              fit="cover"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            {item.type && (
              <div
                className="absolute top-2 left-2 z-10 pointer-events-none"
                title={getTypeLabel(item.type)}
              >
                <div className="flex items-center justify-center p-0.5 rounded bg-black/75 border border-white/20 shadow-md backdrop-blur-md">
                  <CountryFlag type={item.type} className="h-3.5 w-5 rounded-[2px] shadow-xs overflow-hidden" />
                </div>
              </div>
            )}
          </div>
        </Link>

        {/* Series Info & Chapters */}
        <div className="flex min-w-0 flex-1 flex-col justify-start">
          <div className="overflow-hidden">
            <Link
              to="/title/$slug"
              params={{ slug: item.slug }}
              title={item.title}
              className="line-clamp-2 text-base font-bold text-white hover:text-primary transition-colors"
              style={{
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
                wordBreak: "break-word",
                lineHeight: "1.375rem",
                maxHeight: "2.75rem",
              }}
            >
              {item.title}
            </Link>
          </div>

          {/* List of chapters: WITHOUT any overflow-y-auto so page scrolls freely */}
          <div className="mt-2.5 space-y-1.5">
            {displayChapters.map((chapter) => {
              const isRead = readChapterIds?.has(chapter.id) ?? false;
              const isNew = isNewChapter(chapter.created_at);

              return (
                <Link
                  key={chapter.id}
                  to="/title/$titleSlug/$chapterSlug"
                  params={{ titleSlug: item.slug, chapterSlug: chapter.slug }}
                  className={`flex items-center justify-between text-xs transition-colors font-medium py-1 px-1.5 rounded ${
                    isRead
                      ? "text-neutral-500 hover:text-neutral-300 opacity-75 hover:bg-secondary/40"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <BookOpen
                      className={`h-3.5 w-3.5 shrink-0 ${isRead ? "text-neutral-500" : ""}`}
                      style={{ color: isRead ? undefined : accentColor }}
                    />
                    <span
                      className={`truncate ${
                        isRead
                          ? "text-neutral-500 font-normal"
                          : "font-semibold text-white group-hover:text-primary"
                      }`}
                    >
                      Ch. {chapter.chapter_number}
                    </span>
                    {isNew && !isRead && (
                      <span
                        className="shrink-0 rounded-[3px] px-1.5 py-0.5 text-[9px] font-bold text-white uppercase tracking-wide"
                        style={{
                          backgroundColor: accentColor,
                        }}
                      >
                        NEW
                      </span>
                    )}
                  </div>
                  <span
                    className="ml-2 shrink-0 text-[10px] text-neutral-400"
                    title={chapter.created_at ? `Uploaded: ${formatUserDateTime(chapter.created_at)} (${getUserTimeZone()})` : undefined}
                  >
                    {formatTimeAgo(chapter.created_at)}
                  </span>
                </Link>
              );
            })}

            {remainingCount > 0 && (
              <Link
                to="/title/$slug"
                params={{ slug: item.slug }}
                className="block text-[11px] font-semibold text-primary/85 hover:text-primary transition-colors pt-0.5 px-1.5"
              >
                +{remainingCount} more chapters →
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function HistoryChapterCard({
  chapter,
  timeLabel,
  showProgress,
}: {
  chapter: ChapterItem;
  timeLabel: string;
  showProgress?: boolean;
}) {
  const seriesSlug = chapter.series?.slug;
  if (!seriesSlug) return null;

  const rawProg = Number(chapter.progress || 0);
  const progressPercent =
    rawProg > 0
      ? Math.min(100, Math.round(rawProg <= 1 ? rawProg * 100 : rawProg))
      : 0;
  const pageSearch =
    chapter.page_index && chapter.page_index > 0 && progressPercent < 98
      ? { p: String(chapter.page_index + 1) }
      : undefined;

  return (
    <article className="group glass-card flex flex-col h-full rounded-lg overflow-hidden hover-lift transition-all border border-border/40">
      <Link
        to="/title/$titleSlug/$chapterSlug"
        params={{ titleSlug: seriesSlug, chapterSlug: chapter.slug }}
        search={pageSearch}
        className="block shrink-0"
      >
        <div className="relative aspect-[3/4] overflow-hidden bg-neutral-950">
          <OptimizedImage
            src={chapter.series?.cover_url ?? null}
            alt={chapter.series?.title ?? ""}
            seriesId={chapter.series?.id}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded bg-black/80 border border-white/20 px-2 py-0.5 text-xs font-semibold text-white shadow-md backdrop-blur-md">
            <BookOpen className="h-3.5 w-3.5 text-purple-400" />
            <span>Ch. {chapter.chapter_number}</span>
          </div>
          {showProgress && progressPercent > 0 && (
            <div className="absolute top-2 right-2 rounded bg-black/85 border border-purple-500/40 px-1.5 py-0.5 text-[10px] font-bold text-purple-300 backdrop-blur-md">
              {progressPercent}%
            </div>
          )}
        </div>
      </Link>
      <div className="p-3 bg-surface-1/90 flex flex-col justify-between flex-1 min-w-0">
        <div>
          <Link
            to="/title/$slug"
            params={{ slug: seriesSlug }}
            title={chapter.series?.title || ""}
            className="block truncate text-sm font-semibold leading-snug text-white hover:text-purple-400 transition-colors"
          >
            {chapter.series?.title}
          </Link>
          <p className="mt-1 text-xs text-neutral-400 truncate font-medium tabular-nums">
            Chapter {chapter.chapter_number}
            {chapter.page_index && chapter.page_index > 0
              ? chapter.page_count && chapter.page_count > 1
                ? ` · Pg ${Math.min(chapter.page_index + 1, chapter.page_count)}/${chapter.page_count}`
                : ` · Pg ${chapter.page_index + 1}`
              : ""}
          </p>
        </div>
        <div className="mt-2">
          {showProgress && progressPercent > 0 && (
            <div className="mb-2 w-full bg-secondary/80 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-purple-500 h-full rounded-full transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}
          <div
            className="flex items-center gap-1 text-xs text-neutral-400"
            title={chapter.created_at ? `${timeLabel}: ${formatUserDateTime(chapter.created_at)} (${getUserTimeZone()})` : undefined}
          >
            <Clock className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
            <span className="truncate">
              {timeLabel} {formatTimeAgo(chapter.created_at)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

function HistoryGridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 min-[380px]:grid-cols-2 sm:grid-cols-3 md:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {[...Array(12)].map((_, i) => (
        <div key={i} className="overflow-hidden rounded-lg border border-border/40 bg-card">
          <div className="aspect-[3/4] animate-pulse bg-secondary" />
          <div className="space-y-2 p-3">
            <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-secondary" />
          </div>
        </div>
      ))}
    </div>
  );
}

function isHistorySection(section: string): section is HistorySection {
  return (
    section === "followed-chapters" ||
    section === "reading-history" ||
    section === "latest-updates"
  );
}

function getCutoffDate(period: Period): string | null {
  if (period === "all") return null;

  const date = new Date();
  if (period === "day") date.setUTCDate(date.getUTCDate() - 1);
  if (period === "week") date.setUTCDate(date.getUTCDate() - 7);
  if (period === "month") date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString();
}
