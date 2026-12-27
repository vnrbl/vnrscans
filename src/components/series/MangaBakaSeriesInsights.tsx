"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Film, Sparkles, Tv, Users } from "lucide-react";
import { TrackerBrandLogo } from "@/components/series/ExternalTrackerLogos";
import type { DiscoverCardItem } from "@/app/api/mangabaka/discover/route";

interface SeriesDiscoverResponse {
  found: boolean;
  mangabakaId?: number;
  canonicalUrl?: string;
  anime?: {
    exists: boolean;
    start?: string | null;
    end?: string | null;
  } | null;
  totalChapters?: number | null;
  finalVolume?: number | null;
  readersAlsoLike: DiscoverCardItem[];
}

export function MangaBakaSeriesInsights({
  slug,
  title,
  cmsMetadata,
}: {
  slug: string;
  title: string;
  cmsMetadata?: any;
}) {
  const { data } = useQuery<SeriesDiscoverResponse>({
    queryKey: ["mangabaka-series-insights", slug],
    queryFn: async () => {
      const res = await fetch(
        `/api/mangabaka/discover?mode=series&slug=${encodeURIComponent(
          slug
        )}&title=${encodeURIComponent(title)}`
      );
      if (!res.ok) throw new Error("Failed to load MangaBaka insights");
      return res.json();
    },
    staleTime: 1000 * 60 * 30,
    retry: 1,
  });

  const anime = data?.anime || cmsMetadata?.anime || null;
  const alsoLike = data?.readersAlsoLike || [];

  if (!anime?.exists && alsoLike.length === 0) {
    return null;
  }

  return (
    <section
      data-no-snow
      aria-label="Adaptation and reader recommendations"
      className="mt-8 space-y-5"
    >
      {anime?.exists && (anime.start || anime.end) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-primary">
              <Tv className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground flex flex-wrap items-center gap-2">
                <span>Anime Adaptation Chapter Coverage</span>
                <span className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)]">
                  MangaBaka · MangaUpdates
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
                {anime.start ? `Starts: ${anime.start}` : ""}
                {anime.start && anime.end ? " · " : ""}
                {anime.end ? `Ends: ${anime.end}` : ""}
              </p>
            </div>
          </div>
          {data?.canonicalUrl && (
            <a
              href={data.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
            >
              <TrackerBrandLogo providerId="mangabaka" className="h-4 w-4" />
              <span>MangaBaka</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {alsoLike.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h2 className="type-subheading font-bold text-foreground">
                Readers Also Liked
              </h2>
            </div>
            <Link
              href="/recommendations"
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
            >
              Open Mix Blender →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4">
            {alsoLike.slice(0, 4).map((item) => {
              const cardBody = (
                <>
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-lg bg-[var(--surface-2)] relative border border-[var(--border-subtle)]">
                    {item.coverUrl ? (
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          if (
                            item.fallbackCoverUrl &&
                            e.currentTarget.src !== item.fallbackCoverUrl
                          ) {
                            e.currentTarget.src = item.fallbackCoverUrl;
                          }
                        }}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-xs text-muted-foreground">
                        <Film className="h-5 w-5 opacity-40" />
                      </div>
                    )}
                    <span
                      className={`absolute left-2 bottom-2 rounded px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase shadow ${
                        item.hostedOnSite
                          ? "bg-primary text-primary-foreground"
                          : "bg-black/80 text-neutral-200 border border-white/15"
                      }`}
                    >
                      {item.hostedOnSite ? "In Library" : "MangaBaka"}
                    </span>
                    {item.rating10 && (
                      <span className="absolute right-2 top-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-mono font-bold text-amber-300 tabular-nums shadow">
                        {item.rating10}/10
                      </span>
                    )}
                  </div>
                  <div className="mt-2 space-y-0.5">
                    <h3 className="line-clamp-1 text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
                      {item.title}
                    </h3>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span className="capitalize">{item.type}</span>
                      {item.sharedUsers ? (
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {item.sharedUsers.toLocaleString()}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </>
              );

              if (item.hostedOnSite && item.localSlug) {
                return (
                  <Link
                    key={item.mangabakaId}
                    href={`/title/${item.localSlug}`}
                    className="group rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]/60"
                  >
                    {cardBody}
                  </Link>
                );
              }

              return (
                <a
                  key={item.mangabakaId}
                  href={item.canonicalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]/60"
                >
                  {cardBody}
                </a>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
