"use client";

import React, { memo } from "react";
import { BookOpen, Bookmark, Eye, Play, Star } from "lucide-react";
import { IntentLink } from "@/components/perf/IntentLink";
import { OptimizedImage } from "@/components/OptimizedImage";
import { formatCompactCount, getTypeBadgeColor } from "@/lib/atsu-explore-taxonomy";
import type {
  DiscoverySeriesItem,
  RelatedReasonChip,
} from "@/lib/series-discovery";

export interface DiscoverySeriesCardProps {
  series: DiscoverySeriesItem;
  isBookmarked?: boolean;
  onToggleBookmark?: (series: DiscoverySeriesItem) => void;
  isKeyboardActive?: boolean;
  reasonChips?: RelatedReasonChip[];
  explanation?: string;
  id?: string;
}

export const DiscoverySeriesCard = memo(function DiscoverySeriesCard({
  series,
  isBookmarked = false,
  onToggleBookmark,
  isKeyboardActive = false,
  reasonChips,
  explanation,
  id,
}: DiscoverySeriesCardProps) {
  const badge = getTypeBadgeColor(series.type);
  const displayScore =
    series.rating_average != null && series.rating_average > 0
      ? Number(series.rating_average.toFixed(1)).toString()
      : null;

  const verifiedCount = series.verified_chapter_count ?? 0;
  const isPreviewOnly = series.is_preview_only || (verifiedCount === 0 && series.sample_chapter_count > 0);
  const firstVerifiedHref =
    verifiedCount > 0 && series.first_verified_chapter_slug
      ? `/title/${series.slug}/${series.first_verified_chapter_slug}`
      : null;

  const chapterLabel =
    verifiedCount > 0
      ? `${verifiedCount} ${verifiedCount === 1 ? "ch" : "chs"}`
      : isPreviewOnly
        ? "Preview"
        : series.view_count > 0
          ? `${formatCompactCount(series.view_count)} views`
          : "New";

  const chapterAria =
    verifiedCount > 0
      ? `${verifiedCount} verified readable ${verifiedCount === 1 ? "chapter" : "chapters"}`
      : isPreviewOnly
        ? "Sample preview only — no verified full chapters yet"
        : `${series.view_count} views`;

  return (
    <article
      id={id}
      data-testid="discovery-series-card"
      data-series-slug={series.slug}
      data-keyboard-active={isKeyboardActive ? "true" : undefined}
      className={`group relative flex flex-col rounded-xl border bg-[var(--surface-1)] p-2 transition-all duration-150 ${
        isKeyboardActive
          ? "border-primary ring-2 ring-primary/45 -translate-y-0.5"
          : "border-[var(--border)] hover:border-[var(--border-strong)] hover:-translate-y-0.5"
      }`}
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-white/[0.08] bg-neutral-950">
        <IntentLink
          href={`/title/${series.slug}`}
          aria-label={series.title}
          className="block h-full w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <OptimizedImage
            src={series.cover_url}
            alt={series.title}
            seriesId={series.id}
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
        </IntentLink>

        {/* Top-Right Quick Bookmark & Verified Read Button */}
        <div
          className={`absolute right-1.5 top-1.5 z-10 flex items-center gap-1 transition-opacity ${
            isBookmarked || isKeyboardActive
              ? "opacity-100"
              : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100"
          }`}
        >
          {firstVerifiedHref && (
            <IntentLink
              href={firstVerifiedHref}
              title="Read verified chapter"
              aria-label={`Start reading ${series.title}`}
              className="grid h-7 w-7 place-items-center rounded-md border border-white/20 bg-black/75 text-white hover:bg-primary hover:text-primary-foreground transition-colors"
            >
              <Play className="h-3 w-3 fill-current" />
            </IntentLink>
          )}
          {onToggleBookmark && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleBookmark(series);
              }}
              title={isBookmarked ? "Remove from library" : "Bookmark series"}
              aria-label={
                isBookmarked
                  ? `Remove ${series.title} from bookmarks`
                  : `Bookmark ${series.title}`
              }
              className={`grid h-7 w-7 place-items-center rounded-md border transition-colors cursor-pointer ${
                isBookmarked
                  ? "border-primary bg-primary text-primary-foreground shadow"
                  : "border-white/20 bg-black/75 text-white hover:bg-black/90"
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? "fill-current" : ""}`} />
            </button>
          )}
        </div>

        {/* Bottom-Left Segmented Honest Metric Strip */}
        <div
          role="group"
          aria-label={`${badge.label}${displayScore ? `, rated ${displayScore} out of 10` : ""}, ${chapterAria}`}
          className="pointer-events-none absolute bottom-1.5 left-1.5 z-10 inline-flex max-w-[calc(100%-0.75rem)] items-center overflow-hidden rounded-[5px] shadow-[0_1px_3px_rgba(0,0,0,0.5)] text-[10.5px] font-semibold leading-none text-white tabular-nums"
        >
          <span
            className="shrink-0 px-1.5 py-1 tracking-tight text-white"
            style={{ backgroundColor: badge.bg }}
          >
            {badge.label}
          </span>

          {displayScore && (
            <span
              className="inline-flex shrink-0 items-center gap-0.5 px-1 py-1 text-amber-100"
              style={{ backgroundColor: "rgba(128, 94, 3, 0.94)" }}
            >
              <Star className="h-2.5 w-2.5 shrink-0 fill-amber-300 text-amber-300" aria-hidden="true" />
              <span>{displayScore}</span>
            </span>
          )}

          <span
            className="inline-flex shrink-0 items-center gap-0.5 px-1.5 py-1 text-slate-100"
            style={{
              backgroundColor: isPreviewOnly
                ? "rgba(120, 53, 15, 0.92)"
                : "rgba(30, 41, 59, 0.92)",
            }}
          >
            {verifiedCount > 0 ? (
              <BookOpen className="h-2.5 w-2.5 shrink-0 opacity-85" aria-hidden="true" />
            ) : !isPreviewOnly && series.view_count > 0 ? (
              <Eye className="h-2.5 w-2.5 shrink-0 opacity-85" aria-hidden="true" />
            ) : null}
            <span>{chapterLabel}</span>
          </span>
        </div>
      </div>

      <div className="mt-2 flex flex-1 flex-col justify-between gap-1.5 px-0.5">
        <div>
          <IntentLink
            href={`/title/${series.slug}`}
            title={series.title}
            className="line-clamp-2 type-card-title font-semibold leading-snug text-foreground transition-colors group-hover:text-[var(--accent-text)]"
          >
            {series.title}
          </IntentLink>

          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--muted-foreground)] tabular-nums">
            <span className="capitalize">{series.status}</span>
            {series.release_year && (
              <>
                <span aria-hidden="true">·</span>
                <span>{series.release_year}</span>
              </>
            )}
          </div>
        </div>

        {/* Verified Overlap Explanation (for Related Series & Discovery Cards) */}
        {(explanation || (reasonChips && reasonChips.length > 0)) && (
          <div
            data-testid="related-series-reason"
            className="mt-1 space-y-1 border-t border-[var(--border-subtle)] pt-1.5"
          >
            {reasonChips && reasonChips.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {reasonChips.slice(0, 3).map((chip, idx) => (
                  <span
                    key={`${chip.kind}-${chip.label}-${idx}`}
                    className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium leading-none ${
                      chip.kind === "universe" || chip.kind === "creator"
                        ? "border border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                        : "border border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {chip.label}
                  </span>
                ))}
              </div>
            )}
            {explanation && (
              <p
                title={explanation}
                className="line-clamp-2 text-[11px] leading-snug text-[var(--text-secondary)]"
              >
                {explanation}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
});
