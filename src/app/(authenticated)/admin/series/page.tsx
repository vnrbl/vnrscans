"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderPlus,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { adminApiFetch } from "@/lib/admin/api-client";
import { adminHref, publicReaderHref } from "@/lib/admin-routing";
import { SeriesOriginFlag } from "@/components/series/SeriesOriginFlag";
import { ComickMetadataImporter } from "@/components/admin/ComickMetadataImporter";
import {
  AdminPageHeader,
  EmptyWorkspaceState,
  ErrorBanner,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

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
    if (typeof window !== "undefined") setHostname(window.location.hostname);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 220);
    return () => window.clearTimeout(t);
  }, [query]);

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
        pageSize: "15",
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

      {/* Saved Visibility Quick-Tabs */}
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

      {/* Paginated Enterprise Data Table */}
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
        <div className="adm-table-wrap">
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
                        <div className="h-[52px] w-[38px] rounded-md border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] shrink-0" />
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
                          <StatusBadge tone="danger">Counter drift</StatusBadge>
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

          {/* Pagination Footer */}
          <div className="border-t border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[var(--adm-text-secondary)]">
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
