"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderPlus,
  Grid2x2,
  LayoutGrid,
  LayoutList,
  Loader2,
  RefreshCw,
  Rows3,
  Search,
  UploadCloud,
  X,
} from "lucide-react";
import { adminApiFetch } from "@/lib/admin/api-client";
import { adminHref, publicReaderHref } from "@/lib/admin-routing";
import { SeriesOriginFlag } from "@/components/series/SeriesOriginFlag";
import { ComickMetadataImporter } from "@/components/admin/ComickMetadataImporter";
import {
  AdminPageHeader,
  AdminViewModeToolbar,
  type AdminViewModeOption,
  EmptyWorkspaceState,
  ErrorBanner,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type SeriesViewMode = "table" | "cover" | "cards" | "compact";

const SERIES_VIEW_MODES: ReadonlyArray<AdminViewModeOption<SeriesViewMode>> = [
  {
    id: "table",
    label: "Table",
    title: "Operational catalog table with cover thumbnails",
    icon: LayoutList,
  },
  {
    id: "cover",
    label: "Covers",
    title: "2:3 cover poster gallery grid",
    icon: LayoutGrid,
  },
  {
    id: "cards",
    label: "Cards",
    title: "Detailed series metadata & coverage cards",
    icon: Grid2x2,
  },
  {
    id: "compact",
    label: "Compact",
    title: "High-density two-column directory rows",
    icon: Rows3,
  },
];

type SeriesRow = {
  id: string;
  slug: string;
  title: string;
  alternativeTitles: string;
  author: string;
  artist: string;
  type: "manhwa" | "manga" | "manhua" | "novel";
  originCountry: "KR" | "JP" | "CN" | "EN" | "OTHER";
  status: string;
  contentRating: string;
  coverUrl: string;
  releaseYear: number | null;
  isFeatured: boolean;
  isHidden: boolean;
  viewCount: number;
  chapterCount: number;
  verifiedChapterCount: number;
  sampleChapterCount: number;
  draftChapterCount: number;
  scheduledChapterCount: number;
  minPublishedChapter: number | null;
  maxPublishedChapter: number | null;
  hasCountDiscrepancy: boolean;
  genres: string[];
  updatedAt: string;
};

type SeriesListResponse = {
  calculatedAt: string;
  totals: {
    totalSeries: number;
    visibleSeries: number;
    hiddenSeries: number;
    novelSeries: number;
    publishedChaptersTotal: number;
    verifiedReadyChapters: number;
    samplePreviewChapters: number;
    draftPipelineChapters: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
  items: SeriesRow[];
};

export default function AdminSeriesLibraryPage() {
  const router = useRouter();
  const [hostname, setHostname] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<SeriesViewMode>("table");
  const [data, setData] = useState<SeriesListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [integrityFilter, setIntegrityFilter] = useState("all");
  const [sort, setSort] = useState("updated_desc");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newSeries, setNewSeries] = useState({
    title: "",
    slug: "",
    type: "manhwa",
    status: "ongoing",
    contentRating: "teen",
    author: "",
    artist: "",
    releaseYear: "",
    coverUrl: "",
    description: "",
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHostname(window.location.hostname);
      const saved = window.localStorage.getItem("adm-series-view-mode");
      if (
        saved === "table" ||
        saved === "cover" ||
        saved === "cards" ||
        saved === "compact"
      ) {
        setViewMode(saved);
      }
    }
  }, []);

  const handleChangeViewMode = (next: SeriesViewMode) => {
    setViewMode(next);
    setPage(1);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("adm-series-view-mode", next);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 220);
    return () => window.clearTimeout(t);
  }, [query]);

  const effectivePageSize =
    viewMode === "compact" ? 30 : viewMode === "cover" ? 24 : 15;

  const loadSeries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        q: debouncedQuery,
        type: typeFilter,
        status: statusFilter,
        visibility: visibilityFilter,
        integrity: integrityFilter,
        sort,
        page: String(page),
        pageSize: String(effectivePageSize),
      });
      const res = await adminApiFetch<SeriesListResponse>(
        `/api/admin/series?${params.toString()}`
      );
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load Series Library."
      );
    } finally {
      setLoading(false);
    }
  }, [
    debouncedQuery,
    typeFilter,
    statusFilter,
    visibilityFilter,
    integrityFilter,
    sort,
    page,
    effectivePageSize,
  ]);

  useEffect(() => {
    void loadSeries();
  }, [loadSeries]);

  const handleCreateSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    try {
      const res = await adminApiFetch<{ item: { id: string } }>(
        "/api/admin/series",
        {
          method: "POST",
          body: JSON.stringify({
            ...newSeries,
            releaseYear: newSeries.releaseYear
              ? Number(newSeries.releaseYear)
              : null,
          }),
        }
      );
      setCreateOpen(false);
      router.push(adminHref(`/admin/series/${res.item.id}`, hostname));
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Could not create series."
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Content Studio · Authoritative Catalog"
        title="Series Library"
        description="Paginated operational view of all hosted titles, separating original publication run from hosted verified, sample, and draft chapter coverage."
        badges={
          data ? (
            <>
              <StatusBadge tone="accent" mono>
                {data.totals.totalSeries} series
              </StatusBadge>
              <StatusBadge tone="neutral" mono>
                {data.totals.publishedChaptersTotal} published chapters
              </StatusBadge>
            </>
          ) : null
        }
        actions={
          <>
            <ComickMetadataImporter
              onMetadataImported={(meta) => {
                setNewSeries((s) => ({
                  ...s,
                  title: meta.title || s.title,
                  type: meta.type || s.type,
                  status: meta.status || s.status,
                  author: meta.author || s.author,
                  artist: meta.artist || s.artist,
                  releaseYear: meta.releaseYear ? String(meta.releaseYear) : s.releaseYear,
                  description: meta.description || s.description,
                }));
                setCreateOpen(true);
              }}
              onApplied={() => {
                void loadSeries();
              }}
            />
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="adm-btn adm-btn-primary"
            >
              <FolderPlus className="h-4 w-4" />
              New Series
            </button>
          </>
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadSeries()} />
      ) : null}

      {/* Filter & Search Bar */}
      <div className="adm-card p-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="sm:col-span-2 relative">
          <Search className="h-4 w-4 text-[var(--adm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, slug, alt name, author, artist…"
            aria-label="Search series library"
            className="adm-input pl-9"
          />
        </div>

        <select
          aria-label="Filter by format"
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="adm-select"
        >
          <option value="all">All formats</option>
          <option value="manhwa">KR · Manhwa</option>
          <option value="manga">JP · Manga</option>
          <option value="manhua">CN · Manhua</option>
          <option value="novel">Light Novels</option>
        </select>

        <select
          aria-label="Filter by original run status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="adm-select"
        >
          <option value="all">All run statuses</option>
          <option value="ongoing">Ongoing</option>
          <option value="completed">Completed</option>
          <option value="hiatus">Hiatus</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <select
          aria-label="Filter by visibility or integrity"
          value={integrityFilter}
          onChange={(e) => {
            setIntegrityFilter(e.target.value);
            setPage(1);
          }}
          className="adm-select"
        >
          <option value="all">All manifest states</option>
          <option value="verified">Verified chapters</option>
          <option value="sample_only">Has sample previews</option>
          <option value="drift">Counter drift</option>
          <option value="empty">0 hosted chapters</option>
        </select>

        <div className="flex items-center gap-2">
          <select
            aria-label="Sort series"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="adm-select"
          >
            <option value="updated_desc">Recently updated</option>
            <option value="title_asc">Title (A–Z)</option>
            <option value="chapters_desc">Most chapters</option>
            <option value="views_desc">Most views</option>
          </select>
          <button
            type="button"
            aria-label="Refresh series table"
            title="Refresh"
            onClick={() => void loadSeries()}
            className="adm-btn adm-btn-secondary px-2.5"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Saved Visibility Quick-Tabs + View Mode Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "all", label: "All Series" },
            { id: "visible", label: "Publicly Listed" },
            { id: "featured", label: "Hero Spotlight" },
            { id: "hidden", label: "Hidden / Archived" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={visibilityFilter === tab.id}
              onClick={() => {
                setVisibilityFilter(tab.id);
                setPage(1);
              }}
              className={`adm-btn adm-btn-sm ${
                visibilityFilter === tab.id
                  ? "adm-btn-primary"
                  : "adm-btn-secondary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <AdminViewModeToolbar
          ariaLabel="Series library view mode"
          ariaControls="adm-series-results"
          options={SERIES_VIEW_MODES}
          value={viewMode}
          onChange={handleChangeViewMode}
        />
      </div>

      {/* Paginated Multi-View Catalog Results */}
      {loading && !data ? (
        <div className="adm-card p-10 flex items-center justify-center gap-2.5 text-[14px] text-[var(--adm-text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading authoritative catalog from Supabase…</span>
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyWorkspaceState
          title="No series match your current filters"
          description="Clear search filters or create a new series record."
          action={
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setTypeFilter("all");
                setStatusFilter("all");
                setVisibilityFilter("all");
                setIntegrityFilter("all");
              }}
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              Reset all filters
            </button>
          }
        />
      ) : (
        <div id="adm-series-results" className="space-y-4">
          {/* VIEW MODE 1: ENTERPRISE DATA TABLE */}
          {viewMode === "table" && (
            <div
              role="region"
              aria-label="Series library table"
              tabIndex={0}
              className="adm-table-wrap"
            >
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Series</th>
                    <th>Origin &amp; Run</th>
                    <th>Hosted Chapters</th>
                    <th>Visibility</th>
                    <th>Views</th>
                    <th className="text-right">Workspace Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="flex items-center gap-3 min-w-[230px]">
                          {row.coverUrl ? (
                            <img
                              src={row.coverUrl}
                              alt=""
                              width={38}
                              height={52}
                              loading="lazy"
                              className="h-[52px] w-[38px] rounded-md object-cover border border-[var(--adm-border-subtle)] shrink-0 bg-[var(--adm-bg-elevated)]"
                            />
                          ) : (
                            <div className="h-[52px] w-[38px] rounded-md border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] grid place-items-center shrink-0">
                              <BookOpen className="h-3.5 w-3.5 text-[var(--adm-text-muted)]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={adminHref(`/admin/series/${row.id}`, hostname)}
                              className="font-semibold text-[14.5px] text-[var(--adm-text-primary)] hover:text-[var(--adm-accent)] block truncate max-w-[290px]"
                            >
                              {row.title}
                            </Link>
                            <div className="adm-meta adm-mono truncate max-w-[290px]">
                              /{row.slug}
                            </div>
                            {row.author || row.artist ? (
                              <div className="adm-meta truncate max-w-[290px]">
                                {[row.author, row.artist]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="flex flex-col gap-1 items-start">
                          <div className="inline-flex items-center gap-1.5 text-[13px] font-medium capitalize">
                            <SeriesOriginFlag
                              type={row.type}
                              alternativeTitles={row.alternativeTitles}
                            />
                            <span>{row.type}</span>
                          </div>
                          <span className="adm-meta capitalize">
                            Original: {row.status}
                            {row.releaseYear ? ` · ${row.releaseYear}` : ""}
                          </span>
                        </div>
                      </td>

                      <td>
                        <div className="space-y-1 adm-tabular">
                          <div className="font-medium text-[14px]">
                            {row.chapterCount} published
                            {row.minPublishedChapter !== null &&
                            row.maxPublishedChapter !== null ? (
                              <span className="text-[var(--adm-text-secondary)] font-normal">
                                {" "}
                                (Ch. {row.minPublishedChapter}–
                                {row.maxPublishedChapter})
                              </span>
                            ) : null}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {row.verifiedChapterCount > 0 ? (
                              <StatusBadge tone="success">
                                {row.verifiedChapterCount} verified
                              </StatusBadge>
                            ) : null}
                            {row.sampleChapterCount > 0 ? (
                              <StatusBadge tone="warning">
                                {row.sampleChapterCount} sample
                              </StatusBadge>
                            ) : null}
                            {row.draftChapterCount > 0 ? (
                              <StatusBadge tone="info">
                                {row.draftChapterCount} draft
                              </StatusBadge>
                            ) : null}
                            {row.hasCountDiscrepancy ? (
                              <StatusBadge tone="danger">
                                Counter drift
                              </StatusBadge>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {row.isHidden ? (
                            <StatusBadge tone="danger">Hidden</StatusBadge>
                          ) : (
                            <StatusBadge tone="success">Public</StatusBadge>
                          )}
                          {row.isFeatured ? (
                            <StatusBadge tone="accent">Spotlight</StatusBadge>
                          ) : null}
                        </div>
                      </td>

                      <td className="adm-tabular text-[13.5px] text-[var(--adm-text-secondary)]">
                        {row.viewCount.toLocaleString()}
                      </td>

                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={adminHref(`/admin/series/${row.id}`, hostname)}
                            className="adm-btn adm-btn-secondary adm-btn-sm"
                          >
                            Manage
                          </Link>
                          <Link
                            href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(row.id)}`}
                            aria-label={`Upload chapter for ${row.title}`}
                            title="Upload chapter"
                            className="adm-btn adm-btn-ghost adm-btn-sm px-2"
                          >
                            <UploadCloud className="h-4 w-4" />
                          </Link>
                          <a
                            href={publicReaderHref(`/title/${row.slug}`, hostname)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${row.title} on public reader`}
                            title="View public page"
                            className="adm-btn adm-btn-ghost adm-btn-sm px-2"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* VIEW MODE 2: 2:3 COVER POSTER GALLERY */}
          {viewMode === "cover" && (
            <div className="grid gap-3.5 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              {data.items.map((row) => (
                <article
                  key={row.id}
                  className="adm-card overflow-hidden flex flex-col hover:border-[var(--adm-border-strong)] transition-colors"
                >
                  <div className="relative aspect-[2/3] w-full bg-[var(--adm-bg-elevated)] overflow-hidden">
                    {row.coverUrl ? (
                      <img
                        src={row.coverUrl}
                        alt={`${row.title} cover`}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full grid place-items-center text-[var(--adm-text-muted)]">
                        <BookOpen className="h-7 w-7" />
                      </div>
                    )}

                    {/* Top Overlay: Origin + Visibility / Chapter Pill */}
                    <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-md bg-black/75 backdrop-blur-sm border border-white/15 px-1.5 py-0.5 text-[11px] font-medium text-white capitalize">
                        <SeriesOriginFlag
                          type={row.type}
                          alternativeTitles={row.alternativeTitles}
                        />
                        <span>{row.type}</span>
                      </span>
                      <span className="rounded-md bg-black/80 backdrop-blur-sm border border-white/15 px-2 py-0.5 text-[11.5px] font-bold text-white adm-tabular shadow">
                        {row.chapterCount} ch
                      </span>
                    </div>

                    {/* Bottom Gradient Overlay: Coverage + Visibility */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-2.5 pt-8 space-y-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${
                            row.isHidden
                              ? "bg-red-500/25 text-red-200 border border-red-400/35"
                              : "bg-emerald-500/25 text-emerald-200 border border-emerald-400/35"
                          }`}
                        >
                          {row.isHidden ? "Hidden" : "Public"}
                        </span>
                        {row.isFeatured ? (
                          <span className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold bg-blue-500/30 text-blue-200 border border-blue-400/35">
                            Spotlight
                          </span>
                        ) : null}
                        {row.verifiedChapterCount > 0 ? (
                          <span className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold bg-sky-500/25 text-sky-200 border border-sky-400/35 adm-tabular">
                            {row.verifiedChapterCount} verified
                          </span>
                        ) : row.sampleChapterCount > 0 ? (
                          <span className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold bg-amber-500/25 text-amber-200 border border-amber-400/35 adm-tabular">
                            {row.sampleChapterCount} sample
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11.5px] text-neutral-200 adm-tabular truncate">
                        {row.minPublishedChapter !== null &&
                        row.maxPublishedChapter !== null
                          ? `Ch. ${row.minPublishedChapter}–${row.maxPublishedChapter}`
                          : "0 hosted"}{" "}
                        · {row.viewCount.toLocaleString()} views
                      </div>
                    </div>
                  </div>

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <Link
                        href={adminHref(`/admin/series/${row.id}`, hostname)}
                        className="font-semibold text-[13.5px] text-[var(--adm-text-primary)] hover:text-[var(--adm-accent)] block truncate"
                      >
                        {row.title}
                      </Link>
                      <div className="adm-meta truncate capitalize">
                        {[row.author || row.artist, row.status]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>

                    <footer className="flex items-center gap-1 pt-1.5 border-t border-[var(--adm-border-subtle)]">
                      <Link
                        href={adminHref(`/admin/series/${row.id}`, hostname)}
                        className="adm-btn adm-btn-secondary adm-btn-sm flex-1 justify-center"
                      >
                        Manage
                      </Link>
                      <Link
                        href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(row.id)}`}
                        aria-label={`Upload chapter for ${row.title}`}
                        title="Upload chapter"
                        className="adm-btn adm-btn-ghost adm-btn-sm px-2"
                      >
                        <UploadCloud className="h-3.5 w-3.5" />
                      </Link>
                      <a
                        href={publicReaderHref(`/title/${row.slug}`, hostname)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${row.title} on public reader`}
                        title="View public page"
                        className="adm-btn adm-btn-ghost adm-btn-sm px-2"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </footer>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* VIEW MODE 3: DETAILED METADATA & COVERAGE CARDS */}
          {viewMode === "cards" && (
            <div className="grid gap-3.5 md:grid-cols-2 2xl:grid-cols-3">
              {data.items.map((row) => (
                <article
                  key={row.id}
                  className="adm-card p-3.5 flex gap-3.5 items-start hover:border-[var(--adm-border-strong)] transition-colors"
                >
                  <div className="relative h-[112px] w-[78px] rounded-md overflow-hidden border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] shrink-0">
                    {row.coverUrl ? (
                      <img
                        src={row.coverUrl}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full grid place-items-center text-[var(--adm-text-muted)]">
                        <BookOpen className="h-5 w-5" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={adminHref(`/admin/series/${row.id}`, hostname)}
                          className="font-semibold text-[14.5px] text-[var(--adm-text-primary)] hover:text-[var(--adm-accent)] truncate"
                        >
                          {row.title}
                        </Link>
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium capitalize text-[var(--adm-text-secondary)] shrink-0">
                          <SeriesOriginFlag
                            type={row.type}
                            alternativeTitles={row.alternativeTitles}
                          />
                          {row.type}
                        </span>
                      </div>
                      <div className="adm-meta adm-mono truncate">
                        /{row.slug}
                        {row.releaseYear ? ` · ${row.releaseYear}` : ""} ·{" "}
                        <span className="capitalize">{row.status}</span>
                      </div>
                      {row.author || row.artist ? (
                        <div className="adm-meta truncate">
                          {[row.author, row.artist].filter(Boolean).join(" · ")}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 adm-tabular">
                      {row.isHidden ? (
                        <StatusBadge tone="danger">Hidden</StatusBadge>
                      ) : (
                        <StatusBadge tone="success">Public</StatusBadge>
                      )}
                      {row.isFeatured ? (
                        <StatusBadge tone="accent">Spotlight</StatusBadge>
                      ) : null}
                      <StatusBadge tone="neutral" mono>
                        {row.chapterCount} ch
                        {row.minPublishedChapter !== null &&
                        row.maxPublishedChapter !== null
                          ? ` (${row.minPublishedChapter}–${row.maxPublishedChapter})`
                          : ""}
                      </StatusBadge>
                      {row.verifiedChapterCount > 0 ? (
                        <StatusBadge tone="success">
                          {row.verifiedChapterCount} verified
                        </StatusBadge>
                      ) : null}
                      {row.sampleChapterCount > 0 ? (
                        <StatusBadge tone="warning">
                          {row.sampleChapterCount} sample
                        </StatusBadge>
                      ) : null}
                      {row.hasCountDiscrepancy ? (
                        <StatusBadge tone="danger">Counter drift</StatusBadge>
                      ) : null}
                    </div>

                    {row.genres.length > 0 ? (
                      <div className="adm-meta truncate">
                        {row.genres.slice(0, 4).join(" · ")}
                      </div>
                    ) : null}

                    <footer className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--adm-border-subtle)]">
                      <span className="adm-meta adm-tabular">
                        {row.viewCount.toLocaleString()} views
                      </span>
                      <div className="flex items-center gap-1">
                        <Link
                          href={adminHref(`/admin/series/${row.id}`, hostname)}
                          className="adm-btn adm-btn-secondary adm-btn-sm"
                        >
                          Manage
                        </Link>
                        <Link
                          href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(row.id)}`}
                          aria-label={`Upload chapter for ${row.title}`}
                          title="Upload chapter"
                          className="adm-btn adm-btn-ghost adm-btn-sm px-2"
                        >
                          <UploadCloud className="h-3.5 w-3.5" />
                        </Link>
                        <a
                          href={publicReaderHref(`/title/${row.slug}`, hostname)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${row.title} on public reader`}
                          title="View public page"
                          className="adm-btn adm-btn-ghost adm-btn-sm px-2"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </footer>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* VIEW MODE 4: HIGH-DENSITY COMPACT DIRECTORY STRIPS */}
          {viewMode === "compact" && (
            <div className="grid gap-2 lg:grid-cols-2">
              {data.items.map((row) => (
                <article
                  key={row.id}
                  className="adm-card px-3 py-2 flex items-center justify-between gap-3 hover:border-[var(--adm-border-strong)] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {row.coverUrl ? (
                      <img
                        src={row.coverUrl}
                        alt=""
                        width={30}
                        height={42}
                        loading="lazy"
                        className="h-[42px] w-[30px] rounded object-cover border border-[var(--adm-border-subtle)] shrink-0 bg-[var(--adm-bg-elevated)]"
                      />
                    ) : (
                      <div className="h-[42px] w-[30px] rounded border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] grid place-items-center shrink-0">
                        <BookOpen className="h-3.5 w-3.5 text-[var(--adm-text-muted)]" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <SeriesOriginFlag
                          type={row.type}
                          alternativeTitles={row.alternativeTitles}
                        />
                        <Link
                          href={adminHref(`/admin/series/${row.id}`, hostname)}
                          className="font-semibold text-[13.5px] text-[var(--adm-text-primary)] hover:text-[var(--adm-accent)] truncate"
                        >
                          {row.title}
                        </Link>
                      </div>
                      <div className="adm-meta adm-tabular truncate">
                        {row.chapterCount} ch
                        {row.minPublishedChapter !== null &&
                        row.maxPublishedChapter !== null
                          ? ` (Ch. ${row.minPublishedChapter}–${row.maxPublishedChapter})`
                          : ""}{" "}
                        · {row.isHidden ? "Hidden" : "Public"} ·{" "}
                        {row.viewCount.toLocaleString()} views
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Link
                      href={adminHref(`/admin/series/${row.id}`, hostname)}
                      className="adm-btn adm-btn-secondary adm-btn-sm"
                    >
                      Manage
                    </Link>
                    <Link
                      href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(row.id)}`}
                      aria-label={`Upload chapter for ${row.title}`}
                      title="Upload chapter"
                      className="adm-btn adm-btn-ghost adm-btn-sm px-2"
                    >
                      <UploadCloud className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Shared Pagination Footer across all 4 view modes */}
          <div className="adm-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[var(--adm-text-secondary)]">
            <span className="adm-tabular">
              Showing{" "}
              <strong>
                {(data.pagination.page - 1) * data.pagination.pageSize + 1}–
                {Math.min(
                  data.pagination.page * data.pagination.pageSize,
                  data.pagination.totalItems
                )}
              </strong>{" "}
              of <strong>{data.pagination.totalItems}</strong> series
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="adm-btn adm-btn-secondary adm-btn-sm"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <span className="adm-tabular px-2">
                Page {data.pagination.page} / {data.pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={data.pagination.page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="adm-btn adm-btn-secondary adm-btn-sm"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create New Series Dialog */}
      {createOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adm-create-series-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
        >
          <form
            onSubmit={handleCreateSeries}
            className="adm-card-elevated w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 id="adm-create-series-title" className="adm-section-title">
                Create New Series Workspace
              </h2>
              <button
                type="button"
                aria-label="Close new series modal"
                onClick={() => setCreateOpen(false)}
                className="adm-btn adm-btn-ghost adm-btn-sm"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {createError ? <ErrorBanner message={createError} /> : null}

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="adm-label" htmlFor="new-series-title">
                  Canonical Title *
                </label>
                <input
                  id="new-series-title"
                  required
                  value={newSeries.title}
                  onChange={(e) =>
                    setNewSeries((s) => ({ ...s, title: e.target.value }))
                  }
                  placeholder="e.g. Omniscient Reader's Viewpoint"
                  className="adm-input"
                />
              </div>

              <div>
                <label className="adm-label" htmlFor="new-series-slug">
                  URL Slug (auto-generated if blank)
                </label>
                <input
                  id="new-series-slug"
                  value={newSeries.slug}
                  onChange={(e) =>
                    setNewSeries((s) => ({ ...s, slug: e.target.value }))
                  }
                  placeholder="omniscient-readers-viewpoint"
                  className="adm-input adm-mono"
                />
              </div>

              <div>
                <label className="adm-label" htmlFor="new-series-type">
                  Format &amp; Origin
                </label>
                <select
                  id="new-series-type"
                  value={newSeries.type}
                  onChange={(e) =>
                    setNewSeries((s) => ({ ...s, type: e.target.value }))
                  }
                  className="adm-select"
                >
                  <option value="manhwa">Manhwa (KR)</option>
                  <option value="manga">Manga (JP)</option>
                  <option value="manhua">Manhua (CN)</option>
                  <option value="novel">Light Novel</option>
                </select>
              </div>

              <div>
                <label className="adm-label" htmlFor="new-series-status">
                  Original Publication Status
                </label>
                <select
                  id="new-series-status"
                  value={newSeries.status}
                  onChange={(e) =>
                    setNewSeries((s) => ({ ...s, status: e.target.value }))
                  }
                  className="adm-select"
                >
                  <option value="ongoing">Ongoing</option>
                  <option value="completed">Completed</option>
                  <option value="hiatus">Hiatus</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="adm-label" htmlFor="new-series-rating">
                  Content Rating
                </label>
                <select
                  id="new-series-rating"
                  value={newSeries.contentRating}
                  onChange={(e) =>
                    setNewSeries((s) => ({
                      ...s,
                      contentRating: e.target.value,
                    }))
                  }
                  className="adm-select"
                >
                  <option value="all">All Ages</option>
                  <option value="teen">Teen (13+)</option>
                  <option value="mature">Mature (17+)</option>
                  <option value="adult">Adult (18+)</option>
                </select>
              </div>

              <div>
                <label className="adm-label" htmlFor="new-series-author">
                  Author
                </label>
                <input
                  id="new-series-author"
                  value={newSeries.author}
                  onChange={(e) =>
                    setNewSeries((s) => ({ ...s, author: e.target.value }))
                  }
                  className="adm-input"
                />
              </div>

              <div>
                <label className="adm-label" htmlFor="new-series-artist">
                  Artist
                </label>
                <input
                  id="new-series-artist"
                  value={newSeries.artist}
                  onChange={(e) =>
                    setNewSeries((s) => ({ ...s, artist: e.target.value }))
                  }
                  className="adm-input"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="adm-label" htmlFor="new-series-cover">
                  Primary Cover Image URL
                </label>
                <input
                  id="new-series-cover"
                  value={newSeries.coverUrl}
                  onChange={(e) =>
                    setNewSeries((s) => ({ ...s, coverUrl: e.target.value }))
                  }
                  placeholder="https://media.vnrscans.com/covers/..."
                  className="adm-input adm-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="adm-label" htmlFor="new-series-desc">
                  Synopsis
                </label>
                <textarea
                  id="new-series-desc"
                  rows={3}
                  value={newSeries.description}
                  onChange={(e) =>
                    setNewSeries((s) => ({ ...s, description: e.target.value }))
                  }
                  className="adm-textarea"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--adm-border-subtle)]">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="adm-btn adm-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="adm-btn adm-btn-primary"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                Create &amp; Open Workspace
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
