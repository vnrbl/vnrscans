"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { fetchUserMoments } from "@/lib/moments";
import { MomentsMasonry } from "@/components/moments/MomentsGrid";

export function PublicProfileMoments({
  userId,
  username,
}: {
  userId: string;
  username?: string;
}) {
  const { user } = useAuth();

  const momentsQ = useQuery({
    queryKey: ["public-profile-moments", userId, user?.id ?? "anon"],
    queryFn: () =>
      fetchUserMoments({
        userId,
        currentUserId: user?.id ?? null,
        limit: 60,
      }),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });

  const moments = momentsQ.data || [];

  return (
    <div className="space-y-4 rounded-2xl border border-border/40 bg-card/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <Sparkles className="h-5 w-5 text-purple-400" />
            Moments
          </h3>
          <p className="text-sm text-muted-foreground">
            Panels captured by {username ? `@${username}` : "this reader"}.
          </p>
        </div>
        {!momentsQ.isLoading && !momentsQ.isError && (
          <span className="rounded-full border border-border/50 px-2.5 py-1 font-mono text-xs font-semibold text-muted-foreground">
            {moments.length} Moment{moments.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {momentsQ.isLoading ? (
        <div className="columns-2 gap-3 sm:columns-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="mb-3 aspect-[3/4] animate-pulse break-inside-avoid rounded-2xl border border-border/30 bg-secondary/40"
            />
          ))}
        </div>
      ) : momentsQ.isError ? (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 px-4 py-10 text-center">
          <p className="text-sm font-semibold text-rose-200">Couldn&apos;t load Moments.</p>
          <button
            type="button"
            onClick={() => momentsQ.refetch()}
            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border/50 bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${momentsQ.isFetching ? "animate-spin" : ""}`}
            />
            Try again
          </button>
        </div>
      ) : moments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/50 px-4 py-12 text-center">
          <Loader2 className="mx-auto hidden h-5 w-5" />
          <Sparkles className="mx-auto h-8 w-8 text-muted-foreground/40" />
          <p className="mt-2 text-sm font-semibold text-muted-foreground">
            No Moments yet.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Hold any panel in the reader to capture one.
          </p>
        </div>
      ) : (
        <MomentsMasonry moments={moments} showSeries />
      )}
    </div>
  );
}
