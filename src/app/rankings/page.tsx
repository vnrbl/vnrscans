"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Eye, Heart, TrendingUp, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { OptimizedImage } from "@/components/OptimizedImage";
import { CountryFlag, getTypeLabel } from "@/components/CountryFlag";
import { PageKineticLoader } from "@/components/ui/kinetic-text-loader";

type RankingTab = "top-rated" | "trending" | "most-viewed" | "most-followed";

const VALID_TABS: RankingTab[] = [
  "top-rated",
  "trending",
  "most-viewed",
  "most-followed",
];

type RankedSeries = {
  id: string;
  slug: string;
  title: string;
  cover_url: string | null;
  type: string;
  status: string | null;
  rating_average: number | null;
  view_count: number | null;
  chapter_count?: number | null;
  follower_count?: number | null;
  recentChapters?: number;
};

function formatScore10(raw: number | null | undefined): string | null {
  const num = Number(raw ?? 0);
  if (!Number.isFinite(num) || num <= 0) return null;
  const scaled = num <= 5 ? num * 2 : num;
  return scaled.toFixed(1);
}

export default function RankingsPage() {
  return (
    <Suspense fallback={<PageKineticLoader />}>
      <RankingsContent />
    </Suspense>
  );
}

function RankingsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") as RankingTab | null;
  const initialTab: RankingTab =
    rawTab && VALID_TABS.includes(rawTab) ? rawTab : "top-rated";
  const [activeTab, setActiveTab] = useState<RankingTab>(initialTab);

  useEffect(() => {
    if (rawTab && VALID_TABS.includes(rawTab) && rawTab !== activeTab) {
      setActiveTab(rawTab);
    }
  }, [rawTab, activeTab]);

  const handleTabSelect = (nextTab: RankingTab) => {
    setActiveTab(nextTab);
    const sp = new URLSearchParams(searchParams.toString());
    if (nextTab === "top-rated") sp.delete("tab");
    else sp.set("tab", nextTab);
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const topRated = useQuery({
    queryKey: ["rankings", "top-rated"],
    queryFn: async (): Promise<RankedSeries[]> => {
      const { data, error } = await supabase
        .from("series")
        .select(
          "id,slug,title,cover_url,type,rating_average,view_count,status,chapter_count"
        )
        .eq("is_hidden", false)
        .order("rating_average", { ascending: false, nullsFirst: false })
        .order("view_count", { ascending: false })
        .limit(50);
      if (error) throw error;
      const rows = (data ?? []) as RankedSeries[];
      // Place rated titles ahead of unrated titles deterministically
      return rows.sort((a, b) => {
        const aRated = Number(a.rating_average ?? 0) > 0 ? 1 : 0;
        const bRated = Number(b.rating_average ?? 0) > 0 ? 1 : 0;
        if (bRated !== aRated) return bRated - aRated;
        const aScore = Number(a.rating_average ?? 0);
        const bScore = Number(b.rating_average ?? 0);
        if (bScore !== aScore) return bScore - aScore;
        return Number(b.view_count ?? 0) - Number(a.view_count ?? 0);
      });
    },
    enabled: activeTab === "top-rated",
    staleTime: 1000 * 60 * 10,
  });

  const mostViewed = useQuery({
    queryKey: ["rankings", "most-viewed"],
    queryFn: async (): Promise<RankedSeries[]> => {
      const { data, error } = await supabase
        .from("series")
        .select(
          "id,slug,title,cover_url,type,rating_average,view_count,status,chapter_count"
        )
        .eq("is_hidden", false)
        .order("view_count", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as RankedSeries[];
    },
    enabled: activeTab === "most-viewed",
    staleTime: 1000 * 60 * 10,
  });

  const mostFollowed = useQuery({
    queryKey: ["rankings", "most-followed"],
    queryFn: async (): Promise<RankedSeries[]> => {
      const { data, error } = await supabase.rpc("get_most_followed_series", {
        limit_count: 50,
      });
      if (!error && Array.isArray(data) && data.length > 0) {
        return (data as any[])
          .filter((row) => row && row.is_hidden !== true)
          .map((row) => ({
            id: row.id,
            slug: row.slug,
            title: row.title,
            cover_url: row.cover_url ?? null,
            type: row.type ?? "manhwa",
            status: row.status ?? "ongoing",
            rating_average: row.rating_average ?? null,
            view_count: row.view_count ?? 0,
            chapter_count: row.chapter_count ?? null,
            follower_count: Number(row.follower_count ?? 0),
          }));
      }
      const { data: fallback, error: fallbackError } = await supabase
        .from("series")
        .select(
          "id,slug,title,cover_url,type,rating_average,view_count,status,chapter_count"
        )
        .eq("is_hidden", false)
        .order("view_count", { ascending: false })
        .limit(50);
      if (fallbackError) throw fallbackError;
      return (fallback ?? []) as RankedSeries[];
    },
    enabled: activeTab === "most-followed",
    staleTime: 1000 * 60 * 10,
  });

  const trending = useQuery({
    queryKey: ["rankings", "trending"],
    queryFn: async (): Promise<RankedSeries[]> => {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const { data, error } = await supabase
        .from("chapters")
        .select(
          "series_id, series:series_id(id,slug,title,cover_url,type,rating_average,view_count,status,chapter_count,is_hidden)"
        )
        .eq("status", "published")
        .gte("created_at", sevenDaysAgo.toISOString())
        .order("created_at", { ascending: false });

      if (error) throw error;

      const seriesMap = new Map<string, RankedSeries>();
      (data ?? []).forEach((chapter: any) => {
        const s = chapter.series;
        if (!s || s.is_hidden === true) return;
        const existing = seriesMap.get(s.id);
        if (existing) {
          existing.recentChapters = (existing.recentChapters ?? 0) + 1;
        } else {
          seriesMap.set(s.id, { ...s, recentChapters: 1 });
        }
      });

      return Array.from(seriesMap.values())
        .sort(
          (a, b) =>
            (b.recentChapters ?? 0) - (a.recentChapters ?? 0) ||
            Number(b.view_count ?? 0) - Number(a.view_count ?? 0)
        )
        .slice(0, 50);
    },
    enabled: activeTab === "trending",
    staleTime: 1000 * 60 * 5,
  });

  const tabs: Array<{
    id: RankingTab;
    label: string;
    icon: typeof Trophy;
  }> = [
    { id: "top-rated", label: "Top Rated", icon: Trophy },
    { id: "trending", label: "Trending (7d)", icon: TrendingUp },
    { id: "most-viewed", label: "Most Viewed", icon: Eye },
    { id: "most-followed", label: "Most Followed", icon: Heart },
  ];

  const activeQuery =
    activeTab === "top-rated"
      ? topRated
      : activeTab === "trending"
        ? trending
        : activeTab === "most-viewed"
          ? mostViewed
          : mostFollowed;

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-10 py-8 space-y-6">
        <header className="space-y-2 border-b border-[var(--border)] pb-5">
          <p className="type-meta font-mono uppercase tracking-[0.08em] text-[var(--accent-text)]">
            Catalog Standings
          </p>
          <h1 className="type-page-title text-foreground">
            Series Rankings
          </h1>
          <p className="type-body text-[var(--text-secondary)] max-w-2xl">
            Live archive standings ranked by community score out of 10, 7-day release velocity, verified views, and library follows.
          </p>
        </header>

        {/* Accessible Single-Row / 2x2 Mobile Tab Bar */}
        <div
          role="tablist"
          aria-label="Ranking categories"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-1.5"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleTabSelect(tab.id)}
                className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3 py-2 type-control font-semibold transition-colors cursor-pointer ${
                  selected
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <RankingList
          data={activeQuery.data ?? []}
          loading={activeQuery.isLoading}
          mode={activeTab}
        />
      </div>
    </div>
  );
}

function RankingList({
  data,
  loading,
  mode,
}: {
  data: RankedSeries[];
  loading: boolean;
  mode: RankingTab;
}) {
  if (loading) {
    return (
      <div className="space-y-2.5" aria-busy="true">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3.5"
          >
            <div className="h-8 w-8 animate-pulse rounded-lg bg-[var(--surface-2)]" />
            <div className="h-[76px] w-[54px] animate-pulse rounded-lg bg-[var(--surface-2)]" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/2 animate-pulse rounded bg-[var(--surface-2)]" />
              <div className="h-3.5 w-1/3 animate-pulse rounded bg-[var(--surface-2)]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-8 text-center space-y-3">
        <p className="type-subheading font-semibold text-foreground">
          {mode === "trending"
            ? "No new chapters published in the last 7 days"
            : "No ranked series available yet"}
        </p>
        <p className="type-control text-[var(--text-secondary)] max-w-md mx-auto">
          {mode === "trending"
            ? "Switch to Top Rated or Most Viewed to explore all published titles in the archive."
            : "Published series appear here automatically as readers rate, view, and follow titles."}
        </p>
        <div className="pt-1">
          <Link
            href="/browse"
            className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-primary px-4 py-2 type-control font-semibold text-primary-foreground hover:opacity-95 transition-opacity"
          >
            Explore Catalog
          </Link>
        </div>
      </div>
    );
  }

  const podiumStyles = [
    "border-amber-400/50 bg-amber-500/15 text-amber-300",
    "border-slate-300/45 bg-slate-400/15 text-slate-200",
    "border-amber-600/50 bg-amber-700/18 text-amber-200",
  ];

  return (
    <ol className="space-y-2.5">
      {data.map((series, index) => {
        const score10 = formatScore10(series.rating_average);
        const views = Number(series.view_count ?? 0);
        const followers =
          series.follower_count != null ? Number(series.follower_count) : null;
        const chapters =
          series.chapter_count != null && Number(series.chapter_count) > 0
            ? Number(series.chapter_count)
            : null;

        return (
          <li key={series.id}>
            <Link
              href={`/title/${series.slug}`}
              className="group flex items-center gap-3.5 sm:gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3 sm:p-3.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]"
            >
              {/* Rank Number */}
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-mono text-xs sm:text-sm font-bold tabular-nums ${
                  index < 3
                    ? podiumStyles[index]
                    : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted-foreground)]"
                }`}
              >
                #{index + 1}
              </div>

              {/* Cover Thumbnail */}
              <div className="relative h-[74px] w-[52px] sm:h-[80px] sm:w-[56px] shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-2)]">
                {series.cover_url ? (
                  <OptimizedImage
                    src={series.cover_url}
                    alt={series.title}
                    seriesId={series.id}
                    fit="cover"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--muted-foreground)]">
                    <BookOpen className="h-5 w-5" />
                  </div>
                )}
              </div>

              {/* Series Title & Metadata */}
              <div className="min-w-0 flex-1 space-y-1.5">
                <h2 className="truncate type-card-title font-semibold text-foreground group-hover:text-[var(--accent-text)] transition-colors">
                  {series.title}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-medium capitalize">
                    <CountryFlag
                      type={series.type}
                      className="h-3 w-4 rounded-[2px] overflow-hidden shrink-0"
                    />
                    <span>{getTypeLabel(series.type)}</span>
                  </span>
                  {series.status ? (
                    <span className="rounded-md border border-[var(--border)] px-2 py-0.5 capitalize text-[var(--muted-foreground)]">
                      {series.status}
                    </span>
                  ) : null}
                  {chapters !== null ? (
                    <span className="font-mono tabular-nums text-[var(--muted-foreground)]">
                      {chapters} chs
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Right Metric Column (Visible on Mobile & Desktop, Zero literal "00") */}
              <div className="shrink-0 text-right tabular-nums pl-1">
                {mode === "top-rated" ? (
                  score10 ? (
                    <div>
                      <div className="font-mono text-base sm:text-lg font-bold text-foreground">
                        {score10}
                        <span className="text-xs font-normal text-[var(--muted-foreground)]">
                          /10
                        </span>
                      </div>
                      <div className="text-xs text-[var(--muted-foreground)]">
                        {views.toLocaleString()} views
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="text-xs font-medium text-[var(--muted-foreground)]">
                        Unrated
                      </div>
                      <div className="text-xs font-mono text-[var(--muted-foreground)]">
                        {views.toLocaleString()} views
                      </div>
                    </div>
                  )
                ) : null}

                {mode === "most-viewed" ? (
                  <div>
                    <div className="font-mono text-sm sm:text-base font-bold text-foreground">
                      {views.toLocaleString()}
                    </div>
                    <div className="text-xs text-[var(--muted-foreground)]">
                      {score10 ? `${score10}/10` : "views"}
                    </div>
                  </div>
                ) : null}

                {mode === "most-followed" ? (
                  <div>
                    <div className="font-mono text-sm sm:text-base font-bold text-foreground">
                      {followers !== null
                        ? followers.toLocaleString()
                        : views.toLocaleString()}
                    </div>
                    <div className="text-xs text-[var(--muted-foreground)]">
                      {followers !== null ? "follows" : "views"}
                    </div>
                  </div>
                ) : null}

                {mode === "trending" ? (
                  <div>
                    <div className="font-mono text-sm sm:text-base font-bold text-[var(--accent-text)]">
                      +{series.recentChapters ?? 0} chs
                    </div>
                    <div className="text-xs text-[var(--muted-foreground)]">
                      last 7 days
                    </div>
                  </div>
                ) : null}
              </div>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
