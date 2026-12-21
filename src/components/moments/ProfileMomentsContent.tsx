"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { fetchGlobalMoments, type MomentSort } from "@/lib/moments";
import { MomentsMasonry } from "@/components/moments/MomentsGrid";

type MomentScope = "all" | "mine" | "others";
const PAGE_SIZE = 24;

export function ProfileMomentsContent({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [scope, setScope] = useState<MomentScope>("all");
  const [sort, setSort] = useState<MomentSort>("newest");
  const userId = user?.id ?? null;

  const momentsQ = useInfiniteQuery({
    queryKey: ["profile-moments", scope, sort, userId ?? "anon"],
    queryFn: ({ pageParam }) =>
      fetchGlobalMoments({
        scope,
        currentUserId: userId,
        sort,
        page: pageParam,
        limit: PAGE_SIZE,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.hasMore ? allPages.length : undefined,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ["profile-moments"] });
    };
    window.addEventListener("vnr-demo-moments-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("vnr-demo-moments-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [queryClient]);

  const moments = useMemo(
    () => (momentsQ.data?.pages || []).flatMap((p) => p.items || []),
    [momentsQ.data]
  );
  const total = momentsQ.data?.pages?.[0]?.total ?? moments.length;

  const content = (
    <div className="space-y-4">
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to profile
            </Link>
            <h1 className="mt-2 flex items-center gap-2 text-xl sm:text-2xl font-black text-white">
              <Sparkles className="h-5 w-5 text-purple-300" />
              Moments
            </h1>
            <p className="mt-1 text-xs text-neutral-400">
              Panels captured from your reading sessions. Hold any panel in the reader to capture one.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-white/10 bg-black/30 p-1">
          {(
            [
              { id: "all", label: "All" },
              { id: "mine", label: "Mine" },
              { id: "others", label: "Others" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setScope(f.id)}
              className={`rounded-lg px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors ${
                scope === f.id
                  ? "bg-purple-600 text-white shadow"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-[11px] font-mono text-neutral-500">
            {total} Moment{total === 1 ? "" : "s"}
          </span>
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
        </div>
      </div>

      {momentsQ.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[3/4] animate-pulse rounded-2xl border border-white/5 bg-white/[0.04]"
            />
          ))}
        </div>
      ) : momentsQ.isError ? (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 px-4 py-10 text-center">
          <p className="text-sm font-semibold text-rose-200">Couldn&apos;t load your Moments</p>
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
        <div className="rounded-2xl border border-dashed border-white/12 bg-black/20 px-4 py-12 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-purple-500/30 bg-purple-500/15 text-purple-200">
            <Camera className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-semibold text-neutral-200">
            {scope === "mine"
              ? "You haven't captured any Moments yet."
              : scope === "others"
                ? "No Moments from other readers yet."
                : "No Moments yet."}
          </p>
          <p className="mt-1 text-xs text-neutral-400">
            Hold any panel in the reader to capture one.
          </p>
        </div>
      ) : (
        <>
          <MomentsMasonry
            moments={moments}
            showSeries
            onRemoved={() => {
              queryClient.invalidateQueries({ queryKey: ["profile-moments"] });
            }}
          />

          {momentsQ.hasNextPage && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => momentsQ.fetchNextPage()}
                disabled={momentsQ.isFetchingNextPage}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] disabled:opacity-60 cursor-pointer"
              >
                {momentsQ.isFetchingNextPage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {momentsQ.isFetchingNextPage ? "Loading Moments..." : "Load more Moments"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className="min-h-screen pb-24">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6">{content}</div>
    </div>
  );
}
