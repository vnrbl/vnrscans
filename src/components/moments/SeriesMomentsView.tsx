"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Camera, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  fetchSeriesMoments,
  getSeriesMomentsStats,
  type MomentRecord,
  type MomentSort,
} from "@/lib/moments";
import { MomentsMasonry } from "@/components/moments/MomentsGrid";

export interface SeriesMomentsViewProps {
  series: {
    id: string;
    slug: string;
    title: string;
    cover_url?: string | null;
  };
  chapters?: Array<{
    id: string;
    chapter_number: number;
    title?: string | null;
  }>;
}

export function SeriesMomentsView({ series, chapters = [] }: SeriesMomentsViewProps) {
  const { user } = useAuth();
  const [chapterFilter, setChapterFilter] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState<"all" | "mine">("all");
  const [sort, setSort] = useState<MomentSort>("newest");

  const chapterOptions = useMemo(() => {
    const seen = new Set<number>();
    return [...chapters]
      .sort((a, b) => Number(a.chapter_number) - Number(b.chapter_number))
      .filter((ch) => {
        const num = Number(ch.chapter_number);
        if (seen.has(num)) return false;
        seen.add(num);
        return true;
      });
  }, [chapters]);

  const momentsQ = useQuery({
    queryKey: [
      "series-moments-page",
      series.id,
      chapterFilter,
      ownerFilter,
      sort,
      user?.id ?? "anon",
    ],
    queryFn: () =>
      fetchSeriesMoments({
        seriesId: series.id,
        seriesSlug: series.slug,
        seriesTitle: series.title,
        chapterId: chapterFilter === "all" ? null : chapterFilter,
        mineOnly: ownerFilter === "mine",
        userId: user?.id ?? null,
        sort,
        limit: 100,
      }),
    staleTime: 30_000,
    enabled: ownerFilter === "all" || Boolean(user),
  });

  const statsQ = useQuery({
    queryKey: ["series-moments-stats", series.id],
    queryFn: () =>
      getSeriesMomentsStats({
        seriesId: series.id,
        seriesSlug: series.slug,
        seriesTitle: series.title,
      }),
    staleTime: 30_000,
  });

  const moments: MomentRecord[] = momentsQ.data || [];
  const stats = statsQ.data;
  const needsSignIn = ownerFilter === "mine" && !user;

  return (
    <div className="min-h-screen bg-[#08080c] pb-24 text-white">
      <div className="container mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <Link
          href={`/title/${encodeURIComponent(series.slug)}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to {series.title}
        </Link>

        <header className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/10 bg-[#111116]/90 p-4 sm:p-5">
          {series.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={series.cover_url}
              alt=""
              className="h-20 w-14 shrink-0 rounded-lg border border-white/10 object-cover shadow-lg"
            />
          ) : (
            <div className="grid h-20 w-14 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-purple-300">
              <Sparkles className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-xl font-black tracking-tight sm:text-2xl">
              <Sparkles className="h-5 w-5 shrink-0 text-purple-300" />
              <span className="truncate">{series.title} Moments</span>
            </h1>
            <p className="mt-1 text-xs text-neutral-400 sm:text-sm">
              {statsQ.isLoading ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading Moments...
                </span>
              ) : (
                <>
                  <span className="font-mono font-bold text-neutral-100">
                    {(stats?.moments ?? moments.length).toLocaleString()}
                  </span>{" "}
                  moments
                  <span className="mx-1.5 text-neutral-600">•</span>
                  <span className="font-mono font-bold text-neutral-100">
                    {(stats?.readers ?? 0).toLocaleString()}
                  </span>{" "}
                  readers
                  <span className="mx-1.5 text-neutral-600">•</span>
                  <span className="font-mono font-bold text-neutral-100">
                    {(stats?.chapters ?? 0).toLocaleString()}
                  </span>{" "}
                  chapters
                </>
              )}
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              Hold any panel in the reader to capture one.
            </p>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#111116]/90 p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-xl border border-white/10 bg-black/30 p-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "mine", label: "Mine" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOwnerFilter(f.id)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors sm:text-xs ${
                    ownerFilter === f.id
                      ? "bg-purple-600 text-white shadow"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-xl border border-white/10 bg-black/30 p-1">
              {(
                [
                  { id: "top", label: "Top" },
                  { id: "newest", label: "Newest" },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSort(s.id)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors sm:text-xs ${
                    sort === s.id
                      ? "bg-white/15 text-white"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            aria-label="Filter Moments by chapter"
            className="h-9 w-full rounded-xl border border-white/10 bg-black/30 px-2.5 text-xs font-medium text-neutral-200 outline-none transition-colors focus:border-purple-500/60 sm:w-auto"
          >
            <option value="all">All chapters</option>
            {chapterOptions.map((ch) => (
              <option key={ch.id} value={ch.id}>
                Ch. {ch.chapter_number}
                {ch.title ? ` — ${ch.title}` : ""}
              </option>
            ))}
          </select>
        </div>

        {needsSignIn ? (
          <div className="rounded-2xl border border-dashed border-white/12 bg-black/20 px-4 py-10 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-purple-500/30 bg-purple-500/15 text-purple-200">
              <Camera className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-neutral-200">
              You haven&apos;t captured any Moments here yet.
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              Hold any panel in the reader to capture one.
            </p>
          </div>
        ) : momentsQ.isLoading ? (
          <div className="columns-2 gap-3 sm:columns-3 xl:columns-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="mb-3 aspect-[3/4] animate-pulse break-inside-avoid rounded-2xl border border-white/5 bg-white/[0.04]"
              />
            ))}
          </div>
        ) : momentsQ.isError ? (
          <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 px-4 py-10 text-center">
            <p className="text-sm font-semibold text-rose-200">Couldn&apos;t load Moments.</p>
            <p className="mt-1 text-xs text-neutral-400">
              Check your connection and try again in a moment.
            </p>
            <button
              type="button"
              onClick={() => momentsQ.refetch()}
              className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${momentsQ.isFetching ? "animate-spin" : ""}`}
              />
              Try again
            </button>
          </div>
        ) : moments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/12 bg-black/20 px-4 py-12 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-purple-500/30 bg-purple-500/15 text-purple-200">
              {ownerFilter === "mine" ? (
                <Camera className="h-5 w-5" />
              ) : (
                <Sparkles className="h-5 w-5" />
              )}
            </div>
            <p className="mt-3 text-sm font-semibold text-neutral-200">
              {ownerFilter === "mine"
                ? "You haven't captured any Moments here yet."
                : "No Moments for this series yet."}
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              Hold any panel in the reader to capture one.
            </p>
          </div>
        ) : (
          <MomentsMasonry
            moments={moments}
            seriesSlug={series.slug}
            onRemoved={() => {
              momentsQ.refetch();
              statsQ.refetch();
            }}
          />
        )}
      </div>
    </div>
  );
}
