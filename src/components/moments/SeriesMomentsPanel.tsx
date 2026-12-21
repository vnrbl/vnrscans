"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { fetchSeriesMoments, type MomentRecord, type MomentSort } from "@/lib/moments";
import { MomentsMasonry } from "@/components/moments/MomentsGrid";

export interface SeriesMomentsPanelProps {
  seriesId: string;
  seriesSlug: string;
  seriesTitle: string;
  chapters?: Array<{
    id: string;
    chapter_number: number;
    slug?: string | null;
    title?: string | null;
    chapter_type?: string | null;
  }>;
}

export function SeriesMomentsPanel({
  seriesId,
  seriesSlug,
  seriesTitle,
  chapters = [],
}: SeriesMomentsPanelProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [chapterFilter, setChapterFilter] = useState<string>("all");
  const [ownerFilter, setOwnerFilter] = useState<"all" | "mine">("all");
  const [sort, setSort] = useState<MomentSort>("newest");

  const chapterOptions = useMemo(() => {
    const seen = new Set<number>();
    return [...chapters]
      .sort((a, b) => Number(a.chapter_number) - Number(b.chapter_number))
      .filter((ch) => {
        if (seen.has(Number(ch.chapter_number))) return false;
        seen.add(Number(ch.chapter_number));
        return true;
      });
  }, [chapters]);

  const momentsQ = useQuery({
    queryKey: [
      "series-moments",
      seriesId,
      chapterFilter,
      ownerFilter,
      sort,
      user?.id ?? "anon",
    ],
    queryFn: () =>
      fetchSeriesMoments({
        seriesId,
        seriesSlug,
        seriesTitle,
        chapterId: chapterFilter === "all" ? null : chapterFilter,
        mineOnly: ownerFilter === "mine",
        userId: user?.id ?? null,
        sort,
        limit: 60,
      }),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const refresh = () => {
      qc.invalidateQueries({ queryKey: ["series-moments", seriesId] });
    };
    window.addEventListener("vnr-demo-moments-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("vnr-demo-moments-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [qc, seriesId]);

  const moments: MomentRecord[] = momentsQ.data || [];

  return (
    <div className="rounded-2xl border border-white/10 bg-[#111116]/90 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base sm:text-lg font-black text-white">
            <Sparkles className="h-4 w-4 text-purple-300" />
            Moments
            {!momentsQ.isLoading && !momentsQ.isError && (
              <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] font-mono font-semibold text-neutral-300">
                {moments.length}
              </span>
            )}
          </h2>
          <p className="mt-1 text-xs text-neutral-400">
            Hold any panel in the reader to capture one.
          </p>
        </div>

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
                className={`rounded-lg px-3 py-1.5 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors ${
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
                { id: "newest", label: "Newest" },
                { id: "top", label: "Top" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSort(s.id)}
                className={`rounded-lg px-3 py-1.5 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors ${
                  sort === s.id
                    ? "bg-white/15 text-white"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <Link
            href={`/title/${encodeURIComponent(seriesSlug)}/moments`}
            className="inline-flex h-9 items-center rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 text-[11px] font-bold text-purple-200 transition-colors hover:bg-purple-500/20 sm:text-xs"
          >
            View all Moments
          </Link>
          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            aria-label="Filter Moments by chapter"
            className="h-9 rounded-xl border border-white/10 bg-black/30 px-2.5 text-xs font-medium text-neutral-200 outline-none transition-colors focus:border-purple-500/60"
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
      </div>

      {momentsQ.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[3/4] animate-pulse rounded-2xl border border-white/5 bg-white/[0.04]"
            />
          ))}
        </div>
      ) : momentsQ.isError ? (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 px-4 py-8 text-center">
          <p className="text-sm font-semibold text-rose-200">Couldn&apos;t load Moments.</p>
          <p className="mt-1 text-xs text-neutral-400">
            Check your connection and try again in a moment.
          </p>
          <button
            type="button"
            onClick={() => momentsQ.refetch()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${momentsQ.isFetching ? "animate-spin" : ""}`} />
            Try again
          </button>
        </div>
      ) : moments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/12 bg-black/20 px-4 py-10 text-center">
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
              : `No Moments for this series yet.`}
          </p>
          <p className="mt-1 text-xs text-neutral-400">
            Hold any panel in the reader to capture one.
          </p>
          <button
            type="button"
            onClick={() => {
              setOwnerFilter("all");
              setChapterFilter("all");
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 text-xs font-semibold text-neutral-200 transition-colors hover:bg-white/[0.1] cursor-pointer"
          >
            <Loader2 className="hidden h-3.5 w-3.5" />
            Show all Moments
          </button>
        </div>
      ) : (
        <MomentsMasonry
          moments={moments}
          seriesSlug={seriesSlug}
          onRemoved={() => {
            qc.invalidateQueries({ queryKey: ["series-moments", seriesId] });
          }}
        />
      )}
    </div>
  );
}
