"use client";

import React, { useState, useMemo } from "react";
import Image from "next/image";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { 
  BookOpen, 
  Bookmark,
  MessageSquare,
  Star, 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown, 
  ChevronUp, 
  Bell, 
  Trophy, 
  Zap, 
  CheckCircle2, 
  Sparkles, 
  Award, 
  Share2,
  Users,
  Plus,
  Trash2,
  HeartHandshake,
  Search,
  Loader2,
  MessageSquareHeart,
  Quote,
  Check
} from "lucide-react";
import { toast } from "sonner";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { isDemoSeriesId } from "@/data/demo-catalog";
import { useAuth, useIsAdmin } from "@/hooks/useAuth";
import { getLastReadChapter, type LastReadSeriesRecord } from "@/lib/reading-position";
import {
  buildOneClickResumeHref,
  formatOneClickButtonLabel,
  type UnifiedResumeTarget,
} from "@/lib/personal-library";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {MemberName,MemberPortrait} from "@/components/cosmetics/Identity"
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useDragScroll, DRAG_SCROLL_CONTAINER_CLASS } from "@/hooks/useDragScroll";
import { TITLE_CARD_WIDTH, TITLE_COVER_CLASS } from "@/components/titleCardStyles";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { formatAppDate, formatTimeAgo } from "@/lib/date";
import { fetchSeriesBySlug } from "@/lib/series-slug";
import { getCleanChapterSlug } from "@/lib/chapter-utils";

import { TopFollowersWidget } from "@/components/series/SeriesFollowersStack";
import { ReaderVerdictSidebar } from "@/components/series/ReaderVerdictSidebar";
import { SeriesOriginFlag } from "@/components/series/SeriesOriginFlag";
import { SeriesMetadataImportDialog } from "@/components/admin/ComickMetadataImporter";
import { MangaBakaSeriesInsights } from "@/components/series/MangaBakaSeriesInsights";

function SideWidgets({
  seriesId,
  slug,
  seriesTitle,
  seriesType,
  genres,
  followersCount,
  totalChapters,
  chapters,
  onJumpToReviews,
}: {
  seriesId: string;
  slug: string;
  seriesTitle: string;
  seriesType?: string | null;
  genres: Array<{ id: string; name: string; slug: string }>;
  followersCount: number;
  seriesStatus?: string | null;
  totalChapters: number;
  chapters?: Array<{ id: string; chapter_number: number }>;
  onJumpToReviews: (reviewId?: string) => void;
}) {
  return (
    <aside
      data-no-snow
      className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)] gap-5 items-start min-w-0"
    >
      {/* Reader Verdict & Featured Collections */}
      <ReaderVerdictSidebar
        seriesId={seriesId}
        slug={slug}
        seriesTitle={seriesTitle}
        seriesType={seriesType}
        genres={genres}
        onJumpToReviews={onJumpToReviews}
      />

      <div className="space-y-4 min-w-0">
        {/* Personal Reading Progress Tracker */}
        <ReadingProgressWidget seriesId={seriesId} slug={slug} totalChapters={totalChapters} chapters={chapters} />

        {/* Live Top Followers */}
        <TopFollowersWidget seriesId={seriesId} slug={slug} followersCount={followersCount} />
      </div>
    </aside>
  );
}

import { LiveSeriesEditor } from "@/components/admin/LiveSeriesEditor";
import { SeriesHeader } from "./SeriesHeader";
import { SeriesActions } from "./SeriesActions";
import { ChapterList } from "./ChapterList";
import { SeriesReviewsSection } from "./SeriesReviewsSection";
import { SharedUniverseSection } from "./SharedUniverseSection";
import { SeriesMomentsPanel } from "@/components/moments/SeriesMomentsPanel";

/* ------------------------------------------------------------------ */
/*  TitleDetailPageContent — thin shell that:                         */
/*  1. Owns the top-level series query (shared across sub-components) */
/*  2. Passes stable props to memoized children                       */
/*  3. Does NOT hold chapter pagination/search/sort state             */
/* ------------------------------------------------------------------ */


export default function TitleDetailPageContent({
  slug,
  initialSeriesData,
  initialChaptersData,
}: {
  slug: string;
  initialSeriesData?: any;
  initialChaptersData?: any[];
}) {
  const { user } = useAuth();
  const { isAdmin, isMod, isUploader } = useIsAdmin();
  const canManageSeries = isAdmin || isMod || isUploader;
  const qc = useQueryClient();

  const seriesQ = useQuery({
    queryKey: ["series", "detail", slug],
    queryFn: async () => {
      const data = await fetchSeriesBySlug(slug);
      if (!data) throw new Error("Series not found");
      return data;
    },
    initialData: initialSeriesData,
    retry: false,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 20,
  });

  // Always-fresh live view_count & rating_average (never stuck on ISR cache)
  const liveStatsQ = useQuery({
    queryKey: ["series-live-stats", seriesQ.data?.id],
    queryFn: async () => {
      if (!seriesQ.data?.id) return null;
      const { data, error } = await supabase
        .from("series")
        .select("view_count, rating_average")
        .eq("id", seriesQ.data.id)
        .maybeSingle();
      if (error) throw error;
      return data as { view_count: number; rating_average: number } | null;
    },
    enabled: !!seriesQ.data?.id && isSupabaseConfigured() && !isDemoSeriesId(seriesQ.data?.id),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });

  // Lightweight queries that only affect SeriesHeader props
  const followersCount = useQuery({
    queryKey: ["followers-count", slug],
    queryFn: async () => {
      if (!seriesQ.data) return 0;
      const { count, error } = await supabase
        .from("user_library")
        .select("*", { count: "exact", head: true })
        .eq("series_id", seriesQ.data.id);
      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!seriesQ.data && isSupabaseConfigured() && !isDemoSeriesId(seriesQ.data?.id),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });

  const ratingsSummary = useQuery({
    queryKey: ["series-ratings-summary", seriesQ.data?.id],
    queryFn: async () => {
      if (!seriesQ.data?.id) return { count: 0, avg10: 0 };
      const { data, error } = await supabase
        .from("ratings")
        .select("rating")
        .eq("series_id", seriesQ.data.id);
      if (error) throw error;
      const rows = (data ?? [])
        .map((r: any) => Number(r.rating))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (rows.length === 0) return { count: 0, avg10: 0 };
      const sum = rows.reduce((a, b) => a + b, 0);
      return {
        count: rows.length,
        avg10: Math.round((sum / rows.length) * 100) / 100,
      };
    },
    enabled: !!seriesQ.data && isSupabaseConfigured() && !isDemoSeriesId(seriesQ.data?.id),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });

  // Session-deduplicated view increment when visiting /title/[slug]
  const activeSeriesId = seriesQ.data?.id;
  React.useEffect(() => {
    if (!activeSeriesId || !isSupabaseConfigured() || isDemoSeriesId(activeSeriesId)) return;
    const key = `vnr-viewed-series-${activeSeriesId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    (async () => {
      try {
        const { error } = await supabase.rpc("increment_series_view", { _series_id: activeSeriesId });
        if (!error) {
          qc.invalidateQueries({ queryKey: ["series-live-stats", activeSeriesId] });
        }
      } catch {}
    })();
  }, [activeSeriesId, qc]);

  // Real-time subscription for live views, follows, and ratings
  const seriesChannelId = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  React.useEffect(() => {
    if (!activeSeriesId || !isSupabaseConfigured() || isDemoSeriesId(activeSeriesId)) return;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase
        .channel(`series-live-${activeSeriesId}-${seriesChannelId}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "series", filter: `id=eq.${activeSeriesId}` },
          (payload: any) => {
            const next = payload?.new;
            if (!next) return;
            qc.setQueryData(["series-live-stats", activeSeriesId], {
              view_count: Number(next.view_count ?? 0),
              rating_average: Number(next.rating_average ?? 0),
            });
            qc.setQueryData(["series", "detail", slug], (old: any) =>
              old
                ? {
                    ...old,
                    view_count: next.view_count ?? old.view_count,
                    rating_average: next.rating_average ?? old.rating_average,
                  }
                : old
            );
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "user_library", filter: `series_id=eq.${activeSeriesId}` },
          () => {
            qc.invalidateQueries({ queryKey: ["followers-count", slug] });
            qc.invalidateQueries({ queryKey: ["series-followers", activeSeriesId] });
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "ratings", filter: `series_id=eq.${activeSeriesId}` },
          () => {
            qc.invalidateQueries({ queryKey: ["series-ratings-summary", activeSeriesId] });
            qc.invalidateQueries({ queryKey: ["series-live-stats", activeSeriesId] });
          }
        )
        .subscribe();
    } catch {}

    return () => {
      try {
        if (channel) supabase.removeChannel(channel);
      } catch {}
    };
  }, [activeSeriesId, qc, slug, seriesChannelId]);

  const seriesRank = useQuery({
    queryKey: ["series-rank", slug],
    queryFn: async () => {
      if (!seriesQ.data) return null;
      const { data, error } = await supabase
        .from("series")
        .select("id")
        .order("view_count", { ascending: false })
        .limit(500);
      if (error) throw error;
      const rank = data?.findIndex((s) => s.id === seriesQ.data.id);
      return rank !== undefined && rank >= 0 ? rank + 1 : null;
    },
    enabled: !!seriesQ.data && isSupabaseConfigured() && !isDemoSeriesId(seriesQ.data?.id),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
  });

  // Authoritative reading history for 1-click "Resume" (including <50% page/scroll positions across devices)
  const readingHistory = useQuery({
    queryKey: ["reading-history", slug, user?.id],
    queryFn: async () => {
      if (!user || !seriesQ.data) return null;
      const fullRes = await (supabase.from("reading_history") as any)
        .select(
          "chapter_id,page_index,page_count,scroll_ratio,progress,updated_at,chapters:chapter_id(id,slug,chapter_number,title,status,scheduled_at)"
        )
        .eq("user_id", user.id)
        .eq("series_id", seriesQ.data.id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!fullRes.error) return fullRes.data;
      const { data } = await supabase
        .from("reading_history")
        .select("chapter_id,progress,updated_at,chapters(id,slug,chapter_number,title,status,scheduled_at)")
        .eq("user_id", user.id)
        .eq("series_id", seriesQ.data.id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data;
    },
    enabled: !!user && !!seriesQ.data,
    staleTime: 1000 * 5,
  });

  const libraryStatus = useQuery({
    queryKey: ["library-status", slug, user?.id],
    queryFn: async () => {
      if (!user || !seriesQ.data) return null;
      const { data } = await supabase
        .from("user_library")
        .select("reading_status")
        .eq("user_id", user.id)
        .eq("series_id", seriesQ.data.id)
        .maybeSingle();
      return data?.reading_status ?? null;
    },
    enabled: !!user && !!seriesQ.data,
    staleTime: 1000 * 60 * 2,
  });

  const uniqueChapterCount = React.useMemo(() => {
    if (!initialChaptersData) return 0;
    const uniqueChapters = new Set(
      initialChaptersData.map((ch) => Math.floor(ch.chapter_number))
    );
    return uniqueChapters.size;
  }, [initialChaptersData]);

  // --------------- Hooks kept unconditionally above early returns ---------------

  const liveSeries = React.useMemo(() => {
    const base = seriesQ.data;
    if (!base) return null;
    const rawView = liveStatsQ.data
      ? Number(liveStatsQ.data.view_count ?? 0)
      : Number(base.view_count ?? 0);
    // True 0-10 average computed directly from public.ratings rows (fallback normalizes DB 0-5 column)
    let resolvedAvg10 = 0;
    if (ratingsSummary.data) {
      resolvedAvg10 = ratingsSummary.data.count > 0 ? ratingsSummary.data.avg10 : 0;
    } else {
      const dbRaw = Number(liveStatsQ.data?.rating_average ?? base.rating_average ?? 0);
      resolvedAvg10 = dbRaw > 0 && dbRaw <= 5 ? dbRaw * 2 : dbRaw;
    }
    return {
      ...base,
      view_count: rawView,
      rating_average: resolvedAvg10,
    };
  }, [seriesQ.data, liveStatsQ.data, ratingsSummary.data]);

  const [localLastRead, setLocalLastRead] = React.useState<LastReadSeriesRecord | null>(null);

  React.useEffect(() => {
    const read = () => setLocalLastRead(getLastReadChapter(slug, user?.id ?? "guest"));
    read();
    window.addEventListener("mommyscans-read-sync", read);
    return () => window.removeEventListener("mommyscans-read-sync", read);
  }, [slug, user?.id]);

  // Compute read button props
  const [communityTab, setCommunityTab] = useState<"comments" | "moments" | "characters" | "related">("comments");
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "moments") setCommunityTab("moments");
  }, []);

  // --------------- Loading & Error states ---------------

  if (seriesQ.isLoading) {
    return <div className="container mx-auto px-4 py-12"><div className="h-96 animate-pulse rounded-lg bg-secondary" /></div>;
  }
  if (!seriesQ.data || !liveSeries) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Series not found</h1>
        <Link href="/browse" className="text-primary">Back to browse</Link>
      </div>
    );
  }

  const s = seriesQ.data;

  // --------------- Derived props (stable across renders) ---------------

  const genres = ((s.series_genres as any[]) ?? [])
    .map((sg) => sg.genre)
    .filter(Boolean) as Array<{ id: string; name: string; slug: string }>;
  const tags = ((s.series_tags as any[]) ?? [])
    .map((st: any) => st.tag)
    .filter(Boolean) as Array<{ id: string; name: string; slug: string; color: string; icon: string }>;
  const authors = splitNames(s.author);
  const artists = splitNames(s.artist);
  const contentRating = (s as { content_rating?: string }).content_rating;

  // Deterministically resolve earliest and latest LIVE published chapters (excluding drafts & future holds)
  const nowMs = Date.now();
  const sortedHostedChapters = (initialChaptersData ?? [])
    .filter((c) => {
      if (!c || c.chapter_number == null || Number.isNaN(Number(c.chapter_number))) return false;
      if (c.status && c.status !== "published") return false;
      if (c.scheduled_at && Date.parse(c.scheduled_at) > nowMs) return false;
      return true;
    })
    .sort((a, b) => Number(a.chapter_number) - Number(b.chapter_number));
  const firstChapter = sortedHostedChapters[0];
  const latestChapter = sortedHostedChapters[sortedHostedChapters.length - 1];
  const earliestChapterNumber =
    firstChapter != null ? Number(firstChapter.chapter_number) : null;
  const latestChapterNumber =
    latestChapter != null ? Number(latestChapter.chapter_number) : null;
  const latestChapterSlug = latestChapter ? getCleanChapterSlug(latestChapter) : undefined;

  // Pick freshest resume state across canonical DB and local browser storage
  const dbRow: any = readingHistory.data;
  const dbTs = dbRow?.updated_at ? Date.parse(dbRow.updated_at) : 0;
  const localTs = localLastRead?.timestamp ? Number(localLastRead.timestamp) : 0;

  const freshestRead =
    dbRow && dbTs >= localTs
      ? {
          chapterId: dbRow.chapter_id as string | null,
          slug: dbRow.chapters?.slug as string | null,
          chapterNumber:
            dbRow.chapters?.chapter_number != null
              ? Number(dbRow.chapters.chapter_number)
              : null,
          pageIndex: Math.max(0, Number(dbRow.page_index ?? 0)),
          pageCount:
            dbRow.page_count != null && Number(dbRow.page_count) > 0
              ? Number(dbRow.page_count)
              : null,
          scrollRatio: Math.max(0, Math.min(1, Number(dbRow.scroll_ratio ?? 0))),
          progress: Math.max(0, Math.min(100, Number(dbRow.progress ?? 0))),
          updatedAt: String(dbRow.updated_at),
        }
      : localLastRead
        ? {
            chapterId: localLastRead.chapter_id ?? null,
            slug: localLastRead.slug,
            chapterNumber: Number(localLastRead.chapter_number),
            pageIndex: Math.max(0, Number(localLastRead.page_index ?? 0)),
            pageCount:
              localLastRead.page_count != null && Number(localLastRead.page_count) > 0
                ? Number(localLastRead.page_count)
                : null,
            scrollRatio: Math.max(0, Math.min(1, Number(localLastRead.scroll_ratio ?? 0))),
            progress: Math.max(0, Math.min(100, Number(localLastRead.progress ?? 0))),
            updatedAt: localLastRead.timestamp
              ? new Date(localLastRead.timestamp).toISOString()
              : null,
          }
        : null;

  // Match against live published chapters ONLY (never link to deleted/draft/future-scheduled 404s!)
  const matchedLiveChapter = freshestRead
    ? sortedHostedChapters.find(
        (c) =>
          (freshestRead.chapterId && c.id === freshestRead.chapterId) ||
          (freshestRead.slug &&
            getCleanChapterSlug(c.slug) === getCleanChapterSlug(freshestRead.slug)) ||
          (freshestRead.chapterNumber != null &&
            Number(c.chapter_number) === Number(freshestRead.chapterNumber))
      )
    : null;

  let computedResumeTarget: UnifiedResumeTarget | null = null;
  let resumeSubtitle: string | null = null;

  if (freshestRead && matchedLiveChapter) {
    const chNum = Number(matchedLiveChapter.chapter_number);
    const nextLive =
      sortedHostedChapters.find((c) => Number(c.chapter_number) > chNum) ?? null;
    const agoText = freshestRead.updatedAt ? formatTimeAgo(freshestRead.updatedAt) : null;

    if (freshestRead.progress < 98) {
      computedResumeTarget = {
        mode: "continue_chapter",
        chapterId: matchedLiveChapter.id,
        chapterSlug: matchedLiveChapter.slug,
        chapterNumber: chNum,
        pageIndex: freshestRead.pageIndex,
        pageCount: freshestRead.pageCount,
        scrollRatio: freshestRead.scrollRatio,
        progress: freshestRead.progress,
      };
      const pgPart =
        freshestRead.pageCount && freshestRead.pageCount > 1
          ? `Pg ${Math.min(freshestRead.pageIndex + 1, freshestRead.pageCount)}/${freshestRead.pageCount}`
          : freshestRead.pageIndex > 0
            ? `Pg ${freshestRead.pageIndex + 1}`
            : freshestRead.progress > 0
              ? `${Math.round(freshestRead.progress)}%`
              : null;
      resumeSubtitle = [pgPart, agoText ? `Read ${agoText}` : null].filter(Boolean).join(" · ") || null;
    } else if (nextLive) {
      computedResumeTarget = {
        mode: "next_chapter",
        chapterId: nextLive.id,
        chapterSlug: nextLive.slug,
        chapterNumber: Number(nextLive.chapter_number),
        pageIndex: 0,
        pageCount: null,
        scrollRatio: 0,
        progress: 0,
      };
      resumeSubtitle = agoText ? `Finished Ch. ${chNum} · ${agoText}` : `Finished Ch. ${chNum}`;
    } else {
      computedResumeTarget = {
        mode: "caught_up",
        chapterId: matchedLiveChapter.id,
        chapterSlug: matchedLiveChapter.slug,
        chapterNumber: chNum,
        pageIndex: 0,
        pageCount: freshestRead.pageCount,
        scrollRatio: 0,
        progress: 100,
      };
      resumeSubtitle = agoText ? `Caught up · ${agoText}` : "Caught up";
    }
  } else if (freshestRead && !matchedLiveChapter && sortedHostedChapters.length > 0) {
    // Safe deleted/unpublished chapter fallback!
    const targetNum = freshestRead.chapterNumber ?? 0;
    const nearest = [...sortedHostedChapters].sort(
      (a, b) =>
        Math.abs(Number(a.chapter_number) - targetNum) -
        Math.abs(Number(b.chapter_number) - targetNum)
    )[0];
    computedResumeTarget = {
      mode: "fallback_available",
      chapterId: nearest.id,
      chapterSlug: nearest.slug,
      chapterNumber: Number(nearest.chapter_number),
      fallbackFromChapter: freshestRead.chapterNumber,
      pageIndex: 0,
      pageCount: null,
      scrollRatio: 0,
      progress: 0,
    };
    resumeSubtitle =
      freshestRead.chapterNumber != null
        ? `Ch. ${freshestRead.chapterNumber} unavailable · Nearest live release`
        : "Saved chapter unavailable · Nearest live release";
  } else if (firstChapter) {
    computedResumeTarget = {
      mode: "start_first",
      chapterId: firstChapter.id,
      chapterSlug: firstChapter.slug,
      chapterNumber: Number(firstChapter.chapter_number),
      pageIndex: 0,
      pageCount: null,
      scrollRatio: 0,
      progress: 0,
    };
  }

  const readChapterSlug = computedResumeTarget
    ? getCleanChapterSlug(computedResumeTarget.chapterSlug)
    : undefined;
  const readChapterHref = computedResumeTarget
    ? buildOneClickResumeHref(slug, computedResumeTarget)
    : undefined;
  const readChapterNumber = computedResumeTarget?.chapterNumber ?? null;
  const readButtonText = formatOneClickButtonLabel(computedResumeTarget);

  return (
    <div className="min-h-screen bg-background relative pb-28 md:pb-12">
      {/* Background decorations container (clipped internally without breaking page scroll) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none z-0">
        {/* Widescreen official banner backdrop (fallback to cover_url) */}
        {(s.banner_url || s.cover_url) && (() => {
          const heroBackdrop = s.banner_url || s.cover_url;
          const isVideo = heroBackdrop.toLowerCase().split("?")[0].endsWith(".mp4");
          return (
            <div className="absolute top-0 left-0 w-full h-[460px]">
              {isVideo ? (
                <video
                  src={heroBackdrop}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover object-center opacity-[0.36] saturate-[1.08]"
                />
              ) : (
                <Image
                  src={heroBackdrop}
                  alt=""
                  fill
                  priority
                  unoptimized
                  sizes="100vw"
                  className="object-cover object-center opacity-[0.36] saturate-[1.08]"
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-[#06060a]/30 via-[#06060a]/75 to-background" />
              <div className="absolute inset-0 bg-gradient-to-r from-background/85 via-transparent to-background/60" />
            </div>
          );
        })()}

        {/* Background zero-blur glow */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 420px at 92% 94%, var(--accent-soft, rgba(168,85,247,0.08)), transparent 72%)",
          }}
        />
      </div>

      <div className="title-detail-shell mx-auto w-full max-w-[1080px] px-4 sm:px-6 lg:px-8 py-5 lg:py-7 relative z-10">
        {/* Top Navigation & Utility Bar (Breadcrumb on left, Share, Import Metadata & Live Edit on right) */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/home" },
              { label: s.title },
            ]}
          />

          <div data-no-snow className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (typeof window === "undefined") return;
                const url = window.location.href;
                if (navigator.share) {
                  navigator.share({ title: document.title, url }).catch(() => {});
                } else {
                  navigator.clipboard.writeText(url).then(() => {
                    toast.success("Series link copied to clipboard");
                  });
                }
              }}
              title="Share series"
              aria-label="Share series"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-1)]/90 hover:bg-[var(--surface-2)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Share</span>
            </button>
            {canManageSeries && (
              <SeriesMetadataImportDialog
                seriesId={s.id}
                seriesTitle={liveSeries.title || s.title}
                slug={slug}
              />
            )}
            <div className="hidden sm:block">
              <LiveSeriesEditor series={liveSeries} slug={slug} />
            </div>
          </div>
        </div>

        {/* atsu.moe Full-Width Desktop Series Title + Origin Flag Directly Above the 2-Column <article> */}
        <div className="hidden sm:flex items-center gap-2.5 mb-4">
          <SeriesOriginFlag
            type={liveSeries.type}
            alternativeTitles={liveSeries.alternative_titles}
            size="md"
          />
          <p
            aria-hidden="true"
            className="type-series-title text-foreground tracking-tight"
          >
            {liveSeries.title || s.title}
          </p>
        </div>

        {/* atsu.moe Unified 2-Column <article>: Sticky Left Cover Sidebar + Right Metadata & Chapters */}
        <article className="flex flex-col gap-5 sm:grid sm:grid-cols-[212px_minmax(0,1fr)] lg:grid-cols-[224px_minmax(0,1fr)] sm:gap-6 lg:gap-8 items-start">
          <SeriesActions
            slug={slug}
            seriesId={s.id}
            coverUrl={liveSeries.cover_url || s.cover_url}
            title={liveSeries.title || s.title}
            alternativeTitles={liveSeries.alternative_titles}
            seriesType={liveSeries.type}
            seriesStatus={liveSeries.status}
            releaseYear={liveSeries.release_year}
            authorName={authors[0] || artists[0] || null}
            seriesRank={seriesRank.data}
            ratingAverage={liveSeries.rating_average}
            ratingsCount={ratingsSummary.data?.count ?? 0}
            followersCount={followersCount.data ?? 0}
            viewCount={liveSeries.view_count}
            uniqueChapterCount={uniqueChapterCount}
            earliestChapterNumber={earliestChapterNumber}
            seriesRecord={liveSeries}
            readChapterSlug={readChapterSlug}
            readChapterHref={readChapterHref}
            readButtonText={readButtonText}
            resumeSubtitle={resumeSubtitle}
            readChapterNumber={readChapterNumber != null ? Number(readChapterNumber) : null}
            latestChapterSlug={latestChapterSlug}
            latestChapterNumber={latestChapterNumber}
            hasChapters={sortedHostedChapters.length > 0}
            onJumpToMoments={() => {
              setCommunityTab("moments");
              window.setTimeout(() => {
                document
                  .getElementById("community-tabs")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }, 60);
            }}
          />

          <div className="min-w-0 space-y-5">
            <SeriesHeader
              series={liveSeries}
              slug={slug}
              genres={genres}
              tags={tags}
              authors={authors}
              artists={artists}
              contentRating={contentRating}
              seriesRank={seriesRank.data}
              ratingsCount={ratingsSummary.data?.count ?? 0}
              followersCount={followersCount.data ?? 0}
              uniqueChapterCount={uniqueChapterCount}
              earliestChapterNumber={earliestChapterNumber}
              latestChapterNumber={latestChapterNumber}
            />

            <ChapterList
              slug={slug}
              seriesId={s.id}
              seriesTitle={s.title}
              seriesCoverUrl={liveSeries.cover_url || s.cover_url}
              seriesStatus={s.status}
              seriesType={s.type}
              initialChaptersData={initialChaptersData}
            />
          </div>
        </article>

        {/* Lower Showcase Band (atsu.moe style below <article>: Reader Verdict, Collections & Top Followers) */}
        <div className="mt-10 pt-8 border-t border-border/40">
          <SideWidgets
            seriesId={s.id}
            slug={slug}
            seriesTitle={s.title}
            seriesType={s.type}
            genres={genres}
            followersCount={followersCount.data ?? 0}
            seriesStatus={s.status}
            totalChapters={uniqueChapterCount || (initialChaptersData?.length ?? 0)}
            chapters={initialChaptersData || []}
            onJumpToReviews={(reviewId) => {
              setCommunityTab("comments");
              window.setTimeout(() => {
                const target = reviewId
                  ? document.getElementById(`review-${reviewId}`) || document.getElementById("community-tabs")
                  : document.getElementById("community-tabs");
                target?.scrollIntoView({ behavior: "smooth", block: "center" });
              }, 80);
            }}
          />

          <MangaBakaSeriesInsights
            slug={slug}
            title={liveSeries.title || s.title}
            cmsMetadata={(liveSeries as any)?.cms_metadata}
          />
        </div>

        {/* Unified Lower Community Tab Bar */}
        <section id="community-tabs" className="mt-10 space-y-5">
          <div
            data-no-snow
            role="tablist"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-1.5"
          >
            {(
              [
                { id: "comments", label: "Comments & Reviews" },
                { id: "moments", label: "Moments" },
                { id: "characters", label: "Characters & Cast" },
                { id: "related", label: "Related" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={communityTab === t.id}
                onClick={() => setCommunityTab(t.id)}
                className={`shrink-0 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                  communityTab === t.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-[var(--surface-2)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {communityTab === "comments" && (
            <SeriesReviewsSection
              seriesId={s.id}
              seriesTitle={s.title}
              slug={slug}
              currentRating={liveSeries.rating_average}
            />
          )}

          {communityTab === "moments" && (
            <SeriesMomentsPanel
              seriesId={s.id}
              seriesSlug={slug}
              seriesTitle={s.title}
              chapters={initialChaptersData || []}
            />
          )}

          {communityTab === "characters" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[
                ...(authors.map((name) => ({ name, role: "Story & Author" }))),
                ...(artists.map((name) => ({ name, role: "Lead Artist" }))),
                ...(authors.length === 0 && artists.length === 0
                  ? [{ name: s.title, role: "Featured Series Cast" }]
                  : []),
              ].map((person, i) => (
                <div
                  key={`${person.name}-${person.role}-${i}`}
                  className="flex items-center gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4"
                >
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-sm font-black text-foreground">
                    {person.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-foreground">{person.name}</div>
                    <div className="text-xs text-muted-foreground">{person.role}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {communityTab === "related" && (
            <div id="shared-universe">
              <SharedUniverseSection
                currentSeries={{
                  id: s.id,
                  slug: s.slug,
                  title: s.title,
                  universe: (s as any).universe,
                  universe_role: (s as any).universe_role,
                }}
              />
            </div>
          )}
        </section>

        {/* Recommendations Section — always visible cleanly below */}
        <div className="mt-14 pt-10 border-t border-border/40">
          <RecommendationsSection currentSeries={s} />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  TitleSidePanel — 3 New Features for Side Panel                     */
/* ------------------------------------------------------------------ */

const TitleSidePanel = React.memo(function TitleSidePanel({
  seriesId,
  seriesStatus,
  totalChapters,
  chapters,
}: {
  seriesId: string;
  seriesStatus?: string | null;
  totalChapters: number;
  chapters?: Array<{ id: string; chapter_number: number }>;
}) {
  return (
    <aside className="space-y-6 min-w-0">
      {/* Feature 1: Share Series Feature */}
      <ShareWidget />

      {/* Feature 2: Personal Reading Progress Tracker */}
      <ReadingProgressWidget seriesId={seriesId} totalChapters={totalChapters} chapters={chapters} />
    </aside>
  );
});

/* ------------------------------------------------------------------ */
/*  Feature 1: Share Series Widget                                    */
/* ------------------------------------------------------------------ */

function ShareWidget() {
  const handleShare = () => {
    if (typeof window !== "undefined") {
      const url = window.location.href;
      if (navigator.share) {
        navigator.share({
          title: document.title,
          url: url,
        }).catch(() => {});
      } else {
        navigator.clipboard.writeText(url).then(() => {
          toast.success("Link copied to clipboard!");
        });
      }
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-neutral-950 p-3.5 shadow-md">
      <div className="flex items-center gap-2.5">
        <div className="p-2 rounded-lg bg-white/5 border border-white/10 text-purple-400 shrink-0">
          <Share2 className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">Share Series</h3>
          <p className="text-[10px] text-neutral-400 truncate font-sans">Share with friends & community</p>
        </div>
      </div>
      <div className="mt-2.5">
        <Button
          variant="outline"
          size="sm"
          onClick={handleShare}
          className="w-full text-xs font-mono font-bold h-7.5 rounded-lg border-white/10 bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white cursor-pointer"
        >
          Share Link
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Feature 2: Reading Progress & XP Tracker Widget                    */
/* ------------------------------------------------------------------ */

function ReadingProgressWidget({
  seriesId,
  slug,
  totalChapters,
  chapters,
}: {
  seriesId: string;
  slug?: string;
  totalChapters: number;
  chapters?: Array<{ id: string; chapter_number: number }>;
}) {
  const { user } = useAuth();

  const progressQ = useQuery({
    queryKey: ["reading-progress-widget", seriesId, user?.id],
    queryFn: async () => {
      if (!user) return new Set<string>();

      const { data, error } = await supabase
        .from("reading_history")
        .select("chapter_id")
        .eq("user_id", user.id)
        .eq("series_id", seriesId)
        .gte("progress", 50);

      if (error) throw error;
      return new Set<string>((data || []).map((r) => r.chapter_id));
    },
    enabled: !!user,
    staleTime: 1000 * 5,
  });

  // Calculate unique chapter numbers read across all scan sources
  const readChapterNumbers = React.useMemo(() => {
    const numbers = new Set<number>();
    if (!progressQ.data || !chapters) return numbers;
    for (const ch of chapters) {
      if (progressQ.data.has(ch.id)) {
        numbers.add(Number(ch.chapter_number));
      }
    }
    return numbers;
  }, [progressQ.data, chapters]);

  const readCount = readChapterNumbers.size;
  const progressPercent = totalChapters > 0 ? Math.min(100, Math.round((readCount / totalChapters) * 100)) : 0;

  if (!user && readCount === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-primary">
            <Trophy className="h-3.5 w-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-foreground">Your Progress</h3>
            <p className="text-[11px] text-muted-foreground font-sans tabular-nums">
              {readCount} of {totalChapters} chapters read
            </p>
          </div>
        </div>
        <span className="text-xs font-mono font-bold text-primary tabular-nums">{progressPercent}%</span>
      </div>

      <Progress value={progressPercent} className="h-1.5 bg-[var(--surface-2)]" />

      {!user && (
        <p className="text-[11px] text-muted-foreground text-center font-sans">
          <Link
            href={slug ? `/auth?redirect=${encodeURIComponent(`/title/${slug}`)}` : "/auth"}
            className="text-primary hover:underline font-semibold"
          >
            Sign in
          </Link>{" "}
          to sync progress across devices
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  RecommendationsSection — 7-per-row grid matching plot, style & genre */
/* ------------------------------------------------------------------ */

const STORY_PLOT_TROPES = [
  "cultivation", "murim", "martial arts", "regression", "reincarnation", "isekai",
  "transmigration", "system", "dungeon", "tower", "hunter", "gate", "level up",
  "overpowered", "magic", "academy", "necromancer", "villainess", "otome", "romance",
  "revenge", "betrayal", "monster", "apocalypse", "survival", "vr", "game", "modern",
  "historical", "royalty", "emperor", "dragon", "god", "demon", "sword", "alchemy",
  "sovereign", "lazy", "lord", "master", "sect", "beast", "chaos", "heavenly", "reborn",
  "peerless", "genius", "ranker", "constellation", "monarch", "villain", "shadow", "assassin",
  "comedy", "misunderstanding", "harem", "slice of life", "school", "supernatural", "wuxia", "xianxia"
];

const RecommendationsSection = React.memo(function RecommendationsSection({
  currentSeries,
}: {
  currentSeries: any;
}) {
  const currentSeriesId = currentSeries?.id;
  const currentType = currentSeries?.type;
  const currentAuthor = (currentSeries?.author || "").toLowerCase().trim();
  const currentArtist = (currentSeries?.artist || "").toLowerCase().trim();

  const currentGenres: string[] = (currentSeries?.series_genres || [])
    .map((sg: any) => sg?.genre?.slug?.toLowerCase() || sg?.genre?.name?.toLowerCase() || (typeof sg === "string" ? sg.toLowerCase() : null))
    .filter(Boolean);

  const currentTags: string[] = (currentSeries?.series_tags || [])
    .map((st: any) => st?.tag?.slug?.toLowerCase() || st?.tag?.name?.toLowerCase() || (typeof st === "string" ? st.toLowerCase() : null))
    .filter(Boolean);

  const currentTitleWords = (currentSeries?.title || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter((w: string) => w.length > 3);

  const sourceText = `${currentSeries?.title || ""} ${currentSeries?.description || ""}`.toLowerCase();
  const sourceTropes = STORY_PLOT_TROPES.filter((trope) => sourceText.includes(trope));

  const recommendations = useQuery({
    queryKey: ["recommendations-strict-grid-50pct", currentSeriesId, currentType],
    queryFn: async () => {
      try {
        // Primary query: same type only (novels→novels, manhwa→manhwa, etc.)
        const { data, error } = await supabase
          .from("series")
          .select(
            "id,slug,title,cover_url,type,description,rating_average,status,author,artist,series_genres(genre:genres(name,slug)),series_tags(tag:tags(name,slug))"
          )
          .neq("id", currentSeriesId)
          .eq("is_hidden", false)
          .eq("type", currentType)
          .order("rating_average", { ascending: false })
          .limit(200);

        if (error) {
          console.warn("[Recommendations] Fetch error:", error);
          return [];
        }

        const scoreCandidates = (candidates: any[]) =>
          candidates.map((candidate: any) => {
            const candGenres: string[] = (candidate?.series_genres || [])
              .map((sg: any) => sg?.genre?.slug?.toLowerCase() || sg?.genre?.name?.toLowerCase())
              .filter(Boolean);

            const candTags: string[] = (candidate?.series_tags || [])
              .map((st: any) => st?.tag?.slug?.toLowerCase() || st?.tag?.name?.toLowerCase())
              .filter(Boolean);

            const candText = `${candidate?.title || ""} ${candidate?.description || ""}`.toLowerCase();
            const candTitleLower = (candidate?.title || "").toLowerCase();

            // 1. Common Genres overlap
            const commonGenres = candGenres.filter((g) => currentGenres.includes(g));

            // 2. Common Tags overlap
            const commonTags = candTags.filter((t) => currentTags.includes(t));

            // 3. Shared Story Tropes & Plot Style
            const sharedTropes = sourceTropes.filter((trope) => candText.includes(trope));

            // 4. Format / Type Match
            const formatMatch = candidate?.type === currentType;

            // 5. Author / Artist Affinity
            const candAuthor = (candidate?.author || "").toLowerCase().trim();
            const candArtist = (candidate?.artist || "").toLowerCase().trim();
            const authorMatch = currentAuthor && candAuthor && (currentAuthor.includes(candAuthor) || candAuthor.includes(currentAuthor));
            const artistMatch = currentArtist && candArtist && (currentArtist.includes(candArtist) || candArtist.includes(currentArtist));

            // 6. Title keywords overlap
            const titleOverlap = currentTitleWords.filter((w: string) => candTitleLower.includes(w));

            // Scoring Formula
            let score = 0;
            score += commonGenres.length * 25;
            score += commonTags.length * 30;
            score += sharedTropes.length * 25;
            if (formatMatch) score += 40;
            if (authorMatch) score += 35;
            if (artistMatch) score += 30;
            score += titleOverlap.length * 20;

            const totalSharedSignals = commonGenres.length + commonTags.length + sharedTropes.length;

            return {
              ...candidate,
              score,
              commonCount: totalSharedSignals,
            };
          });

        const scored = scoreCandidates(data || []);

        // Target 21 items (3 rows of 7 in grid)
        const primaryMatches = scored
          .filter((item) => item.score >= 18 && (item.commonCount >= 1 || item.score >= 20))
          .sort((a, b) => b.score - a.score || Number(b.rating_average || 0) - Number(a.rating_average || 0));

        if (primaryMatches.length >= 21) {
          return primaryMatches.slice(0, 21);
        }

        // Backfill from same-type candidates first
        const pickedIds = new Set(primaryMatches.map((m) => m.id));
        const sameTypeBackfills = scored
          .filter((item) => !pickedIds.has(item.id))
          .sort((a, b) => (b.score * 0.5 + Number(b.rating_average || 0) * 10) - (a.score * 0.5 + Number(a.rating_average || 0) * 10));

        // Show same-type matches only — never pad with other formats (e.g. manhwa
        // on a novel page). Fewer than 21 items is fine; the UI has an empty state
        // when there are none at all.
        const combined = [...primaryMatches, ...sameTypeBackfills];
        return combined.slice(0, 21);
      } catch (err) {
        console.warn("[Recommendations] Query catch:", err);
        return [];
      }
    },
    enabled: !!currentSeriesId,
    staleTime: 1000 * 60 * 10,

  });

  return (
    <section className="min-w-0 space-y-10">
      {/* 1. Algorithmic Recommendations Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" /> Similar Series & Recommendations
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Carefully matched by story style, plot tropes, themes, and genres
            </p>
          </div>
        </div>

        {recommendations.isLoading ? (
          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-3 sm:gap-4">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] rounded-xl bg-secondary/60 animate-pulse" />
            ))}
          </div>
        ) : !recommendations.data || recommendations.data.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-border/30 bg-card/20 text-muted-foreground text-xs">
            No matching series found with similar story style, plot tropes, and genres.
          </div>
        ) : (
          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-3 sm:gap-4">
            {recommendations.data.map((title: any) => (
              <Link
                key={title.id}
                href={`/title/${title.slug}`}
                className="group flex flex-col overflow-hidden rounded-xl border border-border/40 bg-card transition-all duration-300 hover:shadow-xl hover:-translate-y-1"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-secondary">
                  {title.cover_url ? (
                    title.cover_url.toLowerCase().split("?")[0].endsWith(".mp4") ? (
                      <video
                        src={title.cover_url}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <Image
                        src={title.cover_url}
                        alt={title.title}
                        fill
                        unoptimized
                        sizes="(max-width: 640px) 150px, (max-width: 768px) 180px, 220px"
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    )
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                      <BookOpen className="h-8 w-8 opacity-40" />
                    </div>
                  )}
                  {title.rating_average && Number(title.rating_average) > 0 ? (
                    <div className="absolute bottom-2 right-2 flex items-center gap-0.5 rounded-md bg-background/90 border border-border/50 px-1.5 py-0.5 text-[11px] font-mono font-bold tabular-nums backdrop-blur shadow-sm">
                      <span>
                        {(Number(title.rating_average) <= 5
                          ? Number(title.rating_average) * 2
                          : Number(title.rating_average)
                        ).toFixed(1)}
                      </span>
                      <span className="text-[9px] text-muted-foreground">/10</span>
                    </div>
                  ) : null}
                </div>
                <div className="p-2.5 flex-1 flex flex-col justify-between">
                  <h3 className="line-clamp-2 text-xs font-bold leading-snug group-hover:text-primary transition-colors">
                    {title.title}
                  </h3>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* 2. User & Community Recommendations Section (placed directly under) */}
      <CommunityRecommendationsSection currentSeries={currentSeries} />
    </section>
  );
});

/* ------------------------------------------------------------------ */
/*  CommunityRecommendationsSection — User-submitted recommendations   */
/* ------------------------------------------------------------------ */

function CommunityRecommendationsSection({
  currentSeries,
}: {
  currentSeries: any;
}) {
  const currentSeriesId = currentSeries?.id;
  const { user } = useAuth();
  const { isAdmin, isMod } = useIsAdmin();
  const qc = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  // Fetch Community Recommendations from comments table
  const communityQ = useQuery({
    queryKey: ["community-recommendations", currentSeriesId],
    queryFn: async () => {
      try {
        const { data, error } = await (supabase.from("comments") as any)
          .select("id, user_id, series_id, content, created_at")
          .eq("series_id", currentSeriesId)
          .ilike("content", "[RECOMMENDATION:%")
          .order("created_at", { ascending: false });

        if (error || !data || data.length === 0) return [];

        const parsed = data
          .map((item: any) => {
            const match = item.content.match(/^\[RECOMMENDATION:([a-zA-Z0-9_-]+)\]\s*([\s\S]*)$/);
            if (!match) return null;
            return {
              id: item.id,
              user_id: item.user_id,
              created_at: item.created_at,
              recSeriesId: match[1],
              reason: match[2]?.trim() || "",
            };
          })
          .filter(Boolean);

        if (parsed.length === 0) return [];

        const recSeriesIds: string[] = Array.from(new Set(parsed.map((r: any) => r.recSeriesId as string)));
        const recUserIds: string[] = Array.from(new Set(parsed.map((r: any) => r.user_id as string)));

        const [seriesRes, profilesRes] = await Promise.all([
          supabase
            .from("series")
            .select("id, slug, title, cover_url, type, rating_average, status")
            .in("id", recSeriesIds),
          supabase
            .from("profiles")
            .select("user_id, username, avatar_url")
            .in("user_id", recUserIds),
        ]);

        const seriesMap = new Map((seriesRes.data || []).map((s: any) => [s.id, s]));
        const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.user_id, p]));

        return parsed
          .map((r: any) => ({
            ...r,
            series: seriesMap.get(r.recSeriesId) || null,
            profile: profileMap.get(r.user_id) || null,
          }))
          .filter((r: any) => r.series !== null);
      } catch (err) {
        console.warn("[CommunityRecs] Fetch error:", err);
        return [];
      }
    },
    enabled: !!currentSeriesId,
    staleTime: 1000 * 60 * 3,
  });

  // Delete a recommendation
  const deleteMutation = useMutation({
    mutationFn: async (recId: string) => {
      const { error } = await supabase.from("comments").delete().eq("id", recId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Recommendation removed");
      qc.invalidateQueries({ queryKey: ["community-recommendations", currentSeriesId] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to remove recommendation");
    },
  });

  return (
    <div className="pt-8 border-t border-border/40 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg sm:text-xl font-black tracking-tight text-foreground flex items-center gap-2">
            <HeartHandshake className="h-5 w-5 text-purple-400" /> Community Recommendations
            {communityQ.data && communityQ.data.length > 0 && (
              <Badge variant="outline" className="text-xs bg-purple-950/50 text-purple-300 border-purple-500/30">
                {communityQ.data.length}
              </Badge>
            )}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Personal recommendations submitted by readers for fans of {currentSeries.title}
          </p>
        </div>

        <Button
          onClick={() => {
            if (!user) {
              toast.error("Please sign in to recommend a series!");
              return;
            }
            setIsDialogOpen(true);
          }}
          size="sm"
          className="bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs rounded-xl shadow-sm gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Recommend a Series
        </Button>
      </div>

      {communityQ.isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-secondary/50 animate-pulse" />
          ))}
        </div>
      ) : !communityQ.data || communityQ.data.length === 0 ? (
        <div className="p-6 text-center rounded-xl border border-dashed border-border/50 bg-card/10 flex flex-col items-center justify-center gap-2">
          <MessageSquareHeart className="h-8 w-8 text-purple-400/50" />
          <p className="text-xs text-muted-foreground max-w-md">
            No community recommendations yet for this series. Know a comic that fans of {currentSeries.title} will love?
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (!user) {
                toast.error("Please sign in to recommend a series!");
                return;
              }
              setIsDialogOpen(true);
            }}
            className="mt-1 text-xs border-purple-500/30 text-purple-300 hover:bg-purple-950/40 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 mr-1 text-purple-400" /> Be the first to recommend!
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {communityQ.data.map((rec: any) => {
            const canDelete = user && (user.id === rec.user_id || isAdmin || isMod);
            return (
              <div
                key={rec.id}
                className="group relative flex gap-3 p-3 rounded-xl border border-border/50 bg-card/60 hover:bg-card transition-all duration-200"
              >
                {/* Series Cover Link */}
                <Link
                  href={`/title/${rec.series.slug}`}
                  className="relative aspect-[2/3] w-18 sm:w-20 shrink-0 overflow-hidden rounded-lg bg-secondary shadow-sm"
                >
                  {rec.series.cover_url ? (
                    <Image
                      src={rec.series.cover_url}
                      alt={rec.series.title}
                      fill
                      unoptimized
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                      <BookOpen className="h-6 w-6 opacity-30" />
                    </div>
                  )}
                  {rec.series.rating_average && Number(rec.series.rating_average) > 0 && (
                    <div className="absolute bottom-1 right-1 flex items-center gap-0.5 rounded bg-background/90 px-1 py-0.5 text-[10px] font-mono font-bold tabular-nums backdrop-blur">
                      <span>{Number(rec.series.rating_average).toFixed(1)}</span>
                      <span className="text-[8px] text-muted-foreground">/10</span>
                    </div>
                  )}
                </Link>

                {/* Recommendation Details */}
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-1">
                      <Link
                        href={`/title/${rec.series.slug}`}
                        className="font-bold text-xs sm:text-sm text-foreground hover:text-purple-400 line-clamp-1 transition-colors"
                      >
                        {rec.series.title}
                      </Link>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(rec.id)}
                          className="text-muted-foreground hover:text-rose-400 transition-colors p-1 -mr-1 -mt-1 cursor-pointer"
                          title="Delete recommendation"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="uppercase text-[9px] font-mono font-bold tracking-wider px-1.5 py-0.2 rounded bg-purple-950/40 text-purple-300 border border-purple-500/20">
                        {rec.series.type}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {formatAppDate(rec.created_at)}
                      </span>
                    </div>

                    {rec.reason ? (
                      <p className="mt-2 text-xs text-neutral-300 font-sans italic line-clamp-3 bg-neutral-900/60 p-2 rounded-md border border-white/5">
                        &ldquo;{rec.reason}&rdquo;
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-muted-foreground italic">
                        Recommended by reader
                      </p>
                    )}
                  </div>

                  {/* Recommender Profile */}
                  <div className="mt-2 pt-2 border-t border-border/30 flex items-center gap-1.5">
                    <MemberPortrait id={rec.user_id} avatarUrl={rec.profile?.avatar_url} displayName={rec.profile?.username||"Anonymous"} size={22}/>
                    <span className="text-[11px] text-muted-foreground truncate">
                      by <span className="font-semibold text-neutral-200"><MemberName id={rec.user_id} name={rec.profile?.username||"Anonymous"}/></span>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Recommendation Modal */}
      <AddRecommendationDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        currentSeriesId={currentSeriesId}
        currentSeriesTitle={currentSeries.title}
        onSuccess={() => {
          qc.invalidateQueries({ queryKey: ["community-recommendations", currentSeriesId] });
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  AddRecommendationDialog — Modal to search and submit recommendations */
/* ------------------------------------------------------------------ */

function AddRecommendationDialog({
  open,
  onOpenChange,
  currentSeriesId,
  currentSeriesTitle,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (val: boolean) => void;
  currentSeriesId: string;
  currentSeriesTitle: string;
  onSuccess: () => void;
}) {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSeries, setSelectedSeries] = useState<any | null>(null);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Search series in DB
  const searchQ = useQuery({
    queryKey: ["search-series-for-rec", searchQuery],
    queryFn: async () => {
      const q = searchQuery.trim();
      if (!q || q.length < 2) return [];
      const { data, error } = await supabase
        .from("series")
        .select("id, slug, title, cover_url, type, rating_average")
        .ilike("title", `%${q}%`)
        .neq("id", currentSeriesId)
        .eq("is_hidden", false)
        .order("rating_average", { ascending: false })
        .limit(8);

      if (error) return [];
      return data || [];
    },
    enabled: searchQuery.trim().length >= 2,
    staleTime: 1000 * 30,
  });

  const handleSubmit = async () => {
    if (!user) {
      toast.error("Please sign in to add a recommendation");
      return;
    }
    if (!selectedSeries) {
      toast.error("Please select a series to recommend");
      return;
    }

    try {
      setIsSubmitting(true);
      const content = `[RECOMMENDATION:${selectedSeries.id}] ${reason.trim()}`;
      const { error } = await (supabase.from("comments") as any).insert({
        series_id: currentSeriesId,
        chapter_id: null,
        user_id: user.id,
        content,
      });

      if (error) throw error;

      toast.success(`Recommended "${selectedSeries.title}"!`);
      setSelectedSeries(null);
      setSearchQuery("");
      setReason("");
      onOpenChange(false);
      onSuccess();
    } catch (err: any) {
      toast.error(err.message || "Failed to submit recommendation");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg w-[calc(100vw-1.5rem)] p-4 sm:p-6 bg-card border-border/50 shadow-2xl rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-2">
            <HeartHandshake className="h-5 w-5 text-purple-400" /> Recommend a Series
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Suggest a title that fans of <span className="font-semibold text-foreground">{currentSeriesTitle}</span> should read next.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Chosen Series or Search Bar */}
          {selectedSeries ? (
            <div className="flex items-center justify-between p-3 rounded-xl border border-purple-500/40 bg-purple-950/20">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative aspect-[2/3] w-12 rounded overflow-hidden bg-secondary shrink-0">
                  {selectedSeries.cover_url ? (
                    <Image
                      src={selectedSeries.cover_url}
                      alt={selectedSeries.title}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="font-bold text-xs sm:text-sm text-foreground truncate">
                      {selectedSeries.title}
                    </span>
                  </div>
                  <span className="text-[10px] text-purple-300 uppercase font-mono">
                    {selectedSeries.type}
                  </span>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedSeries(null)}
                className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Change
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground">
                Search Series to Recommend
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type title name..."
                  className="pl-9 text-xs h-9 bg-secondary/40 border-border/50 focus-visible:ring-purple-500"
                  autoFocus
                />
              </div>

              {/* Search Results Dropdown */}
              {searchQuery.trim().length >= 2 && (
                <div className="max-h-56 overflow-y-auto space-y-1 rounded-xl border border-border/40 bg-card p-1 shadow-lg scrollbar-thin">
                  {searchQ.isLoading ? (
                    <div className="p-4 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-purple-400" /> Searching...
                    </div>
                  ) : !searchQ.data || searchQ.data.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">
                      No matching series found on MommyScans.
                    </div>
                  ) : (
                    searchQ.data.map((item: any) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedSeries(item)}
                        className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-purple-950/30 text-left transition-colors cursor-pointer group"
                      >
                        <div className="relative aspect-[2/3] w-9 rounded overflow-hidden bg-secondary shrink-0">
                          {item.cover_url ? (
                            <Image
                              src={item.cover_url}
                              alt={item.title}
                              fill
                              unoptimized
                              className="object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-foreground group-hover:text-purple-300 truncate">
                            {item.title}
                          </p>
                          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                            <span className="capitalize">{item.type}</span>
                            {item.rating_average ? (
                              <span className="font-mono font-semibold text-primary tabular-nums">
                                {Number(item.rating_average).toFixed(1)}/10
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* Reason / Note Textarea */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center justify-between">
              <span>Why do you recommend this? <span className="text-muted-foreground font-normal">(optional)</span></span>
              <span className="text-[10px] text-muted-foreground">{reason.length}/300</span>
            </label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, 300))}
              placeholder="e.g. Similar hilarious lazy OP protagonist, great martial arts world building, or awesome master-disciple dynamics..."
              className="text-xs min-h-[85px] bg-secondary/40 border-border/50 focus-visible:ring-purple-500 resize-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/30">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            className="text-xs cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={!selectedSeries || isSubmitting}
            className="bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs rounded-xl shadow-sm gap-1.5 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Submitting...
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" /> Post Recommendation
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function splitNames(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(/[,;/|]/)
    .map((part) => part.trim())
    .filter(Boolean);
}
