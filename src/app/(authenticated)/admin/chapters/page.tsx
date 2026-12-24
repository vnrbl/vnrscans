"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { adminApiFetch } from "@/lib/admin/api-client";
import { adminHref, publicReaderHref } from "@/lib/admin-routing";
import {
  AdminPageHeader,
  ConfirmDangerDialog,
  EmptyWorkspaceState,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type ChapterListItem = {
  id: string;
  seriesId: string;
  seriesTitle: string;
  seriesSlug: string;
  seriesType: string;
  slug: string;
  chapterNumber: number;
  chapterType: "comic" | "novel";
  title: string;
  status: "published" | "draft" | "scheduled";
  workflowStage: string;
  scheduledAt: string | null;
  pageCount: number;
  viewCount: number;
  isSample: boolean;
  manifestStatus: string;
  updatedAt: string;
};

type ChaptersResponse = {
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
  items: ChapterListItem[];
};

type ChapterDetailPayload = {
  chapter: {
    id: string;
    series_id: string;
    slug: string;
    chapter_number: number;
    chapter_type: "comic" | "novel";
    title: string | null;
    status: "published" | "draft" | "scheduled";
    workflow_stage: string | null;
    scheduled_at: string | null;
    scanlation_group: string | null;
    novel_content: string | null;
    is_sample?: boolean | null;
    updated_at: string;
    series?: { id: string; title: string; slug: string; type: string };
  };
  pages: Array<{
    id: string;
    page_number: number;
    image_url: string;
    storage_key: string | null;
    width: number | null;
    height: number | null;
  }>;
  revisions: Array<{
    id: string;
    title: string;
    createdAt: string;
    author: string;
    pageCount: number;
  }>;
};

export default function AdminChaptersExplorerPage() {
  const [hostname, setHostname] = useState<string | null>(null);
  const [data, setData] = useState<ChaptersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [manifestFilter, setManifestFilter] = useState("all");
  const [formatFilter, setFormatFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Slide-over Chapter Inspector & Manifest Editor
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ChapterDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [savingDetail, setSavingDetail] = useState(false);
  const [editForm, setEditForm] = useState({
    chapterNumber: "",
    title: "",
    status: "published" as "published" | "draft" | "scheduled",
    workflowStage: "published",
    isSample: false,
    pages: [] as ChapterDetailPayload["pages"],
  });

  const [archiveTarget, setArchiveTarget] = useState<ChapterListItem | null>(
    null
  );
  const [archiving, setArchiving] = useState(false);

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

  const loadChapters = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        q: debouncedQuery,
        status: statusFilter,
        manifest: manifestFilter,
        format: formatFilter,
        page: String(page),
        pageSize: "25",
      });
      const res = await adminApiFetch<ChaptersResponse>(
        `/api/admin/chapters?${params.toString()}`
      );
      setData(res);
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load chapters.");
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, statusFilter, manifestFilter, formatFilter, page]);

  useEffect(() => {
    void loadChapters();
  }, [loadChapters]);

  const openInspector = async (chapterId: string) => {
    setActiveChapterId(chapterId);
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await adminApiFetch<ChapterDetailPayload>(
        `/api/admin/chapters/${chapterId}`
      );
      setDetail(res);
      setEditForm({
        chapterNumber: String(res.chapter.chapter_number),
        title: res.chapter.title || "",
        status: res.chapter.status,
        workflowStage:
          res.chapter.workflow_stage ||
          (res.chapter.status === "published" ? "published" : "qc"),
        isSample: Boolean(res.chapter.is_sample),
        pages: res.pages,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to inspect chapter."
      );
      setActiveChapterId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveChapterDetail = async () => {
    if (!detail) return;
    setSavingDetail(true);
    setError(null);
    try {
      await adminApiFetch(`/api/admin/chapters/${detail.chapter.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          expectedUpdatedAt: detail.chapter.updated_at,
          chapterNumber: Number(editForm.chapterNumber),
          title: editForm.title,
          status: editForm.status,
          workflowStage: editForm.workflowStage,
          isSample: editForm.isSample,
          pages: editForm.pages,
        }),
      });
      setNotice(
        `Saved Chapter ${editForm.chapterNumber} manifest and synchronized series counters.`
      );
      setActiveChapterId(null);
      await loadChapters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save chapter.");
    } finally {
      setSavingDetail(false);
    }
  };

  const handleRollbackRevision = async (revisionId: string) => {
    if (!detail) return;
    setSavingDetail(true);
    try {
      await adminApiFetch(`/api/admin/chapters/${detail.chapter.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "rollback_revision",
          revisionId,
        }),
      });
      setNotice("Restored chapter page manifest from revision snapshot.");
      await openInspector(detail.chapter.id);
      await loadChapters();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to roll back revision."
      );
    } finally {
      setSavingDetail(false);
    }
  };

  const handleBulkStage = async (nextStage: string) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setError(null);
    try {
      await adminApiFetch("/api/admin/chapters", {
        method: "POST",
        body: JSON.stringify({
          action: "bulk_stage",
          chapterIds: selectedIds,
          workflowStage: nextStage,
        }),
      });
      setNotice(
        `Updated ${selectedIds.length} chapters to stage "${nextStage.toUpperCase()}".`
      );
      await loadChapters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk update failed.");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleArchiveChapter = async (reason: string) => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await adminApiFetch(`/api/admin/chapters/${archiveTarget.id}`, {
        method: "DELETE",
        body: JSON.stringify({ reason }),
      });
      setNotice(
        `Archived ${archiveTarget.seriesTitle} Ch. ${archiveTarget.chapterNumber} to Recycle Bin.`
      );
      setArchiveTarget(null);
      await loadChapters();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to archive chapter."
      );
    } finally {
      setArchiving(false);
    }
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    setEditForm((prev) => {
      const next = [...prev.pages];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return {
        ...prev,
        pages: next.map((p, i) => ({ ...p, page_number: i + 1 })),
      };
    });
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Content Studio · Chapter & Manifest Explorer"
        title="Chapters & Volumes"
        description="Inspect ordered page manifests, distinguish verified releases from sample previews, transition workflow stages, and roll back chapter revisions safely."
        badges={
          data ? (
            <StatusBadge tone="accent" mono>
              {data.pagination.totalItems.toLocaleString()} chapters
            </StatusBadge>
          ) : null
        }
        actions={
          <Link
            href={adminHref("/admin/upload", hostname)}
            className="adm-btn adm-btn-primary"
          >
            <UploadCloud className="h-4 w-4" />
            Upload Chapter
          </Link>
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadChapters()} />
      ) : null}
      {notice ? <InlineSuccessNotice message={notice} /> : null}

      {/* Filter Bar */}
      <div className="adm-card p-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2 relative">
          <Search className="h-4 w-4 text-[var(--adm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by series title, chapter number, or chapter title…"
            aria-label="Search chapters"
            className="adm-input pl-9"
          />
        </div>

        <select
          aria-label="Filter by chapter status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="adm-select"
        >
          <option value="all">All publication states</option>
          <option value="published">Published</option>
          <option value="draft">Draft (Pipeline)</option>
          <option value="scheduled">Scheduled</option>
        </select>

        <select
          aria-label="Filter by manifest verification"
          value={manifestFilter}
          onChange={(e) => {
            setManifestFilter(e.target.value);
            setPage(1);
          }}
          className="adm-select"
        >
          <option value="all">All manifest types</option>
          <option value="verified">Verified manifests</option>
          <option value="sample">Sample previews</option>
        </select>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by format"
            value={formatFilter}
            onChange={(e) => {
              setFormatFilter(e.target.value);
              setPage(1);
            }}
            className="adm-select"
          >
            <option value="all">Comics &amp; Novels</option>
            <option value="comic">Comic Panels</option>
            <option value="novel">Novel Prose</option>
          </select>
          <button
            type="button"
            aria-label="Refresh chapters"
            onClick={() => void loadChapters()}
            className="adm-btn adm-btn-secondary px-2.5"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 ? (
        <div className="adm-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-[var(--adm-accent-border)]">
          <span className="text-[13.5px] font-medium adm-tabular">
            {selectedIds.length} chapters selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkStage("qc")}
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              Move to Draft (QC)
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkStage("published")}
              className="adm-btn adm-btn-primary adm-btn-sm"
            >
              Mark Published
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="adm-btn adm-btn-ghost adm-btn-sm"
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {/* Chapters Data Table */}
      {loading && !data ? (
        <div className="adm-card p-10 flex items-center justify-center gap-2.5 text-[14px] text-[var(--adm-text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading chapter manifests…</span>
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyWorkspaceState
          title="No chapters match your filters"
          description="Adjust status or manifest filters, or upload a new chapter."
        />
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th className="w-9">
                  <input
                    type="checkbox"
                    aria-label="Select all chapters on page"
                    checked={
                      data.items.length > 0 &&
                      selectedIds.length === data.items.length
                    }
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked ? data.items.map((i) => i.id) : []
                      )
                    }
                  />
                </th>
                <th>Series</th>
                <th>Chapter</th>
                <th>State &amp; Stage</th>
                <th>Manifest</th>
                <th>Pages / Views</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((ch) => (
                <tr key={ch.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${ch.seriesTitle} chapter ${ch.chapterNumber}`}
                      checked={selectedIds.includes(ch.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked
                            ? [...prev, ch.id]
                            : prev.filter((id) => id !== ch.id)
                        )
                      }
                    />
                  </td>
                  <td>
                    <Link
                      href={adminHref(`/admin/series/${ch.seriesId}`, hostname)}
                      className="font-medium hover:text-[var(--adm-accent)] block truncate max-w-[240px]"
                    >
                      {ch.seriesTitle}
                    </Link>
                    <span className="adm-meta capitalize">{ch.seriesType}</span>
                  </td>
                  <td className="adm-tabular">
                    <div className="font-semibold">Ch. {ch.chapterNumber}</div>
                    {ch.title ? (
                      <div className="adm-meta truncate max-w-[200px]">
                        {ch.title}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <StatusBadge
                      tone={
                        ch.status === "published"
                          ? "success"
                          : ch.status === "scheduled"
                            ? "info"
                            : "warning"
                      }
                    >
                      {ch.status === "published"
                        ? "Published"
                        : ch.workflowStage.toUpperCase()}
                    </StatusBadge>
                  </td>
                  <td>
                    {ch.isSample ? (
                      <StatusBadge tone="warning">Sample Preview</StatusBadge>
                    ) : (
                      <StatusBadge tone="success">Verified</StatusBadge>
                    )}
                  </td>
                  <td className="adm-tabular adm-meta">
                    {ch.chapterType === "novel"
                      ? "Prose"
                      : `${ch.pageCount} pages`}{" "}
                    · {ch.viewCount.toLocaleString()} views
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => void openInspector(ch.id)}
                        className="adm-btn adm-btn-secondary adm-btn-sm"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Manifest
                      </button>
                      <a
                        href={publicReaderHref(
                          `/title/${ch.seriesSlug}/${ch.slug}`,
                          hostname
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Read ${ch.seriesTitle} Ch. ${ch.chapterNumber}`}
                        title="Open in reader"
                        className="adm-btn adm-btn-ghost adm-btn-sm px-2"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setArchiveTarget(ch)}
                        aria-label={`Archive ${ch.seriesTitle} Ch. ${ch.chapterNumber} to Recycle Bin`}
                        title="Archive to Recycle Bin"
                        className="adm-btn adm-btn-ghost adm-btn-sm px-2 text-[var(--adm-danger)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[var(--adm-text-secondary)]">
            <span className="adm-tabular">
              Page {data.pagination.page} of {data.pagination.totalPages} (
              {data.pagination.totalItems.toLocaleString()} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="adm-btn adm-btn-secondary adm-btn-sm"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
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

      {/* Slide-over Chapter Manifest & Revision Drawer */}
      {activeChapterId ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chapter Manifest Inspector"
          className="fixed inset-0 z-50 flex justify-end bg-black/60"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveChapterId(null);
          }}
        >
          <div className="w-full max-w-xl h-full bg-[var(--adm-bg-surface)] border-l border-[var(--adm-border-default)] flex flex-col">
            <div className="px-5 py-4 border-b border-[var(--adm-border-subtle)] flex items-center justify-between gap-3">
              <div>
                <h2 className="adm-section-title">
                  {detail?.chapter.series?.title || "Chapter"} · Ch.{" "}
                  {editForm.chapterNumber}
                </h2>
                <p className="adm-meta adm-mono">
                  {detail?.chapter.id || activeChapterId}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close chapter inspector"
                onClick={() => setActiveChapterId(null)}
                className="adm-btn adm-btn-ghost adm-btn-sm"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="flex-1 flex items-center justify-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading ordered page manifest…</span>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="adm-label" htmlFor="ch-edit-num">
                      Canonical Chapter Number
                    </label>
                    <input
                      id="ch-edit-num"
                      type="number"
                      step="0.1"
                      value={editForm.chapterNumber}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          chapterNumber: e.target.value,
                        }))
                      }
                      className="adm-input adm-tabular"
                    />
                  </div>
                  <div>
                    <label className="adm-label" htmlFor="ch-edit-status">
                      Publication Status
                    </label>
                    <select
                      id="ch-edit-status"
                      value={editForm.status}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          status: e.target.value as any,
                        }))
                      }
                      className="adm-select"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft (Pipeline)</option>
                      <option value="scheduled">Scheduled</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="adm-label" htmlFor="ch-edit-title">
                      Chapter Title
                    </label>
                    <input
                      id="ch-edit-title"
                      value={editForm.title}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, title: e.target.value }))
                      }
                      placeholder="Optional episode subtitle"
                      className="adm-input"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-between rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-3.5 py-2.5">
                    <div>
                      <div className="text-[13.5px] font-medium">
                        Sample / Placeholder Preview Flag
                      </div>
                      <div className="adm-meta">
                        Excludes sample chapters from verified Qi, leaderboards,
                        and offline downloads.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      aria-label="Flag chapter as sample preview"
                      checked={editForm.isSample}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          isSample: e.target.checked,
                        }))
                      }
                      className="h-4 w-4"
                    />
                  </div>
                </div>

                {/* Ordered Page Manifest */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="adm-subsection-title">
                      Ordered Page Manifest ({editForm.pages.length} pages)
                    </h3>
                    <Link
                      href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(detail.chapter.series_id)}&chapter=${encodeURIComponent(String(detail.chapter.chapter_number))}`}
                      className="adm-btn adm-btn-secondary adm-btn-sm"
                    >
                      Replace via Upload Studio
                    </Link>
                  </div>

                  {editForm.pages.length === 0 ? (
                    <div className="rounded-lg border border-[var(--adm-border-subtle)] p-4 text-[13.5px] text-[var(--adm-text-secondary)]">
                      No image pages attached to this chapter.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                      {editForm.pages.map((p, idx) => (
                        <div
                          key={`${p.id}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="adm-mono text-[12.5px] text-[var(--adm-text-muted)] w-7">
                              #{idx + 1}
                            </span>
                            <span className="adm-mono text-[12.5px] truncate">
                              {p.image_url}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Move page ${idx + 1} up`}
                              disabled={idx === 0}
                              onClick={() => movePage(idx, -1)}
                              className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move page ${idx + 1} down`}
                              disabled={idx === editForm.pages.length - 1}
                              onClick={() => movePage(idx, 1)}
                              className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove page ${idx + 1}`}
                              onClick={() =>
                                setEditForm((f) => ({
                                  ...f,
                                  pages: f.pages
                                    .filter((_, i) => i !== idx)
                                    .map((pg, i) => ({
                                      ...pg,
                                      page_number: i + 1,
                                    })),
                                }))
                              }
                              className="adm-btn adm-btn-ghost adm-btn-sm px-1.5 text-[var(--adm-danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Saved Revision Rollback History */}
                <div className="space-y-2.5 pt-2 border-t border-[var(--adm-border-subtle)]">
                  <h3 className="adm-subsection-title flex items-center gap-2">
                    <History className="h-4 w-4 text-[var(--adm-text-secondary)]" />
                    Saved Revision Snapshots ({detail.revisions.length})
                  </h3>
                  {detail.revisions.length === 0 ? (
                    <p className="adm-meta">
                      Any manifest edit or Upload Studio replacement
                      automatically records a 1-click rollback snapshot here.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {detail.revisions.map((rev) => (
                        <div
                          key={rev.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium truncate">
                              {rev.title}
                            </div>
                            <div className="adm-meta adm-mono">
                              {new Date(rev.createdAt).toLocaleString()} ·{" "}
                              {rev.pageCount} pages
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={savingDetail}
                            onClick={() => void handleRollbackRevision(rev.id)}
                            className="adm-btn adm-btn-secondary adm-btn-sm shrink-0"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Roll back
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="px-5 py-3.5 border-t border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveChapterId(null)}
                className="adm-btn adm-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingDetail || !detail}
                onClick={() => void handleSaveChapterDetail()}
                className="adm-btn adm-btn-primary"
              >
                {savingDetail ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Manifest
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDangerDialog
        open={Boolean(archiveTarget)}
        title="Archive Chapter to Recycle Bin"
        description={
          archiveTarget
            ? `Archive "${archiveTarget.seriesTitle} · Chapter ${archiveTarget.chapterNumber}"? Its complete page manifest will be stored in Recycle Bin for 30 days and series chapter counts will synchronize immediately.`
            : ""
        }
        confirmLabel="Archive Chapter"
        loading={archiving}
        onClose={() => setArchiveTarget(null)}
        onConfirm={(reason) => void handleArchiveChapter(reason)}
      />
    </div>
  );
}
