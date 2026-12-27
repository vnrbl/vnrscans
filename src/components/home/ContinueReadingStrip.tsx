"use client";

import React from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Library,
  MoreVertical,
  Play,
  X,
} from "lucide-react";
import { OptimizedImage } from "@/components/OptimizedImage";
import { CountryFlag, getTypeLabel } from "@/components/CountryFlag";
import { TITLE_CARD_WIDTH, TITLE_COVER_CLASS } from "@/components/titleCardStyles";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DRAG_SCROLL_CONTAINER_CLASS, useDragScroll } from "@/hooks/useDragScroll";
import { formatTimeAgo, formatUserDateTime, getUserTimeZone } from "@/lib/date";
import {
  buildOneClickResumeHref,
  formatOneClickButtonLabel,
  formatResumePositionLabel,
  useUnifiedLibrary,
} from "@/lib/personal-library";

export function ContinueReadingStrip({
  onHide,
}: {
  onHide?: () => void;
}) {
  const {
    continueReading,
    isLoading,
    isGuest,
    clearSeriesProgress,
  } = useUnifiedLibrary();
  const { scrollRef, scrollBy, dragHandlers } = useDragScroll<HTMLDivElement>();

  if (!isLoading && continueReading.length === 0) {
    return null;
  }

  return (
    <section
      data-testid="home-continue-reading"
      className="container mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 py-6 border-b border-[var(--border-subtle)]"
    >
      <div className="mb-4 sm:mb-5 flex items-center justify-between gap-2 sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{ backgroundColor: "var(--primary)" }}
            />
            <h2 className="type-section text-foreground truncate">
              Continue Reading
            </h2>
            <span className="inline-flex h-5 items-center rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-1.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
              {continueReading.length}
            </span>
          </div>
          <p className="mt-1 type-meta text-[var(--muted-foreground)] truncate">
            {isGuest
              ? "Pick up at your exact chapter and page on this device."
              : "Pick up at your exact chapter and page in one click."}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-lg border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] text-xs font-medium px-2.5"
          >
            <Link href="/library">
              <Library className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span className="hidden sm:inline">Library</span>
            </Link>
          </Button>

          {continueReading.length > 3 && (
            <div className="hidden md:flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => scrollBy("left")}
                aria-label="Scroll Continue Reading left"
                className="h-8 w-8 rounded-lg border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => scrollBy("right")}
                aria-label="Scroll Continue Reading right"
                className="h-8 w-8 rounded-lg border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)]"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}

          {onHide && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-lg text-[var(--muted-foreground)] hover:text-foreground"
                  aria-label="Continue Reading options"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="bg-[var(--surface-1)] border-[var(--border)]"
              >
                <DropdownMenuItem asChild className="text-xs cursor-pointer">
                  <Link href="/library" className="flex items-center gap-2">
                    <BookOpen className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>Open Personal Library</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onHide}
                  className="text-xs cursor-pointer"
                >
                  <EyeOff className="mr-2 h-3.5 w-3.5" />
                  <span>Hide this section</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="flex gap-4 overflow-hidden">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`${TITLE_CARD_WIDTH} glass-card rounded-xl overflow-hidden`}
            >
              <div className={`${TITLE_COVER_CLASS} shimmer-dark rounded-t-xl`} />
              <div className="space-y-2 p-2.5">
                <div className="h-3.5 w-3/4 shimmer-dark rounded" />
                <div className="h-3 w-1/2 shimmer-dark rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={scrollRef}
          {...dragHandlers}
          className={DRAG_SCROLL_CONTAINER_CLASS}
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {continueReading.slice(0, 18).map((item) => {
            const resumeHref = buildOneClickResumeHref(
              item.slug,
              item.resumeTarget
            );
            const posLabel = formatResumePositionLabel(
              item.lastRead,
              item.resumeTarget
            );
            const ctaLabel = formatOneClickButtonLabel(item.resumeTarget);
            const targetChapterNum =
              item.resumeTarget?.chapterNumber ??
              item.lastRead?.chapterNumber ??
              null;
            const pct = Math.max(
              0,
              Math.min(
                100,
                Math.round(
                  Number(
                    item.lastRead?.progress ?? item.resumeTarget?.progress ?? 0
                  )
                )
              )
            );
            const readAgo = item.lastRead?.updatedAt
              ? formatTimeAgo(item.lastRead.updatedAt)
              : null;

            return (
              <article
                key={item.seriesId}
                data-testid={`continue-card-${item.slug}`}
                className={`group glass-card relative flex flex-col h-full ${TITLE_CARD_WIDTH} rounded-xl overflow-hidden hover-lift transition-[border-color,box-shadow]`}
              >
                {/* Portrait 2:3 Cover Poster -> 1-Click Direct Resume */}
                <div className="relative shrink-0">
                  <Link
                    href={resumeHref}
                    data-testid={`one-click-resume-${item.slug}`}
                    aria-label={`${ctaLabel} — ${item.title}`}
                    title={`${ctaLabel} (${posLabel})`}
                    className="block"
                  >
                    <div
                      data-series-cover="true"
                      className={`${TITLE_COVER_CLASS} rounded-b-none border-0 bg-neutral-950`}
                    >
                      <OptimizedImage
                        src={item.coverUrl}
                        alt={item.title}
                        seriesId={item.seriesId}
                        fit="cover"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />

                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
                      />

                      {/* Top-Left Origin Flag */}
                      <span
                        className="pointer-events-none absolute top-2 left-2 z-10 rounded bg-black/75 p-0.5 border border-white/15 shadow-sm"
                        title={getTypeLabel(item.type)}
                      >
                        <CountryFlag
                          type={item.type}
                          className="h-3 w-4 rounded-[1.5px] overflow-hidden block"
                        />
                      </span>

                      {/* Unread Chapters Pill (Compact) */}
                      {item.unreadChaptersCount > 0 && (
                        <span
                          data-dark-overlay
                          className="pointer-events-none absolute top-2 right-8 z-10 inline-flex items-center rounded-[4px] bg-[var(--primary)] px-1.5 py-[2px] font-mono text-[9.5px] font-semibold leading-none text-[var(--primary-foreground)] shadow-sm tabular-nums"
                        >
                          +{item.unreadChaptersCount} new
                        </span>
                      )}

                      {/* Compact Resume Chapter Badge on Lower-Left of Cover */}
                      <div
                        data-dark-overlay
                        className="pointer-events-none absolute bottom-2.5 left-2 z-10 inline-flex items-center gap-1 rounded-[5px] border border-white/15 bg-black/80 px-1.5 py-[3px] text-[10.5px] font-semibold leading-none text-white backdrop-blur-sm tabular-nums"
                      >
                        <Play className="h-2.5 w-2.5 fill-current text-[var(--accent-text)] shrink-0" />
                        <span>
                          {targetChapterNum != null
                            ? `Ch. ${targetChapterNum}`
                            : ctaLabel}
                        </span>
                      </div>

                      {/* Slim Flush Progress Track Along Bottom of Cover */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[3px] bg-black/55"
                      >
                        <div
                          className="h-full transition-[width] duration-200"
                          style={{
                            width: `${Math.max(8, pct)}%`,
                            backgroundColor: "var(--primary)",
                          }}
                        />
                      </div>
                    </div>
                  </Link>

                  {/* Top-Right Remove from Continue Reading Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      clearSeriesProgress({
                        seriesId: item.seriesId,
                        slug: item.slug,
                        title: item.title,
                      });
                    }}
                    title="Remove from Continue Reading"
                    aria-label={`Remove ${item.title} from Continue Reading`}
                    className="absolute top-1.5 right-1.5 z-20 grid h-6 w-6 place-items-center rounded-md border border-white/15 bg-black/70 text-white/80 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 hover:bg-black/90 hover:text-white transition-opacity cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>

                {/* Below-Cover Title & Resume Metadata */}
                <div className="p-2.5 bg-[var(--surface-1)]/90 flex flex-col justify-between flex-1 min-w-0">
                  <Link
                    href={`/title/${item.slug}`}
                    title={item.title}
                    className="block text-[13.5px] font-semibold text-foreground truncate leading-snug group-hover:text-[var(--accent-text)] transition-colors"
                  >
                    {item.title}
                  </Link>

                  <Link
                    href={resumeHref}
                    className="mt-1 flex items-center justify-between gap-1.5 text-[11.5px] text-[var(--muted-foreground)] hover:text-[var(--text-primary)] transition-colors tabular-nums"
                  >
                    <span className="truncate">{posLabel}</span>
                    {readAgo && (
                      <span
                        className="shrink-0 font-mono text-[10.5px]"
                        title={
                          item.lastRead?.updatedAt
                            ? `Last read: ${formatUserDateTime(
                                item.lastRead.updatedAt
                              )} (${getUserTimeZone()})`
                            : undefined
                        }
                      >
                        {readAgo}
                      </span>
                    )}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
