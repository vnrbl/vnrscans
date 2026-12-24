"use client";

import React from "react";
import Link from "next/link";
import { Star, BookOpen, Trophy, Users, Heart, ChevronDown, ChevronUp, Tag, Clock, Eye, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { LiveSeriesEditor } from "@/components/admin/LiveSeriesEditor";
import { FormattedText } from "@/components/FormattedText";
import { SeriesFollowersStack } from "@/components/series/SeriesFollowersStack";

import { useAuth } from "@/hooks/useAuth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatAppDate } from "@/lib/date";

/* ------------------------------------------------------------------ */
/*  SeriesHeader — static metadata that never re-renders on           */
/*  chapter pagination, search, or sort changes.                      */
/* ------------------------------------------------------------------ */

interface SeriesHeaderProps {
  series: any;
  slug: string;
  genres: Array<{ id: string; name: string; slug: string }>;
  tags: Array<{ id: string; name: string; slug: string; color: string; icon: string }>;
  authors: string[];
  artists: string[];
  contentRating: string | undefined;
  seriesRank: number | null | undefined;
  ratingsCount: number;
  followersCount: number;
  uniqueChapterCount: number;
  earliestChapterNumber?: number | null;
  latestChapterNumber?: number | null;
  totalLikesCount?: number;
}

export const SeriesHeader = React.memo(function SeriesHeader({
  series: s,
  slug,
  genres,
  tags,
  authors,
  artists,
  contentRating,
  seriesRank,
  ratingsCount,
  followersCount,
  uniqueChapterCount,
  earliestChapterNumber = null,
  latestChapterNumber = null,
  totalLikesCount = 0,
}: SeriesHeaderProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [showMobileMetadata, setShowMobileMetadata] = React.useState(false);

  const isFavorited = useQuery({
    queryKey: ["is-favorited", s.id, user?.id],
    queryFn: async () => {
      if (!user || !isSupabaseConfigured()) {
        try {
          const favs = JSON.parse(localStorage.getItem("vnr_favorites") || "[]");
          return favs.includes(s.id);
        } catch {
          return false;
        }
      }
      const { data, error } = await supabase
        .from("bookmarks")
        .select("id")
        .eq("user_id", user.id)
        .eq("series_id", s.id)
        .maybeSingle();
      if (error) return false;
      return !!data;
    },
    staleTime: 1000 * 30,
  });

  const toggleFavorite = useMutation({
    mutationFn: async () => {
      if (!user || !isSupabaseConfigured()) {
        try {
          const favs: string[] = JSON.parse(localStorage.getItem("vnr_favorites") || "[]");
          const already = favs.includes(s.id);
          const next = already ? favs.filter((id) => id !== s.id) : [...favs, s.id];
          localStorage.setItem("vnr_favorites", JSON.stringify(next));
          return { favorited: !already };
        } catch {
          throw new Error("Could not update favorites");
        }
      }

      if (isFavorited.data) {
        const { error } = await supabase
          .from("bookmarks")
          .delete()
          .eq("user_id", user.id)
          .eq("series_id", s.id);
        if (error) throw error;
        return { favorited: false };
      } else {
        const { error } = await supabase
          .from("bookmarks")
          .insert({
            user_id: user.id,
            series_id: s.id,
          });
        if (error) throw error;
        return { favorited: true };
      }
    },
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ["is-favorited", s.id, user?.id] });
      const previousValue = qc.getQueryData(["is-favorited", s.id, user?.id]);
      qc.setQueryData(["is-favorited", s.id, user?.id], (old: boolean | undefined) => !old);
      return { previousValue };
    },
    onSuccess: (res) => {
      if (res?.favorited) {
        toast.success("Added to Favorites ❤️");
      } else {
        toast.info("Removed from Favorites");
      }
    },
    onError: (err: any, _vars, context) => {
      if (context?.previousValue !== undefined) {
        qc.setQueryData(["is-favorited", s.id, user?.id], context.previousValue);
      }
      toast.error(err.message);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["is-favorited", s.id] });
      qc.invalidateQueries({ queryKey: ["library", "favorites"] });
      qc.invalidateQueries({ queryKey: ["library", "all"] });
    },
  });
  const CORE_GENRES_SET = React.useMemo(
    () =>
      new Set([
        "action", "adventure", "boys love", "comedy", "crime", "cyberpunk", "drama", 
        "ecchi", "erotica", "fantasy", "girls love", "harem", "historical", "horror", 
        "isekai", "josei", "martial arts", "mecha", "medical", "mystery", "psychological", 
        "reincarnation", "romance", "sci-fi", "seinen", "shoujo", "shounen", "slice of life", 
        "sports", "supernatural", "thriller", "wuxia", "xianxia", "xuanhuan", "yaoi", "yuri",
        "monsters", "magic", "cultivation", "webtoon", "manhwa", "manhua", "manga"
      ]),
    []
  );

  const { coreGenres, tropeTags } = React.useMemo(() => {
    const allMap = new Map<string, any>();
    const safeList = [...(genres || []), ...(tags || [])];
    safeList.forEach((item) => {
      if (item && item.name && (item.slug || item.id)) {
        allMap.set(item.slug || item.id, item);
      }
    });
    const all = Array.from(allMap.values());
    const core = all.filter((item) => item?.name && CORE_GENRES_SET.has(String(item.name).toLowerCase().trim()));
    const tropes = all.filter((item) => item?.name && !CORE_GENRES_SET.has(String(item.name).toLowerCase().trim()));
    return { coreGenres: core, tropeTags: tropes };
  }, [genres, tags, CORE_GENRES_SET]);

  const hasHostedRange =
    earliestChapterNumber != null && latestChapterNumber != null && uniqueChapterCount > 0;
  const isPartialHostedArchive =
    hasHostedRange && earliestChapterNumber! > 1;
  const hostedRangeText = hasHostedRange
    ? earliestChapterNumber === latestChapterNumber
      ? `Ch. ${earliestChapterNumber}`
      : `Ch. ${earliestChapterNumber}–${latestChapterNumber}`
    : `${uniqueChapterCount} chs`;

  return (
    <div className="min-w-0 flex-1 text-left">
      <div className="hidden sm:flex mb-3 flex-wrap items-center justify-between gap-2">
        {/* Breadcrumb lives at the page level (TitleDetailPageContent) — intentionally empty here */}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleFavorite.mutate()}
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-sans font-semibold border transition-all duration-200 cursor-pointer shadow-sm ${
              isFavorited.data
                ? "text-[var(--accent-primary)] border-[var(--border-default)]"
                : "border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
            style={
              isFavorited.data
                ? { backgroundColor: "color-mix(in srgb, var(--accent-primary) 14%, transparent)" }
                : undefined
            }
            title={isFavorited.data ? "Favorited" : "Mark as Favorite"}
          >
            <Heart className={`h-3.5 w-3.5 transition-transform duration-200 ${isFavorited.data ? "fill-current scale-110" : ""}`} />
            <span>{isFavorited.data ? "Favorited" : "Favorite"}</span>
          </button>
          <LiveSeriesEditor series={s} slug={slug} />
        </div>
      </div>

      <div className="hidden sm:flex mb-2 flex-wrap items-center justify-start gap-1.5">
        <span className="rounded-full uppercase text-[10px] font-mono font-bold tracking-wider px-2 py-0.5 bg-purple-950/50 text-purple-300 border border-purple-500/30">
          {s.type}
        </span>
        {contentRating && (
          <span
            className={`rounded-full uppercase text-[10px] font-mono font-bold tracking-wider px-2 py-0.5 border ${
              contentRating === "safe"
                ? "bg-emerald-950/40 text-emerald-400 border-emerald-500/30"
                : contentRating === "suggestive"
                  ? "bg-amber-950/40 text-amber-400 border-amber-500/30"
                  : "bg-red-950/40 text-red-400 border-red-500/30"
            }`}
          >
            {contentRating}
          </span>
        )}
        {s.release_year && (
          <span className="rounded-full text-[10px] font-mono font-bold tracking-wider px-2 py-0.5 border border-white/10 bg-white/5 text-neutral-400">
            {s.release_year}
          </span>
        )}
        <span
          className="inline-flex items-center gap-1.5 rounded-full text-[10px] font-mono font-bold tracking-wider px-2 py-0.5 border border-white/10 bg-white/5 text-neutral-300"
          title="Original publication status of the series"
        >
          {s.status === "ongoing" && (
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          )}
          Original: {statusLabel(s.status)}
        </span>
        {hasHostedRange && (
          <span
            className="inline-flex items-center gap-1 rounded-full text-[10px] font-mono font-bold tracking-wider px-2 py-0.5 border border-purple-500/30 bg-purple-950/35 text-purple-200"
            title={
              isPartialHostedArchive
                ? `Hosted on site: ${uniqueChapterCount} chapters (${hostedRangeText}). Earlier chapters 1–${Math.floor(earliestChapterNumber!) - 1} are not hosted here.`
                : `Hosted on site: ${uniqueChapterCount} chapters (${hostedRangeText})`
            }
          >
            Hosted: {uniqueChapterCount} chs ({hostedRangeText})
            {isPartialHostedArchive ? " · Partial" : ""}
          </span>
        )}
        {s.universe && (
          <a
            href="#shared-universe"
            className="inline-flex items-center gap-1 rounded-full text-[10px] font-mono font-bold tracking-wider px-2 py-0.5 border border-purple-500/40 bg-purple-950/40 text-purple-300 hover:bg-purple-900/60 hover:text-purple-100 transition-colors shadow-sm"
          >
            <span className="text-3xs">🌌</span>
            <span>{s.universe}</span>
            {s.universe_role && (
              <span className="text-purple-400/80 font-normal">({s.universe_role})</span>
            )}
          </a>
        )}
      </div>

      <h1 className="sr-only sm:not-sr-only type-series-title text-foreground">
        {s.title}
      </h1>

      {s.alternative_titles && (
        <p className="hidden sm:block mt-2 text-sm sm:text-[0.9375rem] leading-relaxed text-[var(--text-secondary)] font-sans font-normal">{s.alternative_titles}</p>
      )}

      <div className="hidden sm:flex mt-3 flex-wrap items-center justify-start gap-x-4 gap-y-2 text-xs font-sans">
        {seriesRank && (
          <span
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] px-2 py-0.5 text-xs font-mono font-bold"
            style={{
              backgroundColor: "color-mix(in srgb, var(--accent-highlight) 14%, transparent)",
              color: "var(--accent-highlight)",
            }}
          >
            <Trophy className="h-3.5 w-3.5" />
            <span className="tabular-nums">#{seriesRank.toLocaleString()}</span>
          </span>
        )}
        <span
          className="inline-flex items-center gap-1 text-[var(--text-secondary)]"
          title="Unified 10-point community rating scale"
        >
          <Star className="h-3.5 w-3.5 fill-[var(--accent-highlight)] text-[var(--accent-highlight)]" />
          <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
            {ratingsCount > 0 ? `${Number(s.rating_average || 0).toFixed(1)}/10` : "0/10"}
          </span>
          <span className="text-[11px] text-[var(--text-muted)] font-sans tabular-nums">
            ({ratingsCount?.toLocaleString() ?? 0} {ratingsCount === 1 ? "rating" : "ratings"})
          </span>
        </span>
        <Link
          href={`/title/${slug}/followers`}
          className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <Users className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
            {followersCount?.toLocaleString() ?? 0}
          </span>
          <span className="text-[11px] text-[var(--text-muted)] font-sans">followers</span>
        </Link>
        <span className="inline-flex items-center gap-1 text-[var(--text-secondary)] font-sans">
          <Eye className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
          <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">{Number(s.view_count || 0).toLocaleString()}</span>
          <span className="text-[11px] text-[var(--text-muted)]">views</span>
        </span>
        <span
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-1)] px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-[var(--accent-secondary)]"
          title="Views, follows, and ratings sync in real time"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-secondary)] animate-pulse" />
          Live
        </span>
        {uniqueChapterCount > 0 && (() => {
          const totalMin = Math.round(uniqueChapterCount * 3.5);
          const hrs = Math.floor(totalMin / 60);
          const mins = totalMin % 60;
          const label = hrs > 0 ? `~${hrs}h ${mins}m` : `~${totalMin}m`;
          return (
            <span className="inline-flex items-center gap-1 text-[var(--text-secondary)] font-sans">
              <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">{label}</span>
              <span className="text-[11px] text-[var(--text-muted)]">read time</span>
            </span>
          );
        })()}
      </div>

      {/* atsu.moe 5-Column Metadata Strip (Desktop/Tablet sm+ — mobile already displays Type, Status, Chapters, Author & Alt Title beside the Cover) */}
      <div className="hidden sm:grid mt-4 sm:grid-cols-3 lg:grid-cols-5 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)]/90 p-3.5 sm:p-4 text-left">
        <div className="min-w-0">
          <div className="type-meta font-semibold text-[var(--text-muted)]">Type</div>
          <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)] capitalize truncate">{s.type || "Manhwa"}</div>
        </div>
        <div className="min-w-0">
          <div className="type-meta font-semibold text-[var(--text-muted)]">Original Run</div>
          <div className="mt-0.5 text-sm font-semibold text-[var(--accent-secondary)] truncate">{statusLabel(s.status || "ongoing")}</div>
        </div>
        <div className="min-w-0">
          <div className="type-meta font-semibold text-[var(--text-muted)]">On This Site</div>
          <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)] font-mono tabular-nums truncate">
            {hasHostedRange ? `${uniqueChapterCount} (${hostedRangeText})` : `${uniqueChapterCount} chs`}
          </div>
        </div>
        <div className="min-w-0">
          <div className="type-meta font-semibold text-[var(--text-muted)]">Author</div>
          <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)] truncate">
            {authors.length > 0 ? authors[0] : artists.length > 0 ? artists[0] : "Studio Staff"}
          </div>
        </div>
        <div className="min-w-0 col-span-2 sm:col-span-1">
          <div className="type-meta font-semibold text-[var(--text-muted)]">Other Names</div>
          <div className="mt-0.5 text-sm font-medium text-[var(--text-secondary)] truncate" title={s.alternative_titles || ""}>
            {s.alternative_titles || "—"}
          </div>
        </div>
      </div>

      {/* Mobile Compact Genre Strip — visible at a glance without tapping a toggle */}
      {coreGenres.length > 0 && (
        <div className="sm:hidden flex flex-wrap items-center gap-1.5">
          {coreGenres.slice(0, 6).map((genre) => (
            <Link
              key={genre.id}
              href={`/browse?genre=${encodeURIComponent(genre.slug)}`}
              className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)]/85 px-2.5 py-1 type-meta font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
            >
              {genre.name}
            </Link>
          ))}
        </div>
      )}

      {s.description && (
        <div className="mt-3 sm:mt-4 max-w-3xl">
          <ExpandableSynopsis text={s.description} />
        </div>
      )}

      {/* Series followed by ElasticStack */}
      <div className="mt-3 flex items-center justify-start">
        <SeriesFollowersStack
          seriesId={s.id}
          seriesTitle={s.title}
          slug={slug}
          followersCount={followersCount}
          itemSize={28}
        />
      </div>

      {/* Mobile Toggle Button for Additional Metadata & External Trackers */}
      <div className="sm:hidden mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setShowMobileMetadata((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl type-meta font-semibold border border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-foreground transition-all cursor-pointer"
        >
          <Tag className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span>{showMobileMetadata ? "Hide Tags & Details" : "More Tags & Details"}</span>
          {coreGenres.length + tropeTags.length > 0 && (
            <span className="rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[var(--text-muted)] tabular-nums">
              {coreGenres.length + tropeTags.length}
            </span>
          )}
          {showMobileMetadata ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {/* Quiet inline External Trackers on mobile — never above the title */}
        <div className="flex items-center gap-1">
          {[
            { label: "AniList", href: `https://anilist.co/search/manga?search=${encodeURIComponent(s.title)}` },
            { label: "MAL", href: `https://myanimelist.net/manga.php?q=${encodeURIComponent(s.title)}` },
            { label: "MU", href: `https://www.mangaupdates.com/site/search/result?search=${encodeURIComponent(s.title)}` },
          ].map((tr) => (
            <a
              key={tr.label}
              href={tr.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)]/75 px-2 py-1 type-meta font-medium text-[var(--text-muted)] hover:text-foreground transition-colors"
            >
              <span>{tr.label}</span>
              <ExternalLink className="h-2.5 w-2.5 opacity-60" />
            </a>
          ))}
        </div>
      </div>

      {/* Metadata Container: Collapsible on mobile, always visible on desktop */}
      <div className={`${showMobileMetadata ? "block" : "hidden"} sm:block space-y-0 animate-in fade-in-50 duration-200`}>
        {coreGenres.length > 0 && (
          <MetaSection label="Genres">
            <LimitedGenrePills genres={coreGenres} />
          </MetaSection>
        )}

        {tropeTags.length > 0 && (
          <MetaSection label="Tags">
            <LimitedTagPills tags={tropeTags} />
          </MetaSection>
        )}

        {authors.length > 0 && (
          <MetaSection label="Authors">
            {authors.map((name) => (
              <MetaPill key={name}>{name}</MetaPill>
            ))}
          </MetaSection>
        )}

        {artists.length > 0 && (
          <MetaSection label="Artists">
            {artists.map((name) => (
              <MetaPill key={name}>{name}</MetaPill>
            ))}
          </MetaSection>
        )}

        <MetaSection label="Details">
          <MetaPill>Updated {formatAppDate(s.updated_at)}</MetaPill>
          {uniqueChapterCount > 0 && (
            <button
              onClick={() => {
                const chaptersSection = document.getElementById('chapters-section');
                chaptersSection?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center rounded-md border border-purple-500/30 bg-purple-950/40 px-2.5 py-1 text-xs font-mono font-bold text-purple-300 transition-colors hover:bg-purple-900/60 hover:text-white cursor-pointer"
            >
              {uniqueChapterCount} chapters
            </button>
          )}
          <MetaPill className="capitalize">{s.type}</MetaPill>
        </MetaSection>
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  Small helper sub-components (inlined to avoid import overhead)     */
/* ------------------------------------------------------------------ */

function MetaSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <h3 className="mb-2 type-meta font-semibold text-[var(--text-muted)]">{label}</h3>
      <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">{children}</div>
    </div>
  );
}

function MetaPill({
  children,
  href,
  search,
  className = "",
}: {
  children: React.ReactNode;
  href?: string;
  search?: Record<string, string>;
  className?: string;
}) {
  const pillClass = `inline-flex items-center rounded-md border border-white/[0.08] bg-neutral-900/80 px-2.5 py-0.5 text-xs font-medium text-neutral-300 font-sans transition-colors hover:text-white ${className}`;

  if (href) {
    const searchStr = search ? new URLSearchParams(search).toString() : "";
    const fullHref = searchStr ? `${href}?${searchStr}` : href;
    return (
      <Link href={fullHref} className={pillClass}>
        {children}
      </Link>
    );
  }

  return <span className={pillClass}>{children}</span>;
}

function LimitedGenrePills({
  genres,
}: {
  genres: Array<{ id: string; name: string; slug: string }>;
}) {
  const [showAll, setShowAll] = React.useState(false);
  const mobileGenres = showAll ? genres : genres.slice(0, 10);
  const desktopGenres = showAll ? genres : genres.slice(0, 20);

  return (
    <>
      <span className="contents md:hidden">
        {mobileGenres.map((genre) => (
          <MetaPill key={genre.id} href="/browse" search={{ genre: genre.slug }}>
            {genre.name}
          </MetaPill>
        ))}
      </span>

      <span className="hidden md:contents">
        {desktopGenres.map((genre) => (
          <MetaPill key={genre.id} href="/browse" search={{ genre: genre.slug }}>
            {genre.name}
          </MetaPill>
        ))}
      </span>

      {!showAll && genres.length > 10 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="inline-flex items-center rounded-md border border-purple-500/30 bg-purple-950/30 px-2.5 py-0.5 text-xs font-mono font-medium text-purple-300 transition-colors hover:bg-purple-900/50 hover:text-white md:hidden cursor-pointer"
        >
          +{genres.length - 10} more
        </button>
      )}

      {!showAll && genres.length > 20 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="hidden items-center rounded-md border border-purple-500/30 bg-purple-950/30 px-2.5 py-0.5 text-xs font-mono font-medium text-purple-300 transition-colors hover:bg-purple-900/50 hover:text-white md:inline-flex cursor-pointer"
        >
          +{genres.length - 20} more
        </button>
      )}

      {showAll && genres.length > 10 && (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          className="inline-flex items-center rounded-md border border-white/10 bg-neutral-900/80 px-2.5 py-0.5 text-xs font-mono font-medium text-neutral-400 transition-colors hover:text-white cursor-pointer"
        >
          Show less
        </button>
      )}
    </>
  );
}

function LimitedTagPills({
  tags,
}: {
  tags: Array<{ id?: string; name: string; slug: string; color?: string; icon?: string }>;
}) {
  const [showAll, setShowAll] = React.useState(false);
  const mobileTags = showAll ? tags : tags.slice(0, 6);
  const desktopTags = showAll ? tags : tags.slice(0, 6);

  return (
    <>
      <span className="contents md:hidden">
        {mobileTags.map((tag) => (
          <MetaPill key={tag.id || tag.slug} href="/browse" search={{ tag: tag.slug }}>
            {tag.icon && <span className="mr-1">{tag.icon}</span>}
            {tag.name}
          </MetaPill>
        ))}
      </span>

      <span className="hidden md:contents">
        {desktopTags.map((tag) => (
          <MetaPill key={tag.id || tag.slug} href="/browse" search={{ tag: tag.slug }}>
            {tag.icon && <span className="mr-1">{tag.icon}</span>}
            {tag.name}
          </MetaPill>
        ))}
      </span>

      {!showAll && tags.length > 6 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="inline-flex items-center rounded-md border border-purple-500/35 bg-purple-950/40 px-2.5 py-0.5 text-xs font-mono font-semibold text-purple-300 transition-colors hover:bg-purple-900/50 hover:text-white cursor-pointer"
        >
          All tags ({tags.length}) &gt;
        </button>
      )}

      {showAll && tags.length > 6 && (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          className="inline-flex items-center rounded-md border border-white/10 bg-neutral-900/80 px-2.5 py-0.5 text-xs font-mono font-medium text-neutral-400 transition-colors hover:text-white cursor-pointer"
        >
          Show less
        </button>
      )}
    </>
  );
}

function ExpandableSynopsis({ text }: { text: string }) {
  const [expanded, setExpanded] = React.useState(false);
  const isLong = text.length > 220;

  const displayText = React.useMemo(() => {
    if (expanded || !isLong) return text;
    let cut = text.slice(0, 220);

    // If truncation cuts inside an open markdown link [label](url), slice before the link starts
    const lastOpenBracket = cut.lastIndexOf("[");
    const lastCloseParen = cut.lastIndexOf(")");
    if (lastOpenBracket > lastCloseParen) {
      cut = cut.slice(0, lastOpenBracket);
    }

    // If truncation cuts inside a plain URL, slice before the URL starts
    const lastHttp = cut.lastIndexOf("http://");
    const lastHttps = cut.lastIndexOf("https://");
    const maxUrlStart = Math.max(lastHttp, lastHttps);
    if (maxUrlStart !== -1 && !/\s/.test(cut.slice(maxUrlStart))) {
      cut = cut.slice(0, maxUrlStart);
    }

    return cut.trimEnd() + "…";
  }, [text, expanded, isLong]);

  return (
    <div className="type-body font-prose text-[var(--text-secondary)]">
      <FormattedText text={displayText} />
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="mt-2 inline-flex items-center type-control font-semibold text-[var(--accent-text)] hover:underline cursor-pointer transition-colors"
        >
          {expanded ? "Show less" : "Read full synopsis"}
        </button>
      )}
    </div>
  );
}

function statusLabel(status: string): string {
  switch (status) {
    case "ongoing":
      return "Releasing";
    case "completed":
      return "Completed";
    case "hiatus":
      return "Hiatus";
    default:
      return status;
  }
}
