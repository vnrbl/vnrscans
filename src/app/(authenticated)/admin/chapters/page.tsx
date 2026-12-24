"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  FolderKanban,
  Grid2x2,
  History,
  Image as ImageIcon,
  LayoutGrid,
  LayoutList,
  Loader2,
  RefreshCw,
  RotateCcw,
  Rows3,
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
  AdminViewModeToolbar,
  type AdminViewModeOption,
  ConfirmDangerDialog,
  EmptyWorkspaceState,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type ChapterViewMode = "table" | "cover" | "cards" | "grouped";
type ManifestPageViewMode = "list" | "thumbs";

type ChapterListItem = {
  id: string;
  seriesId: string;
  seriesTitle: string;
  seriesSlug: string;
  seriesType: string;
  seriesCoverUrl?: string;
  firstPageUrl?: string;
  slug: string;
  chapterNumber: number;
  volumeNumber?: number | null;
  chapterType: "comic" | "novel";
  title: string;
  status: "published" | "draft" | "scheduled";
  workflowStage: string;
  scheduledAt: string | null;
  scanlationGroup?: string;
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

const CHAPTER_VIEW_MODES: ReadonlyArray<AdminViewModeOption<ChapterViewMode>> = [
  {
    id: "table",
    label: "Table",
    title: "Compact operational table with cover thumbnails",
    icon: LayoutList,
  },
  {
    id: "cover",
    label: "Covers",
    title: "Visual cover poster gallery grid",
    icon: LayoutGrid,
  },
  {
    id: "cards",
    label: "Cards",
    title: "Detailed dual cover & first-panel preview cards",
    icon: Grid2x2,
  },
  {
    id: "grouped",
    label: "By Series",
    title: "Grouped under series cover shelves",
    icon: FolderKanban,
  },
];

const MANIFEST_VIEW_MODES: ReadonlyArray<
  AdminViewModeOption<ManifestPageViewMode>
> = [
  {
    id: "thumbs",
    label: "Pages",
    title: "Visual page thumbnail grid",
    icon: ImageIcon,
  },
  {
    id: "list",
    label: "URLs",
    title: "Compact page asset URL list",
    icon: Rows3,
  },
];

export default function AdminChaptersExplorerPage() {
  const [hostname, setHostname] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ChapterViewMode>("table");
  const [manifestViewMode, setManifestViewMode] =
    useState<ManifestPageViewMode>("thumbs");
  const [data, setData] = useState<ChaptersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [manifestFilter, setManifestFilter] = useState("all");
  const [formatFilter, setFormatFilter] = useState("all");
  const [sort, setSort] = useState("updated_desc");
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
    if (typeof window !== "undefined") {
      setHostname(window.location.hostname);
      const saved = window.localStorage.getItem("adm-chapters-view-mode");
      if (
        saved === "table" ||
        saved === "cover" ||
        saved === "cards" ||
        saved === "grouped"
      ) {
        setViewMode(saved);
      }
    }
  }, []);

  const handleChangeViewMode = (mode: ChapterViewMode) => {
    setViewMode(mode);
    setPage(1);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("adm-chapters-view-mode", mode);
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
    viewMode === "grouped" ? 48 : viewMode === "cover" ? 30 : 25;

  const loadChapters = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        q: debouncedQuery,
        status: statusFilter,
        manifest: manifestFilter,
        format: formatFilter,
        sort: viewMode === "grouped" && sort === "updated_desc" ? "series_asc" : sort,
        page: String(page),
        pageSize: String(effectivePageSize),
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
  }, [
    debouncedQuery,
    statusFilter,
    manifestFilter,
    formatFilter,
    sort,
    page,
    effectivePageSize,
    viewMode,
  ]);

  useEffect(() => {
    void loadChapters();
  }, [loadChapters]);

  const groupedBySeries = useMemo(() => {
    if (!data?.items?.length) return [];
    const map = new Map<
      string,
      {
        seriesId: string;
        seriesTitle: string;
        seriesSlug: string;
        seriesType: string;
        seriesCoverUrl: string;
        chapters: ChapterListItem[];
      }
    >();

    for (const ch of data.items) {
      let group = map.get(ch.seriesId);
      if (!group) {
        group = {
          seriesId: ch.seriesId,
          seriesTitle: ch.seriesTitle,
          seriesSlug: ch.seriesSlug,
          seriesType: ch.seriesType,
          seriesCoverUrl: ch.seriesCoverUrl || "",
          chapters: [],
        };
        map.set(ch.seriesId, group);
      }
      group.chapters.push(ch);
    }

    const list = Array.from(map.values());
    for (const g of list) {
      g.chapters.sort((a, b) => b.chapterNumber - a.chapterNumber);
    }
    return list;
  }, [data]);

  const toggleSelectId = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked
        ? prev.includes(id)
          ? prev
          : [...prev, id]
        : prev.filter((x) => x !== id)
    );
  };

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

  const cleanEpisodeSubtitle = (ch: ChapterListItem) => {
    if (!ch.title) return "";
    if (/^chapter\s+\d+(?:\.\d+)?$/i.test(ch.title.trim())) return "";
    return ch.title.trim();
  };

  const allSelectedOnPage =
    Boolean(data?.items?.length) && selectedIds.length === data!.items.length;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Content Studio · Chapter & Manifest Explorer"
        title="Chapters & Volumes"
        description="Inspect ordered page manifests, switch between Table, Cover Gallery, Detailed Cards, and Series Shelves, transition workflow stages, and roll back chapter revisions safely."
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

      {/* Filter, Sort & View Mode Switcher Bar */}
      <div className="adm-card p-3.5 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2 relative">
            <Search className="h-4 w-4 text-[var(--adm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by series title, chapter #, or subtitle…"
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

          <div className="flex items-center gap-2">
            <select
              aria-label="Sort chapters"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="adm-select"
            >
              <option value="updated_desc">Recently updated</option>
              <option value="chapter_desc">Chapter # (High → Low)</option>
              <option value="chapter_asc">Chapter # (Low → High)</option>
              <option value="views_desc">Most viewed</option>
              <option value="series_asc">Series title (A–Z)</option>
            </select>
            <button
              type="button"
              aria-label="Refresh chapters"
              title="Refresh"
              onClick={() => void loadChapters()}
              className="adm-btn adm-btn-secondary px-2.5 shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* View Mode Bar + Select-All Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[var(--adm-border-subtle)]">
          <div className="flex flex-wrap items-center gap-2">
            {data && data.items.length > 0 ? (
              <label className="inline-flex items-center gap-2 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-2.5 py-1.5 text-[12.5px] text-[var(--adm-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allSelectedOnPage}
                  onChange={(e) =>
                    setSelectedIds(
                      e.target.checked ? data.items.map((i) => i.id) : []
                    )
                  }
                />
                <span className="adm-tabular">
                  Select page ({data.items.length})
                </span>
              </label>
            ) : null}
          </div>

          <AdminViewModeToolbar
            ariaLabel="Chapters view mode"
            ariaControls="adm-chapters-results"
            options={CHAPTER_VIEW_MODES}
            value={viewMode}
            onChange={handleChangeViewMode}
          />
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

      {/* Main Chapters Display Area */}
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
        <div id="adm-chapters-results" className="space-y-4">
          {/* VIEW MODE 1: ENHANCED TABLE WITH COVER THUMBNAILS */}
          {viewMode === "table" && (
            <div
              role="region"
              aria-label="Chapters table"
              tabIndex={0}
              className="adm-table-wrap"
            >
              <table className="adm-table">
                <thead>
                  <tr>
                    <th className="w-9">
                      <input
                        type="checkbox"
                        aria-label="Select all chapters on page"
                        checked={allSelectedOnPage}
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
                            toggleSelectId(ch.id, e.target.checked)
                          }
                        />
                      </td>
                      <td>
                        <div className="flex items-center gap-2.5 min-w-[210px]">
                          {ch.seriesCoverUrl ? (
                            <img
                              src={ch.seriesCoverUrl}
                              alt=""
                              width={34}
                              height={48}
                              loading="lazy"
                              className="h-[48px] w-[34px] rounded object-cover border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] shrink-0"
                            />
                          ) : (
                            <div className="h-[48px] w-[34px] rounded border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] grid place-items-center shrink-0">
                              <BookOpen className="h-3.5 w-3.5 text-[var(--adm-text-muted)]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={adminHref(
                                `/admin/series/${ch.seriesId}`,
                                hostname
                              )}
                              className="font-medium hover:text-[var(--adm-accent)] block truncate max-w-[230px]"
                            >
                              {ch.seriesTitle}
                            </Link>
                            <span className="adm-meta capitalize">
                              {ch.seriesType}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="adm-tabular">
                        <div className="font-semibold">
                          Ch. {ch.chapterNumber}
                          {ch.volumeNumber ? (
                            <span className="adm-meta ml-1.5">
                              · Vol. {ch.volumeNumber}
                            </span>
                          ) : null}
                        </div>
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
                          <StatusBadge tone="warning">
                            Sample Preview
                          </StatusBadge>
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
            </div>
          )}

          {/* VIEW MODE 2: COVER POSTER GALLERY MODE */}
          {viewMode === "cover" && (
            <div className="grid gap-3.5 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              {data.items.map((ch) => {
                const selected = selectedIds.includes(ch.id);
                const subtitle = cleanEpisodeSubtitle(ch);
                const posterSrc = ch.seriesCoverUrl || ch.firstPageUrl || "";
                const showPanelPip =
                  Boolean(ch.firstPageUrl) &&
                  Boolean(ch.seriesCoverUrl) &&
                  ch.firstPageUrl !== ch.seriesCoverUrl;

                return (
                  <article
                    key={ch.id}
                    className={`adm-card overflow-hidden flex flex-col transition-colors ${
                      selected
                        ? "ring-2 ring-[var(--adm-accent)] border-[var(--adm-accent)]"
                        : "hover:border-[var(--adm-border-strong)]"
                    }`}
                  >
                    <div className="relative aspect-[2/3] w-full bg-[var(--adm-bg-elevated)] overflow-hidden">
                      {posterSrc ? (
                        <img
                          src={posterSrc}
                          alt={`${ch.seriesTitle} Chapter ${ch.chapterNumber} cover`}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full grid place-items-center text-[var(--adm-text-muted)]">
                          <BookOpen className="h-7 w-7" />
                        </div>
                      )}

                      {/* Top Overlay: Selection Checkbox + Chapter Pill */}
                      <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1.5">
                        <label
                          aria-label={`Select ${ch.seriesTitle} chapter ${ch.chapterNumber}`}
                          className="grid h-7 w-7 place-items-center rounded-md bg-black/70 backdrop-blur-sm border border-white/15 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={(e) =>
                              toggleSelectId(ch.id, e.target.checked)
                            }
                          />
                        </label>
                        <span className="rounded-md bg-black/80 backdrop-blur-sm border border-white/15 px-2 py-0.5 text-[12px] font-bold text-white adm-tabular shadow">
                          Ch. {ch.chapterNumber}
                        </span>
                      </div>

                      {/* Bottom Gradient Overlay: First-Panel Pip + Page/View Summary */}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-2.5 pt-8 flex items-end justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${
                                ch.status === "published"
                                  ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/35"
                                  : "bg-amber-500/25 text-amber-200 border border-amber-400/35"
                              }`}
                            >
                              {ch.status === "published"
                                ? "Published"
                                : ch.workflowStage.toUpperCase()}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${
                                ch.isSample
                                  ? "bg-amber-500/25 text-amber-200 border border-amber-400/35"
                                  : "bg-sky-500/25 text-sky-200 border border-sky-400/35"
                              }`}
                            >
                              {ch.isSample ? "Sample" : "Verified"}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-neutral-200 adm-tabular truncate">
                            {ch.chapterType === "novel"
                              ? "Prose"
                              : `${ch.pageCount} pages`}{" "}
                            · {ch.viewCount.toLocaleString()} views
                          </div>
                        </div>

                        {showPanelPip ? (
                          <button
                            type="button"
                            onClick={() => void openInspector(ch.id)}
                            title="Inspect page 1 manifest"
                            className="h-12 w-9 shrink-0 overflow-hidden rounded border border-white/30 bg-black/60 shadow-md cursor-pointer"
                          >
                            <img
                              src={ch.firstPageUrl}
                              alt=""
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                      <div className="min-w-0 space-y-0.5">
                        <Link
                          href={adminHref(
                            `/admin/series/${ch.seriesId}`,
                            hostname
                          )}
                          className="font-semibold text-[13.5px] text-[var(--adm-text-primary)] hover:text-[var(--adm-accent)] block truncate"
                        >
                          {ch.seriesTitle}
                        </Link>
                        <div className="adm-meta truncate">
                          {subtitle || (
                            <span className="capitalize">{ch.seriesType}</span>
                          )}
                        </div>
                      </div>

                      <footer className="flex items-center gap-1 pt-1.5 border-t border-[var(--adm-border-subtle)]">
                        <button
                          type="button"
                          onClick={() => void openInspector(ch.id)}
                          className="adm-btn adm-btn-secondary adm-btn-sm flex-1 justify-center"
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
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setArchiveTarget(ch)}
                          aria-label={`Archive ${ch.seriesTitle} Ch. ${ch.chapterNumber}`}
                          title="Archive to Recycle Bin"
                          className="adm-btn adm-btn-ghost adm-btn-sm px-2 text-[var(--adm-danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </footer>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* VIEW MODE 3: DETAILED DUAL-PREVIEW CARDS (SERIES COVER + FIRST PANEL) */}
          {viewMode === "cards" && (
            <div className="grid gap-3.5 md:grid-cols-2 2xl:grid-cols-3">
              {data.items.map((ch) => {
                const selected = selectedIds.includes(ch.id);
                const subtitle = cleanEpisodeSubtitle(ch);
                return (
                  <article
                    key={ch.id}
                    className={`adm-card p-3.5 flex gap-3.5 items-start transition-colors ${
                      selected
                        ? "ring-2 ring-[var(--adm-accent)] border-[var(--adm-accent)]"
                        : "hover:border-[var(--adm-border-strong)]"
                    }`}
                  >
                    {/* Cover + Panel Pair */}
                    <div className="relative flex items-center gap-1.5 shrink-0">
                      <div className="relative h-[88px] w-[62px] rounded-md overflow-hidden border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)]">
                        {ch.seriesCoverUrl ? (
                          <img
                            src={ch.seriesCoverUrl}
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

                      {ch.firstPageUrl ? (
                        <button
                          type="button"
                          onClick={() => void openInspector(ch.id)}
                          title="Page 1 preview — click to inspect manifest"
                          className="relative h-[88px] w-[56px] rounded-md overflow-hidden border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] group cursor-pointer"
                        >
                          <img
                            src={ch.firstPageUrl}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.2 text-[10px] font-mono text-white">
                            P1
                          </span>
                        </button>
                      ) : null}
                    </div>

                    {/* Details + Actions */}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              aria-label={`Select ${ch.seriesTitle} chapter ${ch.chapterNumber}`}
                              checked={selected}
                              onChange={(e) =>
                                toggleSelectId(ch.id, e.target.checked)
                              }
                            />
                            <Link
                              href={adminHref(
                                `/admin/series/${ch.seriesId}`,
                                hostname
                              )}
                              className="font-semibold text-[14px] text-[var(--adm-text-primary)] hover:text-[var(--adm-accent)] truncate"
                            >
                              {ch.seriesTitle}
                            </Link>
                          </div>
                          <div className="text-[13.5px] font-bold adm-tabular mt-0.5">
                            Chapter {ch.chapterNumber}
                            {subtitle ? (
                              <span className="font-normal text-[var(--adm-text-secondary)]">
                                {" "}
                                — {subtitle}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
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
                        {ch.isSample ? (
                          <StatusBadge tone="warning">
                            Sample Preview
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone="success">Verified</StatusBadge>
                        )}
                        <span className="adm-meta adm-tabular">
                          ·{" "}
                          {ch.chapterType === "novel"
                            ? "Prose"
                            : `${ch.pageCount} pages`}{" "}
                          · {ch.viewCount.toLocaleString()} views
                        </span>
                      </div>

                      <footer className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="adm-meta capitalize">
                          {ch.seriesType}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void openInspector(ch.id)}
                            className="adm-btn adm-btn-secondary adm-btn-sm"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Manifest
                          </button>
                          <Link
                            href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(ch.seriesId)}&chapter=${encodeURIComponent(String(ch.chapterNumber))}`}
                            title="Upload / replace scans"
                            aria-label={`Upload scans for ${ch.seriesTitle} Ch. ${ch.chapterNumber}`}
                            className="adm-btn adm-btn-ghost adm-btn-sm px-2"
                          >
                            <UploadCloud className="h-3.5 w-3.5" />
                          </Link>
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
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setArchiveTarget(ch)}
                            aria-label={`Archive ${ch.seriesTitle} Ch. ${ch.chapterNumber}`}
                            title="Archive to Recycle Bin"
                            className="adm-btn adm-btn-ghost adm-btn-sm px-2 text-[var(--adm-danger)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </footer>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* VIEW MODE 4: GROUPED BY SERIES COVER SHELVES */}
          {viewMode === "grouped" && (
            <div className="space-y-4">
              {groupedBySeries.map((group) => (
                <section
                  key={group.seriesId}
                  className="adm-card overflow-hidden"
                >
                  {/* Series Cover Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {group.seriesCoverUrl ? (
                        <img
                          src={group.seriesCoverUrl}
                          alt=""
                          width={42}
                          height={58}
                          loading="lazy"
                          className="h-[58px] w-[42px] rounded-md object-cover border border-[var(--adm-border-subtle)] shrink-0"
                        />
                      ) : (
                        <div className="h-[58px] w-[42px] rounded-md border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-surface)] grid place-items-center shrink-0">
                          <BookOpen className="h-4 w-4 text-[var(--adm-text-muted)]" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <Link
                          href={adminHref(
                            `/admin/series/${group.seriesId}`,
                            hostname
                          )}
                          className="font-semibold text-[15px] text-[var(--adm-text-primary)] hover:text-[var(--adm-accent)] block truncate"
                        >
                          {group.seriesTitle}
                        </Link>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="adm-meta capitalize">
                            {group.seriesType}
                          </span>
                          <StatusBadge tone="neutral" mono>
                            {group.chapters.length} chapters on page
                          </StatusBadge>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href={adminHref(
                          `/admin/series/${group.seriesId}`,
                          hostname
                        )}
                        className="adm-btn adm-btn-secondary adm-btn-sm"
                      >
                        Series Workspace
                      </Link>
                      <Link
                        href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(group.seriesId)}`}
                        className="adm-btn adm-btn-primary adm-btn-sm"
                      >
                        <UploadCloud className="h-3.5 w-3.5" />
                        Upload Chapter
                      </Link>
                    </div>
                  </div>

                  {/* Chapter Tiles Grid inside Series Shelf */}
                  <div className="p-3.5 grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                    {group.chapters.map((ch) => {
                      const selected = selectedIds.includes(ch.id);
                      const subtitle = cleanEpisodeSubtitle(ch);
                      return (
                        <div
                          key={ch.id}
                          className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                            selected
                              ? "border-[var(--adm-accent)] bg-[var(--adm-accent-soft)]"
                              : "border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] hover:border-[var(--adm-border-strong)]"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              aria-label={`Select ${ch.seriesTitle} chapter ${ch.chapterNumber}`}
                              checked={selected}
                              onChange={(e) =>
                                toggleSelectId(ch.id, e.target.checked)
                              }
                            />
                            {ch.firstPageUrl ? (
                              <img
                                src={ch.firstPageUrl}
                                alt=""
                                width={30}
                                height={42}
                                loading="lazy"
                                className="h-[42px] w-[30px] rounded object-cover border border-[var(--adm-border-subtle)] shrink-0"
                              />
                            ) : null}
                            <div className="min-w-0">
                              <div className="font-semibold text-[13.5px] adm-tabular truncate">
                                Ch. {ch.chapterNumber}
                                {subtitle ? (
                                  <span className="font-normal text-[var(--adm-text-secondary)]">
                                    {" "}
                                    · {subtitle}
                                  </span>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-1.5 adm-meta adm-tabular">
                                <span
                                  className={
                                    ch.isSample
                                      ? "text-[var(--adm-warning)]"
                                      : "text-[var(--adm-success)]"
                                  }
                                >
                                  {ch.isSample ? "Sample" : "Verified"}
                                </span>
                                <span>·</span>
                                <span>{ch.pageCount}p</span>
                                <span>·</span>
                                <span>{ch.viewCount}v</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void openInspector(ch.id)}
                              title="Inspect manifest"
                              aria-label={`Inspect ${ch.seriesTitle} Ch. ${ch.chapterNumber}`}
                              className="adm-btn adm-btn-secondary adm-btn-sm px-2"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <a
                              href={publicReaderHref(
                                `/title/${ch.seriesSlug}/${ch.slug}`,
                                hostname
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open in reader"
                              aria-label={`Read ${ch.seriesTitle} Ch. ${ch.chapterNumber}`}
                              className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* Shared Pagination Footer across all 4 view modes */}
          <div className="adm-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[var(--adm-text-secondary)]">
            <span className="adm-tabular">
              Page <strong>{data.pagination.page}</strong> of{" "}
              <strong>{data.pagination.totalPages}</strong> (
              {data.pagination.totalItems.toLocaleString()} total chapters)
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

      {/* Slide-over Chapter Manifest & Revision Drawer (with Thumbnails | List toggle) */}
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

                {/* Ordered Page Manifest (Thumbnails Grid | URL List Switcher) */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="adm-subsection-title">
                      Ordered Page Manifest ({editForm.pages.length} pages)
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <AdminViewModeToolbar
                        ariaLabel="Manifest page view mode"
                        options={MANIFEST_VIEW_MODES}
                        value={manifestViewMode}
                        onChange={setManifestViewMode}
                        size="sm"
                      />
                      <Link
                        href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(detail.chapter.series_id)}&chapter=${encodeURIComponent(String(detail.chapter.chapter_number))}`}
                        className="adm-btn adm-btn-secondary adm-btn-sm"
                      >
                        Replace Scans
                      </Link>
                    </div>
                  </div>

                  {editForm.pages.length === 0 ? (
                    <div className="rounded-lg border border-[var(--adm-border-subtle)] p-4 text-[13.5px] text-[var(--adm-text-secondary)]">
                      No image pages attached to this chapter.
                    </div>
                  ) : manifestViewMode === "thumbs" ? (
                    <div className="grid grid-cols-3 gap-2.5 max-h-[360px] overflow-y-auto pr-1">
                      {editForm.pages.map((p, idx) => (
                        <div
                          key={`${p.id}-${idx}`}
                          className="rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] overflow-hidden flex flex-col"
                        >
                          <div className="relative aspect-[2/3] bg-black/30">
                            <img
                              src={p.image_url}
                              alt={`Page ${idx + 1}`}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute top-1.5 left-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-mono font-bold text-white">
                              #{idx + 1}
                            </span>
                          </div>
                          <div className="flex items-center justify-between px-1.5 py-1 border-t border-[var(--adm-border-subtle)]">
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                aria-label={`Move page ${idx + 1} earlier`}
                                disabled={idx === 0}
                                onClick={() => movePage(idx, -1)}
                                className="adm-btn adm-btn-ghost adm-btn-sm px-1"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move page ${idx + 1} later`}
                                disabled={idx === editForm.pages.length - 1}
                                onClick={() => movePage(idx, 1)}
                                className="adm-btn adm-btn-ghost adm-btn-sm px-1"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                            </div>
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
                              className="adm-btn adm-btn-ghost adm-btn-sm px-1 text-[var(--adm-danger)]"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[320px] overflow-y-auto pr-1">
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
