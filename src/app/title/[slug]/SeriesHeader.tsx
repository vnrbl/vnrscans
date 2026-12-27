"use client";

import React from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Gauge,
  Tag,
  Trophy,
  Users,
} from "lucide-react";
import { FormattedText } from "@/components/FormattedText";
import { ExternalTrackerLogos } from "@/components/series/ExternalTrackerLogos";
import { SeriesOriginFlag } from "@/components/series/SeriesOriginFlag";
import { formatAppDate } from "@/lib/date";

/* ------------------------------------------------------------------ */
/*  SeriesHeader — atsu.moe right-column metadata & synopsis layout   */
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
  earliestChapterNumber,
  latestChapterNumber,
}: SeriesHeaderProps) {
  const [showMobileMetadata, setShowMobileMetadata] = React.useState(false);
  const [showOtherNames, setShowOtherNames] = React.useState(false);

  const chapterRangeLabel = React.useMemo(() => {
    if (earliestChapterNumber == null || latestChapterNumber == null) return null;
    if (earliestChapterNumber === latestChapterNumber) {
      return `Ch. ${earliestChapterNumber}`;
    }
    return `Ch. ${earliestChapterNumber}–${latestChapterNumber}`;
  }, [earliestChapterNumber, latestChapterNumber]);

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

  const altNamesList = React.useMemo(() => {
    if (!s.alternative_titles) return [];
    return String(s.alternative_titles)
      .split(/[|;/]+/)
      .map((x) => x.trim())
      .filter(Boolean);
  }, [s.alternative_titles]);

  const numericScore =
    ratingsCount > 0 ? Number(s.rating_average || 0).toFixed(1) : "0";

  const readTimeLabel = React.useMemo(() => {
    if (uniqueChapterCount <= 0) return null;
    const totalMin = Math.round(uniqueChapterCount * 3.5);
    const hrs = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    return hrs > 0 ? `~${hrs}h ${mins}m` : `~${totalMin}m`;
  }, [uniqueChapterCount]);

  return (
    <div className="min-w-0 text-left space-y-3.5">
      {/* Screen-reader h1 fallback on mobile (desktop h1 renders full-width above the 2-col article) */}
      <h1 className="sr-only">{s.title}</h1>

      {/* 1. atsu.moe Dot-Separated Genres Row (Desktop sm+) */}
      {coreGenres.length > 0 && (
        <div
          data-no-snow
          className="hidden sm:flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-foreground"
        >
          {coreGenres.map((genre, idx) => (
            <React.Fragment key={genre.id || genre.slug}>
              {idx > 0 && (
                <span aria-hidden="true" className="text-[var(--text-muted)] select-none">
                  ·
                </span>
              )}
              <Link
                href={`/browse?genre=${encodeURIComponent(genre.slug)}`}
                className="hover:text-primary transition-colors"
              >
                {genre.name}
              </Link>
            </React.Fragment>
          ))}
          {contentRating && contentRating !== "safe" && (
            <>
              <span aria-hidden="true" className="text-[var(--text-muted)] select-none">
                ·
              </span>
              <span className="rounded px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase bg-amber-950/40 text-amber-300 border border-amber-500/35">
                {contentRating}
              </span>
            </>
          )}
          {s.universe && (
            <>
              <span aria-hidden="true" className="text-[var(--text-muted)] select-none">
                ·
              </span>
              <a
                href="#shared-universe"
                className="text-xs font-mono text-primary hover:underline"
              >
                {s.universe}
              </a>
            </>
          )}
        </div>
      )}

      {/* 2. atsu.moe Wrapped Tag Chips Row (Desktop sm+) */}
      {tropeTags.length > 0 && (
        <div data-no-snow className="hidden sm:flex flex-wrap items-center gap-1.5">
          <LimitedTagPills tags={tropeTags} />
        </div>
      )}

      {/* 3. atsu.moe Clean Inline Stats Row (Zero boxy red SCORE rectangle!) */}
      <div
        data-no-snow
        className="hidden sm:flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-y border-[var(--border-subtle)] py-2.5 text-xs text-[var(--text-secondary)]"
      >
        {seriesRank != null && (
          <>
            <span
              className="inline-flex items-center gap-1 font-mono font-bold"
              style={{ color: "var(--accent-highlight)" }}
              title="Catalog popularity rank"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span className="tabular-nums">#{seriesRank.toLocaleString()}</span>
            </span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">
              ·
            </span>
          </>
        )}

        <span
          className="inline-flex items-center gap-1.5"
          title="Average reader score (0–10 scale)"
        >
          <Gauge className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
          <span className="tabular-nums">
            <strong className="font-semibold text-foreground">{numericScore}</strong>
            <span className="text-[var(--text-muted)]">/10</span>
          </span>
          <span className="text-[var(--text-muted)]">
            rating{ratingsCount > 0 ? ` (${ratingsCount.toLocaleString()})` : ""}
          </span>
        </span>

        <span aria-hidden="true" className="text-[var(--text-muted)]">
          ·
        </span>

        <span className="inline-flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
          <strong className="font-semibold text-foreground tabular-nums">
            {Number(s.view_count || 0).toLocaleString()}
          </strong>
          <span className="text-[var(--text-muted)]">views</span>
        </span>

        <span aria-hidden="true" className="text-[var(--text-muted)]">
          ·
        </span>

        <Link
          href={`/title/${slug}/followers`}
          title="Followers"
          className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
        >
          <Users className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
          <strong className="font-semibold text-foreground tabular-nums">
            {followersCount.toLocaleString()}
          </strong>
        </Link>

        {uniqueChapterCount > 0 && (
          <>
            <span aria-hidden="true" className="text-[var(--text-muted)]">
              ·
            </span>
            <button
              type="button"
              onClick={() =>
                document.getElementById("chapters-section")?.scrollIntoView({ behavior: "smooth" })
              }
              className="inline-flex items-center gap-1.5 hover:text-foreground cursor-pointer transition-colors"
            >
              <BookOpen className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
              <strong className="font-semibold text-foreground tabular-nums">
                {uniqueChapterCount}
              </strong>
              <span className="text-[var(--text-muted)]">
                {uniqueChapterCount === 1 ? "ch" : "chs"}
              </span>
              {chapterRangeLabel && (
                <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                  ({chapterRangeLabel.replace("Ch. ", "")})
                </span>
              )}
            </button>
          </>
        )}

        {readTimeLabel && (
          <>
            <span aria-hidden="true" className="text-[var(--text-muted)]">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
              <strong className="font-semibold text-foreground tabular-nums">
                {readTimeLabel}
              </strong>
              <span className="text-[var(--text-muted)]">read time</span>
            </span>
          </>
        )}
      </div>

      {/* 4. atsu.moe Horizontal Key-Value Metadata Row (Desktop sm+) */}
      <div
        data-no-snow
        className="hidden sm:block border-b border-[var(--border-subtle)] pb-3.5"
      >
        <div className="grid grid-cols-3 lg:grid-cols-6 gap-4 text-left">
          <div className="min-w-0">
            <div className="type-meta font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Origin
            </div>
            <div className="mt-1 flex items-center">
              <SeriesOriginFlag
                type={s.type}
                alternativeTitles={s.alternative_titles}
                size="sm"
              />
            </div>
          </div>

          <div className="min-w-0">
            <div className="type-meta font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Status
            </div>
            <div className="mt-0.5 text-[13px] font-medium text-foreground truncate">
              {statusLabel(s.status || "ongoing")}
            </div>
          </div>

          <div className="min-w-0">
            <div className="type-meta font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Year
            </div>
            <div className="mt-0.5 text-[13px] font-medium text-foreground tabular-nums truncate">
              {s.release_year || formatAppDate(s.updated_at)}
            </div>
          </div>

          <div className="min-w-0">
            <div className="type-meta font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Author
            </div>
            <div className="mt-0.5 text-[13px] font-medium text-foreground truncate" title={authors.join(", ")}>
              {authors.length > 0
                ? authors.join(", ")
                : artists.length > 0
                  ? artists.join(", ")
                  : "Studio Staff"}
            </div>
          </div>

          <div className="min-w-0">
            <div className="type-meta font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Artist
            </div>
            <div className="mt-0.5 text-[13px] font-medium text-foreground truncate" title={artists.join(", ")}>
              {artists.length > 0
                ? artists.join(", ")
                : authors.length > 0
                  ? authors.join(", ")
                  : "Studio Staff"}
            </div>
          </div>

          <div className="min-w-0">
            <div className="type-meta font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Other Names
            </div>
            {altNamesList.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowOtherNames((v) => !v)}
                className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium text-foreground hover:text-primary cursor-pointer transition-colors"
              >
                <span>{showOtherNames ? "Hide" : `Show (${altNamesList.length})`}</span>
                {showOtherNames ? (
                  <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                )}
              </button>
            ) : (
              <div className="mt-0.5 text-[13px] text-[var(--text-muted)]">—</div>
            )}
          </div>
        </div>

        {showOtherNames && altNamesList.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5 pt-2 border-t border-[var(--border-subtle)]/60">
            {altNamesList.map((name, i) => (
              <span
                key={`${name}-${i}`}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
              >
                {name}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Mobile Compact Series Metadata + Genre Strip */}
      <div
        data-no-snow
        className="sm:hidden flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-[var(--border-subtle)] py-2 text-xs text-[var(--text-secondary)]"
      >
        <span>
          Status: <strong className="text-foreground font-medium">{statusLabel(s.status || "ongoing")}</strong>
        </span>
        {s.release_year && (
          <>
            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
            <span className="tabular-nums">
              Year: <strong className="text-foreground font-medium">{s.release_year}</strong>
            </span>
          </>
        )}
        {artists.length > 0 && (
          <>
            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
            <span className="truncate">
              Art: <strong className="text-foreground font-medium">{artists[0]}</strong>
            </span>
          </>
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

      {/* 5. Synopsis */}
      {s.description && (
        <div className="pt-0.5 max-w-3xl">
          <ExpandableSynopsis text={s.description} />
        </div>
      )}

      {/* Mobile Toggle for Tags, Credits & External Trackers */}
      <div
        data-no-snow
        className="sm:hidden mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]"
      >
        <button
          type="button"
          onClick={() => setShowMobileMetadata((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl type-meta font-semibold border border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-foreground transition-all cursor-pointer"
        >
          <Tag className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span>{showMobileMetadata ? "Hide Tags & Info" : "Tags & Info"}</span>
          {tropeTags.length > 0 && (
            <span className="rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[var(--text-muted)] tabular-nums">
              {tropeTags.length}
            </span>
          )}
          {showMobileMetadata ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        <ExternalTrackerLogos
          title={s.title}
          slug={slug}
          seriesType={s.type}
          seriesRecord={s}
          compact
        />
      </div>

      {showMobileMetadata && (
        <div
          data-no-snow
          className="sm:hidden space-y-2.5 pt-1 animate-in fade-in-50 duration-200"
        >
          {tropeTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <LimitedTagPills tags={tropeTags} />
            </div>
          )}
          <div className="text-xs text-[var(--text-muted)] flex flex-wrap gap-x-4 gap-y-1">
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
      )}
    </div>
  );
});

function LimitedTagPills({
  tags,
}: {
  tags: Array<{ id?: string; name: string; slug: string; color?: string; icon?: string }>;
}) {
  const [showAll, setShowAll] = React.useState(false);
  const visible = showAll ? tags : tags.slice(0, 10);

  return (
    <>
      {visible.map((tag) => (
        <Link
          key={tag.id || tag.slug}
          href={`/browse?tag=${encodeURIComponent(tag.slug)}`}
          className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
        >
          {tag.icon && <span className="mr-1">{tag.icon}</span>}
          {tag.name}
        </Link>
      ))}
      {!showAll && tags.length > 10 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="inline-flex items-center rounded-md border border-[var(--border-default)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground hover:border-[var(--accent-border)] cursor-pointer transition-colors"
        >
          All tags &gt;
        </button>
      )}
      {showAll && tags.length > 10 && (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:text-foreground cursor-pointer"
        >
          Show less
        </button>
      )}
    </>
  );
}

function ExpandableSynopsis({ text }: { text: string }) {
  const [expanded, setExpanded] = React.useState(false);
  const isLong = text.length > 340;

  const displayText = React.useMemo(() => {
    if (expanded || !isLong) return text;
    let cut = text.slice(0, 340);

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
      return "Ongoing";
    case "completed":
      return "Completed";
    case "hiatus":
      return "Hiatus";
    default:
      return status;
  }
}
