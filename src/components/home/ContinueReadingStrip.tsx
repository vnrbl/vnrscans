"use client";

import React from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  Library,
  MoreVertical,
  Play,
  X,
} from "lucide-react";
import { OptimizedImage } from "@/components/OptimizedImage";
import { CountryFlag, getTypeLabel } from "@/components/CountryFlag";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDragScroll } from "@/hooks/useDragScroll";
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
      className="container mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 py-5 border-b border-[var(--border-subtle)]"
    >
      <div className="mb-3.5 flex items-center justify-between gap-3">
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
          <p className="mt-0.5 type-meta text-[var(--muted-foreground)] truncate">
            {isGuest
              ? "Jump straight back to your exact page on this device — sign in anytime to sync across devices."
              : "Pick up at your exact chapter and page in one click."}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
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

          {continueReading.length > 2 && (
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
              <DropdownMenuContent align="end" className="bg-[var(--surface-1)] border-[var(--border)]">
                <DropdownMenuItem asChild className="text-xs cursor-pointer">
                  <Link href="/library" className="flex items-center gap-2">
                    <BookOpen className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>Open Personal Library</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onHide} className="text-xs cursor-pointer">
                  <EyeOff className="mr-2 h-3.5 w-3.5" />
                  <span>Hide this section</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5"
            >
              <div className="h-[84px] w-[58px] shrink-0 rounded-lg bg-[var(--surface-2)] animate-pulse" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-3/4 rounded bg-[var(--surface-2)] animate-pulse" />
                <div className="h-3 w-1/2 rounded bg-[var(--surface-2)] animate-pulse" />
                <div className="h-7 w-28 rounded-lg bg-[var(--surface-2)] animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={scrollRef}
          {...dragHandlers}
          className="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory scrollbar-none"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {continueReading.slice(0, 16).map((item) => {
            const resumeHref = buildOneClickResumeHref(item.slug, item.resumeTarget);
            const posLabel = formatResumePositionLabel(item.lastRead, item.resumeTarget);
            const ctaLabel = formatOneClickButtonLabel(item.resumeTarget);
            const pct = Math.max(
              0,
              Math.min(
                100,
                Math.round(
                  Number(item.lastRead?.progress ?? item.resumeTarget?.progress ?? 0)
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
                className="group relative flex w-[min(328px,calc(100vw-2rem))] sm:w-[336px] shrink-0 snap-start items-stretch gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5 transition-colors hover:border-[var(--accent-border)]"
              >
                {/* Cover Thumbnail -> 1-Click Direct Resume */}
                <Link
                  href={resumeHref}
                  aria-label={`${ctaLabel} — ${item.title}`}
                  className="relative h-[92px] w-[64px] shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-neutral-950"
                >
                  <OptimizedImage
                    src={item.coverUrl}
                    alt={item.title}
                    seriesId={item.seriesId}
                    fit="cover"
                    className="h-full w-full object-cover"
                  />
                  <span
                    className="absolute top-1 left-1 rounded bg-black/75 p-0.5 border border-white/15"
                    title={getTypeLabel(item.type)}
                  >
                    <CountryFlag
                      type={item.type}
                      className="h-2.5 w-3.5 rounded-[1px] overflow-hidden block"
                    />
                  </span>
                </Link>

                {/* Editorial Details + 1-Click Resume Button */}
                <div className="flex min-w-0 flex-1 flex-col justify-between">
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-1.5">
                      <Link
                        href={`/title/${item.slug}`}
                        title={item.title}
                        className="type-card-title text-foreground hover:text-[var(--accent-text)] transition-colors line-clamp-1 min-w-0 flex-1"
                      >
                        {item.title}
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          clearSeriesProgress({
                            seriesId: item.seriesId,
                            slug: item.slug,
                            title: item.title,
                          })
                        }
                        title="Remove from Continue Reading"
                        aria-label={`Remove ${item.title} from Continue Reading`}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-[var(--muted-foreground)] hover:bg-[var(--surface-2)] hover:text-foreground transition-colors cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-mono text-[var(--text-secondary)] tabular-nums">
                      <span className="truncate">{posLabel}</span>
                      {item.unreadChaptersCount > 0 && (
                        <span
                          className="inline-flex items-center rounded px-1.5 py-0.2 text-[10px] font-bold"
                          style={{
                            backgroundColor:
                              "color-mix(in srgb, var(--primary) 18%, var(--surface-2))",
                            color: "var(--accent-text)",
                          }}
                        >
                          +{item.unreadChaptersCount} new
                        </span>
                      )}
                    </div>

                    {/* Slim 2px Progress Track */}
                    <div
                      className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--surface-3)]"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full transition-[width] duration-200"
                        style={{
                          width: `${Math.max(6, pct)}%`,
                          backgroundColor: "var(--primary)",
                        }}
                      />
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <Link
                      href={resumeHref}
                      data-testid={`one-click-resume-${item.slug}`}
                      className="inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] px-2.5 text-xs font-semibold text-[var(--primary-foreground)] hover:brightness-110 transition-all tabular-nums"
                    >
                      <Play className="h-3 w-3 fill-current shrink-0" />
                      <span className="truncate">{ctaLabel}</span>
                    </Link>

                    {readAgo && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--muted-foreground)] tabular-nums shrink-0"
                        title={
                          item.lastRead?.updatedAt
                            ? `Last read: ${formatUserDateTime(item.lastRead.updatedAt)} (${getUserTimeZone()})`
                            : undefined
                        }
                      >
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{readAgo}</span>
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
