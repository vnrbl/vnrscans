"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  Clock,
  Download,
  HardDrive,
  Heart,
  LayoutGrid,
  LayoutList,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { OptimizedImage } from "@/components/OptimizedImage";
import { CountryFlag, getTypeLabel } from "@/components/CountryFlag";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatAppDate, formatTimeAgo, formatUserDateTime, getUserTimeZone } from "@/lib/date";
import { getCleanChapterSlug } from "@/lib/chapter-utils";
import {
  deleteOfflineChapter,
  deleteOfflineChapters,
  getOfflineChapters,
  type OfflineChapterMetadata,
} from "@/lib/offlineStorage";
import {
  LIBRARY_NOTIFY_LABELS,
  LIBRARY_SHELF_LABELS,
  buildOneClickResumeHref,
  formatOneClickButtonLabel,
  formatResumePositionLabel,
  useUnifiedLibrary,
  type LibraryFormatFilter,
  type LibraryNotifyMode,
  type LibraryShelfStatus,
  type UnifiedLibraryItem,
} from "@/lib/personal-library";

type ActiveShelfTab =
  | "all"
  | "reading"
  | "on_hold"
  | "plan_to_read"
  | "completed"
  | "dropped"
  | "favorites"
  | "offline";

type LibrarySortKey = "last_read" | "latest_release" | "unread_first" | "title_asc";

type OfflineSeries = {
  seriesId: string;
  seriesSlug: string;
  seriesTitle: string;
  seriesCoverUrl?: string | null;
  chapters: OfflineChapterMetadata[];
  totalPageCount: number;
};

const VALID_TABS = new Set<ActiveShelfTab>([
  "all",
  "reading",
  "on_hold",
  "plan_to_read",
  "completed",
  "dropped",
  "favorites",
  "offline",
]);

const FORMAT_FILTERS: Array<{ value: LibraryFormatFilter; label: string }> = [
  { value: "all", label: "All Formats" },
  { value: "manhwa", label: "Manhwa" },
  { value: "manga", label: "Manga" },
  { value: "manhua", label: "Manhua" },
  { value: "novel", label: "Novels" },
];

export default function LibraryPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    items,
    continueReading,
    counts,
    isGuest,
    isLoading,
    queryError,
    mutationError,
    clearMutationError,
    refetch,
    updateShelf,
    toggleFavorite,
    updateNotifyMode,
    clearSeriesProgress,
  } = useUnifiedLibrary();

  const initialTabParam = searchParams.get("tab") as ActiveShelfTab | null;
  const [activeTab, setActiveTab] = useState<ActiveShelfTab>(
    initialTabParam && VALID_TABS.has(initialTabParam) ? initialTabParam : "all"
  );
  const [formatFilter, setFormatFilter] = useState<LibraryFormatFilter>("all");
  const [onlyNewChapters, setOnlyNewChapters] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<LibrarySortKey>("last_read");
  const [viewMode, setViewMode] = useState<"editorial" | "grid">("editorial");

  const [offlineChapters, setOfflineChapters] = useState<OfflineChapterMetadata[]>([]);
  const [selectedOfflineSeries, setSelectedOfflineSeries] = useState<OfflineSeries | null>(null);

  const urlTabParam = searchParams.get("tab") as ActiveShelfTab | null;
  useEffect(() => {
    const nextTab: ActiveShelfTab =
      urlTabParam && VALID_TABS.has(urlTabParam) ? urlTabParam : "all";
    setActiveTab(nextTab);
  }, [urlTabParam]);

  const handleTabChange = (next: ActiveShelfTab) => {
    setActiveTab(next);
    const sp = new URLSearchParams(searchParams.toString());
    if (next === "all") sp.delete("tab");
    else sp.set("tab", next);
    const qs = sp.toString();
    router.replace(qs ? `/library?${qs}` : "/library", { scroll: false });
  };

  useEffect(() => {
    const loadOffline = () => setOfflineChapters(getOfflineChapters());
    loadOffline();
    window.addEventListener("vnr-offline-change", loadOffline);
    return () => window.removeEventListener("vnr-offline-change", loadOffline);
  }, []);

  const offlineSeriesList = useMemo<OfflineSeries[]>(() => {
    const map = new Map<string, OfflineSeries>();
    for (const ch of offlineChapters) {
      const key = ch.seriesSlug || ch.seriesId || ch.seriesTitle;
      if (!map.has(key)) {
        map.set(key, {
          seriesId: ch.seriesId,
          seriesSlug: ch.seriesSlug,
          seriesTitle: ch.seriesTitle,
          seriesCoverUrl: ch.seriesCoverUrl,
          chapters: [],
          totalPageCount: 0,
        });
      }
      const item = map.get(key)!;
      item.chapters.push(ch);
      item.totalPageCount += ch.pageCount || 0;
      if (!item.seriesCoverUrl && ch.seriesCoverUrl) {
        item.seriesCoverUrl = ch.seriesCoverUrl;
      }
    }
    for (const item of map.values()) {
      item.chapters.sort((a, b) => a.chapterNumber - b.chapterNumber);
    }
    return Array.from(map.values());
  }, [offlineChapters]);

  const handleDeleteOfflineChapter = async (e: React.MouseEvent, chapterId: string) => {
    e.stopPropagation();
    e.preventDefault();
    await deleteOfflineChapter(chapterId);
    const updated = getOfflineChapters();
    setOfflineChapters(updated);
    toast.success("Chapter removed from offline storage.");

    if (selectedOfflineSeries) {
      const remaining = selectedOfflineSeries.chapters.filter(
        (c) => c.chapterId !== chapterId && c.id !== chapterId
      );
      if (remaining.length === 0) {
        setSelectedOfflineSeries(null);
      } else {
        setSelectedOfflineSeries({
          ...selectedOfflineSeries,
          chapters: remaining,
          totalPageCount: remaining.reduce((acc, c) => acc + (c.pageCount || 0), 0),
        });
      }
    }
  };

  const handleDeleteAllForSeries = async (series: OfflineSeries) => {
    if (
      !window.confirm(
        `Remove all ${series.chapters.length} downloaded chapters of "${series.seriesTitle}" from offline storage?`
      )
    ) {
      return;
    }
    const ids = series.chapters.map((c) => c.id || c.chapterId);
    await deleteOfflineChapters(ids);
    setOfflineChapters(getOfflineChapters());
    setSelectedOfflineSeries(null);
    toast.success(`Removed offline chapters for "${series.seriesTitle}".`);
  };

  const handleClearAllOffline = async () => {
    if (offlineChapters.length === 0) return;
    if (
      !window.confirm(
        `Clear all ${offlineChapters.length} offline chapters across all series?`
      )
    ) {
      return;
    }
    const ids = offlineChapters.map((c) => c.id || c.chapterId);
    await deleteOfflineChapters(ids);
    setOfflineChapters([]);
    setSelectedOfflineSeries(null);
    toast.success("All offline chapters cleared.");
  };

  // Format counts within the currently selected shelf tab
  const shelfFilteredItems = useMemo(() => {
    if (activeTab === "offline") return [];
    return items.filter((item) => {
      if (activeTab === "favorites") return item.isFavorite;
      if (activeTab === "all") {
        return Boolean(item.shelfStatus || item.isFavorite || item.lastRead);
      }
      return item.shelfStatus === activeTab;
    });
  }, [items, activeTab]);

  const formatCounts = useMemo(() => {
    const c: Record<LibraryFormatFilter, number> = {
      all: shelfFilteredItems.length,
      manhwa: 0,
      manga: 0,
      manhua: 0,
      novel: 0,
    };
    for (const item of shelfFilteredItems) {
      const t = String(item.type || "").toLowerCase() as LibraryFormatFilter;
      if (t in c && t !== "all") c[t] += 1;
    }
    return c;
  }, [shelfFilteredItems]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = shelfFilteredItems.filter((item) => {
      if (formatFilter !== "all" && String(item.type || "").toLowerCase() !== formatFilter) {
        return false;
      }
      if (onlyNewChapters && (item.unreadChaptersCount <= 0 || item.shelfStatus === "dropped")) {
        return false;
      }
      if (q && !item.title.toLowerCase().includes(q) && !item.slug.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === "title_asc") {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === "latest_release") {
        const rA = Date.parse(a.latestPublishedChapter?.createdAt || "") || 0;
        const rB = Date.parse(b.latestPublishedChapter?.createdAt || "") || 0;
        if (rB !== rA) return rB - rA;
      }
      if (sortBy === "unread_first") {
        if (b.unreadChaptersCount !== a.unreadChaptersCount) {
          return b.unreadChaptersCount - a.unreadChaptersCount;
        }
      }
      const tA =
        Date.parse(a.lastRead?.updatedAt || a.shelfUpdatedAt || a.favoritedAt || "") || 0;
      const tB =
        Date.parse(b.lastRead?.updatedAt || b.shelfUpdatedAt || b.favoritedAt || "") || 0;
      if (tB !== tA) return tB - tA;
      return a.title.localeCompare(b.title);
    });
  }, [shelfFilteredItems, formatFilter, onlyNewChapters, searchQuery, sortBy]);

  const shelfTabs: Array<{ id: ActiveShelfTab; label: string; count: number; isFavorite?: boolean; isOffline?: boolean }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "reading", label: "Reading", count: counts.reading },
    { id: "on_hold", label: "On Hold", count: counts.on_hold },
    { id: "plan_to_read", label: "Plan to Read", count: counts.plan_to_read },
    { id: "completed", label: "Completed", count: counts.completed },
    { id: "dropped", label: "Dropped", count: counts.dropped },
    { id: "favorites", label: "Favorites", count: counts.favorites, isFavorite: true },
    { id: "offline", label: "Offline", count: offlineChapters.length, isOffline: true },
  ];

  return (
    <div className="container mx-auto max-w-6xl px-3.5 sm:px-6 md:px-8 py-6 sm:py-8 space-y-6">
      {/* ─── Editorial Header ─── */}
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div className="min-w-0 space-y-1">
          <h1 className="type-page-title text-foreground tracking-tight">Library</h1>
          <p className="type-meta text-[var(--text-secondary)]">
            {isGuest ? (
              <span>
                Saved locally on this browser ·{" "}
                <Link
                  href="/auth?redirect=%2Flibrary"
                  className="font-semibold text-[var(--accent-text)] underline underline-offset-2 hover:opacity-90"
                >
                  Sign in
                </Link>{" "}
                to sync shelves, page positions, and release alerts across devices.
              </span>
            ) : counts.all > 0 ? (
              <span className="tabular-nums">
                {counts.all} {counts.all === 1 ? "title" : "titles"} tracked
                {counts.withNewChapters > 0
                  ? ` · ${counts.withNewChapters} with new chapters`
                  : " · Synced across devices"}
              </span>
            ) : (
              <span>
                Your reading positions, shelves, favorites, and chapter alerts sync automatically across devices.
              </span>
            )}
          </p>
        </div>

        {activeTab !== "offline" && (
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-1 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode("editorial")}
              aria-pressed={viewMode === "editorial"}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === "editorial"
                  ? "bg-[var(--surface-3)] text-foreground"
                  : "text-[var(--muted-foreground)] hover:text-foreground"
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              <span>Rows</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode === "grid"}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                viewMode === "grid"
                  ? "bg-[var(--surface-3)] text-foreground"
                  : "text-[var(--muted-foreground)] hover:text-foreground"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Covers</span>
            </button>
          </div>
        )}
      </header>

      {/* ─── Inline Error & Optimistic Rollback Banner ─── */}
      {(mutationError || queryError) && (
        <div
          role="alert"
          data-testid="library-error-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
          style={{
            borderColor: "color-mix(in srgb, var(--status-danger) 45%, var(--border))",
            backgroundColor: "color-mix(in srgb, var(--status-danger) 12%, var(--surface-1))",
            color: "var(--foreground)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <AlertCircle
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--status-danger)" }}
            />
            <span className="leading-snug">
              {mutationError?.message ||
                `Could not load latest library changes (${queryError}). Showing cached state.`}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (mutationError) mutationError.retry();
                else void refetch();
              }}
              className="h-7 px-2.5 text-xs border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <RotateCcw className="mr-1 h-3 w-3" />
              {mutationError?.actionLabel || "Retry"}
            </Button>
            {mutationError && (
              <button
                type="button"
                onClick={clearMutationError}
                aria-label="Dismiss error"
                className="grid h-7 w-7 place-items-center rounded-md text-[var(--muted-foreground)] hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* ─── Continue Reading Band (Single-Row Compact Strip on Overview Tab) ─── */}
      {activeTab === "all" && continueReading.length > 0 && (
        <section
          aria-label="Continue Reading"
          data-testid="library-continue-reading"
          className="space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="type-control font-semibold text-foreground flex items-center gap-2">
              <span>Continue Reading</span>
              <span className="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">
                ({continueReading.length})
              </span>
            </h2>
          </div>

          <div
            className="flex gap-2.5 overflow-x-auto pb-1 snap-x snap-mandatory scrollbar-none"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            {continueReading.slice(0, 8).map((item, idx) => {
              const resumeHref = buildOneClickResumeHref(item.slug, item.resumeTarget);
              const posLabel = formatResumePositionLabel(item.lastRead, item.resumeTarget);
              const ctaLabel = formatOneClickButtonLabel(item.resumeTarget);
              const pct = Math.max(
                0,
                Math.min(
                  100,
                  Math.round(Number(item.lastRead?.progress ?? item.resumeTarget?.progress ?? 0))
                )
              );

              return (
                <article
                  key={`cont-${item.seriesId}`}
                  className="flex w-[min(316px,calc(100vw-2rem))] sm:w-[320px] shrink-0 snap-start items-stretch gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5 transition-colors hover:border-[var(--accent-border)]"
                >
                  <Link
                    href={resumeHref}
                    aria-label={`${ctaLabel} — ${item.title}`}
                    className="relative h-[82px] w-[56px] shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-neutral-950"
                  >
                    <OptimizedImage
                      src={item.coverUrl}
                      alt={item.title}
                      seriesId={item.seriesId}
                      priority={idx < 4}
                      fit="cover"
                      className="h-full w-full object-cover"
                    />
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-1.5">
                        <Link
                          href={`/title/${item.slug}`}
                          title={item.title}
                          className="text-sm font-semibold text-foreground hover:text-[var(--accent-text)] line-clamp-1 min-w-0 flex-1"
                        >
                          {item.title}
                        </Link>
                        {item.lastRead?.updatedAt && (
                          <span
                            className="text-[11px] font-mono text-[var(--muted-foreground)] tabular-nums shrink-0"
                            title={`${formatUserDateTime(item.lastRead.updatedAt)} (${getUserTimeZone()})`}
                          >
                            {formatTimeAgo(item.lastRead.updatedAt)}
                          </span>
                        )}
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

                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--surface-3)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(6, pct)}%`,
                            backgroundColor: "var(--primary)",
                          }}
                        />
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5">
                      <Link
                        href={resumeHref}
                        className="inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] px-2.5 text-xs font-semibold text-[var(--primary-foreground)] hover:brightness-110 transition-all tabular-nums"
                      >
                        <Play className="h-3 w-3 fill-current shrink-0" />
                        <span className="truncate">{ctaLabel}</span>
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
                        title="Clear saved resume position"
                        aria-label={`Clear saved resume position for ${item.title}`}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted-foreground)] hover:text-foreground cursor-pointer transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* ─── Shelf Navigation Rail (5 Shelves + All + Favorites + Offline) ─── */}
      <nav
        aria-label="Library shelves"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none border-b border-[var(--border-subtle)]"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {shelfTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`shelf-tab-${tab.id}`}
              onClick={() => handleTabChange(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-t-xl border-b-2 px-3 py-2 text-xs sm:text-[13px] font-medium transition-colors cursor-pointer ${
                isActive
                  ? "border-[var(--primary)] bg-[var(--surface-1)] text-foreground font-semibold"
                  : "border-transparent text-[var(--text-secondary)] hover:text-foreground hover:bg-[var(--surface-1)]/50"
              }`}
            >
              {tab.isFavorite && (
                <Heart
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? "fill-current text-[var(--primary)]" : ""
                  }`}
                />
              )}
              {tab.isOffline && <Download className="h-3.5 w-3.5 shrink-0" />}
              <span>{tab.label}</span>
              <span
                className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-md px-1.5 font-mono text-[11px] tabular-nums ${
                  isActive
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)] font-bold"
                    : "bg-[var(--surface-2)] text-[var(--muted-foreground)]"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ─── Offline Tab View ─── */}
      {activeTab === "offline" ? (
        <OfflineShelfView
          offlineChapters={offlineChapters}
          offlineSeriesList={offlineSeriesList}
          onSelectSeries={setSelectedOfflineSeries}
          onClearAll={handleClearAllOffline}
        />
      ) : (
        <>
          {/* ─── Single-Line Format Filter, Unread Toggle, Search & Sort Bar ─── */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Filter by format"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
            >
              {FORMAT_FILTERS.map((fmt) => {
                const active = formatFilter === fmt.value;
                return (
                  <button
                    key={fmt.value}
                    type="button"
                    data-testid={`format-filter-${fmt.value}`}
                    onClick={() => setFormatFilter(fmt.value)}
                    aria-pressed={active}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--accent-border)] bg-[var(--surface-2)] text-foreground font-semibold"
                        : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-foreground"
                    }`}
                  >
                    {fmt.value !== "all" && (
                      <CountryFlag
                        type={fmt.value}
                        className="h-3 w-4 rounded-[2px] overflow-hidden shrink-0"
                      />
                    )}
                    <span>{fmt.label}</span>
                    <span className="font-mono text-[11px] text-[var(--muted-foreground)] tabular-nums">
                      {formatCounts[fmt.value]}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="filter-unread-toggle"
                onClick={() => setOnlyNewChapters((v) => !v)}
                aria-pressed={onlyNewChapters}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  onlyNewChapters
                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold"
                    : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-foreground"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>New chapters</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter titles…"
                  aria-label="Filter library titles"
                  className="h-9 pl-8 pr-7 text-xs bg-[var(--surface-1)] border-[var(--border)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <Select value={sortBy} onValueChange={(v) => setSortBy(v as LibrarySortKey)}>
                <SelectTrigger
                  aria-label="Sort library"
                  className="h-9 w-[148px] shrink-0 text-xs bg-[var(--surface-1)] border-[var(--border)]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[var(--surface-1)] border-[var(--border)] text-foreground">
                  <SelectItem value="last_read" className="text-xs">
                    Last Read
                  </SelectItem>
                  <SelectItem value="latest_release" className="text-xs">
                    Latest Release
                  </SelectItem>
                  <SelectItem value="unread_first" className="text-xs">
                    Unread First
                  </SelectItem>
                  <SelectItem value="title_asc" className="text-xs">
                    Title A–Z
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* ─── Library Content Area ─── */}
          {isLoading ? (
            <div className="space-y-2.5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3"
                >
                  <div className="h-[92px] w-[64px] shrink-0 rounded-lg bg-[var(--surface-2)] animate-pulse" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-1/2 rounded bg-[var(--surface-2)] animate-pulse" />
                    <div className="h-3 w-1/3 rounded bg-[var(--surface-2)] animate-pulse" />
                    <div className="h-8 w-40 rounded-lg bg-[var(--surface-2)] animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleItems.length === 0 ? (
            <EmptyShelfState
              activeTab={activeTab}
              hasFilters={
                formatFilter !== "all" || onlyNewChapters || searchQuery.trim().length > 0
              }
              onResetFilters={() => {
                setFormatFilter("all");
                setOnlyNewChapters(false);
                setSearchQuery("");
              }}
            />
          ) : viewMode === "editorial" ? (
            <div data-testid="library-editorial-list" className="space-y-2.5">
              {visibleItems.map((item, idx) => (
                <EditorialLibraryRow
                  key={item.seriesId}
                  item={item}
                  priorityCover={idx < 6}
                  onChangeShelf={(nextShelf) =>
                    updateShelf({
                      seriesId: item.seriesId,
                      slug: item.slug,
                      title: item.title,
                      coverUrl: item.coverUrl,
                      type: item.type,
                      shelfStatus: nextShelf,
                    })
                  }
                  onToggleFavorite={() =>
                    toggleFavorite({
                      seriesId: item.seriesId,
                      slug: item.slug,
                      title: item.title,
                      nextFavorite: !item.isFavorite,
                    })
                  }
                  onChangeNotify={(mode) =>
                    updateNotifyMode({
                      seriesId: item.seriesId,
                      slug: item.slug,
                      title: item.title,
                      notifyMode: mode,
                    })
                  }
                />
              ))}
            </div>
          ) : (
            <div
              data-testid="library-cover-grid"
              className="grid grid-cols-2 min-[420px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3.5"
            >
              {visibleItems.map((item, idx) => {
                const resumeHref = buildOneClickResumeHref(item.slug, item.resumeTarget);
                const ctaLabel = formatOneClickButtonLabel(item.resumeTarget);
                return (
                  <article
                    key={item.seriesId}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-1)] transition-colors hover:border-[var(--accent-border)]"
                  >
                    <Link
                      href={`/title/${item.slug}`}
                      className="relative aspect-[2/3] w-full overflow-hidden bg-neutral-950"
                    >
                      <OptimizedImage
                        src={item.coverUrl}
                        alt={item.title}
                        seriesId={item.seriesId}
                        priority={idx < 6}
                        fit="cover"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute top-2 left-2 rounded bg-black/75 p-0.5 border border-white/15">
                        <CountryFlag
                          type={item.type}
                          className="h-3 w-4 rounded-[2px] overflow-hidden block"
                        />
                      </span>
                      {item.unreadChaptersCount > 0 && item.shelfStatus !== "dropped" && (
                        <span
                          className="absolute top-2 right-2 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold shadow tabular-nums"
                          style={{
                            backgroundColor: "var(--primary)",
                            color: "var(--primary-foreground)",
                          }}
                        >
                          +{item.unreadChaptersCount} new
                        </span>
                      )}
                    </Link>

                    <div className="flex flex-1 flex-col justify-between p-2.5 gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/title/${item.slug}`}
                          title={item.title}
                          className="text-xs sm:text-[13px] font-semibold text-foreground hover:text-[var(--accent-text)] line-clamp-2 leading-snug break-words"
                        >
                          {item.title}
                        </Link>
                        {item.shelfStatus && (
                          <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
                            {LIBRARY_SHELF_LABELS[item.shelfStatus]}
                          </p>
                        )}
                      </div>

                      <Link
                        href={resumeHref}
                        className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-[var(--surface-2)] hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] px-2 text-[11px] font-semibold text-foreground transition-colors tabular-nums"
                      >
                        <Play className="h-3 w-3 fill-current shrink-0" />
                        <span className="truncate">{ctaLabel}</span>
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ─── Offline Series Chapters Modal ─── */}
      <Dialog
        open={!!selectedOfflineSeries}
        onOpenChange={(open) => !open && setSelectedOfflineSeries(null)}
      >
        <DialogContent className="max-w-2xl bg-[var(--surface-1)] border-[var(--border)] p-0 overflow-hidden shadow-2xl rounded-2xl">
          <DialogHeader className="sr-only">
            <DialogTitle>{selectedOfflineSeries?.seriesTitle} — Offline Chapters</DialogTitle>
            <DialogDescription>
              Read or manage downloaded chapters for this series offline
            </DialogDescription>
          </DialogHeader>

          {selectedOfflineSeries && (
            <div>
              <div className="p-5 sm:p-6 bg-[var(--surface-2)] border-b border-[var(--border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {selectedOfflineSeries.seriesCoverUrl ? (
                    <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-md border border-[var(--border)] bg-neutral-900">
                      <OptimizedImage
                        src={selectedOfflineSeries.seriesCoverUrl}
                        alt={selectedOfflineSeries.seriesTitle}
                        seriesId={selectedOfflineSeries.seriesId}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : null}
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-foreground truncate">
                      {selectedOfflineSeries.seriesTitle}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                      <Badge variant="outline" className="text-xs font-mono">
                        {selectedOfflineSeries.chapters.length} offline
                      </Badge>
                      <span>{selectedOfflineSeries.totalPageCount} pages saved</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                  {selectedOfflineSeries.chapters[0] && (
                    <Link
                      href={`/title/${selectedOfflineSeries.seriesSlug}/${getCleanChapterSlug(
                        selectedOfflineSeries.chapters[0].chapterSlug
                      )}`}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold text-xs transition-all"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Read Ch. {selectedOfflineSeries.chapters[0].chapterNumber}
                    </Link>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDeleteAllForSeries(selectedOfflineSeries)}
                    className="text-xs text-[var(--text-secondary)] hover:text-destructive border-[var(--border)]"
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-1" />
                    Delete All
                  </Button>
                </div>
              </div>

              <div className="p-4 sm:p-6 max-h-[60vh] overflow-y-auto space-y-2">
                {selectedOfflineSeries.chapters.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-foreground tabular-nums">
                          Chapter {ch.chapterNumber}
                        </span>
                        {ch.chapterTitle && (
                          <span className="text-xs text-[var(--muted-foreground)] truncate">
                            — {ch.chapterTitle}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)] mt-0.5 tabular-nums">
                        <span>{ch.pageCount} pages</span>
                        {ch.downloadedAt && <span>· Saved {formatAppDate(ch.downloadedAt)}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Link
                        href={`/title/${selectedOfflineSeries.seriesSlug}/${getCleanChapterSlug(
                          ch.chapterSlug
                        )}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--surface-2)] hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] text-foreground text-xs font-semibold transition-colors"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Read
                      </Link>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteOfflineChapter(e, ch.id)}
                        title="Remove offline chapter"
                        aria-label={`Remove offline Chapter ${ch.chapterNumber}`}
                        className="p-2 rounded-lg text-[var(--muted-foreground)] hover:text-destructive transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Compact Editorial Library Row                                             */
/* -------------------------------------------------------------------------- */

function EditorialLibraryRow({
  item,
  priorityCover = false,
  onChangeShelf,
  onToggleFavorite,
  onChangeNotify,
}: {
  item: UnifiedLibraryItem;
  priorityCover?: boolean;
  onChangeShelf: (next: LibraryShelfStatus | null) => void;
  onToggleFavorite: () => void;
  onChangeNotify: (mode: LibraryNotifyMode) => void;
}) {
  const resumeHref = buildOneClickResumeHref(item.slug, item.resumeTarget);
  const ctaLabel = formatOneClickButtonLabel(item.resumeTarget);
  const posLabel = formatResumePositionLabel(item.lastRead, item.resumeTarget);
  const pct = Math.max(
    0,
    Math.min(100, Math.round(Number(item.lastRead?.progress ?? item.resumeTarget?.progress ?? 0)))
  );

  const NotifyIcon =
    item.notifyMode === "none"
      ? BellOff
      : item.notifyMode === "unread_only"
        ? Bell
        : BellRing;

  return (
    <article
      data-testid={`library-row-${item.slug}`}
      className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3 sm:flex-row sm:items-center sm:justify-between transition-colors hover:border-[var(--accent-border)]"
    >
      {/* Left: Cover + Editorial Title + Progress & Unread Telemetry */}
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
        <Link
          href={`/title/${item.slug}`}
          className="relative h-[88px] w-[62px] sm:h-[92px] sm:w-[64px] shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-neutral-950"
        >
          <OptimizedImage
            src={item.coverUrl}
            alt={item.title}
            seriesId={item.seriesId}
            priority={priorityCover}
            fit="cover"
            className="h-full w-full object-cover"
          />
        </Link>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <CountryFlag
              type={item.type}
              className="h-3.5 w-4 rounded-[2px] overflow-hidden shrink-0"
            />
            <Link
              href={`/title/${item.slug}`}
              title={item.title}
              className="text-sm sm:text-[15px] font-semibold text-foreground hover:text-[var(--accent-text)] transition-colors line-clamp-2 break-words"
            >
              {item.title}
            </Link>
            {item.unreadChaptersCount > 0 && item.shelfStatus !== "dropped" && (
              <span
                data-testid={`new-badge-${item.slug}`}
                className="inline-flex items-center rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums shrink-0"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--primary) 18%, var(--surface-2))",
                  color: "var(--accent-text)",
                }}
              >
                NEW · +{item.unreadChaptersCount}
                {item.latestPublishedChapter
                  ? ` (Ch. ${item.latestPublishedChapter.number})`
                  : ""}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
            <span className="capitalize">{getTypeLabel(item.type)}</span>
            <span className="text-[var(--muted-foreground)]">·</span>
            <span className="capitalize">{item.seriesStatus}</span>
            <span className="text-[var(--muted-foreground)]">·</span>
            <span className="font-mono text-foreground">{posLabel}</span>
            {item.totalPublishedChapters > 0 && (
              <>
                <span className="text-[var(--muted-foreground)]">·</span>
                <span className="font-mono text-[var(--muted-foreground)]">
                  {item.totalPublishedChapters} published
                </span>
              </>
            )}
            {item.verifiedChaptersCount > 0 && (
              <>
                <span className="text-[var(--muted-foreground)]">·</span>
                <span
                  className="font-mono"
                  style={{ color: "var(--status-success)" }}
                  title="Verified completed chapters credited toward cultivation progression"
                >
                  {item.verifiedChaptersCount} verified
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-0.5">
            {item.lastRead && (
              <div className="flex items-center gap-2 min-w-[120px] max-w-[200px] flex-1">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--surface-3)]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(5, pct)}%`,
                      backgroundColor: "var(--primary)",
                    }}
                  />
                </div>
                <span className="font-mono text-[11px] text-[var(--muted-foreground)] tabular-nums">
                  {pct}%
                </span>
              </div>
            )}

            {item.lastRead?.updatedAt ? (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--muted-foreground)] tabular-nums"
                title={`Last read: ${formatUserDateTime(item.lastRead.updatedAt)} (${getUserTimeZone()})`}
              >
                <Clock className="h-3 w-3 shrink-0" />
                <span>Read {formatTimeAgo(item.lastRead.updatedAt)}</span>
              </span>
            ) : item.latestPublishedChapter?.createdAt ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--muted-foreground)] tabular-nums">
                <span>
                  Latest Ch. {item.latestPublishedChapter.number} ·{" "}
                  {formatTimeAgo(item.latestPublishedChapter.createdAt)}
                </span>
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Right / Mobile Bottom Row: 1-Click Resume + Shelf + Favorite + Notifications */}
      <div className="flex flex-wrap min-[375px]:flex-nowrap items-center gap-1.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-subtle)] shrink-0">
        {item.resumeTarget ? (
          <Link
            href={resumeHref}
            data-testid={`library-resume-${item.slug}`}
            className="inline-flex h-9 min-w-0 sm:min-w-[132px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--surface-2)] px-2.5 sm:px-3 text-xs font-semibold text-foreground hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] hover:border-[var(--primary)] transition-colors tabular-nums"
          >
            <Play className="h-3 w-3 fill-current shrink-0 text-[var(--accent-text)] group-hover:text-current" />
            <span className="truncate">{ctaLabel}</span>
          </Link>
        ) : (
          <Link
            href={`/title/${item.slug}`}
            className="inline-flex h-9 min-w-0 sm:min-w-[110px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 sm:px-3 text-xs font-medium text-foreground"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Details</span>
          </Link>
        )}

        <Select
          value={item.shelfStatus ?? "none"}
          onValueChange={(val) =>
            onChangeShelf(val === "none" ? null : (val as LibraryShelfStatus))
          }
        >
          <SelectTrigger
            aria-label={`Shelf status for ${item.title}`}
            data-testid={`shelf-select-${item.slug}`}
            className="h-9 w-[106px] sm:w-[126px] px-2.5 sm:px-3 text-xs bg-[var(--surface-2)] border-[var(--border)] shrink-0"
          >
            <SelectValue placeholder="Add to shelf" />
          </SelectTrigger>
          <SelectContent className="bg-[var(--surface-1)] border-[var(--border)] text-foreground">
            <SelectItem value="reading" className="text-xs">
              Reading
            </SelectItem>
            <SelectItem value="on_hold" className="text-xs">
              On Hold
            </SelectItem>
            <SelectItem value="plan_to_read" className="text-xs">
              Plan to Read
            </SelectItem>
            <SelectItem value="completed" className="text-xs">
              Completed
            </SelectItem>
            <SelectItem value="dropped" className="text-xs">
              Dropped
            </SelectItem>
            <SelectItem value="none" className="text-xs text-[var(--muted-foreground)]">
              Remove from shelf
            </SelectItem>
          </SelectContent>
        </Select>

        <button
          type="button"
          onClick={onToggleFavorite}
          aria-pressed={item.isFavorite}
          aria-label={
            item.isFavorite
              ? `Remove ${item.title} from favorites`
              : `Add ${item.title} to favorites`
          }
          title={item.isFavorite ? "Favorited" : "Mark as Favorite"}
          data-testid={`fav-toggle-${item.slug}`}
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border transition-colors cursor-pointer ${
            item.isFavorite
              ? "border-[var(--accent-border)] text-[var(--primary)]"
              : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted-foreground)] hover:text-foreground"
          }`}
          style={
            item.isFavorite
              ? {
                  backgroundColor:
                    "color-mix(in srgb, var(--primary) 14%, var(--surface-2))",
                }
              : undefined
          }
        >
          <Heart className={`h-4 w-4 ${item.isFavorite ? "fill-current" : ""}`} />
        </button>

        <Select
          value={item.notifyMode}
          onValueChange={(val) => onChangeNotify(val as LibraryNotifyMode)}
        >
          <SelectTrigger
            aria-label={`Release alerts for ${item.title}: ${LIBRARY_NOTIFY_LABELS[item.notifyMode]}`}
            title={`Release alerts: ${LIBRARY_NOTIFY_LABELS[item.notifyMode]}`}
            data-testid={`notify-select-${item.slug}`}
            className="h-9 w-9 px-0 justify-center rounded-lg border-[var(--border)] bg-[var(--surface-2)] shrink-0 [&>svg:last-child]:hidden"
          >
            <NotifyIcon
              className={`h-4 w-4 ${
                item.notifyMode === "none"
                  ? "text-[var(--muted-foreground)]"
                  : "text-[var(--accent-text)]"
              }`}
            />
          </SelectTrigger>
          <SelectContent
            align="end"
            className="bg-[var(--surface-1)] border-[var(--border)] text-foreground"
          >
            <SelectItem value="all" className="text-xs">
              All chapter releases
            </SelectItem>
            <SelectItem value="unread_only" className="text-xs">
              Smart (when caught up)
            </SelectItem>
            <SelectItem value="none" className="text-xs">
              Muted
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/*  Empty & Offline States                                                    */
/* -------------------------------------------------------------------------- */

function EmptyShelfState({
  activeTab,
  hasFilters,
  onResetFilters,
}: {
  activeTab: ActiveShelfTab;
  hasFilters: boolean;
  onResetFilters: () => void;
}) {
  if (hasFilters) {
    return (
      <div
        data-testid="library-empty-filtered"
        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-1)]/60 px-6 py-12 text-center"
      >
        <p className="text-sm font-semibold text-foreground">
          No titles match your active filters.
        </p>
        <p className="mt-1 text-xs text-[var(--muted-foreground)]">
          Clear the format, unread, or search filter to view the rest of this shelf.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onResetFilters}
          className="mt-4 h-8 text-xs border-[var(--border)] cursor-pointer"
        >
          Reset filters
        </Button>
      </div>
    );
  }

  const copyByTab: Record<Exclude<ActiveShelfTab, "offline">, { title: string; body: string }> = {
    all: {
      title: "Your personal library is empty",
      body: "Open any manga, manhwa, manhua, or novel to start reading, pick a shelf, or mark favorites.",
    },
    reading: {
      title: "Nothing on your Reading shelf yet",
      body: "Set a series to Reading to track new chapter releases and pick up in one click.",
    },
    on_hold: {
      title: "No series on hold",
      body: "Move titles you are pausing for chapter build-up to On Hold so your Reading list stays focused.",
    },
    plan_to_read: {
      title: "No planned series yet",
      body: "Save titles from the catalog to Plan to Read when you want them queued for later.",
    },
    completed: {
      title: "No completed series marked yet",
      body: "Move finished stories here to keep a record of everything you have completed.",
    },
    dropped: {
      title: "No dropped series",
      body: "Series placed on Dropped stay muted from release alerts and Continue Reading.",
    },
    favorites: {
      title: "No favorite titles yet",
      body: "Tap the heart button on any series or shelf row to pin your all-time favorites here.",
    },
  };

  const msg = copyByTab[activeTab === "offline" ? "all" : activeTab];

  return (
    <div
      data-testid="library-empty-state"
      className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-1)]/60 px-6 py-14 text-center"
    >
      <BookOpen className="h-8 w-8 text-[var(--muted-foreground)] mb-3 opacity-70" />
      <h2 className="text-base font-semibold text-foreground">{msg.title}</h2>
      <p className="mt-1 max-w-md text-xs text-[var(--muted-foreground)] leading-relaxed">
        {msg.body}
      </p>
      <Button asChild size="sm" className="mt-4 h-9 px-4 text-xs font-semibold">
        <Link href="/browse">Browse Catalog</Link>
      </Button>
    </div>
  );
}

function OfflineShelfView({
  offlineChapters,
  offlineSeriesList,
  onSelectSeries,
  onClearAll,
}: {
  offlineChapters: OfflineChapterMetadata[];
  offlineSeriesList: OfflineSeries[];
  onSelectSeries: (s: OfflineSeries) => void;
  onClearAll: () => void;
}) {
  if (offlineSeriesList.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-1)]/60 px-6 py-14 text-center">
        <Download className="h-8 w-8 text-[var(--muted-foreground)] mb-3 opacity-70" />
        <h2 className="text-base font-semibold text-foreground">No offline chapters saved</h2>
        <p className="mt-1 max-w-md text-xs text-[var(--muted-foreground)] leading-relaxed">
          Use the Save Offline button inside any verified chapter reader to store pages on your device for offline reading.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
        <div className="flex items-center gap-2 tabular-nums">
          <HardDrive className="h-4 w-4 text-[var(--accent-text)] shrink-0" />
          <span>
            <strong className="text-foreground">{offlineSeriesList.length}</strong> series ·{" "}
            <strong className="text-foreground">{offlineChapters.length}</strong> chapters stored offline
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClearAll}
          className="h-7 px-2.5 text-xs text-[var(--muted-foreground)] hover:text-destructive cursor-pointer"
        >
          <Trash2 className="mr-1 h-3.5 w-3.5" />
          Clear all offline
        </Button>
      </div>

      <div className="space-y-2.5">
        {offlineSeriesList.map((series) => {
          const chCount = series.chapters.length;
          const firstCh = series.chapters[0];
          const lastCh = series.chapters[chCount - 1];
          const rangeLabel =
            chCount > 1
              ? `Ch. ${firstCh.chapterNumber}–${lastCh.chapterNumber}`
              : `Ch. ${firstCh.chapterNumber}`;

          return (
            <div
              key={series.seriesSlug || series.seriesId}
              onClick={() => onSelectSeries(series)}
              className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3 hover:border-[var(--accent-border)] cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative h-[80px] w-[56px] shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-neutral-950">
                  {series.seriesCoverUrl ? (
                    <OptimizedImage
                      src={series.seriesCoverUrl}
                      alt={series.seriesTitle}
                      seriesId={series.seriesId}
                      fit="cover"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-foreground line-clamp-1">
                    {series.seriesTitle}
                  </h3>
                  <p className="mt-0.5 text-xs font-mono text-[var(--text-secondary)] tabular-nums">
                    {chCount} {chCount === 1 ? "chapter" : "chapters"} ({rangeLabel}) ·{" "}
                    {series.totalPageCount} pages
                  </p>
                </div>
              </div>
              <Button size="sm" variant="outline" className="h-8 text-xs shrink-0">
                Open Chapters
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
