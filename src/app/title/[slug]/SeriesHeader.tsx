"use client";

import React from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  Tag,
  Trophy,
  Users,
} from "lucide-react";
import { LiveSeriesEditor } from "@/components/admin/LiveSeriesEditor";
import { FormattedText } from "@/components/FormattedText";
import { SeriesFollowersStack } from "@/components/series/SeriesFollowersStack";
import { ExternalTrackerLogos } from "@/components/series/ExternalTrackerLogos";
import { formatAppDate } from "@/lib/date";

/* ------------------------------------------------------------------ */
/*  SeriesHeader — clean, deduplicated editorial metadata hierarchy.  */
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
}: SeriesHeaderProps) {
  const [showMobileMetadata, setShowMobileMetadata] = React.useState(false);

  const CORE_GENRES_SET = React.useMemo(
    () =>
      new Set([
        "action", "adventure", "boys love", "comedy", "crime", "cyberpunk", "drama",
        "ecchi", "erotica", "fantasy", "girls love", "harem", "historical", "horror",
        "isekai", "josei", "martial arts", "mecha", "medical", "mystery", "psychological",
        "reincarnation", "romance", "sci-fi", "seinen", "shoujo", "shounen", "slice of life",
        "sports", "supernatural", "thriller", "wuxia", "xianxia", "xuanhuan", "yaoi", "yuri",
        "monsters", "magic", "cultivation", "webtoon", "manhwa", "manhua", "manga",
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
    const core = all.filter(
      (item) => item?.name && CORE_GENRES_SET.has(String(item.name).toLowerCase().trim())
    );
    const tropes = all.filter(
      (item) => item?.name && !CORE_GENRES_SET.has(String(item.name).toLowerCase().trim())
    );
    return { coreGenres: core, tropeTags: tropes };
  }, [genres, tags, CORE_GENRES_SET]);

  const distinctArtists = React.useMemo(() => {
    const authorSet = new Set(authors.map((a) => a.toLowerCase()));
    return artists.filter((art) => !authorSet.has(art.toLowerCase()));
  }, [authors, artists]);

  const numericScore = ratingsCount > 0 ? Number(s.rating_average || 0).toFixed(1) : "0";

  return (
    <div className="min-w-0 flex-1 text-left">
      {/* Desktop Top Eyebrow Row: Format, Status, Year, Universe & Admin Live Edit */}
      <div className="hidden sm:flex mb-2.5 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {s.type && (
            <span className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-mono font-bold uppercase tracking-wider text-foreground">
              {s.type}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-1)]/90 px-2.5 py-0.5 text-[11px] font-mono font-semibold text-[var(--text-secondary)]">
            {s.status === "ongoing" && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            )}
            {statusLabel(s.status || "ongoing")}
          </span>
          {s.release_year && (
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-1)]/75 px-2 py-0.5 text-[11px] font-mono font-semibold text-[var(--text-muted)] tabular-nums">
              {s.release_year}
            </span>
          )}
          {contentRating && contentRating !== "safe" && (
            <span
              className={`rounded-md uppercase text-[11px] font-mono font-bold tracking-wider px-2 py-0.5 border ${
                contentRating === "suggestive"
                  ? "bg-amber-950/40 text-amber-300 border-amber-500/35"
                  : "bg-red-950/40 text-red-300 border-red-500/35"
              }`}
            >
              {contentRating}
            </span>
          )}
          {s.universe && (
            <a
              href="#shared-universe"
              className="inline-flex items-center gap-1 rounded-md text-[11px] font-mono font-semibold px-2.5 py-0.5 border border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground hover:opacity-90 transition-opacity"
            >
              <span>{s.universe}</span>
              {s.universe_role && (
                <span className="text-[var(--text-muted)] font-normal">({s.universe_role})</span>
              )}
            </a>
          )}
        </div>

        <LiveSeriesEditor series={s} slug={slug} />
      </div>

      {/* Main Series Title */}
      <h1 className="sr-only sm:not-sr-only type-series-title text-foreground">
        {s.title}
      </h1>

      {/* Alternative Titles (Rendered once on sm+, since mobile displays it beside the cover) */}
      {s.alternative_titles && (
        <div className="hidden sm:block mt-1.5">
          <p className="text-sm leading-relaxed text-[var(--text-secondary)] font-sans line-clamp-2">
            {s.alternative_titles}
          </p>
        </div>
      )}

      {/* Clean Numeric Metrics Strip (1-10 Score — zero stars, zero redundant noise) */}
      <div
        data-no-snow
        className="hidden sm:flex mt-3.5 flex-wrap items-center gap-x-4 gap-y-2 text-xs font-sans"
      >
        {seriesRank && (
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-mono font-bold"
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)]/85 px-2.5 py-1"
          title="Community numeric rating (1–10 scale)"
        >
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-primary">
            Score
          </span>
          <span className="font-mono font-bold text-foreground tabular-nums">
            {numericScore}/10
          </span>
          <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
            ({ratingsCount.toLocaleString()})
          </span>
        </span>

        <Link
          href={`/title/${slug}/followers`}
          className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-foreground transition-colors"
        >
          <Users className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span className="font-mono font-bold text-foreground tabular-nums">
            {followersCount.toLocaleString()}
          </span>
          <span className="text-[var(--text-muted)]">
            {followersCount === 1 ? "follower" : "followers"}
          </span>
        </Link>

        <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
          <Eye className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
          <span className="font-mono font-bold text-foreground tabular-nums">
            {Number(s.view_count || 0).toLocaleString()}
          </span>
          <span className="text-[var(--text-muted)]">views</span>
        </span>

        {uniqueChapterCount > 0 && (
          <button
            type="button"
            onClick={() =>
              document.getElementById("chapters-section")?.scrollIntoView({ behavior: "smooth" })
            }
            className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-foreground cursor-pointer transition-colors"
          >
            <BookOpen className="h-3.5 w-3.5 text-primary" />
            <span className="font-mono font-bold text-foreground tabular-nums">
              {uniqueChapterCount}
            </span>
            <span className="text-[var(--text-muted)]">
              {uniqueChapterCount === 1 ? "chapter" : "chapters"}
            </span>
          </button>
        )}
      </div>

      {/* Mobile Compact Genre Strip */}
      {coreGenres.length > 0 && (
        <div className="sm:hidden flex flex-wrap items-center gap-1.5">
          {coreGenres.slice(0, 5).map((genre) => (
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

      {/* Synopsis */}
      {s.description && (
        <div className="mt-3.5 sm:mt-4 max-w-3xl">
          <ExpandableSynopsis text={s.description} />
        </div>
      )}

      {/* Live Followers Avatar Stack (Shown cleanly when followers exist) */}
      {followersCount > 0 && (
        <div className="mt-3.5 flex items-center justify-start">
          <SeriesFollowersStack
            seriesId={s.id}
            seriesTitle={s.title}
            slug={slug}
            followersCount={followersCount}
            itemSize={28}
          />
        </div>
      )}

      {/* Single Deduplicated Credits & Publication Strip (Desktop sm+) */}
      <div className="hidden sm:grid mt-5 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)]/80 px-4 py-3 text-left">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Author</div>
          <div className="mt-0.5 text-sm font-semibold text-foreground truncate">
            {authors.length > 0 ? authors.join(", ") : artists[0] || "Studio Staff"}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Artist</div>
          <div className="mt-0.5 text-sm font-semibold text-foreground truncate">
            {distinctArtists.length > 0
              ? distinctArtists.join(", ")
              : artists.length > 0
                ? artists.join(", ")
                : authors[0] || "Studio Staff"}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Publication</div>
          <div className="mt-0.5 text-sm font-semibold text-[var(--accent-secondary)] truncate">
            {statusLabel(s.status || "ongoing")}
            {s.release_year ? ` · ${s.release_year}` : ""}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Last Updated</div>
          <div className="mt-0.5 text-sm font-semibold text-foreground tabular-nums truncate">
            {formatAppDate(s.updated_at)}
          </div>
        </div>
      </div>

      {/* Mobile Toggle for Tags, Credits & External Trackers */}
      <div
        data-no-snow
        className="sm:hidden mt-3.5 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]"
      >
        <button
          type="button"
          onClick={() => setShowMobileMetadata((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl type-meta font-semibold border border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-foreground transition-all cursor-pointer"
        >
          <Tag className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span>{showMobileMetadata ? "Hide Tags & Credits" : "Tags & Credits"}</span>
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

        {/* Mobile External Trackers — Real Brand SVG Logos */}
        <ExternalTrackerLogos title={s.title} compact />
      </div>

      {/* Clean Taxonomy Block (Genres + Tags only — zero repeated Author/Type/Chapter rows) */}
      <div
        data-no-snow
        className={`${showMobileMetadata ? "block" : "hidden"} sm:block mt-4 space-y-3 animate-in fade-in-50 duration-200`}
      >
        {coreGenres.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-[var(--text-muted)]">Genres:</span>
            <LimitedGenrePills genres={coreGenres} />
          </div>
        )}

        {tropeTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-[var(--text-muted)]">Themes:</span>
            <LimitedTagPills tags={tropeTags} />
          </div>
        )}

        {/* Mobile-only expanded credits summary */}
        <div className="sm:hidden pt-1 text-xs text-[var(--text-muted)] flex flex-wrap gap-x-4 gap-y-1">
          {authors.length > 0 && (
            <span>
              Author: <strong className="text-foreground font-medium">{authors.join(", ")}</strong>
            </span>
          )}
          {artists.length > 0 && (
            <span>
              Artist: <strong className="text-foreground font-medium">{artists.join(", ")}</strong>
            </span>
          )}
          <span>Updated {formatAppDate(s.updated_at)}</span>
        </div>
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  Helper sub-components                                             */
/* ------------------------------------------------------------------ */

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
  const pillClass = `inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)]/85 hover:bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground font-sans transition-colors ${className}`;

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
  const visible = showAll ? genres : genres.slice(0, 12);

  return (
    <>
      {visible.map((genre) => (
        <MetaPill key={genre.id} href="/browse" search={{ genre: genre.slug }}>
          {genre.name}
        </MetaPill>
      ))}
      {!showAll && genres.length > 12 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="inline-flex items-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-mono font-medium text-foreground cursor-pointer"
        >
          +{genres.length - 12} more
        </button>
      )}
      {showAll && genres.length > 12 && (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1 text-xs font-mono font-medium text-[var(--text-muted)] hover:text-foreground cursor-pointer"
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
  const visible = showAll ? tags : tags.slice(0, 8);

  return (
    <>
      {visible.map((tag) => (
        <MetaPill key={tag.id || tag.slug} href="/browse" search={{ tag: tag.slug }}>
          {tag.icon && <span className="mr-1">{tag.icon}</span>}
          {tag.name}
        </MetaPill>
      ))}
      {!showAll && tags.length > 8 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="inline-flex items-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-mono font-semibold text-foreground cursor-pointer"
        >
          +{tags.length - 8} tags
        </button>
      )}
      {showAll && tags.length > 8 && (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1 text-xs font-mono font-medium text-[var(--text-muted)] hover:text-foreground cursor-pointer"
        >
          Show less
        </button>
      )}
    </>
  );
}

function ExpandableSynopsis({ text }: { text: string }) {
  const [expanded, setExpanded] = React.useState(false);
  const isLong = text.length > 260;

  const displayText = React.useMemo(() => {
    if (expanded || !isLong) return text;
    let cut = text.slice(0, 260);

    const lastOpenBracket = cut.lastIndexOf("[");
    const lastCloseParen = cut.lastIndexOf(")");
    if (lastOpenBracket > lastCloseParen) {
      cut = cut.slice(0, lastOpenBracket);
    }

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
          data-no-snow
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
