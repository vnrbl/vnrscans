"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Compass,
  ExternalLink,
  Flame,
  Gem,
  Loader2,
  Shuffle,
  Sparkles,
  Star,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OptimizedImage } from "@/components/OptimizedImage";
import { TrackerBrandLogo } from "@/components/series/ExternalTrackerLogos";
import type { DiscoverCardItem } from "@/app/api/mangabaka/discover/route";

interface DiscoverOverviewPayload {
  catalogSeeds: Array<{
    slug: string;
    title: string;
    coverUrl: string | null;
    type: string;
    mangabakaId: number | null;
  }>;
  rising: DiscoverCardItem[];
  hiddenGems: DiscoverCardItem[];
}

export default function RecommendationsPage() {
  const { user } = useAuth();
  const [selectedSeeds, setSelectedSeeds] = useState<string[]>([
    "solo-leveling",
    "omniscient-reader",
  ]);
  const [discoverTab, setDiscoverTab] = useState<"rising" | "gems">("rising");

  const overviewQ = useQuery<DiscoverOverviewPayload>({
    queryKey: ["mangabaka-discover-overview"],
    queryFn: async () => {
      const res = await fetch("/api/mangabaka/discover?mode=overview");
      if (!res.ok) throw new Error("Failed to fetch discovery overview");
      return res.json();
    },
    staleTime: 1000 * 60 * 20,
  });

  const mixQ = useQuery<{ seedCount: number; items: DiscoverCardItem[] }>({
    queryKey: ["mangabaka-discover-mix", selectedSeeds.join(",")],
    queryFn: async () => {
      if (selectedSeeds.length === 0) return { seedCount: 0, items: [] };
      const res = await fetch(
        `/api/mangabaka/discover?mode=mix&seeds=${encodeURIComponent(
          selectedSeeds.join(",")
        )}`
      );
      if (!res.ok) throw new Error("Mix failed");
      return res.json();
    },
    enabled: selectedSeeds.length > 0,
    staleTime: 1000 * 60 * 15,
  });

  const recommendations = useQuery({
    queryKey: ["recommendations", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data: existing } = await supabase
        .from("user_recommendations")
        .select("series:series_id(id,slug,title,cover_url,type,rating_average,description,status)")
        .eq("user_id", user.id)
        .order("score", { ascending: false })
        .limit(24);
      if (existing && existing.length > 0) return existing;

      try {
        await supabase.rpc("generate_user_recommendations", {
          target_user_id: user.id,
        });
        const { data: newData } = await supabase
          .from("user_recommendations")
          .select("series:series_id(id,slug,title,cover_url,type,rating_average,description,status)")
          .eq("user_id", user.id)
          .order("score", { ascending: false })
          .limit(24);
        if (newData && newData.length > 0) return newData;
      } catch {}

      try {
        const [historyRes, bookmarkRes] = await Promise.all([
          supabase.from("reading_history").select("series_id").eq("user_id", user.id),
          supabase.from("bookmarks").select("series_id").eq("user_id", user.id),
        ]);
        const readSeriesIds = new Set<string>();
        (historyRes.data ?? []).forEach((r) => readSeriesIds.add(r.series_id));
        (bookmarkRes.data ?? []).forEach((b) => readSeriesIds.add(b.series_id));
        if (readSeriesIds.size === 0) return [];

        const { data: genreLinks } = await supabase
          .from("series_genres")
          .select("genre_id, genre:genres(name,slug)")
          .in("series_id", Array.from(readSeriesIds));
        const genreNameById = new Map<string, string>();
        for (const g of genreLinks ?? []) {
          if (g?.genre_id && (g as any)?.genre?.name) {
            genreNameById.set(String(g.genre_id), String((g as any).genre.name));
          }
        }
        const genreIds = [...new Set((genreLinks ?? []).map((g) => g.genre_id))];
        if (genreIds.length === 0) return [];

        const { data: matchingSeries } = await supabase
          .from("series_genres")
          .select(
            "genre_id, series_id, series:series_id(id,slug,title,cover_url,type,rating_average,description,status,is_hidden)"
          )
          .in("genre_id", genreIds)
          .not("series_id", "in", `(${Array.from(readSeriesIds).join(",")})`)
          .limit(120);

        const seriesMap = new Map<
          string,
          { series: any; matchCount: number; matchedGenres: Set<string> }
        >();
        (matchingSeries ?? []).forEach((row: any) => {
          const s = row.series;
          if (!s?.id || s.is_hidden === true) return;
          const gName = genreNameById.get(String(row.genre_id));
          const cur = seriesMap.get(s.id);
          if (cur) {
            cur.matchCount += 1;
            if (gName) cur.matchedGenres.add(gName);
          } else {
            const set = new Set<string>();
            if (gName) set.add(gName);
            seriesMap.set(s.id, { series: s, matchCount: 1, matchedGenres: set });
          }
        });

        return Array.from(seriesMap.values())
          .sort(
            (a, b) =>
              b.matchCount - a.matchCount ||
              (b.series.rating_average || 0) - (a.series.rating_average || 0)
          )
          .slice(0, 12)
          .map((entry) => ({
            series: entry.series,
            reason:
              entry.matchedGenres.size > 0
                ? `Shares ${Array.from(entry.matchedGenres).slice(0, 3).join(", ")} with your library`
                : null,
          }));
      } catch {
        return [];
      }
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 30,
    retry: 1,
  });

  const toggleSeed = (slug: string) => {
    setSelectedSeeds((prev) => {
      if (prev.includes(slug)) {
        return prev.filter((s) => s !== slug);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), slug];
      }
      return [...prev, slug];
    });
  };

  const seeds = overviewQ.data?.catalogSeeds || [];
  const activeDiscoverItems =
    discoverTab === "rising"
      ? overviewQ.data?.rising || []
      : overviewQ.data?.hiddenGems || [];

  return (
    <div className="min-h-screen bg-background py-8">
      <div className="container mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 space-y-10">
        {/* Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-6">
          <div className="flex items-start gap-3.5">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] text-primary">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-[clamp(1.55rem,5.2vw,2.65rem)] font-bold leading-[1.12] tracking-tight text-foreground break-words">
                Recommendations &amp; Mix Lab
              </h1>
              <p className="mt-1.5 type-control text-[var(--text-secondary)] max-w-2xl">
                Blend multiple series you enjoy, explore rising reader picks and hidden gems, or
                sync your reading history for personalized matches.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" className="gap-1.5 font-semibold">
              <Link href="/search">
                <Compass className="h-3.5 w-3.5" />
                <span>Discover Your Next Read</span>
              </Link>
            </Button>
            <a
              href="https://mangabaka.org"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
            >
              <TrackerBrandLogo providerId="mangabaka" className="h-4 w-4" />
              <span>Powered by MangaBaka Discovery</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </header>

        {/* Shareable URL Quick-Preset Discovery Strip */}
        <section
          aria-label="Quick discovery presets"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3"
        >
          <span className="text-xs font-semibold text-[var(--text-secondary)] mr-1">
            Quick Find:
          </span>
          {[
            { label: "Unread (Hide Bookmarked)", href: "/search?hideBookmarked=true" },
            { label: "Completed Series", href: "/search?status=completed" },
            { label: "Action & Fantasy Manhwa", href: "/search?genres=action.fantasy&types=manhwa" },
            { label: "Top Rated", href: "/search?sortBy=topRated" },
            { label: "Full 6,249-Tag Explorer", href: "/browse" },
          ].map((p) => (
            <Link
              key={p.href}
              href={p.href}
              className="inline-flex h-7 items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
            >
              {p.label}
            </Link>
          ))}
        </section>

        {/* Signed-in Personalized For You Section */}
        {user ? (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="type-section text-foreground flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-primary" />
                <span>For You (From Your MommyScans History)</span>
              </h2>
              <Link
                href="/profile/integrations"
                className="text-xs font-medium text-primary hover:underline"
              >
                Sync MangaBaka Library →
              </Link>
            </div>

            {recommendations.isLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-[2/3] rounded-xl border border-[var(--border)] bg-[var(--surface-1)] shimmer-dark"
                  />
                ))}
              </div>
            ) : recommendations.data && recommendations.data.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {recommendations.data.map((rec: any) =>
                  rec?.series ? (
                    <HostedSeriesCard key={rec.series.id} series={rec.series} reason={rec.reason} />
                  ) : null
                )}
              </div>
            ) : (
              <Card className="p-6 border-[var(--border)] bg-[var(--surface-1)] flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  Read or bookmark a few chapters on MommyScans (or import your MangaBaka list) to
                  unlock personalized library picks.
                </p>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href="/profile/integrations">Import MangaBaka List</Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link href="/browse">Browse Catalog</Link>
                  </Button>
                </div>
              </Card>
            )}
          </section>
        ) : (
          <Card className="p-5 border-[var(--border)] bg-[var(--surface-1)] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-foreground">
                Want recommendations tailored to your reading history?
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Sign in to combine your MommyScans bookmarks and two-way MangaBaka library sync.
              </p>
            </div>
            <Button asChild size="sm" className="font-semibold">
              <Link href="/auth">Sign In</Link>
            </Button>
          </Card>
        )}

        {/* Multi-Seed "Mix" Recommendation Blender */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Shuffle className="h-4 w-4 text-primary" />
                <h2 className="type-subheading font-bold text-foreground">
                  Multi-Series Mix Blender
                </h2>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Pick 1 to 3 MommyScans titles below — we blend their tag profiles together via
                MangaBaka&apos;s <code className="font-mono">/v2/series/mix</code> engine.
              </p>
            </div>
            <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
              {selectedSeeds.length}/3 seeds selected
            </span>
          </div>

          {seeds.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {seeds.slice(0, 16).map((seed) => {
                const active = selectedSeeds.includes(seed.slug);
                return (
                  <button
                    key={seed.slug}
                    type="button"
                    onClick={() => toggleSeed(seed.slug)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-primary bg-primary text-primary-foreground font-semibold"
                        : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground"
                    }`}
                  >
                    {seed.title}
                  </button>
                );
              })}
            </div>
          )}

          {selectedSeeds.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] py-8 text-center text-xs text-[var(--text-muted)]">
              Select at least one series above to blend recommendations.
            </p>
          ) : mixQ.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Blending series tag profiles…</span>
            </div>
          ) : (mixQ.data?.items?.length ?? 0) > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {mixQ.data!.items.map((item, idx) => (
                <DiscoverSeriesCard key={item.mangabakaId} item={item} eager={idx < 6} />
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              No blended matches returned for that combination — try toggling another seed title.
            </p>
          )}
        </section>

        {/* Rising This Week & Hidden Gems Rails */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-1">
              <button
                type="button"
                onClick={() => setDiscoverTab("rising")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  discoverTab === "rising"
                    ? "bg-primary text-primary-foreground"
                    : "text-[var(--text-secondary)] hover:text-foreground"
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                <span>Rising This Week</span>
              </button>
              <button
                type="button"
                onClick={() => setDiscoverTab("gems")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  discoverTab === "gems"
                    ? "bg-primary text-primary-foreground"
                    : "text-[var(--text-secondary)] hover:text-foreground"
                }`}
              >
                <Gem className="h-3.5 w-3.5" />
                <span>Underrated Hidden Gems</span>
              </button>
            </div>

            <Link
              href="/request-series"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground"
            >
              <Compass className="h-3.5 w-3.5 text-primary" />
              <span>Spot an unhosted series? Request it →</span>
            </Link>
          </div>

          {overviewQ.isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[2/3] rounded-xl border border-[var(--border)] bg-[var(--surface-1)] shimmer-dark"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {activeDiscoverItems.map((item) => (
                <DiscoverSeriesCard key={item.mangabakaId} item={item} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function HostedSeriesCard({ series, reason }: { series: any; reason?: string | null }) {
  const score10 =
    series.rating_average && Number(series.rating_average) > 0
      ? (Number(series.rating_average) <= 5
          ? Number(series.rating_average) * 2
          : Number(series.rating_average)
        ).toFixed(1)
      : null;

  return (
    <Link
      href={`/title/${series.slug}`}
      className="group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]/60"
    >
      <div className="aspect-[2/3] overflow-hidden rounded-lg bg-[var(--surface-2)] relative">
        <OptimizedImage
          src={series.cover_url}
          alt={series.title}
          seriesId={series.id}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {score10 && (
          <div className="absolute right-2 top-2 flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-mono font-bold text-amber-300 tabular-nums">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            <span>{score10}/10</span>
          </div>
        )}
      </div>
      <div className="p-2">
        <h3 className="line-clamp-2 text-xs sm:text-sm font-semibold text-foreground group-hover:text-primary transition-colors min-h-[2.25rem]">
          {series.title}
        </h3>
        <div className="mt-1.5 flex items-center justify-between">
          <Badge variant="outline" className="text-[11px] capitalize border-[var(--border)]">
            {series.type}
          </Badge>
        </div>
        {reason && (
          <p className="mt-1.5 line-clamp-2 border-t border-[var(--border-subtle)] pt-1.5 text-[11px] leading-snug text-[var(--text-secondary)]">
            {reason}
          </p>
        )}
      </div>
    </Link>
  );
}

function DiscoverSeriesCard({
  item,
  eager = false,
}: {
  item: DiscoverCardItem;
  eager?: boolean;
}) {
  const inner = (
    <>
      <div className="aspect-[2/3] overflow-hidden rounded-lg bg-[var(--surface-2)] relative">
        {item.coverUrl ? (
          <img
            src={item.coverUrl}
            alt={item.title}
            loading={eager ? "eager" : "lazy"}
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
            No Cover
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
      <div className="p-2">
        <h3 className="line-clamp-2 text-xs sm:text-sm font-semibold text-foreground group-hover:text-primary transition-colors min-h-[2.25rem]">
          {item.title}
        </h3>
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span className="capitalize">{item.type}</span>
          {!item.hostedOnSite && <ExternalLink className="h-3 w-3" />}
        </div>
      </div>
    </>
  );

  if (item.hostedOnSite && item.localSlug) {
    return (
      <Link
        href={`/title/${item.localSlug}`}
        className="group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]/60"
      >
        {inner}
      </Link>
    );
  }

  return (
    <a
      href={item.canonicalUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]/60"
    >
      {inner}
    </a>
  );
}
