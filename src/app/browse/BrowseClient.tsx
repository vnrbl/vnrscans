"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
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
  Minus,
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { PageKineticLoader } from "@/components/ui/kinetic-text-loader";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { useAuth } from "@/hooks/useAuth";
import { getDemoBrowseInitialData } from "@/data/demo-catalog";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { canonicalScanlationGroup } from "@/lib/import-source-utils";
import {
  buildSeriesSearchOrFilter,
  prepareSearchInput,
  rankSeriesResults,
} from "@/lib/search-utils";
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

const DEFAULT_PAGE_SIZE = 30;

function useGridPageSize(viewMode: BrowseViewMode) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    const calc = () => {
      const w = window.innerWidth;
      if (viewMode === "poster") {
        // 6 cols on xl (6*5=30), 5 cols on lg (5*6=30), 4 cols on sm/md (4*7=28), 2 cols mobile (2*12=24)
        if (w >= 1024) setPageSize(30);
        else if (w >= 640) setPageSize(28);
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
 * Accessible Tri-State Checkbox Row:
 * 1st click -> Include (+), 2nd click -> Exclude (-), 3rd click -> Clear (Neutral).
 */
function TriStateOptionButton({
  label,
  state,
  onCycle,
  localCount = 0,
  globalCount,
}: {
  label: string;
  state: TriState;
  onCycle: () => void;
  localCount?: number;
  globalCount?: number;
}) {
  const stateLabel =
    state === "include" ? "Included" : state === "exclude" ? "Excluded" : "Not selected";

  return (
    <button
      type="button"
      onClick={onCycle}
      aria-label={`${label} (${stateLabel})`}
      data-tristate={state}
      className={`group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
        state === "include"
          ? "bg-primary/15 text-foreground font-semibold"
          : state === "exclude"
            ? "bg-rose-500/12 text-rose-300 font-medium"
            : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden="true"
          className={`grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border transition-colors ${
            state === "include"
              ? "border-primary bg-primary text-primary-foreground"
              : state === "exclude"
                ? "border-rose-400 bg-rose-500 text-white"
                : "border-[var(--border)] bg-[var(--surface-2)]/60 group-hover:border-[var(--text-muted)]"
          }`}
        >
          {state === "include" ? (
            <Check className="h-3 w-3 stroke-[2.75]" />
          ) : state === "exclude" ? (
            <Minus className="h-3 w-3 stroke-[2.75]" />
          ) : null}
        </span>
        <span className={`truncate ${state === "exclude" ? "line-through opacity-85" : ""}`}>
          {label}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums">
        {localCount > 0 && (
          <span
            title={`${localCount} series on MommyScans`}
            className="rounded bg-primary/18 px-1.5 py-0.5 font-semibold text-primary"
          >
            {localCount}
          </span>
        )}
        {globalCount != null && localCount === 0 && (
          <span className="text-[var(--text-muted)] opacity-75">
            {globalCount.toLocaleString()}
          </span>
        )}
      </span>
    </button>
  );
}

/**
 * Dual-thumb native `<input type="range">` release year slider (1970–2027),
 * built according to Modern Web Guidance `slider` accessibility & cross-browser rules.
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
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/55 px-3 py-2.5">
      <div className="flex items-center gap-3">
        <span className="w-10 shrink-0 font-mono text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
          {minYear}
        </span>

        <div className="relative flex h-6 flex-1 items-center">
          {/* Base track */}
          <div className="h-1.5 w-full rounded-full bg-[var(--border)]" />
          {/* Active range fill */}
          <div
            className="pointer-events-none absolute h-1.5 rounded-full bg-primary"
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

        <span className="w-10 shrink-0 text-right font-mono text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
          {maxYear}
        </span>
      </div>
    </div>
  );
}

/**
 * 20-Category, 6,249-Tag Searchable Tri-State Picker matching `https://atsu.moe/explore`.
 */
function CategorizedTagsPicker({
  categories,
  isLoading,
  showAdult,
  includeSet,
  excludeSet,
  localTagCounts,
  onCycleTag,
}: {
  categories: AtsuCategoryGroupPayload[];
  isLoading: boolean;
  showAdult: boolean;
  includeSet: Set<string>;
  excludeSet: Set<string>;
  localTagCounts: Map<string, number>;
  onCycleTag: (slug: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [onlyInCatalog, setOnlyInCatalog] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>("all");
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

        // Exact atsu.moe adult gating: when Show Adult Content is OFF, hide adult-only tags (safeCount === 0) unless selected or present on a safe catalog series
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
  }, [categories, activeCategory, showAdult, onlyInCatalog, q, includeSet, excludeSet, localTagCounts]);

  const totalMatchingTags = useMemo(
    () => preparedGroups.reduce((sum, g) => sum + g.visibleTags.length, 0),
    [preparedGroups]
  );

  return (
    <div className="space-y-3">
      {/* Top Search & Quick Controls */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search across ${totalMatchingTags.toLocaleString()} tags in 20 categories...`}
            aria-label="Search tags"
            className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] pl-9 pr-8 text-xs text-foreground placeholder:text-[var(--text-muted)] focus:border-primary focus:outline-none"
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

        <div className="flex items-center gap-2">
          <select
            value={activeCategory}
            onChange={(e) => setActiveCategory(e.target.value)}
            aria-label="Jump to tag category"
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All 20 Categories</option>
            {ATSU_TAG_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyInCatalog((v) => !v)}
            aria-pressed={onlyInCatalog}
            className={`h-9 shrink-0 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
              onlyInCatalog
                ? "border-primary bg-primary/15 text-foreground"
                : "border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--text-secondary)] hover:text-foreground"
            }`}
            title="Show only tags currently linked to MommyScans series"
          >
            In Catalog
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-0.5">
        <span>
          Click once to <strong className="text-foreground">include (+)</strong>, twice to{" "}
          <strong className="text-rose-300">exclude (−)</strong>, third time to clear.
        </span>
        <span className="font-mono tabular-nums">
          {preparedGroups.length} {preparedGroups.length === 1 ? "group" : "groups"} ·{" "}
          {totalMatchingTags.toLocaleString()} tags
        </span>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading 6,249 categorized tags…</span>
        </div>
      ) : preparedGroups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] py-8 text-center text-xs text-[var(--text-muted)]">
          No tags matched &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="max-h-[56vh] space-y-5 overflow-y-auto pr-1">
          {preparedGroups.map((grp) => {
            const defaultVisible = q ? 24 : 8;
            const limit = expandedCounts[grp.group] ?? defaultVisible;
            const sliced = grp.visibleTags.slice(0, limit);
            const remaining = grp.visibleTags.length - sliced.length;

            return (
              <section key={grp.group} className="space-y-1.5">
                <div className="flex items-center justify-between border-b border-[var(--border)]/50 pb-1">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    {grp.group}
                  </h4>
                  <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                    {grp.visibleTags.length.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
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
                        [grp.group]: (prev[grp.group] ?? defaultVisible) + 40,
                      }))
                    }
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] underline decoration-[var(--border)] underline-offset-4 hover:text-foreground cursor-pointer"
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
}: {
  series: any;
  isBookmarked: boolean;
  onToggleBookmark: (series: any) => void;
}) {
  const badge = getTypeBadgeColor(series.type);
  const rawScore = Number(series.rating_average || 0);
  // Display score on a clean 10-point scale matching atsu.moe (if stored on 5-pt legacy scale <=5 and >0, keep raw stored number as MommyScans ratings table uses 0.5-10)
  const displayScore = rawScore > 0 ? Number(rawScore.toFixed(1)).toString() : null;
  const viewsText = formatCompactCount(series.view_count);

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[215/323] w-full overflow-hidden rounded-lg border border-[var(--border)]/60 bg-neutral-950 shadow-sm transition-transform duration-200 group-hover:-translate-y-0.5">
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
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        </IntentLink>

        {/* Top-Right Quick Bookmark & Info Actions */}
        <div
          className={`absolute right-2 top-2 z-10 flex items-center gap-1 transition-opacity ${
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

        {/* Bottom-Left Segmented atsu.moe Pill Strip: [Type | ★ Score | 👁 Views] */}
        <div
          data-dark-overlay
          className="pointer-events-none absolute bottom-2 left-2 z-10 inline-flex max-w-[calc(100%-1rem)] items-center overflow-hidden rounded-md shadow-[0_1px_4px_rgba(0,0,0,0.55)] text-[10.5px] font-bold leading-none text-white tabular-nums"
        >
          <span
            className="px-1.5 py-1 tracking-tight text-white"
            style={{ backgroundColor: badge.bg }}
          >
            {badge.label}
          </span>

          {displayScore && (
            <span
              className="inline-flex items-center gap-0.5 px-1.5 py-1 text-amber-100"
              style={{ backgroundColor: "rgba(128, 94, 3, 0.94)" }}
            >
              <Star className="h-2.5 w-2.5 fill-amber-300 text-amber-300" />
              <span>{displayScore}</span>
            </span>
          )}

          <span
            className="inline-flex items-center gap-0.5 px-1.5 py-1 text-slate-100"
            style={{ backgroundColor: "rgba(30, 41, 59, 0.92)" }}
          >
            <Eye className="h-2.5 w-2.5 opacity-85" />
            <span>{viewsText}</span>
          </span>
        </div>
      </div>

      <IntentLink
        href={`/title/${series.slug}`}
        className="mt-1.5 line-clamp-2 text-xs sm:text-sm font-medium leading-snug text-foreground transition-colors group-hover:text-primary"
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
                {s.rating_average && Number(s.rating_average) > 0 && (
                  <div className="flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300 font-bold tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    <span>{Number(s.rating_average).toFixed(1)}</span>
                  </div>
                )}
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
                {s.chapter_count != null && s.chapter_count > 0 && (
                  <span className="flex items-center gap-1 text-[var(--text-secondary)]">
                    <BookOpen className="h-3.5 w-3.5 text-primary" />
                    <span>{s.chapter_count} chs</span>
                  </span>
                )}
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

function BrowsePageContent({ initialData }: { initialData?: BrowseInitialData }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { settings } = useReaderSettings();
  const router = useRouter();
  const searchParams = useSearchParams();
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

  // Lookup maps from numeric atsu.moe ID -> canonical slug so `?genres=39.37&tags=248` URLs also work!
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
      Array.from(
        new Set(tokens.map((tok) => atsuIdMaps.genreIdToSlug.get(tok) || tok))
      ),
    [atsuIdMaps.genreIdToSlug]
  );

  const resolveTagTokens = useCallback(
    (tokens: string[]) =>
      Array.from(
        new Set(tokens.map((tok) => atsuIdMaps.tagIdToSlug.get(tok) || tok))
      ),
    [atsuIdMaps.tagIdToSlug]
  );

  // Parse initial state from URL (supporting both atsu.moe query keys and MommyScans legacy keys)
  const parseUrlState = useCallback((): ExploreFilterState => {
    const search = searchParams.get("search") || searchParams.get("q") || "";
    const incG = parseDotOrCommaParam(
      searchParams.get("genres") || searchParams.get("genre")
    );
    const excG = parseDotOrCommaParam(searchParams.get("excludeGenres"));
    const incT = parseDotOrCommaParam(
      searchParams.get("tags") || searchParams.get("tag")
    );
    const excT = parseDotOrCommaParam(searchParams.get("excludeTags"));

    const types = parseDotOrCommaParam(
      searchParams.get("types") || searchParams.get("type")
    );
    const mediums = parseDotOrCommaParam(searchParams.get("mediums"));
    const rawStatuses = parseDotOrCommaParam(searchParams.get("status")).filter(
      (s) => s !== "all"
    );

    let minYear = EXPLORE_MIN_YEAR;
    let maxYear = EXPLORE_MAX_YEAR;
    const yearsDot = parseDotOrCommaParam(searchParams.get("years"))
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= EXPLORE_MIN_YEAR && n <= EXPLORE_MAX_YEAR);
    if (yearsDot.length > 0) {
      minYear = Math.min(...yearsDot);
      maxYear = Math.max(...yearsDot);
    } else {
      const minY = Number(searchParams.get("minYear"));
      const maxY = Number(searchParams.get("maxYear"));
      if (Number.isInteger(minY) && minY >= EXPLORE_MIN_YEAR && minY <= EXPLORE_MAX_YEAR) {
        minYear = minY;
      }
      if (Number.isInteger(maxY) && maxY >= minYear && maxY <= EXPLORE_MAX_YEAR) {
        maxYear = maxY;
      }
    }

    const minChRaw = searchParams.get("minChapters");
    const maxChRaw = searchParams.get("maxChapters");
    const minChapters =
      minChRaw != null && minChRaw !== "" && Number.isFinite(Number(minChRaw))
        ? Math.max(0, Number(minChRaw))
        : null;
    const maxChapters =
      maxChRaw != null && maxChRaw !== "" && Number.isFinite(Number(maxChRaw))
        ? Math.max(0, Number(maxChRaw))
        : null;

    const legacyRating = (searchParams.get("rating") || "").toLowerCase();
    const showAdult =
      searchParams.get("showAdult") === "true" ||
      legacyRating === "nsfw" ||
      legacyRating === "pornographic";

    const hideBookmarked = searchParams.get("hideBookmarked") === "true";
    const usePreferences = searchParams.get("prefs") === "true";

    const sortBy = normalizeExploreSort(
      searchParams.get("sortBy") || searchParams.get("sort")
    );

    const rawTf = (
      searchParams.get("timeframe") ||
      searchParams.get("duration") ||
      "all"
    ).toLowerCase();
    const timeframe: ExploreTimeframe =
      rawTf === "daily" || rawTf === "day"
        ? "daily"
        : rawTf === "weekly" || rawTf === "week"
          ? "weekly"
          : rawTf === "monthly" || rawTf === "month"
            ? "monthly"
            : "all";

    const seedRaw = Number(searchParams.get("seed"));
    const randomSeed = Number.isInteger(seedRaw) && seedRaw > 0 ? seedRaw : 774281;
    const groupFilter = searchParams.get("group") || "";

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
      usePreferences,
      sortBy,
      timeframe,
      randomSeed,
      groupFilter,
    };
  }, [searchParams, resolveGenreTokens, resolveTagTokens]);

  const [filterState, setFilterState] = useState<ExploreFilterState>(parseUrlState);
  const filterStateRef = useRef<ExploreFilterState>(filterState);
  filterStateRef.current = filterState;
  const lastCommittedQsRef = useRef<string | null>(null);
  const [searchInput, setSearchInput] = useState(filterState.search);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileTagsExpanded, setMobileTagsExpanded] = useState(false);
  const [viewMode, setViewMode] = useState<BrowseViewMode>("poster");
  const [browseMode, setBrowseMode] = useState<"infinite" | "paged">("infinite");

  // Re-sync state only when URL changes externally (e.g., sidebar navigation `/browse?type=manhwa` or browser Back/Forward)
  useEffect(() => {
    const incomingQs = searchParams.toString();
    if (lastCommittedQsRef.current !== null && incomingQs === lastCommittedQsRef.current) {
      lastCommittedQsRef.current = null;
      return;
    }
    if (lastCommittedQsRef.current !== null) {
      // Ignore intermediate async router.replace flush while a newer state is already committed
      return;
    }
    const next = parseUrlState();
    setFilterState(next);
    filterStateRef.current = next;
    setSearchInput(next.search);
  }, [parseUrlState, searchParams]);

  // Hydrate persisted view/scroll mode preferences
  useEffect(() => {
    try {
      const savedMode = localStorage.getItem("vnr_browse_mode");
      if (savedMode === "infinite" || savedMode === "paged") {
        setBrowseMode(savedMode);
      }
      const savedView = localStorage.getItem("vnr_browse_view") as BrowseViewMode | null;
      if (savedView === "poster" || savedView === "classic" || savedView === "list") {
        setViewMode(savedView);
      }
    } catch {}
  }, []);

  const pageSize = useGridPageSize(viewMode);
  const urlPage = parseInt(searchParams.get("page") || "1", 10);
  const [currentPage, setCurrentPage] = useState<number>(
    Number.isNaN(urlPage) || urlPage < 1 ? 1 : urlPage
  );
  const [infiniteCount, setInfiniteCount] = useState<number>(DEFAULT_PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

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

  // Serialize ExploreFilterState cleanly to URL query params
  const commitStateToUrl = useCallback(
    (next: ExploreFilterState) => {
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
      if (next.usePreferences) params.set("prefs", "true");
      if (next.sortBy !== "popularity") params.set("sortBy", next.sortBy);
      if (next.timeframe !== "all") params.set("timeframe", next.timeframe);
      if (next.sortBy === "random") params.set("seed", String(next.randomSeed));
      if (next.groupFilter) params.set("group", next.groupFilter);

      const qs = params.toString();
      lastCommittedQsRef.current = qs;
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router]
  );

  const applyFilterUpdate = useCallback(
    (updater: (prev: ExploreFilterState) => ExploreFilterState) => {
      const next = updater(filterStateRef.current);
      filterStateRef.current = next;
      setFilterState(next);
      commitStateToUrl(next);
      setCurrentPage(1);
      setInfiniteCount(pageSize);
    },
    [commitStateToUrl, pageSize]
  );

  // Debounce search input -> filterState.search (220ms)
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === filterState.search.trim()) return;
    const t = setTimeout(() => {
      applyFilterUpdate((prev) => ({ ...prev, search: trimmed }));
    }, 220);
    return () => clearTimeout(t);
  }, [searchInput, filterState.search, applyFilterUpdate]);

  // Tri-state cycle helpers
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
      usePreferences: false,
      sortBy: filterState.sortBy,
      timeframe: filterState.timeframe,
      randomSeed: filterState.randomSeed,
      groupFilter: "",
    };
    setFilterState(clean);
    commitStateToUrl(clean);
    setCurrentPage(1);
    setInfiniteCount(pageSize);
  }, [commitStateToUrl, filterState.randomSeed, filterState.sortBy, filterState.timeframe, pageSize]);

  // Fetch base catalog series pool (fast single query + server initialData hydration)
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
          "id,slug,title,alternative_titles,description,cover_url,type,rating_average,status,author,artist,release_year,created_at,updated_at,view_count,content_rating,chapter_count,series_genres(genre:genres(id,name,slug)),series_tags(tag:tags(id,name,slug))"
        )
        .eq("is_hidden", false);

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

      const { data: chapters } = await supabase
        .from("chapters")
        .select("series_id,chapter_number")
        .in(
          "series_id",
          fetchedSeries.map((s: any) => s.id)
        )
        .eq("status", "published")
        .abortSignal(signal);

      const uniqueChaptersBySeries = new Map<string, Set<number>>();
      (chapters ?? []).forEach((ch: any) => {
        const set = uniqueChaptersBySeries.get(ch.series_id) ?? new Set<number>();
        set.add(Math.floor(Number(ch.chapter_number)));
        uniqueChaptersBySeries.set(ch.series_id, set);
      });

      return fetchedSeries.map((s: any) => {
        const actualCount = uniqueChaptersBySeries.get(s.id)?.size ?? 0;
        return {
          ...s,
          chapter_count: actualCount > 0 ? actualCount : (s.chapter_count ?? 0),
        };
      });
    },
  });

  // Fetch aggregate engagement metrics for curated sorts (Most Bookmarked, Most Talked About, Most Polarizing)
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

  // User bookmarked series IDs & slugs (powers quick Bookmark button + Hide Bookmarked filter)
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

  // Live MommyScans series counts per Genre & per Tag (including synonym expansion)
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

    // Merge canonical 6,249-tag categories with any custom admin-created tags from initialData.tags
    const baseCats = taxonomyQuery.data?.categories || [];
    const seenSlugs = new Set<string>();
    const clonedCats: AtsuCategoryGroupPayload[] = baseCats.map((c) => {
      for (const tup of c.tags) seenSlugs.add(tup[1]);
      return {
        ...c,
        tags: [...c.tags],
      };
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

  // Execute search, tri-state filtering, preference gating, and 17-mode sorting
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

    // Apply search matching across title, alt titles, author, artist, genres & single-typo fuzzy rank
    const searchRanked = rankSeriesResults(afterFilters, preparedSearch);
    return searchRanked;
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

  // Infinite scroll IntersectionObserver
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

  // Visible canonical genres (18 safe when showAdult is OFF, all 21 when showAdult is ON)
  const visibleGenres: AtsuGenreDef[] = useMemo(
    () =>
      ATSU_CANONICAL_GENRES.filter(
        (g) =>
          filterState.showAdult ||
          g.adult === 0 ||
          includeGenreSet.has(g.slug) ||
          excludeGenreSet.has(g.slug)
      ),
    [excludeGenreSet, filterState.showAdult, includeGenreSet]
  );

  const activeSortMeta =
    ATSU_SORT_OPTIONS.find((o) => o.id === filterState.sortBy) || ATSU_SORT_OPTIONS[0];

  const hasAdvancedActive =
    filterState.usePreferences ||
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

  // Shared Advanced Filters Body (rendered inside Popover on Desktop and Bottom Sheet on Mobile)
  const renderAdvancedFiltersFields = (includeMobileOnlyFields: boolean) => (
    <div className="space-y-4">
      <label className="flex items-center gap-2.5 text-xs font-medium text-foreground cursor-pointer select-none">
        <input
          type="checkbox"
          checked={filterState.usePreferences}
          onChange={(e) =>
            applyFilterUpdate((prev) => ({
              ...prev,
              usePreferences: e.target.checked,
            }))
          }
          className="h-4 w-4 rounded border-[var(--border)] accent-primary cursor-pointer"
        />
        <span>Use my preferences</span>
      </label>

      {includeMobileOnlyFields && (
        <div>
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Type
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ATSU_TYPE_OPTIONS.map((t) => {
              const active = filterState.types.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleBinaryItem("types", t.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-primary bg-primary/18 text-foreground font-semibold"
                      : "border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--text-secondary)] hover:text-foreground"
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
        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Format
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ATSU_FORMAT_OPTIONS.map((f) => {
            const active = filterState.mediums.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleBinaryItem("mediums", f.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-primary bg-primary/18 text-foreground font-semibold"
                    : "border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--text-secondary)] hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Publishing Status
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ATSU_STATUS_OPTIONS.map((st) => {
            const active = filterState.statuses.includes(st.id);
            return (
              <button
                key={st.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleBinaryItem("statuses", st.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-primary bg-primary/18 text-foreground font-semibold"
                    : "border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--text-secondary)] hover:text-foreground"
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
      </div>

      {includeMobileOnlyFields && (
        <div>
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Tags (20 Categories · 6,249 Tags)
          </div>
          <button
            type="button"
            onClick={() => setMobileTagsExpanded((v) => !v)}
            aria-expanded={mobileTagsExpanded}
            className="flex h-10 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 px-3 text-xs font-medium text-foreground cursor-pointer"
          >
            <span>
              {filterState.includeTags.length + filterState.excludeTags.length > 0
                ? `Tags (+${filterState.includeTags.length} / -${filterState.excludeTags.length})`
                : "Tags"}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[var(--text-muted)] transition-transform ${
                mobileTagsExpanded ? "rotate-180" : ""
              }`}
            />
          </button>
          {mobileTagsExpanded && (
            <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3">
              <CategorizedTagsPicker
                categories={mergedCategories}
                isLoading={taxonomyQuery.isLoading}
                showAdult={filterState.showAdult}
                includeSet={includeTagSet}
                excludeSet={excludeTagSet}
                localTagCounts={localTagCounts}
                onCycleTag={cycleTag}
              />
            </div>
          )}
        </div>
      )}

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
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
              className="text-[11px] text-primary hover:underline cursor-pointer"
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
        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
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
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/65 px-3 text-xs text-foreground placeholder:text-[var(--text-muted)] focus:border-primary focus:outline-none tabular-nums"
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
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/65 px-3 text-xs text-foreground placeholder:text-[var(--text-muted)] focus:border-primary focus:outline-none tabular-nums"
          />
        </div>
      </div>

      <div className="space-y-2.5 border-t border-[var(--border)]/50 pt-3">
        <label className="flex items-center gap-2.5 text-xs font-medium text-foreground cursor-pointer select-none">
          <input
            type="checkbox"
            checked={filterState.showAdult}
            onChange={(e) =>
              applyFilterUpdate((prev) => ({
                ...prev,
                showAdult: e.target.checked,
              }))
            }
            className="h-4 w-4 rounded border-[var(--border)] accent-primary cursor-pointer"
          />
          <span>Show Adult Content</span>
        </label>

        <label className="flex items-center gap-2.5 text-xs font-medium text-foreground cursor-pointer select-none">
          <input
            type="checkbox"
            checked={filterState.hideBookmarked}
            onChange={(e) =>
              applyFilterUpdate((prev) => ({
                ...prev,
                hideBookmarked: e.target.checked,
              }))
            }
            className="h-4 w-4 rounded border-[var(--border)] accent-primary cursor-pointer"
          />
          <span>Hide Bookmarked</span>
        </label>
      </div>
    </div>
  );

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

  return (
    <div className="min-h-screen bg-background">
      {/*Scoped dual-range thumb rules ensuring both overlaid thumbs remain interactive & keyboard accessible */}
      <style>{`
        .explore-dual-range-thumb::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          pointer-events: auto;
          width: 16px;
          height: 16px;
          border-radius: 9999px;
          background: var(--primary);
          border: 2px solid var(--surface-1);
          box-shadow: 0 1px 4px rgba(0,0,0,0.45);
          cursor: pointer;
        }
        .explore-dual-range-thumb::-moz-range-thumb {
          pointer-events: auto;
          width: 16px;
          height: 16px;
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

      <div className="container mx-auto px-4 py-6 sm:px-6 md:px-8 lg:px-10 xl:px-12">
        {/* ── 1. atsu.moe Explore 2-Row Filter Bar ──────────────────────────── */}
        <section aria-label="Explore catalog filters" className="mb-4 space-y-3">
          {/* Row 1: SEARCH | GENRES | TAGS (Desktop 3 cols; Mobile: Search full-width + [Genres | Advanced]) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* SEARCH */}
            <search className="block">
              <label
                htmlFor="explore-search-input"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Search
              </label>
              <div className="relative">
                <input
                  id="explore-search-input"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search series..."
                  aria-label="Search series"
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] pl-3.5 pr-9 text-sm text-foreground placeholder:text-[var(--text-muted)] focus:border-primary focus:outline-none transition-colors"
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
                  <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                )}
              </div>
            </search>

            {/* GENRES (21 Canonical atsu.moe Genres, Tri-State 3-Column Grid) */}
            <div className="flex items-end gap-2 sm:block">
              <div className="min-w-0 flex-1">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Genres
                </span>
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      data-testid="explore-genres-trigger"
                      className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 text-sm text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                    >
                      <span
                        className={`truncate ${
                          filterState.includeGenres.length + filterState.excludeGenres.length === 0
                            ? "text-[var(--text-muted)]"
                            : "font-medium text-foreground"
                        }`}
                      >
                        {genresTriggerLabel}
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-[min(520px,calc(100vw-1.5rem))] rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-3.5 shadow-2xl"
                  >
                    <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>
                        21 canonical genres · <strong className="text-foreground">+</strong> include
                        / <strong className="text-rose-300">−</strong> exclude
                      </span>
                      {filterState.includeGenres.length + filterState.excludeGenres.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            applyFilterUpdate((prev) => ({
                              ...prev,
                              includeGenres: [],
                              excludeGenres: [],
                            }))
                          }
                          className="text-primary hover:underline cursor-pointer"
                        >
                          Reset genres
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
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
                  </PopoverContent>
                </Popover>
              </div>

              {/* Mobile-only (<640px) Advanced Filters Trigger beside Genres */}
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open Advanced Filters"
                data-testid="explore-mobile-advanced-trigger"
                className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] text-foreground hover:bg-[var(--surface-2)] sm:hidden cursor-pointer"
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

            {/* TAGS (Desktop sm+: 20 Categories · 6,249 Tags Searchable Tri-State Popover) */}
            <div className="hidden sm:block">
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Tags
              </span>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="explore-tags-trigger"
                    className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 text-sm text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                  >
                    <span
                      className={`truncate ${
                        filterState.includeTags.length + filterState.excludeTags.length === 0
                          ? "text-[var(--text-muted)]"
                          : "font-medium text-foreground"
                      }`}
                    >
                      {tagsTriggerLabel}
                    </span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="w-[min(960px,calc(100vw-2rem))] rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 shadow-2xl"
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
          </div>

          {/* Row 2 (Desktop sm+): TYPE | PUBLISHING STATUS | [Advanced Filters Popover] */}
          <div className="hidden sm:grid sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:gap-3">
            {/* TYPE */}
            <div>
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Type
              </span>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="explore-types-trigger"
                    className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 text-sm text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                  >
                    <span
                      className={`truncate ${
                        filterState.types.length === 0
                          ? "text-[var(--text-muted)]"
                          : "font-medium text-foreground"
                      }`}
                    >
                      {typesTriggerLabel}
                    </span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-[260px] rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5 shadow-xl"
                >
                  <div className="grid grid-cols-2 gap-1">
                    {ATSU_TYPE_OPTIONS.map((t) => {
                      const active = filterState.types.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => toggleBinaryItem("types", t.id)}
                          className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? "bg-primary/15 text-foreground font-semibold"
                              : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
                          }`}
                        >
                          <span
                            className={`grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border ${
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-[var(--border)] bg-[var(--surface-2)]/60"
                            }`}
                          >
                            {active && <Check className="h-3 w-3 stroke-[2.75]" />}
                          </span>
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* PUBLISHING STATUS */}
            <div>
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Publishing Status
              </span>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    data-testid="explore-status-trigger"
                    className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 text-sm text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                  >
                    <span
                      className={`truncate ${
                        filterState.statuses.length === 0
                          ? "text-[var(--text-muted)]"
                          : "font-medium text-foreground"
                      }`}
                    >
                      {statusesTriggerLabel}
                    </span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-[240px] rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5 shadow-xl"
                >
                  <div className="space-y-1">
                    {ATSU_STATUS_OPTIONS.map((st) => {
                      const active = filterState.statuses.includes(st.id);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => toggleBinaryItem("statuses", st.id)}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? "bg-primary/15 text-foreground font-semibold"
                              : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground"
                          }`}
                        >
                          <span
                            className={`grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border ${
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-[var(--border)] bg-[var(--surface-2)]/60"
                            }`}
                          >
                            {active && <Check className="h-3 w-3 stroke-[2.75]" />}
                          </span>
                          <span>{st.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* Desktop Advanced Filters Popover Button */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Advanced Filters"
                  title="Advanced Filters"
                  data-testid="explore-advanced-trigger"
                  className="relative grid h-10 w-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  {hasAdvancedActive && (
                    <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-[var(--surface-1)]" />
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-[360px] rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 shadow-2xl"
              >
                {renderAdvancedFiltersFields(false)}
              </PopoverContent>
            </Popover>
          </div>
        </section>

        {/* Mobile (<640px) Bottom-Sheet Advanced Filters Drawer */}
        <Dialog open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
          <DialogContent className="fixed inset-x-0 bottom-0 top-auto max-h-[86vh] w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-t-3xl rounded-b-none border-t border-[var(--border)] bg-[var(--surface-1)] p-5 sm:hidden">
            <DialogHeader className="pb-2 text-left">
              <DialogTitle className="text-base font-bold text-foreground">
                Advanced Filters
              </DialogTitle>
            </DialogHeader>
            {renderAdvancedFiltersFields(true)}
          </DialogContent>
        </Dialog>

        {/* ── 2. Active Filter Chips + Clear Filters Bar ───────────────────── */}
        {hasAnyActiveFilter && (
          <div
            data-testid="explore-active-chips"
            className="mb-4 flex flex-wrap items-center gap-1.5"
          >
            {filterState.groupFilter && (
              <button
                type="button"
                onClick={() => applyFilterUpdate((prev) => ({ ...prev, groupFilter: "" }))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/12 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-primary/20 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/14 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-primary/22 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/14 px-2.5 py-1 text-xs font-medium text-rose-200 hover:bg-rose-500/22 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/14 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-primary/22 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/14 px-2.5 py-1 text-xs font-medium text-rose-200 hover:bg-rose-500/22 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-mono font-medium text-foreground tabular-nums cursor-pointer"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-mono font-medium text-foreground tabular-nums cursor-pointer"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
              >
                <span>My preferences</span>
                <X className="h-3 w-3" />
              </button>
            )}

            {filterState.showAdult && (
              <button
                type="button"
                onClick={() => applyFilterUpdate((prev) => ({ ...prev, showAdult: false }))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/14 px-2.5 py-1 text-xs font-medium text-rose-200 cursor-pointer"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer"
              >
                <span>Hide bookmarked</span>
                <X className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              onClick={clearAllFilters}
              className="ml-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground transition-colors cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        )}

        {/* ── 3. Toolbar Row: Result Count | Timeframe / Shuffle / 17 Sorts / View Modes ── */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
            <strong className="font-semibold text-foreground">{totalItems}</strong>
            <span>{totalItems === 1 ? "series" : "series"}</span>
            {taxonomyQuery.data && (
              <span className="hidden md:inline text-[var(--text-muted)]">
                · {ATSU_CANONICAL_GENRES.length} genres ·{" "}
                {taxonomyQuery.data.totalTags.toLocaleString()} tags ({taxonomyQuery.data.totalCategories} categories)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {/* Conditional Timeframe Segmented Bar (Popularity, Most Bookmarked, Most Talked About) */}
            {activeSortMeta.supportsTimeframe && (
              <div
                role="group"
                aria-label="Popularity timeframe"
                className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-0.5"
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
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--surface-2)] text-foreground font-semibold shadow-sm"
                          : "text-[var(--text-muted)] hover:text-foreground"
                      }`}
                    >
                      <span className="hidden sm:inline">{tf.desktopLabel}</span>
                      <span className="sm:hidden">{tf.mobileLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Conditional Random Shuffle Button */}
            {activeSortMeta.supportsSeed && (
              <button
                type="button"
                onClick={() =>
                  applyFilterUpdate((prev) => ({
                    ...prev,
                    randomSeed: Math.floor(100_000 + Math.random() * 900_000),
                  }))
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 text-xs font-semibold text-foreground hover:bg-[var(--surface-2)] cursor-pointer"
                title="Shuffle random seed"
              >
                <Shuffle className="h-3.5 w-3.5 text-primary" />
                <span>Shuffle</span>
              </button>
            )}

            {/* All 17 atsu.moe Sort Options */}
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
              className="h-8 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 text-xs font-semibold text-foreground focus:border-primary focus:outline-none cursor-pointer"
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

            {/* Infinite vs Paged Switcher */}
            <div
              role="group"
              aria-label="Pagination mode"
              className="hidden sm:inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-0.5"
            >
              <button
                type="button"
                aria-pressed={browseMode === "infinite"}
                onClick={() => {
                  setBrowseMode("infinite");
                  try {
                    localStorage.setItem("vnr_browse_mode", "infinite");
                  } catch {}
                }}
                title="Infinite scroll (atsu.moe default)"
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  browseMode === "infinite"
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "text-[var(--text-muted)] hover:text-foreground"
                }`}
              >
                <InfinityIcon className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-pressed={browseMode === "paged"}
                onClick={() => {
                  setBrowseMode("paged");
                  try {
                    localStorage.setItem("vnr_browse_mode", "paged");
                  } catch {}
                }}
                title="Numbered pages"
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  browseMode === "paged"
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "text-[var(--text-muted)] hover:text-foreground"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* 3-Mode View Switcher: Poster Cover Grid (atsu.moe) | Classic Cards | Detailed List */}
            <div
              role="group"
              aria-label="Display view mode"
              className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-0.5"
            >
              <button
                type="button"
                aria-label="Cover Poster Grid"
                aria-pressed={viewMode === "poster"}
                title="atsu.moe Poster Cover Grid"
                onClick={() => {
                  setViewMode("poster");
                  try {
                    localStorage.setItem("vnr_browse_view", "poster");
                  } catch {}
                }}
                className={`grid h-7 w-7 place-items-center rounded-lg transition-colors cursor-pointer ${
                  viewMode === "poster"
                    ? "bg-primary text-primary-foreground"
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
                className={`grid h-7 w-7 place-items-center rounded-lg transition-colors cursor-pointer ${
                  viewMode === "classic"
                    ? "bg-primary text-primary-foreground"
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
                className={`grid h-7 w-7 place-items-center rounded-lg transition-colors cursor-pointer ${
                  viewMode === "list"
                    ? "bg-primary text-primary-foreground"
                    : "text-[var(--text-muted)] hover:text-foreground"
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* ── 4. Results Grid / List / Empty & Error States ─────────────────── */}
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
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:gap-4">
              {Array.from({ length: 18 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="aspect-[215/323] w-full rounded-lg shimmer-dark" />
                  <div className="h-3.5 w-3/4 rounded shimmer-dark" />
                </div>
              ))}
            </div>
          ) : (
            <div
              data-testid="explore-poster-grid"
              className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:gap-4"
            >
              {visibleSeries.map((s: any) => (
                <AtsuExplorePosterCard
                  key={s.id}
                  series={s}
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

        {/* ── 5. Pagination / Infinite Scroll Sentinel ──────────────────────── */}
        {!catalogQuery.isLoading && !catalogQuery.isError && totalItems > 0 && (
          browseMode === "paged" ? (
            <SectionPagination
              currentPage={activePage}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={(p) => {
                setCurrentPage(p);
                const params = new URLSearchParams(searchParams.toString());
                params.set("page", String(p));
                router.push(`${pathname}?${params.toString()}`, { scroll: false });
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

export default function BrowsePage({ initialData }: { initialData?: BrowseInitialData }) {
  return (
    <Suspense fallback={<PageKineticLoader />}>
      <BrowsePageContent initialData={initialData} />
    </Suspense>
  );
}
