"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp,
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  Eye,
  Grid2x2,
  Infinity as InfinityIcon,
  Info,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  Search,
  Shuffle,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { IntentLink } from "@/components/perf/IntentLink";
import { SeriesGrid } from "@/components/SeriesGrid";
import { SectionPagination } from "@/components/SectionPagination";
import { OptimizedImage } from "@/components/OptimizedImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { useAuth } from "@/hooks/useAuth";
import { getDemoBrowseInitialData } from "@/data/demo-catalog";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { canonicalScanlationGroup } from "@/lib/import-source-utils";
import {
  prepareSearchInput,
  rankSeriesResults,
} from "@/lib/search-utils";
import { classifySeriesChapterIntegrity } from "@/lib/series-discovery";
import {
  ATSU_CANONICAL_GENRES,
  ATSU_FORMAT_OPTIONS,
  ATSU_SORT_OPTIONS,
  ATSU_STATUS_OPTIONS,
  ATSU_TAG_CATEGORIES,
  ATSU_TIMEFRAME_OPTIONS,
  ATSU_TYPE_OPTIONS,
  EXPLORE_MAX_YEAR,
  EXPLORE_MIN_YEAR,
  collectSeriesTaxonomyTokens,
  expandTaxonomyToken,
  filterAndSortExploreSeries,
  formatCompactCount,
  getTypeBadgeColor,
  normalizeExploreSort,
  parseCategoryFromTagDescription,
  parseDotOrCommaParam,
  type AtsuCategoryGroupPayload,
  type AtsuGenreDef,
  type AtsuRawTagTuple,
  type AtsuSortKey,
  type AtsuTaxonomyDataset,
  type ExploreAuxMetrics,
  type ExploreFilterState,
  type ExploreTimeframe,
} from "@/lib/atsu-explore-taxonomy";

export type BrowseGenre = { id: string; name: string; slug: string };
export type BrowseTag = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  color: string | null;
  icon: string | null;
};
export type BrowseInitialData = {
  genres?: BrowseGenre[];
  tags?: BrowseTag[];
  defaultManhwa?: any[];
};

type TriState = "neutral" | "include" | "exclude";
type BrowseViewMode = "poster" | "classic" | "list";
type QueryLookup = (key: string) => string | null;

const DEFAULT_PAGE_SIZE = 30;
const INITIAL_TAGS_PER_CATEGORY = 6;

function useGridPageSize(viewMode: BrowseViewMode) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    const calc = () => {
      const w = window.innerWidth;
      if (viewMode === "poster") {
        if (w >= 1024) setPageSize(30);
        else if (w >= 768) setPageSize(25);
        else if (w >= 640) setPageSize(24);
        else setPageSize(24);
      } else {
        if (w >= 1280) setPageSize(28);
        else if (w >= 1024) setPageSize(24);
        else if (w >= 768) setPageSize(25);
        else setPageSize(24);
      }
    };

    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, [viewMode]);

  return pageSize;
}

/**
 * Exact `atsu.moe/explore` Descending 3-Bar Sort Icon (`fa-bars-sort`)
 */
function AtsuBarsSortIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M2 3.75H14M2 8H10.25M2 12.25H6.5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Exact `atsu.moe/explore` Binary / Tri-State Checkbox Indicator (`20x20px` desktop, `22x22px` mobile):
 * - Neutral: subtle dark recessed box (`border-[var(--border-strong)] bg-black/20`)
 * - Include (1st click): emerald green wash + crisp Check
 * - Exclude (2nd click): rose red wash + crisp X (xmark)
 */
function AtsuCheckboxBox({
  state,
  mobile = false,
}: {
  state: TriState;
  mobile?: boolean;
}) {
  const sizeCls = mobile ? "h-[22px] w-[22px] rounded-[5px]" : "h-5 w-5 rounded-[4px]";
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center border transition-colors ${sizeCls} ${
        state === "include"
          ? "border-emerald-400/60 bg-emerald-500/22 text-emerald-300"
          : state === "exclude"
            ? "border-rose-400/60 bg-rose-500/22 text-rose-300"
            : "border-[var(--border-strong)] bg-black/15 group-hover:border-[var(--text-muted)]"
      }`}
    >
      {state === "include" ? (
        <Check className="h-3.5 w-3.5 stroke-[2.7]" />
      ) : state === "exclude" ? (
        <X className="h-3.5 w-3.5 stroke-[2.7]" />
      ) : null}
    </span>
  );
}

/**
 * Accessible `atsu.moe` Tri-State Row (`1st click -> Include (+)`, `2nd click -> Exclude (×)`, `3rd click -> Neutral`).
 * Supports compact desktop menu rows and spacious 48px mobile bottom-sheet rows with dividers.
 */
function TriStateOptionButton({
  label,
  state,
  onCycle,
  localCount = 0,
  globalCount,
  mobileRow = false,
}: {
  label: string;
  state: TriState;
  onCycle: () => void;
  localCount?: number;
  globalCount?: number;
  mobileRow?: boolean;
}) {
  const stateLabel =
    state === "include" ? "Included" : state === "exclude" ? "Excluded" : "Not selected";

  return (
    <button
      type="button"
      onClick={onCycle}
      aria-label={`${label} (${stateLabel})`}
      data-tristate={state}
      className={`group flex w-full items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
        mobileRow
          ? "min-h-[48px] border-b border-[var(--border)]/35 px-1 py-2 text-sm last:border-b-0 active:bg-[var(--surface-2)]/60"
          : "rounded-[6px] px-2 py-1.5 text-[13px] hover:bg-black/20"
      } ${
        state === "include"
          ? "text-foreground font-medium"
          : state === "exclude"
            ? "text-rose-300 font-medium"
            : "text-[var(--text-secondary)] hover:text-foreground"
      }`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <AtsuCheckboxBox state={state} mobile={mobileRow} />
        <span className={`${mobileRow ? "line-clamp-2" : "truncate"}`}>
          {label}
        </span>
      </span>

      {(localCount > 0 || globalCount != null) && (
        <span className="flex shrink-0 items-center gap-1 font-mono text-xs tabular-nums">
          {localCount > 0 ? (
            <span
              title={`${localCount} series on MommyScans`}
              className="rounded bg-primary/18 px-1.5 py-0.5 text-[11px] font-semibold text-primary"
            >
              {localCount}
            </span>
          ) : globalCount != null ? (
            <span className="text-[var(--text-muted)] opacity-70">
              {globalCount}
            </span>
          ) : null}
        </span>
      )}
    </button>
  );
}

/**
 * Dual-thumb native `<input type="range">` release year slider (`1970`–`2027`).
 */
function DualYearRangeSlider({
  minYear,
  maxYear,
  onChange,
}: {
  minYear: number;
  maxYear: number;
  onChange: (nextMin: number, nextMax: number) => void;
}) {
  const span = EXPLORE_MAX_YEAR - EXPLORE_MIN_YEAR;
  const leftPct = ((minYear - EXPLORE_MIN_YEAR) / span) * 100;
  const rightPct = ((maxYear - EXPLORE_MIN_YEAR) / span) * 100;

  return (
    <div className="flex h-[42px] items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3">
      <span className="w-9 shrink-0 text-xs font-medium tabular-nums text-[var(--text-secondary)]">
        {minYear}
      </span>

      <div className="relative flex h-6 flex-1 items-center">
        <div className="h-1 w-full rounded-full bg-black/30" />
        <div
          className="pointer-events-none absolute h-1 rounded-full bg-primary/75"
          style={{
            left: `${leftPct}%`,
            width: `${Math.max(0, rightPct - leftPct)}%`,
          }}
        />

        <input
          type="range"
          min={EXPLORE_MIN_YEAR}
          max={EXPLORE_MAX_YEAR}
          step={1}
          value={minYear}
          aria-label="Minimum release year"
          aria-valuetext={`From year ${minYear}`}
          onChange={(e) => {
            const v = Math.min(Number(e.target.value), maxYear);
            onChange(v, maxYear);
          }}
          className="explore-dual-range-thumb absolute inset-0 h-full w-full appearance-none bg-transparent pointer-events-none focus-visible:outline-none"
        />

        <input
          type="range"
          min={EXPLORE_MIN_YEAR}
          max={EXPLORE_MAX_YEAR}
          step={1}
          value={maxYear}
          aria-label="Maximum release year"
          aria-valuetext={`Through year ${maxYear}`}
          onChange={(e) => {
            const v = Math.max(Number(e.target.value), minYear);
            onChange(minYear, v);
          }}
          className="explore-dual-range-thumb absolute inset-0 h-full w-full appearance-none bg-transparent pointer-events-none focus-visible:outline-none"
        />
      </div>

      <span className="w-9 shrink-0 text-right text-xs font-medium tabular-nums text-[var(--text-secondary)]">
        {maxYear}
      </span>
    </div>
  );
}

/**
 * Optimized, Responsive, Fit-to-Size 20-Category / 6,249-Tag Tri-State Picker (`https://atsu.moe/explore`).
 * - Never renders all 6,249 tags at once: initially displays only the top 6 tags per category (~114 items total)
 *   with `Show N more` progressive expansion, instant search filtering, and horizontal category quick-pills.
 * - Uses `h-auto` with a bounded viewport `max-h` so small search results or categories shrink tightly to fit!
 */
function CategorizedTagsPicker({
  categories,
  isLoading,
  showAdult,
  includeSet,
  excludeSet,
  localTagCounts,
  onCycleTag,
  mobileSheet = false,
}: {
  categories: AtsuCategoryGroupPayload[];
  isLoading: boolean;
  showAdult: boolean;
  includeSet: Set<string>;
  excludeSet: Set<string>;
  localTagCounts: Map<string, number>;
  onCycleTag: (slug: string) => void;
  mobileSheet?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [onlyInCatalog, setOnlyInCatalog] = useState(false);
  const [expandedCounts, setExpandedCounts] = useState<Record<string, number>>({});

  const q = query.trim().toLowerCase();

  const preparedGroups = useMemo(() => {
    const out: Array<{
      group: string;
      visibleTags: Array<{
        atsuId: string;
        slug: string;
        name: string;
        localCount: number;
        globalCount: number;
      }>;
    }> = [];

    for (const cat of categories) {
      if (activeCategory !== "all" && cat.group !== activeCategory) continue;

      const list: Array<{
        atsuId: string;
        slug: string;
        name: string;
        localCount: number;
        globalCount: number;
      }> = [];

      for (const tuple of cat.tags) {
        const [atsuId, slug, name, , safeCount, adultCount] = tuple;
        const isSelected = includeSet.has(slug) || excludeSet.has(slug);
        const localCount = localTagCounts.get(slug) || 0;

        if (!showAdult && safeCount === 0 && localCount === 0 && !isSelected) {
          continue;
        }
        if (onlyInCatalog && localCount === 0 && !isSelected) {
          continue;
        }
        if (q && !name.toLowerCase().includes(q) && !slug.includes(q)) {
          continue;
        }

        const globalCount = showAdult ? safeCount + adultCount : safeCount;
        list.push({ atsuId, slug, name, localCount, globalCount });
      }

      if (list.length > 0) {
        out.push({ group: cat.group, visibleTags: list });
      }
    }
    return out;
  }, [
    categories,
    activeCategory,
    showAdult,
    onlyInCatalog,
    q,
    includeSet,
    excludeSet,
    localTagCounts,
  ]);

  return (
    <div className="flex w-full min-h-0 min-w-0 flex-col gap-2.5">
      {/* Top Sticky Search Input (`Search…` matching atsu.moe) */}
      <div className="relative shrink-0">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search…"
          aria-label="Search tags"
          className="input-recessed h-[34px] w-full rounded-[7px] border pl-8 pr-8 text-sm text-foreground placeholder:text-[var(--text-muted)] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear tag search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Compact Horizontal Scrollable Category Pills (Zero vertical bloat, 1-tap category isolation) */}
      <div
        role="tablist"
        aria-label="Tag categories"
        className="flex shrink-0 items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeCategory === "all" && !onlyInCatalog}
          onClick={() => {
            setActiveCategory("all");
            setOnlyInCatalog(false);
          }}
          className={`h-7 shrink-0 rounded-full border px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            activeCategory === "all" && !onlyInCatalog
              ? "border-primary/60 bg-primary/20 text-foreground"
              : "border-[var(--border)] bg-black/15 text-[var(--text-secondary)] hover:text-foreground"
          }`}
        >
          All (20)
        </button>

        <button
          type="button"
          aria-pressed={onlyInCatalog}
          onClick={() => setOnlyInCatalog((v) => !v)}
          className={`h-7 shrink-0 rounded-full border px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            onlyInCatalog
              ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
              : "border-[var(--border)] bg-black/15 text-[var(--text-secondary)] hover:text-foreground"
          }`}
        >
          In Catalog
        </button>

        {ATSU_TAG_CATEGORIES.map((cat) => {
          const active = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveCategory(active ? "all" : cat)}
              className={`h-7 shrink-0 rounded-full border px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? "border-primary/60 bg-primary/20 text-foreground font-semibold"
                  : "border-[var(--border)] bg-black/15 text-[var(--text-secondary)] hover:text-foreground"
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Fit-to-Size Scrollable Category List */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading tags…</span>
        </div>
      ) : preparedGroups.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border)] py-6 text-center text-xs text-[var(--text-muted)]">
          No tags matched &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div
          className={`overflow-y-auto overscroll-contain pr-1 ${
            mobileSheet
              ? "max-h-[calc(100dvh-156px)] space-y-5 pb-14"
              : "h-auto max-h-[min(450px,calc(100dvh-235px))] space-y-4"
          }`}
        >
          {preparedGroups.map((grp) => {
            const defaultVisible =
              q || activeCategory !== "all" ? 24 : INITIAL_TAGS_PER_CATEGORY;
            const limit = expandedCounts[grp.group] ?? defaultVisible;
            const sliced = grp.visibleTags.slice(0, limit);
            const remaining = grp.visibleTags.length - sliced.length;

            return (
              <section key={grp.group} className="space-y-1">
                <h4 className="px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  {grp.group}
                </h4>

                <div
                  className={
                    mobileSheet
                      ? "flex flex-col"
                      : "grid grid-cols-1 gap-x-2 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3"
                  }
                >
                  {sliced.map((t) => {
                    const st: TriState = includeSet.has(t.slug)
                      ? "include"
                      : excludeSet.has(t.slug)
                        ? "exclude"
                        : "neutral";
                    return (
                      <TriStateOptionButton
                        key={`${grp.group}-${t.slug}`}
                        label={t.name}
                        state={st}
                        localCount={t.localCount}
                        globalCount={t.globalCount}
                        mobileRow={mobileSheet}
                        onCycle={() => onCycleTag(t.slug)}
                      />
                    );
                  })}
                </div>

                {remaining > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCounts((prev) => ({
                        ...prev,
                        [grp.group]: (prev[grp.group] ?? defaultVisible) + 36,
                      }))
                    }
                    className={`inline-block px-1 pt-1 text-xs font-medium text-[var(--text-secondary)] underline decoration-[var(--text-muted)]/60 underline-offset-4 hover:text-foreground cursor-pointer ${
                      mobileSheet ? "py-1.5 text-sm" : ""
                    }`}
                  >
                    Show {remaining.toLocaleString()} more
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Exact `https://atsu.moe/explore` Poster Card (`aspect-[215/323]`, bottom-left segmented
 * Type + Star Score + Eye Views strip, top-right quick Bookmark + Info buttons, 2-line title).
 */
function AtsuExplorePosterCard({
  series,
  isBookmarked,
  onToggleBookmark,
  priority = false,
}: {
  series: any;
  isBookmarked: boolean;
  onToggleBookmark: (series: any) => void;
  priority?: boolean;
}) {
  const badge = getTypeBadgeColor(series.type);
  const rawScore = Number(series.rating_average || 0);
  const normalizedScore = rawScore > 0 && rawScore <= 5 ? rawScore * 2 : rawScore;
  const displayScore = normalizedScore > 0 ? Number(normalizedScore.toFixed(1)).toString() : null;
  const hasExplicitIntegrity =
    typeof series.verified_chapter_count === "number" ||
    typeof series.is_preview_only === "boolean";
  const chapterCount = hasExplicitIntegrity
    ? Number(series.verified_chapter_count || 0)
    : Number(series.chapter_count || 0);
  const isPreviewOnly =
    Boolean(series.is_preview_only) ||
    (hasExplicitIntegrity && chapterCount === 0 && Number(series.sample_chapter_count || 0) > 0);
  const viewsText = formatCompactCount(series.view_count);
  const countText =
    chapterCount > 0 ? `${chapterCount} ch` : isPreviewOnly ? "Preview" : viewsText;
  const countAriaLabel =
    chapterCount > 0
      ? `${chapterCount} verified ${chapterCount === 1 ? "chapter" : "chapters"} available`
      : isPreviewOnly
        ? "Sample preview only — no verified full chapters yet"
        : `${viewsText} views`;

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[215/323] w-full overflow-hidden rounded-[8px] border border-[var(--border)]/55 bg-neutral-950 shadow-sm transition-transform duration-200 group-hover:-translate-y-0.5">
        <IntentLink
          href={`/title/${series.slug}`}
          aria-label={series.title}
          className="block h-full w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <OptimizedImage
            src={series.cover_url}
            alt={series.title}
            seriesId={series.id}
            priority={priority}
            sizes="(max-width: 640px) 46vw, (max-width: 1024px) 24vw, 180px"
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        </IntentLink>

        {/* Top-Right Quick Bookmark & Info Actions */}
        <div
          className={`absolute right-1.5 top-1.5 z-10 flex items-center gap-1 transition-opacity ${
            isBookmarked
              ? "opacity-100"
              : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100"
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleBookmark(series);
            }}
            title={isBookmarked ? "Remove bookmark" : "Bookmark series"}
            aria-label={
              isBookmarked
                ? `Remove ${series.title} from bookmarks`
                : `Bookmark ${series.title}`
            }
            className={`grid h-7 w-7 place-items-center rounded-md border backdrop-blur-sm transition-colors cursor-pointer ${
              isBookmarked
                ? "border-primary bg-primary text-primary-foreground shadow"
                : "border-white/20 bg-black/70 text-white hover:bg-black/90"
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? "fill-current" : ""}`} />
          </button>

          <IntentLink
            href={`/title/${series.slug}`}
            title="Series details"
            aria-label={`${series.title} details`}
            className="hidden sm:grid h-7 w-7 place-items-center rounded-md border border-white/20 bg-black/70 text-white backdrop-blur-sm hover:bg-black/90"
          >
            <Info className="h-3.5 w-3.5" />
          </IntentLink>
        </div>

        {/* Bottom-Left Segmented Poster Metric Strip: [Type | ★ Rating | Chapters/Views] */}
        <div
          data-dark-overlay
          role="group"
          aria-label={`${badge.label}${displayScore ? `, rated ${displayScore} out of 10` : ""}, ${countAriaLabel}`}
          className="pointer-events-none absolute bottom-1.5 left-1.5 z-10 inline-flex max-w-[calc(100%-0.75rem)] items-center overflow-hidden rounded-[5px] shadow-[0_1px_3px_rgba(0,0,0,0.45)] text-xs font-semibold leading-none text-white tabular-nums"
        >
          <span
            aria-label={`Format: ${badge.label}`}
            className="shrink-0 px-1.5 py-1 tracking-tight text-white"
            style={{ backgroundColor: badge.bg }}
          >
            {badge.label}
          </span>

          {displayScore && (
            <span
              aria-label={`Rating ${displayScore} out of 10`}
              className="inline-flex shrink-0 items-center gap-0.5 px-1.5 py-1 text-amber-100"
              style={{ backgroundColor: "rgba(128, 94, 3, 0.94)" }}
            >
              <Star className="h-3 w-3 shrink-0 fill-amber-300 text-amber-300" aria-hidden="true" />
              <span>{displayScore}</span>
            </span>
          )}

          <span
            aria-label={countAriaLabel}
            className={`${
              displayScore ? "hidden sm:inline-flex" : "inline-flex"
            } shrink-0 items-center gap-0.5 px-1.5 py-1 text-slate-100`}
            style={{ backgroundColor: "rgba(30, 41, 59, 0.92)" }}
          >
            {chapterCount > 0 ? (
              <BookOpen className="h-3 w-3 shrink-0 opacity-85" aria-hidden="true" />
            ) : (
              <Eye className="h-3 w-3 shrink-0 opacity-85" aria-hidden="true" />
            )}
            <span>{countText}</span>
          </span>
        </div>
      </div>

      <IntentLink
        href={`/title/${series.slug}`}
        title={series.title}
        className="mt-1.5 line-clamp-2 type-card-title font-medium leading-snug text-foreground transition-colors group-hover:text-primary"
      >
        {series.title}
      </IntentLink>
    </article>
  );
}

// Detailed List View Component
function SeriesList({
  items,
  loading,
  rankOffset = 0,
}: {
  items?: any[];
  loading: boolean;
  rankOffset?: number;
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-36 rounded-xl shimmer-dark" />
        ))}
      </div>
    );
  }

  if (!items || items.length === 0) {
    return (
      <div className="glass-panel rounded-xl p-12 text-center">
        <p className="text-sm text-muted-foreground">
          No items match the selected filters.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((s, index) => {
        const typeMeta = getTypeBadgeColor(s.type);
        return (
          <IntentLink
            key={s.id}
            href={`/title/${s.slug}`}
            className="glass-card group flex gap-4 rounded-xl p-3.5 hover-lift transition-all"
          >
            <div className="flex shrink-0 items-start">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 border border-primary/30 text-xs font-mono font-bold text-primary tabular-nums">
                #{rankOffset + index + 1}
              </div>
            </div>

            <div className="w-24 shrink-0 overflow-hidden rounded-lg bg-neutral-950 shadow-md sm:w-32">
              <OptimizedImage
                src={s.cover_url}
                alt={s.title}
                seriesId={s.id}
                priority={index < 3}
                sizes="(max-width: 640px) 96px, 128px"
                className="h-36 w-full object-cover sm:h-44 transition-transform duration-500 group-hover:scale-105"
              />
            </div>

            <div className="flex-1 min-w-0 space-y-2 py-0.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-base text-foreground group-hover:text-primary transition-colors line-clamp-1">
                    {s.title}
                  </h3>
                  {s.alternative_titles && (
                    <p className="text-xs text-[var(--text-muted)] line-clamp-1 mt-0.5">
                      {s.alternative_titles}
                    </p>
                  )}
                </div>
                {s.rating_average && Number(s.rating_average) > 0 && (() => {
                  const raw = Number(s.rating_average);
                  const norm = (raw <= 5 ? raw * 2 : raw).toFixed(1);
                  return (
                    <div
                      aria-label={`Rating ${norm} out of 10`}
                      className="flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300 font-bold tabular-nums"
                    >
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                      <span>{norm}</span>
                    </div>
                  );
                })()}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
                  style={{ backgroundColor: typeMeta.bg }}
                >
                  {typeMeta.label}
                </span>
                <Badge
                  variant="outline"
                  className="text-xs capitalize py-0.5 px-2 bg-[var(--surface-2)] border-[var(--border)] text-[var(--text-secondary)]"
                >
                  {s.status}
                </Badge>
                {s.release_year && (
                  <Badge
                    variant="outline"
                    className="text-xs py-0.5 px-2 bg-[var(--surface-2)] border-[var(--border)] text-[var(--text-muted)] tabular-nums"
                  >
                    {s.release_year}
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-4 text-xs text-[var(--text-muted)] tabular-nums">
                {Number(s.verified_chapter_count ?? s.chapter_count ?? 0) > 0 ? (
                  <span className="flex items-center gap-1 text-[var(--text-secondary)]">
                    <BookOpen className="h-3.5 w-3.5 text-primary" />
                    <span>{Number(s.verified_chapter_count ?? s.chapter_count)} chs</span>
                  </span>
                ) : s.is_preview_only ? (
                  <span className="rounded border border-amber-500/35 bg-amber-500/12 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
                    Preview
                  </span>
                ) : null}
                <span>{formatCompactCount(s.view_count)} views</span>
              </div>

              {s.description && (
                <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                  {s.description}
                </p>
              )}
            </div>
          </IntentLink>
        );
      })}
    </div>
  );
}

/**
 * Isolated `useSearchParams()` observer so the entire Explore UI renders immediately in SSR HTML
 * without a blocking `<PageKineticLoader />` fallback skeleton!
 */
function ExploreUrlObserver({
  onExternalSearchChange,
}: {
  onExternalSearchChange: (qs: string, getParam: QueryLookup, pageNum: number) => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    const qs = searchParams.toString();
    const p = parseInt(searchParams.get("page") || "1", 10);
    onExternalSearchChange(
      qs,
      (k: string) => searchParams.get(k),
      Number.isNaN(p) || p < 1 ? 1 : p
    );
  }, [onExternalSearchChange, searchParams]);
  return null;
}

function buildFilterStateFromLookup(
  getParam: QueryLookup,
  resolveGenreTokens: (t: string[]) => string[],
  resolveTagTokens: (t: string[]) => string[]
): ExploreFilterState {
  const search = getParam("search") || getParam("q") || "";
  const incG = parseDotOrCommaParam(getParam("genres") || getParam("genre"));
  const excG = parseDotOrCommaParam(getParam("excludeGenres"));
  const incT = parseDotOrCommaParam(getParam("tags") || getParam("tag"));
  const excT = parseDotOrCommaParam(getParam("excludeTags"));

  const types = parseDotOrCommaParam(getParam("types") || getParam("type"));
  const mediums = parseDotOrCommaParam(getParam("mediums"));
  const rawStatuses = parseDotOrCommaParam(getParam("status") || getParam("statuses"))
    .map((s) => (s === "cancelled" ? "canceled" : s))
    .filter((s) => s !== "all");

  let minYear = EXPLORE_MIN_YEAR;
  let maxYear = EXPLORE_MAX_YEAR;
  const yearsDot = parseDotOrCommaParam(getParam("years"))
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= EXPLORE_MIN_YEAR && n <= EXPLORE_MAX_YEAR);
  if (yearsDot.length > 0) {
    minYear = Math.min(...yearsDot);
    maxYear = Math.max(...yearsDot);
  } else {
    const minY = Number(getParam("minYear"));
    const maxY = Number(getParam("maxYear"));
    if (Number.isInteger(minY) && minY >= EXPLORE_MIN_YEAR && minY <= EXPLORE_MAX_YEAR) {
      minYear = minY;
    }
    if (Number.isInteger(maxY) && maxY >= minYear && maxY <= EXPLORE_MAX_YEAR) {
      maxYear = maxY;
    }
  }

  const minChRaw = getParam("minChapters");
  const maxChRaw = getParam("maxChapters");
  const minChapters =
    minChRaw != null && minChRaw !== "" && Number.isFinite(Number(minChRaw))
      ? Math.max(0, Number(minChRaw))
      : null;
  const maxChapters =
    maxChRaw != null && maxChRaw !== "" && Number.isFinite(Number(maxChRaw))
      ? Math.max(0, Number(maxChRaw))
      : null;

  const legacyRating = (getParam("rating") || "").toLowerCase();
  const showAdult =
    getParam("showAdult") === "true" ||
    legacyRating === "nsfw" ||
    legacyRating === "pornographic";

  const hideBookmarked = getParam("hideBookmarked") === "true" || getParam("hideBookmarked") === "1";
  const verifiedOnly = getParam("verifiedOnly") === "true" || getParam("verifiedOnly") === "1";
  const usePreferences = getParam("prefs") === "true";
  const sortBy = normalizeExploreSort(getParam("sortBy") || getParam("sort"));

  const rawTf = (getParam("timeframe") || getParam("duration") || "all").toLowerCase();
  const timeframe: ExploreTimeframe =
    rawTf === "daily" || rawTf === "day"
      ? "daily"
      : rawTf === "weekly" || rawTf === "week"
        ? "weekly"
        : rawTf === "monthly" || rawTf === "month"
          ? "monthly"
          : "all";

  const seedRaw = Number(getParam("seed"));
  const randomSeed = Number.isInteger(seedRaw) && seedRaw > 0 ? seedRaw : 774281;
  const groupFilter = getParam("group") || "";

  return {
    search,
    includeGenres: resolveGenreTokens(incG),
    excludeGenres: resolveGenreTokens(excG),
    includeTags: resolveTagTokens(incT),
    excludeTags: resolveTagTokens(excT),
    types,
    mediums,
    statuses: rawStatuses,
    minYear,
    maxYear,
    minChapters,
    maxChapters,
    showAdult,
    hideBookmarked,
    verifiedOnly,
    usePreferences,
    sortBy,
    timeframe,
    randomSeed,
    groupFilter,
  };
}

function BrowsePageContent({
  initialData,
  initialQuery,
}: {
  initialData?: BrowseInitialData;
  initialQuery?: Record<string, string>;
}) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { settings } = useReaderSettings();
  const router = useRouter();
  const pathname = usePathname();

  // Load full 20-category, 6,249-tag atsu.moe taxonomy dataset (cached permanently in memory)
  const taxonomyQuery = useQuery<AtsuTaxonomyDataset>({
    queryKey: ["atsu-explore-taxonomy-v1"],
    queryFn: async () => {
      const res = await fetch("/data/atsu-explore-taxonomy.json");
      if (!res.ok) throw new Error("Failed to load taxonomy dataset");
      return res.json();
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const atsuIdMaps = useMemo(() => {
    const genreIdToSlug = new Map<string, string>();
    for (const g of ATSU_CANONICAL_GENRES) {
      genreIdToSlug.set(g.atsuId, g.slug);
    }
    const tagIdToSlug = new Map<string, string>();
    const tagSlugToName = new Map<string, string>();
    for (const cat of taxonomyQuery.data?.categories || []) {
      for (const [atsuId, slug, name] of cat.tags) {
        tagIdToSlug.set(atsuId, slug);
        tagSlugToName.set(slug, name);
      }
    }
    for (const t of initialData?.tags || []) {
      if (t?.slug && !tagSlugToName.has(t.slug.toLowerCase())) {
        tagSlugToName.set(t.slug.toLowerCase(), t.name);
      }
    }
    return { genreIdToSlug, tagIdToSlug, tagSlugToName };
  }, [taxonomyQuery.data, initialData?.tags]);

  const resolveGenreTokens = useCallback(
    (tokens: string[]) =>
      Array.from(new Set(tokens.map((tok) => atsuIdMaps.genreIdToSlug.get(tok) || tok))),
    [atsuIdMaps.genreIdToSlug]
  );

  const resolveTagTokens = useCallback(
    (tokens: string[]) =>
      Array.from(new Set(tokens.map((tok) => atsuIdMaps.tagIdToSlug.get(tok) || tok))),
    [atsuIdMaps.tagIdToSlug]
  );

  const [filterState, setFilterState] = useState<ExploreFilterState>(() => {
    if (typeof window !== "undefined" && window.location.search) {
      const sp = new URLSearchParams(window.location.search);
      return buildFilterStateFromLookup(
        (k) => sp.get(k),
        resolveGenreTokens,
        resolveTagTokens
      );
    }
    return buildFilterStateFromLookup(
      (k) => initialQuery?.[k] ?? null,
      resolveGenreTokens,
      resolveTagTokens
    );
  });
  const filterStateRef = useRef<ExploreFilterState>(filterState);
  filterStateRef.current = filterState;
  const pendingCommittedQsRef = useRef<Set<string>>(new Set());

  const [searchInput, setSearchInput] = useState(filterState.search);
  const [genreSearchInput, setGenreSearchInput] = useState("");
  const [mobileGenresOpen, setMobileGenresOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileTagsSheetOpen, setMobileTagsSheetOpen] = useState(false);
  const [viewMode, setViewMode] = useState<BrowseViewMode>("poster");
  const initialPage = parseInt(
    (typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("page")
      : initialQuery?.page) || "1",
    10
  );
  const [browseMode, setBrowseMode] = useState<"infinite" | "paged">(
    !Number.isNaN(initialPage) && initialPage > 1 ? "paged" : "infinite"
  );

  const pageSize = useGridPageSize(viewMode);
  const [currentPage, setCurrentPage] = useState<number>(
    Number.isNaN(initialPage) || initialPage < 1 ? 1 : initialPage
  );
  const [infiniteCount, setInfiniteCount] = useState<number>(DEFAULT_PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Immediate Browser Back / Forward sync via popstate
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      pendingCommittedQsRef.current.clear();
      const sp = new URLSearchParams(window.location.search);
      const next = buildFilterStateFromLookup(
        (k) => sp.get(k),
        resolveGenreTokens,
        resolveTagTokens
      );
      const pg = parseInt(sp.get("page") || "1", 10);
      const safePage = Number.isNaN(pg) || pg < 1 ? 1 : pg;
      setFilterState(next);
      filterStateRef.current = next;
      setSearchInput(next.search);
      setCurrentPage(safePage);
      if (safePage > 1) setBrowseMode("paged");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [resolveGenreTokens, resolveTagTokens]);

  const handleExternalSearchChange = useCallback(
    (incomingQs: string, getParam: QueryLookup, pageNum: number) => {
      if (pendingCommittedQsRef.current.has(incomingQs)) {
        pendingCommittedQsRef.current.delete(incomingQs);
        return;
      }
      if (typeof window !== "undefined") {
        const actualBrowserQs = window.location.search.replace(/^\?/, "");
        if (incomingQs !== actualBrowserQs) {
          return;
        }
      }
      const next = buildFilterStateFromLookup(getParam, resolveGenreTokens, resolveTagTokens);
      setFilterState(next);
      filterStateRef.current = next;
      setSearchInput(next.search);
      setCurrentPage(pageNum);
      if (pageNum > 1) {
        setBrowseMode("paged");
      }
    },
    [resolveGenreTokens, resolveTagTokens]
  );

  // Hydrate persisted view/scroll mode preferences + "/" keyboard search shortcut + back-navigation scroll restoration
  const searchInputElRef = useRef<HTMLInputElement | null>(null);
  const restoredScrollKeyRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const hasUrlPage =
        typeof window !== "undefined" &&
        Number(new URLSearchParams(window.location.search).get("page") || "1") > 1;
      const savedMode = localStorage.getItem("vnr_browse_mode");
      if (hasUrlPage) {
        setBrowseMode("paged");
      } else if (savedMode === "infinite" || savedMode === "paged") {
        setBrowseMode(savedMode);
      }
      const savedView = localStorage.getItem("vnr_browse_view") as BrowseViewMode | null;
      if (savedView === "poster" || savedView === "classic" || savedView === "list") {
        setViewMode(savedView);
      }
    } catch {}

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== "/" || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || active?.isContentEditable) {
        return;
      }
      ev.preventDefault();
      searchInputElRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const persistBrowseScrollState = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const key = `vnr_browse_scroll:${window.location.pathname}${window.location.search}`;
      sessionStorage.setItem(
        key,
        JSON.stringify({
          scrollY: Math.round(window.scrollY),
          infiniteCount,
          currentPage,
          ts: Date.now(),
        })
      );
    } catch {}
  }, [currentPage, infiniteCount]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        persistBrowseScrollState();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, [persistBrowseScrollState]);

  // Real-time catalog invalidation
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const channel = supabase
      .channel("browse-catalog-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "series" },
        () => {
          qc.invalidateQueries({ queryKey: ["browse-explore-series"] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chapters" },
        () => {
          qc.invalidateQueries({ queryKey: ["browse-explore-series"] });
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc]);

  const commitStateToUrl = useCallback(
    (
      next: ExploreFilterState,
      opts?: { historyMode?: "push" | "replace"; page?: number }
    ) => {
      const params = new URLSearchParams();
      if (next.search.trim()) params.set("search", next.search.trim());
      if (next.includeGenres.length > 0) params.set("genres", next.includeGenres.join("."));
      if (next.excludeGenres.length > 0)
        params.set("excludeGenres", next.excludeGenres.join("."));
      if (next.includeTags.length > 0) params.set("tags", next.includeTags.join("."));
      if (next.excludeTags.length > 0)
        params.set("excludeTags", next.excludeTags.join("."));
      if (next.types.length > 0) params.set("types", next.types.join("."));
      if (next.mediums.length > 0) params.set("mediums", next.mediums.join("."));
      if (next.statuses.length > 0) params.set("status", next.statuses.join("."));
      if (next.minYear > EXPLORE_MIN_YEAR) params.set("minYear", String(next.minYear));
      if (next.maxYear < EXPLORE_MAX_YEAR) params.set("maxYear", String(next.maxYear));
      if (next.minChapters != null) params.set("minChapters", String(next.minChapters));
      if (next.maxChapters != null) params.set("maxChapters", String(next.maxChapters));
      if (next.showAdult) params.set("showAdult", "true");
      if (next.hideBookmarked) params.set("hideBookmarked", "true");
      if (next.verifiedOnly) params.set("verifiedOnly", "true");
      if (next.usePreferences) params.set("prefs", "true");
      if (next.sortBy !== "popularity") params.set("sortBy", next.sortBy);
      if (next.timeframe !== "all") params.set("timeframe", next.timeframe);
      if (next.sortBy === "random") params.set("seed", String(next.randomSeed));
      if (next.groupFilter) params.set("group", next.groupFilter);
      if (opts?.page && opts.page > 1) params.set("page", String(opts.page));

      const qs = params.toString();
      const curQs =
        typeof window !== "undefined" ? window.location.search.replace(/^\?/, "") : "";
      if (qs === curQs) return;

      pendingCommittedQsRef.current.add(qs);
      const targetUrl = qs ? `${pathname}?${qs}` : pathname;
      if (typeof window !== "undefined") {
        if (opts?.historyMode === "replace") {
          window.history.replaceState(window.history.state, "", targetUrl);
        } else {
          window.history.pushState(window.history.state, "", targetUrl);
        }
      } else if (opts?.historyMode === "replace") {
        router.replace(targetUrl, { scroll: false });
      } else {
        router.push(targetUrl, { scroll: false });
      }
    },
    [pathname, router]
  );

  const applyFilterUpdate = useCallback(
    (
      updater: (prev: ExploreFilterState) => ExploreFilterState,
      opts?: { historyMode?: "push" | "replace" }
    ) => {
      const next = updater(filterStateRef.current);
      filterStateRef.current = next;
      setFilterState(next);
      commitStateToUrl(next, { historyMode: opts?.historyMode ?? "push", page: 1 });
      setCurrentPage(1);
      setInfiniteCount(pageSize);
    },
    [commitStateToUrl, pageSize]
  );

  // Debounce search input -> filterState.search (220ms, replace history during typing)
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === filterState.search.trim()) return;
    const t = setTimeout(() => {
      applyFilterUpdate((prev) => ({ ...prev, search: trimmed }), {
        historyMode: "replace",
      });
    }, 220);
    return () => clearTimeout(t);
  }, [searchInput, filterState.search, applyFilterUpdate]);

  const cycleGenre = useCallback(
    (slug: string) => {
      const s = slug.toLowerCase();
      applyFilterUpdate((prev) => {
        const isInc = prev.includeGenres.includes(s);
        const isExc = prev.excludeGenres.includes(s);
        if (!isInc && !isExc) {
          return { ...prev, includeGenres: [...prev.includeGenres, s] };
        }
        if (isInc) {
          return {
            ...prev,
            includeGenres: prev.includeGenres.filter((x) => x !== s),
            excludeGenres: [...prev.excludeGenres, s],
          };
        }
        return {
          ...prev,
          excludeGenres: prev.excludeGenres.filter((x) => x !== s),
        };
      });
    },
    [applyFilterUpdate]
  );

  const cycleTag = useCallback(
    (slug: string) => {
      const s = slug.toLowerCase();
      applyFilterUpdate((prev) => {
        const isInc = prev.includeTags.includes(s);
        const isExc = prev.excludeTags.includes(s);
        if (!isInc && !isExc) {
          return { ...prev, includeTags: [...prev.includeTags, s] };
        }
        if (isInc) {
          return {
            ...prev,
            includeTags: prev.includeTags.filter((x) => x !== s),
            excludeTags: [...prev.excludeTags, s],
          };
        }
        return {
          ...prev,
          excludeTags: prev.excludeTags.filter((x) => x !== s),
        };
      });
    },
    [applyFilterUpdate]
  );

  const toggleBinaryItem = useCallback(
    (field: "types" | "mediums" | "statuses", id: string) => {
      const val = id.toLowerCase();
      applyFilterUpdate((prev) => {
        const list = prev[field];
        const nextList = list.includes(val)
          ? list.filter((x) => x !== val)
          : [...list, val];
        return { ...prev, [field]: nextList };
      });
    },
    [applyFilterUpdate]
  );

  const clearAllFilters = useCallback(() => {
    setSearchInput("");
    const clean: ExploreFilterState = {
      search: "",
      includeGenres: [],
      excludeGenres: [],
      includeTags: [],
      excludeTags: [],
      types: [],
      mediums: [],
      statuses: [],
      minYear: EXPLORE_MIN_YEAR,
      maxYear: EXPLORE_MAX_YEAR,
      minChapters: null,
      maxChapters: null,
      showAdult: false,
      hideBookmarked: false,
      verifiedOnly: false,
      usePreferences: false,
      sortBy: filterStateRef.current.sortBy,
      timeframe: filterStateRef.current.timeframe,
      randomSeed: filterStateRef.current.randomSeed,
      groupFilter: "",
    };
    filterStateRef.current = clean;
    setFilterState(clean);
    commitStateToUrl(clean);
    setCurrentPage(1);
    setInfiniteCount(pageSize);
  }, [commitStateToUrl, pageSize]);

  // Fetch base catalog series pool (hydrates synchronously from SSR initialData!)
  const catalogQuery = useQuery({
    queryKey: ["browse-explore-series", filterState.groupFilter],
    initialData: !filterState.groupFilter ? initialData?.defaultManhwa : undefined,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      if (!isSupabaseConfigured()) {
        return getDemoBrowseInitialData().defaultManhwa;
      }

      let query = supabase
        .from("series")
        .select(
          "id,slug,title,alternative_titles,cover_url,type,rating_average,status,author,artist,release_year,created_at,updated_at,view_count,content_rating,chapter_count,series_genres(genre:genres(id,name,slug)),series_tags(tag:tags(id,name,slug))"
        )
        .eq("is_hidden", false)
        .limit(240);

      if (filterState.groupFilter) {
        let chQuery = supabase.from("chapters").select("series_id");
        if (
          filterState.groupFilter.toLowerCase().includes("hivetoon") ||
          filterState.groupFilter.toLowerCase().includes("hive toon")
        ) {
          chQuery = chQuery.or(
            "scanlation_group.ilike.%hivetoon%,scanlation_group.ilike.%hive toon%"
          );
        } else {
          chQuery = chQuery.ilike("scanlation_group", filterState.groupFilter);
        }
        const { data: chaptersWithGroup } = await chQuery.abortSignal(signal);
        const seriesIds = Array.from(
          new Set((chaptersWithGroup || []).map((c: any) => c.series_id).filter(Boolean))
        );
        if (seriesIds.length > 0) {
          query = query.in("id", seriesIds);
        } else {
          return [];
        }
      }

      const { data, error } = await query.abortSignal(signal);
      if (error) throw error;

      const fetchedSeries = data ?? [];
      if (fetchedSeries.length === 0) return [];

      let filteredNonSampleAtDb = false;
      let chRes = await (supabase.from("chapters") as any)
        .select("series_id,slug,chapter_number,status,scheduled_at,is_sample,manifest_status")
        .in(
          "series_id",
          fetchedSeries.map((s: any) => s.id)
        )
        .eq("status", "published")
        .eq("is_sample", false)
        .eq("manifest_status", "ready")
        .abortSignal(signal);

      if (!chRes.error) {
        filteredNonSampleAtDb = true;
      } else {
        chRes = await supabase
          .from("chapters")
          .select("series_id,slug,chapter_number,status,scheduled_at")
          .in(
            "series_id",
            fetchedSeries.map((s: any) => s.id)
          )
          .eq("status", "published")
          .abortSignal(signal);
      }

      const chaptersBySeries = new Map<string, any[]>();
      (chRes.data ?? []).forEach((ch: any) => {
        const list = chaptersBySeries.get(ch.series_id) ?? [];
        list.push(ch);
        chaptersBySeries.set(ch.series_id, list);
      });

      return fetchedSeries.map((s: any) => {
        const integrity = classifySeriesChapterIntegrity(chaptersBySeries.get(s.id) ?? []);
        const totalHosted = filteredNonSampleAtDb
          ? Math.max(integrity.hostedChapterCount, Math.max(0, Number(s.chapter_count ?? 0) || 0))
          : integrity.hostedChapterCount;
        const sampleCount = filteredNonSampleAtDb
          ? Math.max(integrity.sampleChapterCount, Math.max(0, totalHosted - integrity.verifiedChapterCount))
          : integrity.sampleChapterCount;
        return {
          ...s,
          verified_chapter_count: integrity.verifiedChapterCount,
          sample_chapter_count: sampleCount,
          is_preview_only: integrity.verifiedChapterCount === 0 && sampleCount > 0,
          chapter_count: integrity.verifiedChapterCount,
        };
      });
    },
  });

  const metricsQuery = useQuery<{
    bookmarksBySeries: Record<string, number>;
    talkCountBySeries: Record<string, number>;
    ratingVarianceBySeries: Record<string, number>;
  }>({
    queryKey: ["explore-engagement-metrics"],
    queryFn: async () => {
      const r = await fetch("/api/explore/metrics");
      if (!r.ok) {
        return {
          bookmarksBySeries: {},
          talkCountBySeries: {},
          ratingVarianceBySeries: {},
        };
      }
      return r.json();
    },
    staleTime: 120_000,
  });

  const [guestBookmarkedIds, setGuestBookmarkedIds] = useState<Set<string>>(new Set());
  const [guestBookmarkedSlugs, setGuestBookmarkedSlugs] = useState<Set<string>>(new Set());

  const syncGuestBookmarks = useCallback(() => {
    try {
      const favIds: string[] = JSON.parse(localStorage.getItem("vnr_favorites") || "[]");
      const slugs = new Set<string>();
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("mommyscans_bookmark_")) {
          const v = localStorage.getItem(k);
          if (v && v !== "none") {
            slugs.add(k.replace("mommyscans_bookmark_", ""));
          }
        }
      }
      setGuestBookmarkedIds(new Set(favIds.map(String)));
      setGuestBookmarkedSlugs(slugs);
    } catch {}
  }, []);

  useEffect(() => {
    syncGuestBookmarks();
  }, [syncGuestBookmarks]);

  const userBookmarksQuery = useQuery({
    queryKey: ["explore-user-bookmarks", user?.id],
    enabled: Boolean(user?.id && isSupabaseConfigured()),
    queryFn: async () => {
      const [libRes, bmRes] = await Promise.all([
        supabase.from("user_library").select("series_id").eq("user_id", user!.id),
        supabase.from("bookmarks").select("series_id").eq("user_id", user!.id),
      ]);
      const ids = new Set<string>();
      for (const r of libRes.data || []) if (r.series_id) ids.add(String(r.series_id));
      for (const r of bmRes.data || []) if (r.series_id) ids.add(String(r.series_id));
      return Array.from(ids);
    },
    staleTime: 30_000,
  });

  const combinedBookmarkedIds = useMemo(() => {
    const s = new Set<string>(guestBookmarkedIds);
    for (const id of userBookmarksQuery.data || []) s.add(id);
    return s;
  }, [guestBookmarkedIds, userBookmarksQuery.data]);

  const handleToggleQuickBookmark = useCallback(
    async (series: any) => {
      const sid = String(series.id);
      const sSlug = String(series.slug || "");
      const currentlyBookmarked =
        combinedBookmarkedIds.has(sid) || (sSlug && guestBookmarkedSlugs.has(sSlug));

      if (!user || !isSupabaseConfigured()) {
        try {
          const favs: string[] = JSON.parse(localStorage.getItem("vnr_favorites") || "[]");
          const next = currentlyBookmarked
            ? favs.filter((id) => String(id) !== sid)
            : [...favs, sid];
          localStorage.setItem("vnr_favorites", JSON.stringify(next));
          if (sSlug) {
            if (currentlyBookmarked) {
              localStorage.removeItem(`mommyscans_bookmark_${sSlug}`);
            } else {
              localStorage.setItem(`mommyscans_bookmark_${sSlug}`, "plan_to_read");
            }
          }
          syncGuestBookmarks();
          toast.success(
            currentlyBookmarked
              ? `Removed ${series.title} from bookmarks`
              : `Bookmarked ${series.title}`
          );
        } catch {
          toast.error("Could not update bookmark");
        }
        return;
      }

      try {
        if (currentlyBookmarked) {
          await Promise.all([
            supabase.from("user_library").delete().eq("user_id", user.id).eq("series_id", sid),
            supabase.from("bookmarks").delete().eq("user_id", user.id).eq("series_id", sid),
          ]);
          toast.success(`Removed ${series.title} from library`);
        } else {
          await supabase.from("user_library").upsert(
            {
              user_id: user.id,
              series_id: sid,
              reading_status: "plan_to_read",
            },
            { onConflict: "user_id,series_id" } as any
          );
          toast.success(`Bookmarked ${series.title}`);
        }
        void qc.invalidateQueries({ queryKey: ["explore-user-bookmarks", user.id] });
        void qc.invalidateQueries({ queryKey: ["library"] });
      } catch (err: any) {
        toast.error(err?.message || "Failed to update bookmark");
      }
    },
    [combinedBookmarkedIds, guestBookmarkedSlugs, qc, syncGuestBookmarks, user]
  );

  const { localGenreCounts, localTagCounts, mergedCategories } = useMemo(() => {
    const gCounts = new Map<string, number>();
    const tCounts = new Map<string, number>();

    for (const s of catalogQuery.data || []) {
      const tokens = collectSeriesTaxonomyTokens(s);
      for (const tok of tokens) {
        gCounts.set(tok, (gCounts.get(tok) || 0) + 1);
        tCounts.set(tok, (tCounts.get(tok) || 0) + 1);
      }
    }

    const baseCats = taxonomyQuery.data?.categories || [];
    const seenSlugs = new Set<string>();
    const clonedCats: AtsuCategoryGroupPayload[] = baseCats.map((c) => {
      for (const tup of c.tags) seenSlugs.add(tup[1]);
      return { ...c, tags: [...c.tags] };
    });

    if (clonedCats.length > 0 && initialData?.tags) {
      const byGroup = new Map<string, AtsuCategoryGroupPayload>();
      for (const c of clonedCats) byGroup.set(c.group, c);

      for (const dbTag of initialData.tags) {
        const sl = String(dbTag.slug || "").toLowerCase().trim();
        if (!sl || expandTaxonomyToken(sl).some((syn) => seenSlugs.has(syn))) continue;
        const catName = parseCategoryFromTagDescription(dbTag.description);
        const target = byGroup.get(catName) || byGroup.get("Themes");
        if (target) {
          seenSlugs.add(sl);
          const customTuple: AtsuRawTagTuple = [
            `local-${dbTag.id}`,
            sl,
            dbTag.name,
            0,
            tCounts.get(sl) || 1,
            0,
          ];
          target.tags.unshift(customTuple);
          target.total += 1;
          target.safeTotal += 1;
        }
      }
    }

    return {
      localGenreCounts: gCounts,
      localTagCounts: tCounts,
      mergedCategories: clonedCats,
    };
  }, [catalogQuery.data, taxonomyQuery.data, initialData?.tags]);

  const filteredAndSortedSeries = useMemo(() => {
    const rawPool = catalogQuery.data ?? [];
    if (rawPool.length === 0) return [];

    const aux: ExploreAuxMetrics = {
      bookmarksBySeries: metricsQuery.data?.bookmarksBySeries,
      talkCountBySeries: metricsQuery.data?.talkCountBySeries,
      ratingVarianceBySeries: metricsQuery.data?.ratingVarianceBySeries,
      bookmarkedSeriesIds: combinedBookmarkedIds,
      bookmarkedSeriesSlugs: guestBookmarkedSlugs,
      userPreferences: {
        excludedGenres: (settings as any)?.excludedGenres || [],
        excludedTags: (settings as any)?.excludedTags || [],
        allowedTypes: (settings as any)?.allowedTypes || [],
        showNsfw: Boolean((settings as any)?.showNsfw),
      },
    };

    const afterFilters = filterAndSortExploreSeries(rawPool, filterState, aux);
    const preparedSearch = prepareSearchInput(filterState.search);
    if (!preparedSearch.primaryTerm) {
      return afterFilters;
    }
    return rankSeriesResults(afterFilters, preparedSearch);
  }, [
    catalogQuery.data,
    combinedBookmarkedIds,
    filterState,
    guestBookmarkedSlugs,
    metricsQuery.data,
    settings,
  ]);

  const totalItems = filteredAndSortedSeries.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const activePage =
    totalItems > 0 ? Math.min(Math.max(1, currentPage), totalPages) : 1;

  const visibleSeries = useMemo(() => {
    if (browseMode === "infinite") {
      return filteredAndSortedSeries.slice(0, infiniteCount);
    }
    const start = (activePage - 1) * pageSize;
    return filteredAndSortedSeries.slice(start, start + pageSize);
  }, [activePage, browseMode, filteredAndSortedSeries, infiniteCount, pageSize]);

  const rankOffset = browseMode === "paged" ? (activePage - 1) * pageSize : 0;

  // Restore scroll position & expanded batch count when returning to /browse via Back navigation
  useEffect(() => {
    if (typeof window === "undefined" || catalogQuery.isLoading || totalItems === 0) return;
    const key = `vnr_browse_scroll:${window.location.pathname}${window.location.search}`;
    if (restoredScrollKeyRef.current === key) return;
    restoredScrollKeyRef.current = key;
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        scrollY?: number;
        infiniteCount?: number;
        currentPage?: number;
      };
      if (
        browseMode === "infinite" &&
        typeof saved.infiniteCount === "number" &&
        saved.infiniteCount > infiniteCount
      ) {
        setInfiniteCount(Math.min(saved.infiniteCount, totalItems));
      } else if (
        browseMode === "paged" &&
        typeof saved.currentPage === "number" &&
        saved.currentPage >= 1
      ) {
        setCurrentPage(saved.currentPage);
      }
      if (typeof saved.scrollY === "number" && saved.scrollY > 40) {
        const targetY = saved.scrollY;
        const applyScroll = () => window.scrollTo({ top: targetY, behavior: "auto" });
        window.requestAnimationFrame(applyScroll);
        window.setTimeout(applyScroll, 90);
        window.setTimeout(applyScroll, 240);
      }
    } catch {}
  }, [browseMode, catalogQuery.isLoading, infiniteCount, totalItems]);

  useEffect(() => {
    if (browseMode !== "infinite") return;
    if (infiniteCount >= totalItems) return;
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInfiniteCount((prev) => Math.min(prev + pageSize, totalItems));
        }
      },
      { rootMargin: "400px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [browseMode, infiniteCount, pageSize, totalItems]);

  const includeGenreSet = useMemo(
    () => new Set(filterState.includeGenres),
    [filterState.includeGenres]
  );
  const excludeGenreSet = useMemo(
    () => new Set(filterState.excludeGenres),
    [filterState.excludeGenres]
  );
  const includeTagSet = useMemo(
    () => new Set(filterState.includeTags),
    [filterState.includeTags]
  );
  const excludeTagSet = useMemo(
    () => new Set(filterState.excludeTags),
    [filterState.excludeTags]
  );

  const visibleGenres: AtsuGenreDef[] = useMemo(() => {
    const q = genreSearchInput.trim().toLowerCase();
    return ATSU_CANONICAL_GENRES.filter(
      (g) =>
        (filterState.showAdult ||
          g.adult === 0 ||
          includeGenreSet.has(g.slug) ||
          excludeGenreSet.has(g.slug)) &&
        (!q || g.name.toLowerCase().includes(q) || g.slug.includes(q))
    );
  }, [excludeGenreSet, filterState.showAdult, genreSearchInput, includeGenreSet]);

  const activeSortMeta =
    ATSU_SORT_OPTIONS.find((o) => o.id === filterState.sortBy) || ATSU_SORT_OPTIONS[0];

  const hasAdvancedActive =
    filterState.usePreferences ||
    Boolean(filterState.verifiedOnly) ||
    filterState.mediums.length > 0 ||
    filterState.minYear > EXPLORE_MIN_YEAR ||
    filterState.maxYear < EXPLORE_MAX_YEAR ||
    filterState.minChapters != null ||
    filterState.maxChapters != null ||
    filterState.showAdult ||
    filterState.hideBookmarked;

  const hasAnyActiveFilter =
    Boolean(filterState.search.trim()) ||
    filterState.includeGenres.length > 0 ||
    filterState.excludeGenres.length > 0 ||
    filterState.includeTags.length > 0 ||
    filterState.excludeTags.length > 0 ||
    filterState.types.length > 0 ||
    filterState.statuses.length > 0 ||
    Boolean(filterState.groupFilter) ||
    hasAdvancedActive;

  const genresTriggerLabel = useMemo(() => {
    const inc = filterState.includeGenres.length;
    const exc = filterState.excludeGenres.length;
    if (inc === 0 && exc === 0) return "Genres";
    if (inc === 1 && exc === 0) {
      return (
        ATSU_CANONICAL_GENRES.find((g) => g.slug === filterState.includeGenres[0])?.name ||
        filterState.includeGenres[0]
      );
    }
    const parts: string[] = [];
    if (inc > 0) parts.push(`+${inc}`);
    if (exc > 0) parts.push(`-${exc}`);
    return `Genres (${parts.join(" / ")})`;
  }, [filterState.excludeGenres.length, filterState.includeGenres]);

  const tagsTriggerLabel = useMemo(() => {
    const inc = filterState.includeTags.length;
    const exc = filterState.excludeTags.length;
    if (inc === 0 && exc === 0) return "Tags";
    if (inc === 1 && exc === 0) {
      return (
        atsuIdMaps.tagSlugToName.get(filterState.includeTags[0]) ||
        filterState.includeTags[0]
      );
    }
    const parts: string[] = [];
    if (inc > 0) parts.push(`+${inc}`);
    if (exc > 0) parts.push(`-${exc}`);
    return `Tags (${parts.join(" / ")})`;
  }, [atsuIdMaps.tagSlugToName, filterState.excludeTags.length, filterState.includeTags]);

  const typesTriggerLabel = useMemo(() => {
    if (filterState.types.length === 0) return "Types";
    if (filterState.types.length <= 2) {
      return filterState.types
        .map((id) => ATSU_TYPE_OPTIONS.find((t) => t.id === id)?.label || id)
        .join(", ");
    }
    return `Types (${filterState.types.length})`;
  }, [filterState.types]);

  const statusesTriggerLabel = useMemo(() => {
    if (filterState.statuses.length === 0) return "Statuses";
    if (filterState.statuses.length <= 2) {
      return filterState.statuses
        .map((id) => ATSU_STATUS_OPTIONS.find((s) => s.id === id)?.label || id)
        .join(", ");
    }
    return `Statuses (${filterState.statuses.length})`;
  }, [filterState.statuses]);

  const renderAdvancedFiltersFields = (isMobileSheet: boolean) => (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() =>
          applyFilterUpdate((prev) => ({
            ...prev,
            usePreferences: !prev.usePreferences,
          }))
        }
        className="group flex w-full items-center gap-2.5 text-left text-sm font-medium text-foreground cursor-pointer"
      >
        <AtsuCheckboxBox
          state={filterState.usePreferences ? "include" : "neutral"}
          mobile={isMobileSheet}
        />
        <span>Use my preferences</span>
      </button>

      {isMobileSheet && (
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Type
          </div>
          <div className="flex flex-wrap gap-2">
            {ATSU_TYPE_OPTIONS.map((t) => {
              const active = filterState.types.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleBinaryItem("types", t.id)}
                  className={`rounded-[8px] border px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-primary bg-primary/22 text-foreground font-semibold"
                      : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <div className="mb-1.5 text-xs font-semibold uppercase text-[var(--text-secondary)]">
          Format
        </div>
        <div className="flex flex-wrap gap-2">
          {ATSU_FORMAT_OPTIONS.map((f) => {
            const active = filterState.mediums.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleBinaryItem("mediums", f.id)}
                className={`rounded-[8px] border transition-colors cursor-pointer ${
                  isMobileSheet ? "px-3 py-2 text-sm" : "px-2.5 py-1.5 text-xs"
                } font-medium ${
                  active
                    ? "border-primary bg-primary/22 text-foreground font-semibold"
                    : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {isMobileSheet && (
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Publishing Status
          </div>
          <div className="flex flex-wrap gap-2">
            {ATSU_STATUS_OPTIONS.map((st) => {
              const active = filterState.statuses.includes(st.id);
              return (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleBinaryItem("statuses", st.id)}
                  className={`rounded-[8px] border px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-primary bg-primary/22 text-foreground font-semibold"
                      : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground"
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isMobileSheet && (
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Tags
          </div>
          <button
            type="button"
            onClick={() => setMobileTagsSheetOpen(true)}
            data-testid="explore-mobile-tags-trigger"
            className="flex h-[38px] w-full items-center justify-between rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm text-foreground cursor-pointer"
          >
            <span
              className={`truncate ${
                filterState.includeTags.length + filterState.excludeTags.length === 0
                  ? "text-[var(--text-secondary)]"
                  : "font-medium text-foreground"
              }`}
            >
              {tagsTriggerLabel}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          </button>
        </div>
      )}

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Year
          </span>
          {(filterState.minYear > EXPLORE_MIN_YEAR ||
            filterState.maxYear < EXPLORE_MAX_YEAR) && (
            <button
              type="button"
              onClick={() =>
                applyFilterUpdate((prev) => ({
                  ...prev,
                  minYear: EXPLORE_MIN_YEAR,
                  maxYear: EXPLORE_MAX_YEAR,
                }))
              }
              className="text-xs text-primary hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
        <DualYearRangeSlider
          minYear={filterState.minYear}
          maxYear={filterState.maxYear}
          onChange={(nextMin, nextMax) =>
            applyFilterUpdate((prev) => ({
              ...prev,
              minYear: nextMin,
              maxYear: nextMax,
            }))
          }
        />
      </div>

      <div>
        <div className="mb-1.5 text-xs font-semibold uppercase text-[var(--text-secondary)]">
          Chapters
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Min"
            aria-label="Minimum chapters"
            value={filterState.minChapters ?? ""}
            onChange={(e) => {
              const raw = e.target.value.trim();
              applyFilterUpdate((prev) => ({
                ...prev,
                minChapters: raw === "" ? null : Math.max(0, Number(raw)),
              }));
            }}
            className="input-recessed h-[38px] rounded-[8px] border px-3 text-sm text-foreground placeholder:text-[var(--text-muted)] focus:outline-none tabular-nums"
          />
          <input
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Max"
            aria-label="Maximum chapters"
            value={filterState.maxChapters ?? ""}
            onChange={(e) => {
              const raw = e.target.value.trim();
              applyFilterUpdate((prev) => ({
                ...prev,
                maxChapters: raw === "" ? null : Math.max(0, Number(raw)),
              }));
            }}
            className="input-recessed h-[38px] rounded-[8px] border px-3 text-sm text-foreground placeholder:text-[var(--text-muted)] focus:outline-none tabular-nums"
          />
        </div>
      </div>

      <div className="space-y-3 border-t border-[var(--border)]/50 pt-3.5">
        <button
          type="button"
          onClick={() =>
            applyFilterUpdate((prev) => ({
              ...prev,
              showAdult: !prev.showAdult,
            }))
          }
          className="group flex w-full items-center gap-2.5 text-left text-sm font-medium text-foreground cursor-pointer"
        >
          <AtsuCheckboxBox
            state={filterState.showAdult ? "include" : "neutral"}
            mobile={isMobileSheet}
          />
          <span>Show Adult Content</span>
        </button>

        <button
          type="button"
          onClick={() =>
            applyFilterUpdate((prev) => ({
              ...prev,
              hideBookmarked: !prev.hideBookmarked,
            }))
          }
          className="group flex w-full items-center gap-2.5 text-left text-sm font-medium text-foreground cursor-pointer"
        >
          <AtsuCheckboxBox
            state={filterState.hideBookmarked ? "include" : "neutral"}
            mobile={isMobileSheet}
          />
          <span>Hide Bookmarked</span>
        </button>

        <button
          type="button"
          data-testid="explore-verified-only-toggle"
          onClick={() =>
            applyFilterUpdate((prev) => ({
              ...prev,
              verifiedOnly: !prev.verifiedOnly,
            }))
          }
          className="group flex w-full items-center gap-2.5 text-left text-sm font-medium text-foreground cursor-pointer"
        >
          <AtsuCheckboxBox
            state={filterState.verifiedOnly ? "include" : "neutral"}
            mobile={isMobileSheet}
          />
          <span>Verified Readable Chapters Only</span>
        </button>
      </div>
    </div>
  );

  // Shared 38px atsu.moe input/trigger surface style
  const triggerBtnCls =
    "group knit-patch-btn-secondary flex h-[38px] w-full min-w-0 items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm text-foreground hover:border-[var(--border-strong)] transition-colors cursor-pointer";
  const labelCls =
    "mb-1 block truncate text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]";

  return (
    <div className="min-h-screen bg-background">
      {/* Non-blocking URL query observer (keeps SSR 100% instant with zero loader skeleton) */}
      <Suspense fallback={null}>
        <ExploreUrlObserver onExternalSearchChange={handleExternalSearchChange} />
      </Suspense>

      <style>{`
        .explore-dual-range-thumb::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          pointer-events: auto;
          width: 18px;
          height: 18px;
          border-radius: 9999px;
          background: var(--primary);
          border: 2px solid var(--surface-1);
          box-shadow: 0 1px 4px rgba(0,0,0,0.45);
          cursor: pointer;
        }
        .explore-dual-range-thumb::-moz-range-thumb {
          pointer-events: auto;
          width: 18px;
          height: 18px;
          border-radius: 9999px;
          background: var(--primary);
          border: 2px solid var(--surface-1);
          box-shadow: 0 1px 4px rgba(0,0,0,0.45);
          cursor: pointer;
        }
        .explore-dual-range-thumb:focus-visible::-webkit-slider-thumb {
          outline: 2px solid var(--focus-ring, var(--primary));
          outline-offset: 2px;
        }
        .explore-dual-range-thumb:focus-visible::-moz-range-thumb {
          outline: 2px solid var(--focus-ring, var(--primary));
          outline-offset: 2px;
        }
      `}</style>

      {/* Exact atsu.moe 1200px wrapper (`--wrapper: 1200px`, `--padding: 20px` desktop / `16px` mobile) */}
      <div className="mx-auto w-full max-w-[1200px] px-4 py-5 sm:px-5">
        <h1 className="sr-only">Explore Manga, Manhwa, Manhua &amp; Novels</h1>
        {/* ── 1. Two-Tier Filter Bar: Full-Width Recessed Top Search + Genres/Tags/Type/Status Row Below ── */}
        <section aria-label="Explore catalog filters">
          <div
            data-testid="explore-filter-bar"
            className="flex flex-col gap-3"
          >
            {/* ROW 1: FULL-WIDTH PRIMARY SEARCH BAR (Recessed "Inside" Depth) */}
            <search className="w-full min-w-0">
              <label htmlFor="explore-search-input" className={labelCls}>
                Search Catalog
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  ref={searchInputElRef}
                  id="explore-search-input"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search series by title, alternate title, author, or genre…"
                  aria-label="Search series"
                  className={`input-recessed h-[44px] w-full rounded-[10px] border pl-10 pr-11 text-sm text-foreground placeholder:text-[var(--text-secondary)]/85 focus:outline-none [&::-webkit-search-cancel-button]:appearance-none ${
                    searchInput.trim() ? "border-primary/65" : ""
                  }`}
                />
                {searchInput ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      applyFilterUpdate((prev) => ({ ...prev, search: "" }));
                    }}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-foreground cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <kbd
                    aria-hidden="true"
                    className="pointer-events-none hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 h-5 min-w-5 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface-2)]/90 px-1.5 font-mono text-xs text-[var(--text-muted)] shadow-xs"
                  >
                    /
                  </kbd>
                )}
              </div>
            </search>

            {/* ROW 2: GENRES, TAGS, TYPE, PUBLISHING STATUS & ADVANCED FILTERS BELOW SEARCH */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end lg:gap-3">
              {/* 2. GENRES (+ Mobile Advanced Filters icon button side-by-side on < 640px) */}
              <div className="flex min-w-0 items-end gap-2 sm:block">
              <div className="min-w-0 flex-1">
                <span className={labelCls}>Genres</span>

                {/* Mobile (<640px): opens dedicated touch-friendly Genres Bottom Sheet */}
                <button
                  type="button"
                  onClick={() => setMobileGenresOpen(true)}
                  data-testid="explore-mobile-genres-trigger"
                  className={`${triggerBtnCls} sm:hidden`}
                >
                  <span
                    className={`truncate ${
                      filterState.includeGenres.length + filterState.excludeGenres.length === 0
                        ? "text-[var(--text-secondary)]/85"
                        : "font-medium text-foreground"
                    }`}
                  >
                    {genresTriggerLabel}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
                      mobileGenresOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {/* Desktop/Tablet (sm+): centered 438px 3-column Popover */}
                <div className="hidden sm:block">
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        data-testid="explore-genres-trigger"
                        className={triggerBtnCls}
                      >
                        <span
                          className={`truncate ${
                            filterState.includeGenres.length + filterState.excludeGenres.length ===
                            0
                              ? "text-[var(--text-secondary)]/85"
                              : "font-medium text-foreground"
                          }`}
                        >
                          {genresTriggerLabel}
                        </span>
                        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-data-[state=open]:rotate-180" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="center"
                      sideOffset={10}
                      collisionPadding={16}
                      className="w-[min(438px,calc(100vw-1.5rem))] rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.5)] space-y-2"
                    >
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                          type="search"
                          value={genreSearchInput}
                          onChange={(e) => setGenreSearchInput(e.target.value)}
                          placeholder="Search genres…"
                          aria-label="Search genres"
                          data-testid="explore-genre-search-input"
                          className="input-recessed h-8 w-full rounded-[7px] border pl-8 pr-7 text-xs text-foreground placeholder:text-[var(--text-muted)] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
                        />
                        {genreSearchInput && (
                          <button
                            type="button"
                            onClick={() => setGenreSearchInput("")}
                            aria-label="Clear genre search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-foreground cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {visibleGenres.length === 0 ? (
                        <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                          No genres matching &ldquo;{genreSearchInput}&rdquo;
                        </p>
                      ) : (
                        <div className="grid grid-cols-3 gap-0.5">
                          {visibleGenres.map((g) => {
                            const st: TriState = includeGenreSet.has(g.slug)
                              ? "include"
                              : excludeGenreSet.has(g.slug)
                                ? "exclude"
                                : "neutral";
                            return (
                              <TriStateOptionButton
                                key={g.slug}
                                label={g.name}
                                state={st}
                                localCount={localGenreCounts.get(g.slug) || 0}
                                onCycle={() => cycleGenre(g.slug)}
                              />
                            );
                          })}
                        </div>
                      )}
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

              {/* Mobile-only (<640px) 38x38 Advanced Filters Slider Button */}
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open Advanced Filters"
                data-testid="explore-mobile-advanced-trigger"
                className="knit-patch-btn-secondary relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground sm:hidden cursor-pointer"
              >
                <SlidersHorizontal className="h-4 w-4" />
                {(hasAdvancedActive ||
                  filterState.types.length > 0 ||
                  filterState.statuses.length > 0 ||
                  filterState.includeTags.length + filterState.excludeTags.length > 0) && (
                  <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-[var(--surface-1)]" />
                )}
              </button>
            </div>

              {/* 3. TAGS (Desktop/Tablet sm+) */}
              <div className="hidden min-w-0 sm:block">
              <span className={labelCls}>Tags</span>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="explore-tags-trigger"
                    className={triggerBtnCls}
                  >
                    <span
                      className={`truncate ${
                        filterState.includeTags.length + filterState.excludeTags.length === 0
                          ? "text-[var(--text-secondary)]/85"
                          : "font-medium text-foreground"
                      }`}
                    >
                      {tagsTriggerLabel}
                    </span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-data-[state=open]:rotate-180" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="center"
                  sideOffset={10}
                  collisionPadding={16}
                  onOpenAutoFocus={(e) => e.preventDefault()}
                  className="h-auto w-[min(760px,calc(100vw-2rem))] xl:w-[min(920px,calc(100vw-3rem))] rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface-2)] p-3.5 shadow-[0_8px_30px_rgba(0,0,0,0.55)]"
                >
                  <CategorizedTagsPicker
                    categories={mergedCategories}
                    isLoading={taxonomyQuery.isLoading}
                    showAdult={filterState.showAdult}
                    includeSet={includeTagSet}
                    excludeSet={excludeTagSet}
                    localTagCounts={localTagCounts}
                    onCycleTag={cycleTag}
                  />
                </PopoverContent>
              </Popover>
            </div>

              {/* 4. TYPE (Desktop/Tablet sm+: fit-to-trigger single-column dropdown matching atsu.moe) */}
              <div className="hidden min-w-0 sm:block">
              <span className={labelCls}>Type</span>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="explore-types-trigger"
                    className={triggerBtnCls}
                  >
                    <span
                      className={`truncate ${
                        filterState.types.length === 0
                          ? "text-[var(--text-secondary)]/85"
                          : "font-medium text-foreground"
                      }`}
                    >
                      {typesTriggerLabel}
                    </span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-data-[state=open]:rotate-180" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  sideOffset={10}
                  collisionPadding={16}
                  className="w-[max(200px,var(--radix-popover-trigger-width))] rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface-2)] p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
                >
                  <div className="flex flex-col gap-0.5">
                    {ATSU_TYPE_OPTIONS.map((t) => {
                      const active = filterState.types.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => toggleBinaryItem("types", t.id)}
                          className={`group flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer ${
                            active
                              ? "text-foreground font-medium hover:bg-black/20"
                              : "text-[var(--text-secondary)] hover:bg-black/20 hover:text-foreground"
                          }`}
                        >
                          <AtsuCheckboxBox state={active ? "include" : "neutral"} />
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

              {/* 5. PUBLISHING STATUS (+ Desktop/Tablet 38x38 Advanced Filters button side-by-side on sm..lg tablet and inline on lg+ PC!) */}
              <div className="hidden min-w-0 sm:flex sm:items-end sm:gap-2.5 lg:contents">
              <div className="min-w-0 flex-1">
                <span className={labelCls}>Publishing Status</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      data-testid="explore-status-trigger"
                      className={triggerBtnCls}
                    >
                      <span
                        className={`truncate ${
                          filterState.statuses.length === 0
                            ? "text-[var(--text-secondary)]/85"
                            : "font-medium text-foreground"
                        }`}
                      >
                        {statusesTriggerLabel}
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-data-[state=open]:rotate-180" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    sideOffset={10}
                    collisionPadding={16}
                    className="w-[max(200px,var(--radix-popover-trigger-width))] rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface-2)] p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
                  >
                    <div className="flex flex-col gap-0.5">
                      {ATSU_STATUS_OPTIONS.map((st) => {
                        const active = filterState.statuses.includes(st.id);
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => toggleBinaryItem("statuses", st.id)}
                            className={`group flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer ${
                              active
                                ? "text-foreground font-medium hover:bg-black/20"
                                : "text-[var(--text-secondary)] hover:bg-black/20 hover:text-foreground"
                            }`}
                          >
                            <AtsuCheckboxBox state={active ? "include" : "neutral"} />
                            <span>{st.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              {/* 6. Desktop/Tablet 38x38 Advanced Filters Popover Trigger */}
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label="Advanced Filters"
                    title="Advanced Filters"
                    data-testid="explore-advanced-trigger"
                    className="knit-patch-btn-secondary relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-foreground transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    {hasAdvancedActive && (
                      <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-[var(--surface-1)]" />
                    )}
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  sideOffset={10}
                  collisionPadding={16}
                  className="w-[min(360px,calc(100vw-1.5rem))] rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface-1)] p-3.5 shadow-[0_8px_28px_rgba(0,0,0,0.55)]"
                >
                  {renderAdvancedFiltersFields(false)}
                </PopoverContent>
              </Popover>
              </div>
            </div>
          </div>
        </section>

        {/* ── Mobile (<640px) Bottom Sheets (Silk-inspired: Genres, Advanced Filters, & Nested Tags) ── */}
        {/* 1. Mobile Genres Bottom Sheet */}
        <Dialog open={mobileGenresOpen} onOpenChange={setMobileGenresOpen}>
          <DialogContent
            onOpenAutoFocus={(e) => e.preventDefault()}
            className="fixed inset-x-2 bottom-2 top-auto flex max-h-[84dvh] w-auto max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 shadow-2xl sm:hidden [&>button.top-4]:hidden"
          >
            <DialogTitle className="sr-only">Select Genres</DialogTitle>
            <div className="flex justify-center pt-2.5 pb-1">
              <span className="h-1 w-8 rounded-full bg-[var(--text-muted)]/40" />
            </div>
            <div className="px-5 pt-1 pb-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={genreSearchInput}
                  onChange={(e) => setGenreSearchInput(e.target.value)}
                  placeholder="Search genres…"
                  aria-label="Search genres"
                  className="input-recessed h-9 w-full rounded-lg border pl-9 pr-8 text-sm text-foreground placeholder:text-[var(--text-muted)] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
                />
                {genreSearchInput && (
                  <button
                    type="button"
                    onClick={() => setGenreSearchInput("")}
                    aria-label="Clear genre search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-foreground cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="max-h-[calc(84dvh-76px)] overflow-y-auto overscroll-contain px-5 pb-16">
              {visibleGenres.map((g) => {
                const st: TriState = includeGenreSet.has(g.slug)
                  ? "include"
                  : excludeGenreSet.has(g.slug)
                    ? "exclude"
                    : "neutral";
                return (
                  <TriStateOptionButton
                    key={g.slug}
                    label={g.name}
                    state={st}
                    localCount={localGenreCounts.get(g.slug) || 0}
                    mobileRow
                    onCycle={() => cycleGenre(g.slug)}
                  />
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setMobileGenresOpen(false)}
              aria-label="Done selecting genres"
              className="absolute bottom-4 right-4 grid h-11 w-11 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] text-foreground shadow-lg cursor-pointer"
            >
              <Check className="h-5 w-5" />
            </button>
          </DialogContent>
        </Dialog>

        {/* 2. Mobile Advanced Filters Bottom Sheet */}
        <Dialog open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
          <DialogContent
            onOpenAutoFocus={(e) => e.preventDefault()}
            className="fixed inset-x-0 bottom-0 top-auto flex max-h-[88dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto overscroll-contain rounded-t-3xl rounded-b-none border-t border-[var(--border-strong)] bg-[var(--surface-1)] px-5 pb-7 pt-3 sm:hidden [&>button.top-4]:hidden"
          >
            <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-[var(--text-muted)]/40" />
            <div className="mb-3 flex items-center justify-between">
              <DialogTitle className="text-lg font-bold text-foreground">
                Advanced Filters
              </DialogTitle>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close Advanced Filters"
                className="grid h-8 w-8 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderAdvancedFiltersFields(true)}
          </DialogContent>
        </Dialog>

        {/* 3. Mobile Nested Tags Bottom Sheet (0px horizontal overflow, fit to viewport) */}
        <Dialog open={mobileTagsSheetOpen} onOpenChange={setMobileTagsSheetOpen}>
          <DialogContent
            onOpenAutoFocus={(e) => e.preventDefault()}
            className="fixed inset-x-2 bottom-2 top-auto flex max-h-[calc(100dvh-16px)] w-auto max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-1)] p-3.5 shadow-2xl sm:hidden [&>button.top-4]:hidden"
          >
            <DialogTitle className="sr-only">Select Tags</DialogTitle>
            <CategorizedTagsPicker
              categories={mergedCategories}
              isLoading={taxonomyQuery.isLoading}
              showAdult={filterState.showAdult}
              includeSet={includeTagSet}
              excludeSet={excludeTagSet}
              localTagCounts={localTagCounts}
              onCycleTag={cycleTag}
              mobileSheet
            />
            <button
              type="button"
              onClick={() => setMobileTagsSheetOpen(false)}
              aria-label="Done selecting tags"
              className="absolute bottom-4 right-4 z-20 grid h-11 w-11 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] text-foreground shadow-lg cursor-pointer"
            >
              <Check className="h-5 w-5" />
            </button>
          </DialogContent>
        </Dialog>

        {/* ── 2. Exact atsu.moe Toolbar Row: Active Filter Pills (left) | Timeframe + Sort + View (right) ── */}
        <div className="mb-4 flex min-h-[46px] flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3">
          {/* Left: Active Filter Pills + Clear filters (only rendered when filters are active, matching atsu.moe) */}
          {hasAnyActiveFilter ? (
            <div
              data-testid="explore-active-chips"
              className="flex flex-wrap items-center gap-1.5"
            >
              {filterState.groupFilter && (
                <button
                  type="button"
                  onClick={() => applyFilterUpdate((prev) => ({ ...prev, groupFilter: "" }))}
                  className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
                >
                  <span>Group: {canonicalScanlationGroup(filterState.groupFilter)}</span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {filterState.includeGenres.map((slug) => {
                const label =
                  ATSU_CANONICAL_GENRES.find((g) => g.slug === slug)?.name || slug;
                return (
                  <button
                    key={`inc-g-${slug}`}
                    type="button"
                    aria-label={`Remove ${label}`}
                    onClick={() =>
                      applyFilterUpdate((prev) => ({
                        ...prev,
                        includeGenres: prev.includeGenres.filter((x) => x !== slug),
                      }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-[7px] border border-emerald-500/40 bg-emerald-500/14 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-500/22 cursor-pointer"
                  >
                    <span>+ {label}</span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {filterState.excludeGenres.map((slug) => {
                const label =
                  ATSU_CANONICAL_GENRES.find((g) => g.slug === slug)?.name || slug;
                return (
                  <button
                    key={`exc-g-${slug}`}
                    type="button"
                    aria-label={`Remove excluded ${label}`}
                    onClick={() =>
                      applyFilterUpdate((prev) => ({
                        ...prev,
                        excludeGenres: prev.excludeGenres.filter((x) => x !== slug),
                      }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-[7px] border border-rose-500/40 bg-rose-500/14 px-2.5 py-1 text-xs font-medium text-rose-200 hover:bg-rose-500/22 cursor-pointer"
                  >
                    <span>− {label}</span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {filterState.includeTags.map((slug) => {
                const label = atsuIdMaps.tagSlugToName.get(slug) || slug;
                return (
                  <button
                    key={`inc-t-${slug}`}
                    type="button"
                    aria-label={`Remove ${label}`}
                    onClick={() =>
                      applyFilterUpdate((prev) => ({
                        ...prev,
                        includeTags: prev.includeTags.filter((x) => x !== slug),
                      }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-[7px] border border-emerald-500/40 bg-emerald-500/14 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-500/22 cursor-pointer"
                  >
                    <span>+ {label}</span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {filterState.excludeTags.map((slug) => {
                const label = atsuIdMaps.tagSlugToName.get(slug) || slug;
                return (
                  <button
                    key={`exc-t-${slug}`}
                    type="button"
                    aria-label={`Remove excluded ${label}`}
                    onClick={() =>
                      applyFilterUpdate((prev) => ({
                        ...prev,
                        excludeTags: prev.excludeTags.filter((x) => x !== slug),
                      }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-[7px] border border-rose-500/40 bg-rose-500/14 px-2.5 py-1 text-xs font-medium text-rose-200 hover:bg-rose-500/22 cursor-pointer"
                  >
                    <span>− {label}</span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {filterState.types.map((id) => {
                const label = ATSU_TYPE_OPTIONS.find((t) => t.id === id)?.label || id;
                return (
                  <button
                    key={`type-${id}`}
                    type="button"
                    onClick={() => toggleBinaryItem("types", id)}
                    className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
                  >
                    <span>{label}</span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {filterState.mediums.map((id) => {
                const label = ATSU_FORMAT_OPTIONS.find((f) => f.id === id)?.label || id;
                return (
                  <button
                    key={`med-${id}`}
                    type="button"
                    onClick={() => toggleBinaryItem("mediums", id)}
                    className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
                  >
                    <span>{label}</span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {filterState.statuses.map((id) => {
                const label = ATSU_STATUS_OPTIONS.find((s) => s.id === id)?.label || id;
                return (
                  <button
                    key={`stat-${id}`}
                    type="button"
                    onClick={() => toggleBinaryItem("statuses", id)}
                    className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
                  >
                    <span>{label}</span>
                    <X className="h-3 w-3" />
                  </button>
                );
              })}

              {(filterState.minYear > EXPLORE_MIN_YEAR ||
                filterState.maxYear < EXPLORE_MAX_YEAR) && (
                <button
                  type="button"
                  onClick={() =>
                    applyFilterUpdate((prev) => ({
                      ...prev,
                      minYear: EXPLORE_MIN_YEAR,
                      maxYear: EXPLORE_MAX_YEAR,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-mono font-medium text-foreground tabular-nums cursor-pointer"
                >
                  <span>
                    {filterState.minYear}–{filterState.maxYear}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {(filterState.minChapters != null || filterState.maxChapters != null) && (
                <button
                  type="button"
                  onClick={() =>
                    applyFilterUpdate((prev) => ({
                      ...prev,
                      minChapters: null,
                      maxChapters: null,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-mono font-medium text-foreground tabular-nums cursor-pointer"
                >
                  <span>
                    Ch. {filterState.minChapters ?? 0}–{filterState.maxChapters ?? "∞"}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {filterState.usePreferences && (
                <button
                  type="button"
                  onClick={() =>
                    applyFilterUpdate((prev) => ({ ...prev, usePreferences: false }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
                >
                  <span>My preferences</span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {filterState.showAdult && (
                <button
                  type="button"
                  onClick={() => applyFilterUpdate((prev) => ({ ...prev, showAdult: false }))}
                  className="inline-flex items-center gap-1.5 rounded-[7px] border border-rose-500/40 bg-rose-500/14 px-2.5 py-1 text-xs font-medium text-rose-200 cursor-pointer"
                >
                  <span>18+ Adult</span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {filterState.hideBookmarked && (
                <button
                  type="button"
                  onClick={() =>
                    applyFilterUpdate((prev) => ({ ...prev, hideBookmarked: false }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
                >
                  <span>Hide bookmarked</span>
                  <X className="h-3 w-3" />
                </button>
              )}

              {filterState.verifiedOnly && (
                <button
                  type="button"
                  onClick={() =>
                    applyFilterUpdate((prev) => ({ ...prev, verifiedOnly: false }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-[7px] border border-emerald-500/40 bg-emerald-500/14 px-2.5 py-1 text-xs font-medium text-emerald-200 cursor-pointer"
                >
                  <span>Verified chapters only</span>
                  <X className="h-3 w-3" />
                </button>
              )}

              <button
                type="button"
                onClick={clearAllFilters}
                className="rounded-[7px] px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground transition-colors cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div />
          )}

          {/* Right: Borderless atsu.moe Timeframe Segmented Control + Sort Label/Select + Subtle View Toggle */}
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            {activeSortMeta.supportsTimeframe && (
              <div
                role="group"
                aria-label="Popularity timeframe"
                className="inline-flex h-[38px] items-center gap-0.5 sm:gap-1"
              >
                {ATSU_TIMEFRAME_OPTIONS.map((tf) => {
                  const active = filterState.timeframe === tf.id;
                  return (
                    <button
                      key={tf.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        applyFilterUpdate((prev) => ({ ...prev, timeframe: tf.id }))
                      }
                      className={`h-[34px] rounded-[6px] px-2.5 text-xs sm:text-sm transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--surface-2)] font-medium text-foreground shadow-sm"
                          : "text-[var(--text-secondary)] hover:text-foreground"
                      }`}
                    >
                      <span className="hidden sm:inline">{tf.desktopLabel}</span>
                      <span className="sm:hidden">{tf.mobileLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeSortMeta.supportsSeed && (
              <button
                type="button"
                onClick={() =>
                  applyFilterUpdate((prev) => ({
                    ...prev,
                    randomSeed: Math.floor(100_000 + Math.random() * 900_000),
                  }))
                }
                className="inline-flex h-[34px] items-center gap-1.5 rounded-[6px] bg-[var(--surface-2)] px-2.5 text-xs sm:text-sm font-medium text-foreground hover:opacity-90 cursor-pointer"
                title="Shuffle random seed"
              >
                <Shuffle className="h-3.5 w-3.5 text-primary" />
                <span>Shuffle</span>
              </button>
            )}

            {/* Exact atsu.moe Sort Label + Overlaid Native <select> (17 Sorts) */}
            <label className="group relative inline-flex h-[34px] items-center gap-2 rounded-[6px] px-2 text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors cursor-pointer">
              <span>{activeSortMeta.label}</span>
              <AtsuBarsSortIcon className="h-3.5 w-3.5 opacity-85 group-hover:opacity-100" />
              <select
                aria-label="Sort series by"
                data-testid="explore-sort-select"
                value={filterState.sortBy}
                onChange={(e) =>
                  applyFilterUpdate((prev) => ({
                    ...prev,
                    sortBy: e.target.value as AtsuSortKey,
                  }))
                }
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 bg-[var(--surface-1)] text-foreground"
              >
                <optgroup label="Search &amp; Catalog Sorts">
                  {ATSU_SORT_OPTIONS.filter((o) => o.group === "search").map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Discovery &amp; Curated Feeds">
                  {ATSU_SORT_OPTIONS.filter((o) => o.group === "curated").map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>

            {/* Compact View & Pagination Switcher (hidden on narrow mobile to keep 1D/1W/1M/All + Popularity on 1 clean line) */}
            <div
              role="group"
              aria-label="Display view mode"
              className="hidden md:inline-flex items-center rounded-[8px] border border-[var(--border)]/70 bg-[var(--surface-2)]/60 p-0.5"
            >
              <button
                type="button"
                aria-label="Cover Poster Grid"
                aria-pressed={viewMode === "poster"}
                title="Poster Cover Grid"
                onClick={() => {
                  setViewMode("poster");
                  try {
                    localStorage.setItem("vnr_browse_view", "poster");
                  } catch {}
                }}
                className={`grid h-7 w-7 place-items-center rounded-[6px] transition-colors cursor-pointer ${
                  viewMode === "poster"
                    ? "bg-[var(--surface-1)] text-foreground shadow-sm"
                    : "text-[var(--text-muted)] hover:text-foreground"
                }`}
              >
                <Grid2x2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Detailed Card Grid"
                aria-pressed={viewMode === "classic"}
                title="Detailed Card Grid"
                onClick={() => {
                  setViewMode("classic");
                  try {
                    localStorage.setItem("vnr_browse_view", "classic");
                  } catch {}
                }}
                className={`grid h-7 w-7 place-items-center rounded-[6px] transition-colors cursor-pointer ${
                  viewMode === "classic"
                    ? "bg-[var(--surface-1)] text-foreground shadow-sm"
                    : "text-[var(--text-muted)] hover:text-foreground"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Detailed List View"
                aria-pressed={viewMode === "list"}
                title="Detailed List View"
                onClick={() => {
                  setViewMode("list");
                  try {
                    localStorage.setItem("vnr_browse_view", "list");
                  } catch {}
                }}
                className={`grid h-7 w-7 place-items-center rounded-[6px] transition-colors cursor-pointer ${
                  viewMode === "list"
                    ? "bg-[var(--surface-1)] text-foreground shadow-sm"
                    : "text-[var(--text-muted)] hover:text-foreground"
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <span
                role="separator"
                aria-orientation="vertical"
                className="mx-0.5 h-4 w-px bg-[var(--border)]"
              />
              <button
                type="button"
                aria-label={
                  browseMode === "infinite"
                    ? "Switch to numbered pages"
                    : "Switch to infinite scroll"
                }
                aria-pressed={browseMode === "paged"}
                title={
                  browseMode === "infinite"
                    ? "Infinite scroll active (click for pages)"
                    : "Numbered pages active (click for infinite scroll)"
                }
                onClick={() => {
                  const next = browseMode === "infinite" ? "paged" : "infinite";
                  setBrowseMode(next);
                  try {
                    localStorage.setItem("vnr_browse_mode", next);
                  } catch {}
                }}
                className="grid h-7 w-7 place-items-center rounded-[6px] text-[var(--text-muted)] hover:text-foreground transition-colors cursor-pointer"
              >
                {browseMode === "infinite" ? (
                  <InfinityIcon className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Layers className="h-3.5 w-3.5 text-primary" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ── 3. Results Grid / List / Empty & Error States ─────────────────── */}
        {catalogQuery.isError ? (
          <div
            role="alert"
            className="mx-auto my-10 max-w-lg space-y-3 rounded-2xl border border-destructive/35 bg-[var(--surface-1)] p-10 text-center"
          >
            <h2 className="text-base font-bold text-foreground">Unable to load catalog</h2>
            <p className="text-xs text-[var(--text-muted)]">
              A network or database timeout occurred while loading series.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => void catalogQuery.refetch()}
              className="cursor-pointer"
            >
              Retry
            </Button>
          </div>
        ) : !catalogQuery.isLoading && totalItems === 0 ? (
          <div
            data-testid={hasAnyActiveFilter ? "browse-no-results" : "browse-empty-catalog"}
            className="mx-auto my-12 max-w-lg space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-10 text-center"
          >
            <BookOpen className="mx-auto h-9 w-9 text-[var(--text-muted)]" />
            <h2 className="text-base font-bold text-foreground">
              {filterState.types.length === 1 &&
              filterState.types[0] === "novel" &&
              !filterState.search
                ? "No light novels published yet"
                : "No items match the selected filters."}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {filterState.types.length === 1 &&
              filterState.types[0] === "novel" &&
              !filterState.search
                ? "Light novels are coming soon to MommyScans. Clear filters to browse active Manhwa, Manga, and Manhua."
                : "Try broadening your search, unchecking excluded genres/tags, or clearing active filters."}
            </p>
            {hasAnyActiveFilter && (
              <div className="pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearAllFilters}
                  className="cursor-pointer"
                >
                  Clear filters
                </Button>
              </div>
            )}
          </div>
        ) : viewMode === "poster" ? (
          catalogQuery.isLoading ? (
            <div className="grid gap-3 sm:gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,138px),1fr))] sm:[grid-template-columns:repeat(auto-fill,minmax(164px,1fr))]">
              {Array.from({ length: 18 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="aspect-[215/323] w-full rounded-[8px] shimmer-dark" />
                  <div className="h-3.5 w-3/4 rounded shimmer-dark" />
                </div>
              ))}
            </div>
          ) : (
            <div
              data-testid="explore-poster-grid"
              onClickCapture={persistBrowseScrollState}
              className="grid gap-3 sm:gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,138px),1fr))] sm:[grid-template-columns:repeat(auto-fill,minmax(164px,1fr))]"
            >
              {visibleSeries.map((s: any, idx: number) => (
                <AtsuExplorePosterCard
                  key={s.id}
                  series={s}
                  priority={idx < 4}
                  isBookmarked={
                    combinedBookmarkedIds.has(String(s.id)) ||
                    (Boolean(s.slug) && guestBookmarkedSlugs.has(String(s.slug)))
                  }
                  onToggleBookmark={handleToggleQuickBookmark}
                />
              ))}
            </div>
          )
        ) : viewMode === "classic" ? (
          <SeriesGrid
            items={visibleSeries}
            loading={catalogQuery.isLoading}
            emptyMessage="No items match the selected filters."
            showRank={filterState.sortBy === "popularity" || filterState.sortBy === "topRated"}
            rankOffset={rankOffset}
          />
        ) : (
          <SeriesList
            items={visibleSeries}
            loading={catalogQuery.isLoading}
            rankOffset={rankOffset}
          />
        )}

        {/* ── 4. Pagination / Infinite Scroll Sentinel ──────────────────────── */}
        {!catalogQuery.isLoading && !catalogQuery.isError && totalItems > 0 && (
          browseMode === "paged" ? (
            <SectionPagination
              currentPage={activePage}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={(p) => {
                setCurrentPage(p);
                commitStateToUrl(filterStateRef.current, { historyMode: "push", page: p });
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              itemLabel="series"
              accentColor="#8B5CF6"
            />
          ) : infiniteCount < totalItems ? (
            <div
              ref={sentinelRef}
              className="mt-8 flex flex-col items-center justify-center gap-3 py-6"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>
                  Loading more series ({Math.min(infiniteCount, totalItems)} of {totalItems})…
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setInfiniteCount((prev) => Math.min(prev + pageSize, totalItems))
                }
                className="h-8 text-xs cursor-pointer"
              >
                Load more
              </Button>
            </div>
          ) : totalItems > 12 ? (
            <div className="mt-10 flex items-center justify-between border-t border-[var(--border)]/40 pt-5 text-xs text-[var(--text-muted)]">
              <span>All {totalItems} matching series loaded</span>
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-foreground cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                <span>Back to top</span>
              </button>
            </div>
          ) : null
        )}
      </div>
    </div>
  );
}

export default function BrowsePage({
  initialData,
  initialQuery,
}: {
  initialData?: BrowseInitialData;
  initialQuery?: Record<string, string>;
}) {
  return <BrowsePageContent initialData={initialData} initialQuery={initialQuery} />;
}
