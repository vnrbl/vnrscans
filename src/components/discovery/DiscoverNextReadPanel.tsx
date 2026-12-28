"use client";

import React, { useMemo, useState } from "react";
import {
  BookCheck,
  BookmarkX,
  Check,
  ChevronDown,
  Compass,
  Link2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  ATSU_CANONICAL_GENRES,
  ATSU_STATUS_OPTIONS,
  ATSU_TYPE_OPTIONS,
  type AtsuSortKey,
} from "@/lib/atsu-explore-taxonomy";
import {
  countActiveDiscoveryFilters,
  type DiscoveryFormatType,
  type DiscoveryPublicationStatus,
  type DiscoveryQueryState,
} from "@/lib/series-discovery";

const DISCOVERY_SORT_CHOICES: Array<{ id: AtsuSortKey; label: string }> = [
  { id: "popularity", label: "Most Popular" },
  { id: "topRated", label: "Top Rated" },
  { id: "recentlyUpdated", label: "Recently Updated" },
  { id: "bingeWorthy", label: "Most Chapters" },
  { id: "title", label: "Title A–Z" },
];

const CHAPTER_DEPTH_PRESETS: Array<{ label: string; min: number | null }> = [
  { label: "Any length", min: null },
  { label: "10+ chs", min: 10 },
  { label: "25+ chs", min: 25 },
  { label: "50+ chs", min: 50 },
];

export interface DiscoverNextReadPanelProps {
  state: DiscoveryQueryState;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onClearSearch: () => void;
  onUpdateState: (updater: (prev: DiscoveryQueryState) => DiscoveryQueryState) => void;
  onResetAll: () => void;
  genreCounts?: Map<string, number>;
  totalResults?: number;
  isLoading?: boolean;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onSearchKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  activeOptionId?: string;
  heading?: string;
  subheading?: string;
}

export function DiscoverNextReadPanel({
  state,
  searchInput,
  onSearchInputChange,
  onClearSearch,
  onUpdateState,
  onResetAll,
  genreCounts,
  totalResults,
  isLoading = false,
  searchInputRef,
  onSearchKeyDown,
  activeOptionId,
  heading = "Discover Your Next Read",
  subheading = "Filter by searchable genres, format, status, and reading preferences — every view is shareable by URL.",
}: DiscoverNextReadPanelProps) {
  const [genreFilterText, setGenreFilterText] = useState("");
  const [prefsExpanded, setPrefsExpanded] = useState(false);

  const activeFilterCount = useMemo(() => countActiveDiscoveryFilters(state), [state]);

  const visibleGenres = useMemo(() => {
    const q = genreFilterText.trim().toLowerCase();
    return ATSU_CANONICAL_GENRES.filter((g) => {
      if (!state.showAdult && g.adult === 1 && !state.genres.includes(g.slug)) {
        return false;
      }
      if (!q) return true;
      return g.name.toLowerCase().includes(q) || g.slug.includes(q);
    });
  }, [genreFilterText, state.genres, state.showAdult]);

  const cycleGenre = (slug: string) => {
    onUpdateState((prev) => {
      const isInc = prev.genres.includes(slug);
      const isExc = prev.excludeGenres.includes(slug);
      if (!isInc && !isExc) {
        return { ...prev, genres: [...prev.genres, slug], page: 1 };
      }
      if (isInc) {
        return {
          ...prev,
          genres: prev.genres.filter((x) => x !== slug),
          excludeGenres: [...prev.excludeGenres, slug],
          page: 1,
        };
      }
      return {
        ...prev,
        excludeGenres: prev.excludeGenres.filter((x) => x !== slug),
        page: 1,
      };
    });
  };

  const toggleFormat = (fmt: DiscoveryFormatType) => {
    onUpdateState((prev) => {
      const exists = prev.types.includes(fmt);
      return {
        ...prev,
        types: exists ? prev.types.filter((x) => x !== fmt) : [...prev.types, fmt],
        page: 1,
      };
    });
  };

  const toggleStatus = (st: DiscoveryPublicationStatus) => {
    onUpdateState((prev) => {
      const exists = prev.statuses.includes(st);
      return {
        ...prev,
        statuses: exists ? prev.statuses.filter((x) => x !== st) : [...prev.statuses, st],
        page: 1,
      };
    });
  };

  const handleCopyShareUrl = () => {
    if (typeof window === "undefined") return;
    navigator.clipboard
      .writeText(window.location.href)
      .then(() => toast.success("Shareable discovery URL copied"))
      .catch(() => toast.error("Could not copy URL"));
  };

  const genreTriggerSummary = useMemo(() => {
    const inc = state.genres.length;
    const exc = state.excludeGenres.length;
    if (inc === 0 && exc === 0) return "Search genres…";
    if (inc === 1 && exc === 0) {
      return (
        ATSU_CANONICAL_GENRES.find((g) => g.slug === state.genres[0])?.name ||
        state.genres[0]
      );
    }
    const parts: string[] = [];
    if (inc > 0) parts.push(`+${inc}`);
    if (exc > 0) parts.push(`−${exc}`);
    return `Genres (${parts.join(" / ")})`;
  }, [state.excludeGenres.length, state.genres]);

  return (
    <section
      aria-label={heading}
      data-testid="discover-next-read-panel"
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-3.5 sm:p-5 space-y-3.5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Compass className="h-4 w-4 text-primary shrink-0" />
            <h1 className="type-section text-foreground">{heading}</h1>
            {typeof totalResults === "number" && !isLoading && (
              <span
                data-testid="discover-total-count"
                className="inline-flex h-5 shrink-0 whitespace-nowrap items-center rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-1.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums"
              >
                {totalResults} series
              </span>
            )}
          </div>
          {subheading && (
            <p className="mt-0.5 type-meta text-[var(--muted-foreground)]">{subheading}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyShareUrl}
            className="h-8 gap-1.5 px-2.5 text-xs border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] cursor-pointer"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share URL</span>
          </Button>
          {activeFilterCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="discover-reset-all"
              onClick={onResetAll}
              className="h-8 gap-1.5 px-2.5 text-xs border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-foreground cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-primary" />
              <span>Reset ({activeFilterCount})</span>
            </Button>
          )}
        </div>
      </div>

      {/* Primary Search Input (Debounced, Keyboard Navigable, Recessed Depth) */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
        <input
          ref={searchInputRef}
          type="search"
          role="combobox"
          aria-expanded={Boolean(activeOptionId)}
          aria-controls="discover-results-grid"
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          aria-label="Search series by title, alternate title, author, genre, or @reader"
          data-testid="discover-search-input"
          value={searchInput}
          onChange={(e) => onSearchInputChange(e.target.value)}
          onKeyDown={onSearchKeyDown}
          placeholder="Search series, alternate titles, authors, genres, or @username… (↑/↓ to navigate, Enter to open)"
          className={`input-recessed h-10 sm:h-11 w-full rounded-xl border pl-10 pr-10 type-control text-foreground placeholder:text-[var(--muted-foreground)] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none ${
            searchInput.trim() ? "border-primary/65" : ""
          }`}
        />
        {searchInput ? (
          <button
            type="button"
            onClick={onClearSearch}
            aria-label="Clear search query"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            className="pointer-events-none hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 h-5 min-w-5 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 font-mono text-[11px] text-[var(--muted-foreground)]"
          >
            /
          </kbd>
        )}
      </div>

      {/* Primary Filter Controls Row: Searchable Genres | Format | Status | Sort | Reading Preferences */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.1fr)_auto_auto_minmax(0,0.9fr)_auto] lg:items-center">
        {/* 1. Searchable Genres Popover */}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              data-testid="discover-genres-trigger"
              className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 type-control text-foreground hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <span
                className={`truncate ${
                  state.genres.length + state.excludeGenres.length === 0
                    ? "text-[var(--muted-foreground)]"
                    : "font-semibold text-foreground"
                }`}
              >
                {genreTriggerSummary}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--muted-foreground)]" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            sideOffset={8}
            collisionPadding={12}
            className="w-[min(420px,calc(100vw-1.5rem))] rounded-xl border border-[var(--border-strong)] bg-[var(--surface-1)] p-3 shadow-2xl space-y-2.5"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <input
                type="search"
                value={genreFilterText}
                onChange={(e) => setGenreFilterText(e.target.value)}
                placeholder="Filter genres (e.g. Fantasy, Action, Romance)…"
                aria-label="Filter genres list"
                data-testid="discover-genre-search-input"
                className="input-recessed h-8 w-full rounded-lg border pl-8 pr-7 text-xs text-foreground placeholder:text-[var(--muted-foreground)] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
              />
              {genreFilterText && (
                <button
                  type="button"
                  onClick={() => setGenreFilterText("")}
                  aria-label="Clear genre search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <p className="text-[11px] text-[var(--muted-foreground)]">
              Click once to <span className="text-emerald-400 font-medium">include (+)</span>, twice to{" "}
              <span className="text-rose-400 font-medium">exclude (−)</span>.
            </p>

            {visibleGenres.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--muted-foreground)]">
                No genres matching &ldquo;{genreFilterText}&rdquo;
              </p>
            ) : (
              <div className="grid max-h-60 grid-cols-2 sm:grid-cols-3 gap-1 overflow-y-auto overscroll-contain pr-1">
                {visibleGenres.map((g) => {
                  const isInc = state.genres.includes(g.slug);
                  const isExc = state.excludeGenres.includes(g.slug);
                  const count = genreCounts?.get(g.slug);
                  return (
                    <button
                      key={g.slug}
                      type="button"
                      onClick={() => cycleGenre(g.slug)}
                      data-testid={`discover-genre-option-${g.slug}`}
                      aria-label={`${g.name} (${isInc ? "Included" : isExc ? "Excluded" : "Neutral"})`}
                      className={`flex items-center justify-between gap-1.5 rounded-md border px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        isInc
                          ? "border-emerald-500/50 bg-emerald-500/16 text-foreground font-semibold"
                          : isExc
                            ? "border-rose-500/50 bg-rose-500/16 text-rose-200 font-semibold"
                            : "border-transparent hover:bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground"
                      }`}
                    >
                      <span className="truncate">
                        {isInc ? "+ " : isExc ? "− " : ""}
                        {g.name}
                      </span>
                      {typeof count === "number" && count > 0 && (
                        <span className="shrink-0 font-mono text-[10px] text-[var(--muted-foreground)] tabular-nums">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </PopoverContent>
        </Popover>

        {/* 2. Format Pills (Manhwa / Manga / Manhua / Novel) */}
        <div
          role="group"
          aria-label="Format filter"
          className="flex flex-wrap items-center gap-1"
        >
          {ATSU_TYPE_OPTIONS.map((opt) => {
            const id = opt.id as DiscoveryFormatType;
            const active = state.types.includes(id);
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                data-testid={`discover-format-${opt.id}`}
                onClick={() => toggleFormat(id)}
                className={`h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-primary bg-primary text-primary-foreground font-semibold"
                    : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* 3. Publication Status Pills */}
        <div
          role="group"
          aria-label="Publication status filter"
          className="flex flex-wrap items-center gap-1"
        >
          {ATSU_STATUS_OPTIONS.slice(0, 3).map((st) => {
            const id = st.id as DiscoveryPublicationStatus;
            const active = state.statuses.includes(id);
            return (
              <button
                key={st.id}
                type="button"
                aria-pressed={active}
                data-testid={`discover-status-${st.id}`}
                onClick={() => toggleStatus(id)}
                className={`h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground font-semibold"
                    : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground"
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        {/* 4. Sort Selector */}
        <div className="min-w-0">
          <select
            aria-label="Sort results by"
            data-testid="discover-sort-select"
            value={state.sortBy}
            onChange={(e) =>
              onUpdateState((prev) => ({
                ...prev,
                sortBy: e.target.value as AtsuSortKey,
                page: 1,
              }))
            }
            className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-medium text-foreground focus:outline-none focus:border-primary cursor-pointer"
          >
            {DISCOVERY_SORT_CHOICES.map((opt) => (
              <option key={opt.id} value={opt.id}>
                Sort: {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* 5. Optional Reading Preferences Toggle */}
        <button
          type="button"
          aria-expanded={prefsExpanded}
          data-testid="discover-preferences-toggle"
          onClick={() => setPrefsExpanded((v) => !v)}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
            prefsExpanded ||
            state.verifiedOnly ||
            state.hideBookmarked ||
            (state.minChapters != null && state.minChapters > 0)
              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground font-semibold"
              : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>Preferences</span>
        </button>
      </div>

      {/* Expandable Reading Preferences Bar */}
      {(prefsExpanded ||
        state.verifiedOnly ||
        state.hideBookmarked ||
        (state.minChapters != null && state.minChapters > 0)) && (
        <div
          data-testid="discover-preferences-drawer"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)]/65 px-3 py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={state.verifiedOnly}
              data-testid="discover-pref-verified-only"
              onClick={() =>
                onUpdateState((prev) => ({
                  ...prev,
                  verifiedOnly: !prev.verifiedOnly,
                  page: 1,
                }))
              }
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                state.verifiedOnly
                  ? "border-emerald-500/50 bg-emerald-500/16 text-foreground font-semibold"
                  : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-foreground"
              }`}
              title="Exclude demo, sample-preview, and 0-chapter entries"
            >
              <BookCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Verified readable chapters only</span>
              {state.verifiedOnly && <Check className="h-3 w-3 text-emerald-400" />}
            </button>

            <button
              type="button"
              aria-pressed={state.hideBookmarked}
              data-testid="discover-pref-hide-bookmarked"
              onClick={() =>
                onUpdateState((prev) => ({
                  ...prev,
                  hideBookmarked: !prev.hideBookmarked,
                  page: 1,
                }))
              }
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                state.hideBookmarked
                  ? "border-primary bg-primary/18 text-foreground font-semibold"
                  : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-foreground"
              }`}
            >
              <BookmarkX className="h-3.5 w-3.5 text-primary" />
              <span>Hide bookmarked</span>
              {state.hideBookmarked && <Check className="h-3 w-3 text-primary" />}
            </button>
          </div>

          <div
            role="group"
            aria-label="Minimum chapter count"
            className="flex flex-wrap items-center gap-1"
          >
            <span className="mr-1 text-[11px] font-mono uppercase text-[var(--muted-foreground)]">
              Length:
            </span>
            {CHAPTER_DEPTH_PRESETS.map((preset) => {
              const active = (state.minChapters ?? null) === preset.min;
              return (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onUpdateState((prev) => ({
                      ...prev,
                      minChapters: preset.min,
                      page: 1,
                    }))
                  }
                  className={`h-7 rounded-md border px-2 text-xs tabular-nums transition-colors cursor-pointer ${
                    active
                      ? "border-primary bg-primary text-primary-foreground font-semibold"
                      : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-foreground"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Filter Chips Summary */}
      {(state.genres.length > 0 ||
        state.excludeGenres.length > 0 ||
        state.tags.length > 0 ||
        state.excludeTags.length > 0) && (
        <div
          data-testid="discover-active-chips"
          className="flex flex-wrap items-center gap-1.5 pt-0.5"
        >
          {state.genres.map((slug) => {
            const label =
              ATSU_CANONICAL_GENRES.find((g) => g.slug === slug)?.name || slug;
            return (
              <button
                key={`g-inc-${slug}`}
                type="button"
                onClick={() =>
                  onUpdateState((prev) => ({
                    ...prev,
                    genres: prev.genres.filter((x) => x !== slug),
                    page: 1,
                  }))
                }
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/18 px-2 py-0.5 text-xs font-semibold text-foreground cursor-pointer"
              >
                <span className="text-emerald-600 dark:text-emerald-400">+</span>
                <span>{label}</span>
                <X className="h-3 w-3 opacity-75" />
              </button>
            );
          })}
          {state.excludeGenres.map((slug) => {
            const label =
              ATSU_CANONICAL_GENRES.find((g) => g.slug === slug)?.name || slug;
            return (
              <button
                key={`g-exc-${slug}`}
                type="button"
                onClick={() =>
                  onUpdateState((prev) => ({
                    ...prev,
                    excludeGenres: prev.excludeGenres.filter((x) => x !== slug),
                    page: 1,
                  }))
                }
                className="inline-flex items-center gap-1 rounded-md border border-rose-500/45 bg-rose-500/18 px-2 py-0.5 text-xs font-semibold text-foreground cursor-pointer"
              >
                <span className="text-rose-600 dark:text-rose-400">−</span>
                <span>{label}</span>
                <X className="h-3 w-3 opacity-75" />
              </button>
            );
          })}
          {state.tags.map((slug) => (
            <button
              key={`t-inc-${slug}`}
              type="button"
              onClick={() =>
                onUpdateState((prev) => ({
                  ...prev,
                  tags: prev.tags.filter((x) => x !== slug),
                  page: 1,
                }))
              }
              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/18 px-2 py-0.5 text-xs font-semibold text-foreground cursor-pointer"
            >
              <span className="text-emerald-600 dark:text-emerald-400">+</span>
              <span>#{slug}</span>
              <X className="h-3 w-3 opacity-75" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
