"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Grid2x2,
  ImagePlus,
  LayoutGrid,
  LayoutList,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { uploadAdminMedia } from "@/lib/admin-db";
import { adminApiFetch } from "@/lib/admin/api-client";
import { adminHref } from "@/lib/admin-routing";
import {
  AdminPageHeader,
  AdminViewModeToolbar,
  type AdminViewModeOption,
  EmptyWorkspaceState,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type MediaViewMode = "covers" | "gallery" | "table";

const MEDIA_VIEW_MODES: ReadonlyArray<AdminViewModeOption<MediaViewMode>> = [
  {
    id: "covers",
    label: "Covers",
    title: "Compact 6-column cover poster grid",
    icon: LayoutGrid,
  },
  {
    id: "gallery",
    label: "Gallery",
    title: "Large 3-column artwork inspection cards",
    icon: Grid2x2,
  },
  {
    id: "table",
    label: "Table",
    title: "Asset URL & storage-key table",
    icon: LayoutList,
  },
];

type MediaItem = {
  id: string;
  kind: "primary_cover" | "variant_cover" | "chapter_page";
  imageUrl: string;
  storageKey: string | null;
  seriesId: string | null;
  seriesTitle: string;
  label: string;
  dimensions: string | null;
  isExternal: boolean;
};

type MediaResponse = {
  r2Configured: boolean;
  bucketName: string;
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
  items: MediaItem[];
};

export default function AdminMediaLibraryPage() {
  const [hostname, setHostname] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<MediaViewMode>("covers");
  const [data, setData] = useState<MediaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [kind, setKind] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHostname(window.location.hostname);
      const saved = window.localStorage.getItem("adm-media-view-mode");
      if (saved === "covers" || saved === "gallery" || saved === "table") {
        setViewMode(saved);
      }
    }
  }, []);

  const handleChangeViewMode = (next: MediaViewMode) => {
    setViewMode(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("adm-media-view-mode", next);
    }
  };

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        kind,
        q: query.trim(),
        page: String(page),
        pageSize: "24",
      });
      const res = await adminApiFetch<MediaResponse>(
        `/api/admin/media?${params.toString()}`
      );
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load Media Library."
      );
    } finally {
      setLoading(false);
    }
  }, [kind, query, page]);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  const handleDirectUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const res = await uploadAdminMedia(file, "covers");
      setUploadedUrl(res.url);
      await loadMedia();
    } catch (err) {
      setError(err instanceof Error ? err.message : "R2 upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const copyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="Content Studio · Object Storage & Artwork"
        title="Media Library"
        description="Inspect primary covers, variant covers, and hosted chapter assets across Cloudflare R2 and authorized origins."
        badges={
          data ? (
            <StatusBadge
              tone={data.r2Configured ? "success" : "warning"}
              mono
            >
              {data.r2Configured
                ? `R2: ${data.bucketName}`
                : "R2 credentials missing"}
            </StatusBadge>
          ) : null
        }
        actions={
          <label className="adm-btn adm-btn-primary cursor-pointer">
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
            {uploading ? "Uploading to R2…" : "Upload Cover / Asset"}
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleDirectUpload(f);
                e.currentTarget.value = "";
              }}
            />
          </label>
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={() => void loadMedia()} />
      ) : null}
      {uploadedUrl ? (
        <InlineSuccessNotice
          message={`Uploaded to Cloudflare R2: ${uploadedUrl}`}
        />
      ) : null}

      <div className="adm-card p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-[var(--adm-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by series title, page label, or asset URL…"
            aria-label="Search media assets"
            className="adm-input pl-9"
          />
        </div>
        <select
          aria-label="Filter asset kind"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setPage(1);
          }}
          className="adm-select w-auto"
        >
          <option value="all">All Media Assets</option>
          <option value="primary_cover">Primary Covers</option>
          <option value="variant_cover">Variant Covers</option>
          <option value="chapter_page">Recent Chapter Pages</option>
        </select>
        <button
          type="button"
          onClick={() => void loadMedia()}
          aria-label="Refresh media assets"
          className="adm-btn adm-btn-secondary px-2.5"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
        <AdminViewModeToolbar
          ariaLabel="Media library view mode"
          ariaControls="adm-media-results"
          options={MEDIA_VIEW_MODES}
          value={viewMode}
          onChange={handleChangeViewMode}
        />
      </div>

      {loading && !data ? (
        <div className="adm-card p-10 flex items-center justify-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Indexing media assets…</span>
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyWorkspaceState
          title="No media assets match your filter"
          description="Upload a cover asset or clear your search query."
        />
      ) : (
        <div id="adm-media-results" className="space-y-4">
          {viewMode === "table" ? (
            <div
              role="region"
              aria-label="Media assets table"
              tabIndex={0}
              className="adm-table-wrap"
            >
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Preview</th>
                    <th>Series &amp; Label</th>
                    <th>Origin</th>
                    <th>Asset URL</th>
                    <th className="text-right">Copy</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <img
                          src={item.imageUrl}
                          alt=""
                          width={34}
                          height={46}
                          loading="lazy"
                          className="h-[46px] w-[34px] rounded object-cover border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)]"
                        />
                      </td>
                      <td>
                        {item.seriesId ? (
                          <Link
                            href={adminHref(
                              `/admin/series/${item.seriesId}`,
                              hostname
                            )}
                            className="font-semibold hover:text-[var(--adm-accent)] block truncate max-w-[230px]"
                          >
                            {item.seriesTitle}
                          </Link>
                        ) : (
                          <div className="font-semibold truncate max-w-[230px]">
                            {item.seriesTitle}
                          </div>
                        )}
                        <div className="adm-meta">
                          {item.label}
                          {item.dimensions ? ` · ${item.dimensions}` : ""}
                        </div>
                      </td>
                      <td>
                        <StatusBadge
                          tone={item.isExternal ? "warning" : "success"}
                        >
                          {item.isExternal ? "External" : "CDN / Local"}
                        </StatusBadge>
                      </td>
                      <td>
                        <span className="adm-mono text-[12px] text-[var(--adm-text-secondary)] block truncate max-w-[340px]">
                          {item.imageUrl}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => void copyUrl(item.id, item.imageUrl)}
                          aria-label={`Copy URL for ${item.seriesTitle}`}
                          title="Copy asset URL"
                          className="adm-btn adm-btn-secondary adm-btn-sm"
                        >
                          {copiedId === item.id ? (
                            <Check className="h-3.5 w-3.5 text-[var(--adm-success)]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedId === item.id ? "Copied" : "Copy URL"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              className={
                viewMode === "gallery"
                  ? "grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                  : "grid gap-3.5 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6"
              }
            >
              {data.items.map((item) => (
                <article
                  key={item.id}
                  className="adm-card overflow-hidden flex flex-col justify-between"
                >
                  <div className="aspect-[3/4] bg-[var(--adm-bg-elevated)] relative overflow-hidden">
                    <img
                      src={item.imageUrl}
                      alt={item.seriesTitle}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute top-2 left-2">
                      <StatusBadge
                        tone={item.isExternal ? "warning" : "success"}
                      >
                        {item.isExternal ? "External" : "CDN / Local"}
                      </StatusBadge>
                    </div>
                  </div>
                  <div className="p-2.5 space-y-1.5">
                    {item.seriesId ? (
                      <Link
                        href={adminHref(
                          `/admin/series/${item.seriesId}`,
                          hostname
                        )}
                        className="text-[13px] font-semibold hover:text-[var(--adm-accent)] block truncate"
                      >
                        {item.seriesTitle}
                      </Link>
                    ) : (
                      <div className="text-[13px] font-semibold truncate">
                        {item.seriesTitle}
                      </div>
                    )}
                    {viewMode === "gallery" ? (
                      <div className="adm-mono text-[11.5px] text-[var(--adm-text-muted)] truncate">
                        {item.imageUrl}
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between gap-1">
                      <span className="adm-meta truncate">
                        {item.label}
                        {item.dimensions ? ` · ${item.dimensions}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyUrl(item.id, item.imageUrl)}
                        aria-label={`Copy URL for ${item.seriesTitle}`}
                        title="Copy asset URL"
                        className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
                      >
                        {copiedId === item.id ? (
                          <Check className="h-3.5 w-3.5 text-[var(--adm-success)]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="adm-card px-4 py-2.5 flex items-center justify-between text-[13px] text-[var(--adm-text-secondary)]">
            <span className="adm-tabular">
              Page {data.pagination.page} of {data.pagination.totalPages} (
              {data.pagination.totalItems} assets)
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
    </div>
  );
}
