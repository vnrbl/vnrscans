"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Grid2x2,
  ImagePlus,
  LayoutGrid,
  LayoutList,
  Loader2,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { uploadAdminMedia } from "@/lib/admin-db";
import { AdminApiError, adminApiFetch } from "@/lib/admin/api-client";
import { adminHref, publicReaderHref } from "@/lib/admin-routing";
import { SeriesOriginFlag } from "@/components/series/SeriesOriginFlag";
import { SeriesMetadataImportDialog } from "@/components/admin/ComickMetadataImporter";
import {
  AdminViewModeToolbar,
  type AdminViewModeOption,
  ConfirmDangerDialog,
  EmptyWorkspaceState,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
  StickySaveBar,
} from "@/components/admin/enterprise/AdminPrimitives";

type SeriesChapterViewMode = "table" | "cover" | "tiles";

const SERIES_CHAPTER_VIEW_MODES: ReadonlyArray<
  AdminViewModeOption<SeriesChapterViewMode>
> = [
  {
    id: "table",
    label: "Table",
    title: "Chapter manifest table",
    icon: LayoutList,
  },
  {
    id: "cover",
    label: "Covers",
    title: "2:3 chapter poster gallery",
    icon: LayoutGrid,
  },
  {
    id: "tiles",
    label: "Tiles",
    title: "Compact chapter preview tiles",
    icon: Grid2x2,
  },
];

type WorkspaceTab =
  | "overview"
  | "classification"
  | "artwork"
  | "chapters"
  | "visibility"
  | "history";

type SeriesWorkspacePayload = {
  series: {
    id: string;
    slug: string;
    title: string;
    alternative_titles: string | null;
    author: string | null;
    artist: string | null;
    description: string | null;
    cover_url: string | null;
    type: "manhwa" | "manga" | "manhua" | "novel";
    originCountry: "KR" | "JP" | "CN" | "EN" | "OTHER";
    status: "ongoing" | "completed" | "hiatus" | "cancelled";
    content_rating: "safe" | "suggestive" | "nsfw" | "pornographic";
    release_year: number | null;
    release_cadence: string | null;
    estimated_next_release_at: string | null;
    universe: string | null;
    universe_role: string | null;
    chapter_count: number | null;
    is_featured: boolean;
    is_trending: boolean;
    is_hidden: boolean;
    view_count: number;
    rating_average: number;
    created_at: string;
    updated_at: string;
  };
  cmsMeta: {
    originCountry?: "KR" | "JP" | "CN" | "EN" | "OTHER";
    originalLanguage?: string;
    publisher?: string;
    serialization?: string;
    originalChapterTotal?: number | null;
    hostedCompletenessNote?: string;
    seoTitle?: string;
    seoDescription?: string;
    ogImageUrl?: string;
    canonicalUrl?: string;
    noIndex?: boolean;
    ageGateConfirmed?: boolean;
    commentsEnabled?: boolean;
    staffNotes?: string;
    bannerUrl?: string;
    thumbnailFocalPoint?: string;
    externalTrackers?: {
      anilist?: string;
      mal?: string;
      mangaupdates?: string;
      kitsu?: string;
      officialUrl?: string;
    };
    relations?: Array<{
      targetSeriesId: string;
      targetTitle?: string;
      relationType:
        | "sequel"
        | "prequel"
        | "spin_off"
        | "side_story"
        | "adaptation"
        | "novel_counterpart"
        | "shared_universe";
    }>;
  };
  genreIds: string[];
  tagIds: string[];
  allGenres: Array<{ id: string; name: string; slug: string }>;
  allTags: Array<{ id: string; name: string; slug: string; color: string | null }>;
  relatedCandidates: Array<{ id: string; title: string; slug: string; type: string }>;
  covers: Array<{ id: string; image_url: string; position: number }>;
  discrepancy: {
    storedChapterCount: number;
    actualPublishedCount: number;
    verifiedPublishedCount: number;
    samplePublishedCount: number;
    draftPipelineCount: number;
    scheduledCount: number;
    minPublishedChapter: number | null;
    maxPublishedChapter: number | null;
    hasCountDiscrepancy: boolean;
  } | null;
  nextCanonicalChapterNumber: number;
  chapters: Array<{
    id: string;
    slug: string;
    chapterNumber: number;
    chapterType: string;
    title: string;
    status: string;
    workflowStage: string;
    pageCount: number;
    firstPageUrl?: string;
    viewCount: number;
    isSample: boolean;
    manifestStatus: string;
    updatedAt: string;
  }>;
  analytics: {
    views: number;
    ratingAverage: number;
    bookmarks: number;
    followers: number;
    comments: number;
  };
  readinessChecklist: Array<{
    id: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
  auditHistory: Array<{
    id: string;
    action: string;
    created_at: string;
    details: Record<string, unknown> | null;
  }>;
};

type FormDraftState = {
  title: string;
  slug: string;
  alternativeTitles: string;
  type: "manhwa" | "manga" | "manhua" | "novel";
  originCountry: "KR" | "JP" | "CN" | "EN" | "OTHER";
  status: "ongoing" | "completed" | "hiatus" | "cancelled";
  contentRating: "safe" | "suggestive" | "nsfw" | "pornographic";
  author: string;
  artist: string;
  publisher: string;
  serialization: string;
  releaseYear: string;
  releaseCadence: string;
  originalChapterTotal: string;
  hostedCompletenessNote: string;
  description: string;
  staffNotes: string;
  universe: string;
  universeRole: string;
  coverUrl: string;
  bannerUrl: string;
  thumbnailFocalPoint: string;
  covers: Array<{ image_url: string }>;
  genreIds: string[];
  tagIds: string[];
  isFeatured: boolean;
  isTrending: boolean;
  isHidden: boolean;
  commentsEnabled: boolean;
  ageGateConfirmed: boolean;
  seoTitle: string;
  seoDescription: string;
  ogImageUrl: string;
  canonicalUrl: string;
  noIndex: boolean;
  anilist: string;
  mal: string;
  mangaupdates: string;
  kitsu: string;
  officialUrl: string;
  relations: NonNullable<SeriesWorkspacePayload["cmsMeta"]["relations"]>;
};

function buildDraftFromPayload(p: SeriesWorkspacePayload): FormDraftState {
  const coverList =
    p.covers.length > 0
      ? p.covers.map((c) => ({ image_url: c.image_url }))
      : p.series.cover_url
        ? [{ image_url: p.series.cover_url }]
        : [];

  return {
    title: p.series.title || "",
    slug: p.series.slug || "",
    alternativeTitles: p.series.alternative_titles || "",
    type: p.series.type,
    originCountry: p.cmsMeta.originCountry || p.series.originCountry || "KR",
    status: p.series.status,
    contentRating: p.series.content_rating,
    author: p.series.author || "",
    artist: p.series.artist || "",
    publisher: p.cmsMeta.publisher || "",
    serialization: p.cmsMeta.serialization || "",
    releaseYear: p.series.release_year ? String(p.series.release_year) : "",
    releaseCadence: p.series.release_cadence || "",
    originalChapterTotal: p.cmsMeta.originalChapterTotal
      ? String(p.cmsMeta.originalChapterTotal)
      : "",
    hostedCompletenessNote: p.cmsMeta.hostedCompletenessNote || "",
    description: p.series.description || "",
    staffNotes: p.cmsMeta.staffNotes || "",
    universe: p.series.universe || "",
    universeRole: p.series.universe_role || "",
    coverUrl: p.series.cover_url || "",
    bannerUrl: p.cmsMeta.bannerUrl || "",
    thumbnailFocalPoint: p.cmsMeta.thumbnailFocalPoint || "center",
    covers: coverList,
    genreIds: [...p.genreIds],
    tagIds: [...p.tagIds],
    isFeatured: Boolean(p.series.is_featured),
    isTrending: Boolean(p.series.is_trending),
    isHidden: Boolean(p.series.is_hidden),
    commentsEnabled: p.cmsMeta.commentsEnabled !== false,
    ageGateConfirmed: Boolean(p.cmsMeta.ageGateConfirmed),
    seoTitle: p.cmsMeta.seoTitle || "",
    seoDescription: p.cmsMeta.seoDescription || "",
    ogImageUrl: p.cmsMeta.ogImageUrl || "",
    canonicalUrl: p.cmsMeta.canonicalUrl || "",
    noIndex: Boolean(p.cmsMeta.noIndex),
    anilist: p.cmsMeta.externalTrackers?.anilist || "",
    mal: p.cmsMeta.externalTrackers?.mal || "",
    mangaupdates: p.cmsMeta.externalTrackers?.mangaupdates || "",
    kitsu: p.cmsMeta.externalTrackers?.kitsu || "",
    officialUrl: p.cmsMeta.externalTrackers?.officialUrl || "",
    relations: [...(p.cmsMeta.relations || [])],
  };
}

export default function AdminSeriesWorkspacePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const seriesIdParam = params?.id || "";

  const [hostname, setHostname] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [payload, setPayload] = useState<SeriesWorkspacePayload | null>(null);
  const [baselineJson, setBaselineJson] = useState("");
  const [draft, setDraft] = useState<FormDraftState | null>(null);
  const [lockToken, setLockToken] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [newCoverInput, setNewCoverInput] = useState("");
  const [chapterSearch, setChapterSearch] = useState("");
  const [chapterViewMode, setChapterViewMode] =
    useState<SeriesChapterViewMode>("table");

  const [newRelationTarget, setNewRelationTarget] = useState("");
  const [newRelationType, setNewRelationType] = useState<
    NonNullable<SeriesWorkspacePayload["cmsMeta"]["relations"]>[number]["relationType"]
  >("sequel");

  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHostname(window.location.hostname);
      const saved = window.localStorage.getItem("adm-series-workspace-ch-view");
      if (saved === "table" || saved === "cover" || saved === "tiles") {
        setChapterViewMode(saved);
      }
    }
  }, []);

  const handleChangeChapterViewMode = (next: SeriesChapterViewMode) => {
    setChapterViewMode(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("adm-series-workspace-ch-view", next);
    }
  };

  const loadWorkspace = useCallback(async () => {
    if (!seriesIdParam) return;
    setLoading(true);
    setError(null);
    setSaveError(null);
    try {
      const res = await adminApiFetch<SeriesWorkspacePayload>(
        `/api/admin/series/${encodeURIComponent(seriesIdParam)}`
      );
      setPayload(res);
      const initialDraft = buildDraftFromPayload(res);
      setDraft(initialDraft);
      setBaselineJson(JSON.stringify(initialDraft));
      setLockToken(res.series.updated_at);
      if (res.relatedCandidates.length > 0 && !newRelationTarget) {
        setNewRelationTarget(res.relatedCandidates[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load Series Workspace."
      );
    } finally {
      setLoading(false);
    }
  }, [seriesIdParam, newRelationTarget]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const isDirty = useMemo(() => {
    if (!draft || !baselineJson) return false;
    return JSON.stringify(draft) !== baselineJson;
  }, [draft, baselineJson]);

  const handleDiscard = () => {
    if (!payload) return;
    const clean = buildDraftFromPayload(payload);
    setDraft(clean);
    setBaselineJson(JSON.stringify(clean));
    setSaveError(null);
  };

  const handleSave = async (reconcileCounter = false) => {
    if (!payload || !draft) return;
    setSaving(true);
    setSaveError(null);
    setNotice(null);
    try {
      await adminApiFetch(`/api/admin/series/${payload.series.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          expectedUpdatedAt: lockToken,
          title: draft.title,
          slug: draft.slug,
          alternativeTitles: draft.alternativeTitles,
          type: draft.type,
          status: draft.status,
          contentRating: draft.contentRating,
          author: draft.author,
          artist: draft.artist,
          releaseYear: draft.releaseYear ? Number(draft.releaseYear) : null,
          releaseCadence: draft.releaseCadence,
          description: draft.description,
          universe: draft.universe,
          universeRole: draft.universeRole,
          coverUrl: draft.coverUrl,
          covers: draft.covers,
          genreIds: draft.genreIds,
          tagIds: draft.tagIds,
          isFeatured: draft.isFeatured,
          isTrending: draft.isTrending,
          isHidden: draft.isHidden,
          reconcileCounter,
          cmsMeta: {
            originCountry: draft.originCountry,
            publisher: draft.publisher,
            serialization: draft.serialization,
            originalChapterTotal: draft.originalChapterTotal
              ? Number(draft.originalChapterTotal)
              : null,
            hostedCompletenessNote: draft.hostedCompletenessNote,
            staffNotes: draft.staffNotes,
            bannerUrl: draft.bannerUrl,
            thumbnailFocalPoint: draft.thumbnailFocalPoint,
            commentsEnabled: draft.commentsEnabled,
            ageGateConfirmed: draft.ageGateConfirmed,
            seoTitle: draft.seoTitle,
            seoDescription: draft.seoDescription,
            ogImageUrl: draft.ogImageUrl,
            canonicalUrl: draft.canonicalUrl,
            noIndex: draft.noIndex,
            externalTrackers: {
              anilist: draft.anilist,
              mal: draft.mal,
              mangaupdates: draft.mangaupdates,
              kitsu: draft.kitsu,
              officialUrl: draft.officialUrl,
            },
            relations: draft.relations,
          },
        }),
      });

      setNotice(
        "Series Workspace saved, audit diff logged, and public reader routes revalidated."
      );
      await loadWorkspace();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 409) {
        setSaveError(err.message);
      } else {
        setSaveError(
          err instanceof Error ? err.message : "Failed to save series."
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUploadCoverFile = async (file: File) => {
    if (!draft) return;
    setUploadingCover(true);
    setSaveError(null);
    try {
      const res = await uploadAdminMedia(file, "covers");
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              coverUrl: prev.coverUrl || res.url,
              covers: [{ image_url: res.url }, ...prev.covers],
            }
          : prev
      );
      setNotice("Uploaded cover artwork to Cloudflare R2. Click Save to publish.");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Cover upload failed.");
    } finally {
      setUploadingCover(false);
    }
  };

  const handleArchiveSeries = async (reason: string) => {
    if (!payload) return;
    setArchiving(true);
    try {
      await adminApiFetch(`/api/admin/series/${payload.series.id}`, {
        method: "DELETE",
        body: JSON.stringify({ reason }),
      });
      setArchiveDialogOpen(false);
      router.push(adminHref("/admin/series", hostname));
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Archive operation failed."
      );
    } finally {
      setArchiving(false);
    }
  };

  const filteredChapters = useMemo(() => {
    if (!payload) return [];
    const q = chapterSearch.trim().toLowerCase();
    if (!q) return payload.chapters;
    return payload.chapters.filter(
      (c) =>
        String(c.chapterNumber).includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
    );
  }, [payload, chapterSearch]);

  if (loading && !payload) {
    return (
      <div className="adm-card p-12 flex items-center justify-center gap-2.5 text-[14px] text-[var(--adm-text-secondary)]">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>Loading Series Workspace…</span>
      </div>
    );
  }

  if (error || !payload || !draft) {
    return (
      <div className="space-y-4">
        <ErrorBanner
          message={error || "Series not found."}
          onRetry={() => void loadWorkspace()}
        />
        <Link
          href={adminHref("/admin/series", hostname)}
          className="adm-btn adm-btn-secondary"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Series Library
        </Link>
      </div>
    );
  }

  const disc = payload.discrepancy;

  return (
    <div className="space-y-5 pb-12">
      {/* Top Series Workspace Header */}
      <div className="space-y-3 pb-4 border-b border-[var(--adm-border-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={adminHref("/admin/series", hostname)}
            className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[var(--adm-text-secondary)] hover:text-[var(--adm-text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Series Library
          </Link>
          <span className="adm-mono text-[12px] text-[var(--adm-text-muted)]">
            ID: {payload.series.id} · Lock: {lockToken?.slice(0, 19)}
          </span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            {draft.coverUrl ? (
              <img
                src={draft.coverUrl}
                alt={draft.title}
                width={56}
                height={78}
                className="h-[78px] w-[56px] rounded-lg object-cover border border-[var(--adm-border-default)] shrink-0 bg-[var(--adm-bg-elevated)]"
              />
            ) : null}
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <SeriesOriginFlag
                  type={draft.type}
                  alternativeTitles={draft.alternativeTitles}
                  size="md"
                />
                <h1 className="adm-page-title truncate">{draft.title}</h1>
                {draft.isHidden ? (
                  <StatusBadge tone="danger">Hidden / Archived</StatusBadge>
                ) : (
                  <StatusBadge tone="success">Public</StatusBadge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="neutral">
                  Original Run: {draft.status.toUpperCase()}
                </StatusBadge>
                {disc ? (
                  <StatusBadge
                    tone={
                      disc.verifiedPublishedCount > 0 ? "success" : "warning"
                    }
                  >
                    Hosted: {disc.actualPublishedCount} chs
                    {disc.minPublishedChapter !== null &&
                    disc.maxPublishedChapter !== null
                      ? ` (Ch. ${disc.minPublishedChapter}–${disc.maxPublishedChapter})`
                      : ""}{" "}
                    · {disc.verifiedPublishedCount} verified /{" "}
                    {disc.samplePublishedCount} sample
                  </StatusBadge>
                ) : null}
                {disc?.hasCountDiscrepancy ? (
                  <StatusBadge tone="danger">
                    Stored count ({disc.storedChapterCount}) out of sync
                  </StatusBadge>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <SeriesMetadataImportDialog
              seriesId={payload.series.id}
              seriesTitle={draft.title}
              slug={draft.slug}
              triggerClassName="adm-btn adm-btn-secondary"
              onApplied={() => {
                setNotice("Imported external metadata and linked genres & tags.");
                void loadWorkspace();
              }}
            />

            <Link
              href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(payload.series.id)}`}
              className="adm-btn adm-btn-primary"
            >
              <UploadCloud className="h-4 w-4" />
              Upload Ch. {payload.nextCanonicalChapterNumber}
            </Link>

            <a
              href={publicReaderHref(`/title/${draft.slug}`, hostname)}
              target="_blank"
              rel="noopener noreferrer"
              className="adm-btn adm-btn-secondary"
            >
              Reader Preview
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              onClick={() => setArchiveDialogOpen(true)}
              className="adm-btn adm-btn-danger"
            >
              <Trash2 className="h-4 w-4" />
              Archive
            </button>
          </div>
        </div>
      </div>

      {notice ? <InlineSuccessNotice message={notice} /> : null}
      {saveError ? (
        <ErrorBanner
          message={saveError}
          onRetry={() => void loadWorkspace()}
        />
      ) : null}

      {/* 6 Operational Workspace Tabs */}
      <div
        role="tablist"
        aria-label="Series Workspace Sections"
        className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--adm-border-subtle)] pb-2.5"
      >
        {(
          [
            { id: "overview", label: "1. Overview" },
            { id: "classification", label: "2. Classification & Links" },
            {
              id: "artwork",
              label: `3. Artwork & Covers (${draft.covers.length})`,
            },
            {
              id: "chapters",
              label: `4. Chapters & Volumes (${payload.chapters.length})`,
            },
            { id: "visibility", label: "5. Visibility & SEO" },
            { id: "history", label: "6. History & Readiness" },
          ] as Array<{ id: WorkspaceTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id)}
            className={`adm-btn ${
              activeTab === t.id ? "adm-btn-primary" : "adm-btn-secondary"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Desktop Split-Pane Layout: Main Tab Editor + Persistent Readiness Rail */}
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-5">
          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" ? (
            <section className="adm-card p-5 space-y-4">
              <h2 className="adm-section-title">
                Core Bibliographic &amp; Run Metadata
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="adm-label" htmlFor="sw-title">
                    Canonical Title *
                  </label>
                  <input
                    id="sw-title"
                    value={draft.title}
                    onChange={(e) =>
                      setDraft({ ...draft, title: e.target.value })
                    }
                    className="adm-input"
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="sw-slug">
                    Canonical URL Slug *
                  </label>
                  <input
                    id="sw-slug"
                    value={draft.slug}
                    onChange={(e) =>
                      setDraft({ ...draft, slug: e.target.value })
                    }
                    className="adm-input adm-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="adm-label" htmlFor="sw-alt">
                    Alternate &amp; Localized Titles (pipe `|` or newline
                    separated)
                  </label>
                  <input
                    id="sw-alt"
                    value={draft.alternativeTitles}
                    onChange={(e) =>
                      setDraft({ ...draft, alternativeTitles: e.target.value })
                    }
                    placeholder="Korean / Japanese / Chinese / English alternate titles…"
                    className="adm-input"
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="sw-type">
                    Media Format
                  </label>
                  <select
                    id="sw-type"
                    value={draft.type}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        type: e.target.value as FormDraftState["type"],
                      })
                    }
                    className="adm-select"
                  >
                    <option value="manhwa">Manhwa</option>
                    <option value="manga">Manga</option>
                    <option value="manhua">Manhua</option>
                    <option value="novel">Light Novel</option>
                  </select>
                </div>

                <div>
                  <label className="adm-label" htmlFor="sw-origin">
                    Origin Country Flag
                  </label>
                  <select
                    id="sw-origin"
                    value={draft.originCountry}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        originCountry: e.target
                          .value as FormDraftState["originCountry"],
                      })
                    }
                    className="adm-select"
                  >
                    <option value="KR">KR · South Korea</option>
                    <option value="JP">JP · Japan</option>
                    <option value="CN">CN · China</option>
                    <option value="EN">EN · English Original</option>
                    <option value="OTHER">Other Region</option>
                  </select>
                </div>

                <div>
                  <label className="adm-label" htmlFor="sw-status">
                    Original Publication Run Status
                  </label>
                  <select
                    id="sw-status"
                    value={draft.status}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        status: e.target.value as FormDraftState["status"],
                      })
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
                  <label className="adm-label" htmlFor="sw-orig-total">
                    Original Total Chapters (if known, e.g. 200)
                  </label>
                  <input
                    id="sw-orig-total"
                    type="number"
                    min="0"
                    value={draft.originalChapterTotal}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        originalChapterTotal: e.target.value,
                      })
                    }
                    placeholder="Separates original run from hosted count"
                    className="adm-input adm-tabular"
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="sw-author">
                    Author(s)
                  </label>
                  <input
                    id="sw-author"
                    value={draft.author}
                    onChange={(e) =>
                      setDraft({ ...draft, author: e.target.value })
                    }
                    className="adm-input"
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="sw-artist">
                    Artist(s) / Studio
                  </label>
                  <input
                    id="sw-artist"
                    value={draft.artist}
                    onChange={(e) =>
                      setDraft({ ...draft, artist: e.target.value })
                    }
                    className="adm-input"
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="sw-publisher">
                    Original Publisher
                  </label>
                  <input
                    id="sw-publisher"
                    value={draft.publisher}
                    onChange={(e) =>
                      setDraft({ ...draft, publisher: e.target.value })
                    }
                    placeholder="e.g. D&C Media / KakaoPage / Shueisha"
                    className="adm-input"
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="sw-serial">
                    Serialization / Imprint
                  </label>
                  <input
                    id="sw-serial"
                    value={draft.serialization}
                    onChange={(e) =>
                      setDraft({ ...draft, serialization: e.target.value })
                    }
                    placeholder="e.g. Weekly Shonen Jump / Naver Webtoon"
                    className="adm-input"
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="sw-year">
                    Release Year
                  </label>
                  <input
                    id="sw-year"
                    type="number"
                    value={draft.releaseYear}
                    onChange={(e) =>
                      setDraft({ ...draft, releaseYear: e.target.value })
                    }
                    placeholder="2018"
                    className="adm-input adm-tabular"
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="sw-cadence">
                    Release Schedule / Cadence
                  </label>
                  <input
                    id="sw-cadence"
                    value={draft.releaseCadence}
                    onChange={(e) =>
                      setDraft({ ...draft, releaseCadence: e.target.value })
                    }
                    placeholder="e.g. Weekly · Wednesdays 15:00 UTC"
                    className="adm-input"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="adm-label" htmlFor="sw-hosted-note">
                    Hosted Completeness Note (optional reader notice)
                  </label>
                  <input
                    id="sw-hosted-note"
                    value={draft.hostedCompletenessNote}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        hostedCompletenessNote: e.target.value,
                      })
                    }
                    placeholder="e.g. Side stories Ch. 181–200 hosted; main story remaster in progress"
                    className="adm-input"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="adm-label" htmlFor="sw-desc">
                    Editorial Synopsis
                  </label>
                  <textarea
                    id="sw-desc"
                    rows={5}
                    value={draft.description}
                    onChange={(e) =>
                      setDraft({ ...draft, description: e.target.value })
                    }
                    className="adm-textarea"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="adm-label" htmlFor="sw-staff-notes">
                    Internal Staff Notes (never shown to public readers)
                  </label>
                  <textarea
                    id="sw-staff-notes"
                    rows={2}
                    value={draft.staffNotes}
                    onChange={(e) =>
                      setDraft({ ...draft, staffNotes: e.target.value })
                    }
                    placeholder="Glossary reminders, raw source notes, redraw guidelines…"
                    className="adm-textarea"
                  />
                </div>
              </div>
            </section>
          ) : null}

          {/* TAB 2: CLASSIFICATION & RELATIONSHIPS */}
          {activeTab === "classification" ? (
            <section className="adm-card p-5 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="adm-label" htmlFor="sw-rating">
                    Content Rating &amp; Audience
                  </label>
                  <select
                    id="sw-rating"
                    value={draft.contentRating}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        contentRating: e.target
                          .value as FormDraftState["contentRating"],
                      })
                    }
                    className="adm-select"
                  >
                    <option value="safe">Safe (All Ages)</option>
                    <option value="suggestive">Suggestive (Teen 13+)</option>
                    <option value="nsfw">Mature (17+)</option>
                    <option value="pornographic">Adult (18+ Age Gate)</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <label className="flex items-center gap-2.5 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-3.5 py-2.5 w-full text-[13.5px]">
                    <input
                      type="checkbox"
                      checked={draft.ageGateConfirmed}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          ageGateConfirmed: e.target.checked,
                        })
                      }
                    />
                    <span>Require explicit reader age confirmation modal</span>
                  </label>
                </div>
              </div>

              {/* Genres Multi-Select */}
              <div className="space-y-2">
                <div className="adm-label">
                  Canonical Genres ({draft.genreIds.length} selected)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {payload.allGenres.map((g) => {
                    const active = draft.genreIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            genreIds: active
                              ? draft.genreIds.filter((id) => id !== g.id)
                              : [...draft.genreIds, g.id],
                          })
                        }
                        className={`adm-btn adm-btn-sm ${
                          active ? "adm-btn-primary" : "adm-btn-secondary"
                        }`}
                      >
                        {g.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tags Multi-Select */}
              <div className="space-y-2">
                <div className="adm-label">
                  Story Themes &amp; Tags ({draft.tagIds.length} selected)
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-[210px] overflow-y-auto p-1">
                  {payload.allTags.map((t) => {
                    const active = draft.tagIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            tagIds: active
                              ? draft.tagIds.filter((id) => id !== t.id)
                              : [...draft.tagIds, t.id],
                          })
                        }
                        className={`adm-btn adm-btn-sm ${
                          active ? "adm-btn-primary" : "adm-btn-secondary"
                        }`}
                      >
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* External Tracker Links */}
              <div className="space-y-3 pt-3 border-t border-[var(--adm-border-subtle)]">
                <h3 className="adm-subsection-title">
                  External Tracker &amp; Official URLs
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="adm-label" htmlFor="tr-anilist">
                      AniList URL
                    </label>
                    <input
                      id="tr-anilist"
                      value={draft.anilist}
                      onChange={(e) =>
                        setDraft({ ...draft, anilist: e.target.value })
                      }
                      placeholder="https://anilist.co/manga/..."
                      className="adm-input adm-mono"
                    />
                  </div>
                  <div>
                    <label className="adm-label" htmlFor="tr-mal">
                      MyAnimeList URL
                    </label>
                    <input
                      id="tr-mal"
                      value={draft.mal}
                      onChange={(e) =>
                        setDraft({ ...draft, mal: e.target.value })
                      }
                      placeholder="https://myanimelist.net/manga/..."
                      className="adm-input adm-mono"
                    />
                  </div>
                  <div>
                    <label className="adm-label" htmlFor="tr-mu">
                      MangaUpdates URL
                    </label>
                    <input
                      id="tr-mu"
                      value={draft.mangaupdates}
                      onChange={(e) =>
                        setDraft({ ...draft, mangaupdates: e.target.value })
                      }
                      placeholder="https://www.mangaupdates.com/series/..."
                      className="adm-input adm-mono"
                    />
                  </div>
                  <div>
                    <label className="adm-label" htmlFor="tr-kitsu">
                      Kitsu URL
                    </label>
                    <input
                      id="tr-kitsu"
                      value={draft.kitsu}
                      onChange={(e) =>
                        setDraft({ ...draft, kitsu: e.target.value })
                      }
                      placeholder="https://kitsu.app/manga/..."
                      className="adm-input adm-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Related Series (Sequels, Spin-offs, Novel Counterparts) */}
              <div className="space-y-3 pt-3 border-t border-[var(--adm-border-subtle)]">
                <h3 className="adm-subsection-title">
                  Related Series &amp; Adaptations
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Relation type"
                    value={newRelationType}
                    onChange={(e) => setNewRelationType(e.target.value as any)}
                    className="adm-select w-auto"
                  >
                    <option value="sequel">Sequel</option>
                    <option value="prequel">Prequel</option>
                    <option value="spin_off">Spin-off</option>
                    <option value="side_story">Side Story</option>
                    <option value="adaptation">Adaptation</option>
                    <option value="novel_counterpart">Novel Counterpart</option>
                    <option value="shared_universe">Shared Universe</option>
                  </select>
                  <select
                    aria-label="Related target series"
                    value={newRelationTarget}
                    onChange={(e) => setNewRelationTarget(e.target.value)}
                    className="adm-select flex-1 min-w-[200px]"
                  >
                    {payload.relatedCandidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.type})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const target = payload.relatedCandidates.find(
                        (c) => c.id === newRelationTarget
                      );
                      if (!target) return;
                      if (
                        draft.relations.some(
                          (r) =>
                            r.targetSeriesId === target.id &&
                            r.relationType === newRelationType
                        )
                      ) {
                        return;
                      }
                      setDraft({
                        ...draft,
                        relations: [
                          ...draft.relations,
                          {
                            targetSeriesId: target.id,
                            targetTitle: target.title,
                            relationType: newRelationType,
                          },
                        ],
                      });
                    }}
                    className="adm-btn adm-btn-secondary"
                  >
                    <Plus className="h-4 w-4" />
                    Link Series
                  </button>
                </div>

                {draft.relations.length > 0 ? (
                  <div className="space-y-1.5">
                    {draft.relations.map((rel, idx) => (
                      <div
                        key={`${rel.targetSeriesId}-${rel.relationType}`}
                        className="flex items-center justify-between rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-3 py-2 text-[13.5px]"
                      >
                        <div>
                          <StatusBadge tone="info">
                            {rel.relationType.replace("_", " ")}
                          </StatusBadge>
                          <span className="ml-2 font-medium">
                            {rel.targetTitle || rel.targetSeriesId}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label="Remove series relation"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              relations: draft.relations.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="adm-btn adm-btn-ghost adm-btn-sm text-[var(--adm-danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* TAB 3: ARTWORK & COVERS */}
          {activeTab === "artwork" ? (
            <section className="adm-card p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="adm-section-title">
                    Primary Cover, Variant Gallery &amp; Hero Backdrop
                  </h2>
                  <p className="adm-meta">
                    Upload directly to Cloudflare R2 (`vnrscans-media`) or attach
                    authorized cover URLs. Readers can browse all variant covers
                    in the public &ldquo;See all covers&rdquo; gallery.
                  </p>
                </div>
                <label className="adm-btn adm-btn-primary cursor-pointer">
                  {uploadingCover ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" />
                  )}
                  {uploadingCover ? "Uploading…" : "Upload Cover to R2"}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingCover}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadCoverFile(f);
                      e.currentTarget.value = "";
                    }}
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="adm-label" htmlFor="art-primary">
                    Primary Cover URL
                  </label>
                  <input
                    id="art-primary"
                    value={draft.coverUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, coverUrl: e.target.value })
                    }
                    className="adm-input adm-mono"
                  />
                </div>
                <div>
                  <label className="adm-label" htmlFor="art-banner">
                    Hero / Wide Backdrop URL (optional)
                  </label>
                  <input
                    id="art-banner"
                    value={draft.bannerUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, bannerUrl: e.target.value })
                    }
                    placeholder="Optional wide banner override"
                    className="adm-input adm-mono"
                  />
                </div>
              </div>

              {/* Add Variant Cover by URL */}
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={newCoverInput}
                  onChange={(e) => setNewCoverInput(e.target.value)}
                  placeholder="Add volume or alternate edition cover URL…"
                  aria-label="Variant cover URL"
                  className="adm-input adm-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    const url = newCoverInput.trim();
                    if (!url) return;
                    setDraft({
                      ...draft,
                      coverUrl: draft.coverUrl || url,
                      covers: [...draft.covers, { image_url: url }],
                    });
                    setNewCoverInput("");
                  }}
                  className="adm-btn adm-btn-secondary shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  Add Variant
                </button>
              </div>

              {/* Cover Gallery Grid */}
              {draft.covers.length === 0 ? (
                <EmptyWorkspaceState
                  title="No cover variants stored"
                  description="Upload a cover file or paste an authorized cover URL above."
                />
              ) : (
                <div className="grid gap-3.5 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
                  {draft.covers.map((c, idx) => {
                    const isPrimary = c.image_url === draft.coverUrl;
                    return (
                      <div
                        key={`${c.image_url}-${idx}`}
                        className={`rounded-xl border p-2.5 space-y-2 ${
                          isPrimary
                            ? "border-[var(--adm-accent)] bg-[var(--adm-bg-selected)]"
                            : "border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)]"
                        }`}
                      >
                        <div className="aspect-[3/4] rounded-lg overflow-hidden bg-[var(--adm-bg-canvas)]">
                          <img
                            src={c.image_url}
                            alt={`Cover ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          {isPrimary ? (
                            <StatusBadge tone="accent">Primary</StatusBadge>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({ ...draft, coverUrl: c.image_url })
                              }
                              className="adm-btn adm-btn-secondary adm-btn-sm"
                            >
                              <Star className="h-3 w-3" />
                              Set Primary
                            </button>
                          )}
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              aria-label="Move cover earlier"
                              disabled={idx === 0}
                              onClick={() => {
                                const next = [...draft.covers];
                                [next[idx - 1], next[idx]] = [
                                  next[idx],
                                  next[idx - 1],
                                ];
                                setDraft({ ...draft, covers: next });
                              }}
                              className="adm-btn adm-btn-ghost adm-btn-sm px-1"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Move cover later"
                              disabled={idx === draft.covers.length - 1}
                              onClick={() => {
                                const next = [...draft.covers];
                                [next[idx], next[idx + 1]] = [
                                  next[idx + 1],
                                  next[idx],
                                ];
                                setDraft({ ...draft, covers: next });
                              }}
                              className="adm-btn adm-btn-ghost adm-btn-sm px-1"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Remove cover variant"
                              onClick={() => {
                                const next = draft.covers.filter(
                                  (_, i) => i !== idx
                                );
                                setDraft({
                                  ...draft,
                                  covers: next,
                                  coverUrl:
                                    isPrimary && next[0]
                                      ? next[0].image_url
                                      : draft.coverUrl,
                                });
                              }}
                              className="adm-btn adm-btn-ghost adm-btn-sm px-1 text-[var(--adm-danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : null}

          {/* TAB 4: CHAPTERS & VOLUMES */}
          {activeTab === "chapters" ? (
            <section className="adm-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="adm-section-title">
                    Authoritative Hosted Chapters ({payload.chapters.length})
                  </h2>
                  <p className="adm-meta">
                    Direct read from `public.chapters` — reconciled with public
                    reader metadata.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={chapterSearch}
                    onChange={(e) => setChapterSearch(e.target.value)}
                    placeholder="Filter chapter # or title…"
                    aria-label="Filter chapters in series"
                    className="adm-input w-48"
                  />
                  <AdminViewModeToolbar
                    ariaLabel="Series chapters view mode"
                    options={SERIES_CHAPTER_VIEW_MODES}
                    value={chapterViewMode}
                    onChange={handleChangeChapterViewMode}
                    size="sm"
                  />
                  <Link
                    href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(payload.series.id)}`}
                    className="adm-btn adm-btn-primary adm-btn-sm"
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    Add Ch. {payload.nextCanonicalChapterNumber}
                  </Link>
                </div>
              </div>

              {filteredChapters.length === 0 ? (
                <EmptyWorkspaceState
                  title="No chapters found"
                  description="Upload chapters in Upload Studio to populate this series."
                />
              ) : chapterViewMode === "table" ? (
                <div
                  role="region"
                  aria-label="Series chapters table"
                  tabIndex={0}
                  className="adm-table-wrap max-h-[540px] overflow-y-auto"
                >
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Chapter</th>
                        <th>State</th>
                        <th>Manifest</th>
                        <th>Pages</th>
                        <th>Views</th>
                        <th className="text-right">Links</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredChapters.map((ch) => {
                        const thumb =
                          ch.firstPageUrl ||
                          draft.coverUrl ||
                          payload.series.cover_url ||
                          "";
                        return (
                          <tr key={ch.id}>
                            <td className="adm-tabular">
                              <div className="flex items-center gap-2.5">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt=""
                                    width={28}
                                    height={40}
                                    loading="lazy"
                                    className="h-[40px] w-[28px] rounded object-cover border border-[var(--adm-border-subtle)] shrink-0 bg-[var(--adm-bg-elevated)]"
                                  />
                                ) : null}
                                <div className="min-w-0">
                                  <span className="font-semibold">
                                    Chapter {ch.chapterNumber}
                                  </span>
                                  {ch.title &&
                                  !/^chapter\s+\d+(?:\.\d+)?$/i.test(
                                    ch.title.trim()
                                  ) ? (
                                    <span className="adm-meta ml-2">
                                      · {ch.title}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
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
                                {ch.status}
                              </StatusBadge>
                            </td>
                            <td>
                              {ch.isSample ? (
                                <StatusBadge tone="warning">
                                  Sample Preview
                                </StatusBadge>
                              ) : (
                                <StatusBadge tone="success">
                                  Verified
                                </StatusBadge>
                              )}
                            </td>
                            <td className="adm-tabular adm-meta">
                              {ch.chapterType === "novel"
                                ? "Prose"
                                : `${ch.pageCount}p`}
                            </td>
                            <td className="adm-tabular adm-meta">
                              {ch.viewCount.toLocaleString()}
                            </td>
                            <td className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Link
                                  href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(payload.series.id)}&chapter=${encodeURIComponent(String(ch.chapterNumber))}`}
                                  className="adm-btn adm-btn-secondary adm-btn-sm"
                                >
                                  Replace
                                </Link>
                                <a
                                  href={publicReaderHref(
                                    `/title/${draft.slug}/${ch.slug}`,
                                    hostname
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="adm-btn adm-btn-ghost adm-btn-sm"
                                >
                                  Reader ↗
                                </a>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : chapterViewMode === "cover" ? (
                <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 max-h-[580px] overflow-y-auto pr-1">
                  {filteredChapters.map((ch) => {
                    const poster =
                      ch.firstPageUrl ||
                      draft.coverUrl ||
                      payload.series.cover_url ||
                      "";
                    const cleanSub =
                      ch.title &&
                      !/^chapter\s+\d+(?:\.\d+)?$/i.test(ch.title.trim())
                        ? ch.title.trim()
                        : "";
                    return (
                      <article
                        key={ch.id}
                        className="adm-card overflow-hidden flex flex-col hover:border-[var(--adm-border-strong)] transition-colors"
                      >
                        <div className="relative aspect-[2/3] bg-[var(--adm-bg-elevated)] overflow-hidden">
                          {poster ? (
                            <img
                              src={poster}
                              alt={`Chapter ${ch.chapterNumber}`}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="h-full w-full grid place-items-center text-[var(--adm-text-muted)]">
                              <BookOpen className="h-6 w-6" />
                            </div>
                          )}
                          <span className="absolute top-2 right-2 rounded-md bg-black/80 border border-white/15 px-2 py-0.5 text-[11.5px] font-bold text-white adm-tabular">
                            Ch. {ch.chapterNumber}
                          </span>
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-2 pt-6 space-y-0.5">
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                ch.isSample
                                  ? "bg-amber-500/25 text-amber-200 border border-amber-400/35"
                                  : "bg-emerald-500/25 text-emerald-200 border border-emerald-400/35"
                              }`}
                            >
                              {ch.isSample ? "Sample" : "Verified"}
                            </span>
                            <div className="text-[11px] text-neutral-200 adm-tabular">
                              {ch.chapterType === "novel"
                                ? "Prose"
                                : `${ch.pageCount} pages`}{" "}
                              · {ch.viewCount.toLocaleString()}v
                            </div>
                          </div>
                        </div>
                        <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                          <div className="adm-meta truncate">
                            {cleanSub || `Chapter ${ch.chapterNumber}`}
                          </div>
                          <footer className="flex items-center gap-1">
                            <Link
                              href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(payload.series.id)}&chapter=${encodeURIComponent(String(ch.chapterNumber))}`}
                              className="adm-btn adm-btn-secondary adm-btn-sm flex-1 justify-center"
                            >
                              Replace
                            </Link>
                            <a
                              href={publicReaderHref(
                                `/title/${draft.slug}/${ch.slug}`,
                                hostname
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Read chapter ${ch.chapterNumber}`}
                              className="adm-btn adm-btn-ghost adm-btn-sm px-2"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </footer>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 max-h-[540px] overflow-y-auto pr-1">
                  {filteredChapters.map((ch) => {
                    const thumb =
                      ch.firstPageUrl ||
                      draft.coverUrl ||
                      payload.series.cover_url ||
                      "";
                    const cleanSub =
                      ch.title &&
                      !/^chapter\s+\d+(?:\.\d+)?$/i.test(ch.title.trim())
                        ? ch.title.trim()
                        : "";
                    return (
                      <article
                        key={ch.id}
                        className="rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-2.5 flex items-center justify-between gap-2.5 hover:border-[var(--adm-border-strong)] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt=""
                              width={32}
                              height={44}
                              loading="lazy"
                              className="h-[44px] w-[32px] rounded object-cover border border-[var(--adm-border-subtle)] shrink-0"
                            />
                          ) : null}
                          <div className="min-w-0">
                            <div className="font-semibold text-[13.5px] adm-tabular truncate">
                              Ch. {ch.chapterNumber}
                              {cleanSub ? (
                                <span className="font-normal text-[var(--adm-text-secondary)]">
                                  {" "}
                                  · {cleanSub}
                                </span>
                              ) : null}
                            </div>
                            <div className="adm-meta adm-tabular">
                              {ch.isSample ? "Sample" : "Verified"} ·{" "}
                              {ch.chapterType === "novel"
                                ? "Prose"
                                : `${ch.pageCount}p`}{" "}
                              · {ch.viewCount.toLocaleString()}v
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Link
                            href={`${adminHref("/admin/upload", hostname)}?seriesId=${encodeURIComponent(payload.series.id)}&chapter=${encodeURIComponent(String(ch.chapterNumber))}`}
                            className="adm-btn adm-btn-secondary adm-btn-sm"
                          >
                            Replace
                          </Link>
                          <a
                            href={publicReaderHref(
                              `/title/${draft.slug}/${ch.slug}`,
                              hostname
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Read chapter ${ch.chapterNumber}`}
                            className="adm-btn adm-btn-ghost adm-btn-sm px-1.5"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          ) : null}

          {/* TAB 5: VISIBILITY, SEO & PUBLISHING */}
          {activeTab === "visibility" ? (
            <section className="adm-card p-5 space-y-5">
              <h2 className="adm-section-title">
                Catalog Visibility, Merchandising &amp; Search Engine Controls
              </h2>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-start gap-3 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3.5">
                  <input
                    type="checkbox"
                    checked={!draft.isHidden}
                    onChange={(e) =>
                      setDraft({ ...draft, isHidden: !e.target.checked })
                    }
                    className="mt-1"
                  />
                  <div>
                    <div className="font-medium text-[14px]">
                      Publicly Listed in Catalog &amp; Search
                    </div>
                    <div className="adm-meta">
                      Uncheck to unlist/hide this series from public browse and
                      search routes without deleting chapters.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3.5">
                  <input
                    type="checkbox"
                    checked={draft.isFeatured}
                    onChange={(e) =>
                      setDraft({ ...draft, isFeatured: e.target.checked })
                    }
                    className="mt-1"
                  />
                  <div>
                    <div className="font-medium text-[14px]">
                      Featured in Homepage Hero Spotlight
                    </div>
                    <div className="adm-meta">
                      Marks `series.is_featured = true` for editorial showcase
                      slots.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3.5">
                  <input
                    type="checkbox"
                    checked={draft.isTrending}
                    onChange={(e) =>
                      setDraft({ ...draft, isTrending: e.target.checked })
                    }
                    className="mt-1"
                  />
                  <div>
                    <div className="font-medium text-[14px]">
                      Pin to Trending Shelf
                    </div>
                    <div className="adm-meta">
                      Highlights title in discovery trending rows.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3.5">
                  <input
                    type="checkbox"
                    checked={draft.commentsEnabled}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        commentsEnabled: e.target.checked,
                      })
                    }
                    className="mt-1"
                  />
                  <div>
                    <div className="font-medium text-[14px]">
                      Reader Comments &amp; Reviews Enabled
                    </div>
                    <div className="adm-meta">
                      Allow signed-in readers to post comments on this title.
                    </div>
                  </div>
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 pt-3 border-t border-[var(--adm-border-subtle)]">
                <div className="sm:col-span-2">
                  <label className="adm-label" htmlFor="seo-title">
                    Custom SEO Meta Title (defaults to series title if empty)
                  </label>
                  <input
                    id="seo-title"
                    value={draft.seoTitle}
                    onChange={(e) =>
                      setDraft({ ...draft, seoTitle: e.target.value })
                    }
                    placeholder={`Read ${draft.title} Online — MommyScans`}
                    className="adm-input"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="adm-label" htmlFor="seo-desc">
                    Custom SEO Meta Description
                  </label>
                  <textarea
                    id="seo-desc"
                    rows={2}
                    value={draft.seoDescription}
                    onChange={(e) =>
                      setDraft({ ...draft, seoDescription: e.target.value })
                    }
                    placeholder="150–160 character summary for search snippets and Discord/OpenGraph cards…"
                    className="adm-textarea"
                  />
                </div>
                <div>
                  <label className="adm-label" htmlFor="seo-og">
                    OpenGraph Social Card Image URL
                  </label>
                  <input
                    id="seo-og"
                    value={draft.ogImageUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, ogImageUrl: e.target.value })
                    }
                    className="adm-input adm-mono"
                  />
                </div>
                <div>
                  <label className="adm-label" htmlFor="seo-canon">
                    Canonical URL Override
                  </label>
                  <input
                    id="seo-canon"
                    value={draft.canonicalUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, canonicalUrl: e.target.value })
                    }
                    placeholder={`https://vnrscans.com/title/${draft.slug}`}
                    className="adm-input adm-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="flex items-center gap-2.5 text-[13.5px]">
                    <input
                      type="checkbox"
                      checked={draft.noIndex}
                      onChange={(e) =>
                        setDraft({ ...draft, noIndex: e.target.checked })
                      }
                    />
                    <span>
                      Emit `robots: noindex` on this series (prevent search
                      engine indexing while preparing drafts)
                    </span>
                  </label>
                </div>
              </div>
            </section>
          ) : null}

          {/* TAB 6: HISTORY, ANALYTICS & READINESS */}
          {activeTab === "history" ? (
            <section className="adm-card p-5 space-y-5">
              <h2 className="adm-section-title">
                Engagement Telemetry &amp; Immutable Revision Audit Trail
              </h2>

              <div className="grid gap-3 grid-cols-2 sm:grid-cols-5">
                {[
                  {
                    label: "Total Views",
                    val: payload.analytics.views.toLocaleString(),
                  },
                  {
                    label: "Reader Score",
                    val: `${payload.analytics.ratingAverage.toFixed(1)} / 10`,
                  },
                  {
                    label: "Followers",
                    val: payload.analytics.followers.toLocaleString(),
                  },
                  {
                    label: "Bookmarks",
                    val: payload.analytics.bookmarks.toLocaleString(),
                  },
                  {
                    label: "Comments",
                    val: payload.analytics.comments.toLocaleString(),
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3"
                  >
                    <div className="adm-meta">{stat.label}</div>
                    <div className="text-[20px] font-bold adm-tabular mt-0.5">
                      {stat.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[var(--adm-border-subtle)]">
                <h3 className="adm-subsection-title">
                  Series Audit Trail (`admin_activity_logs`)
                </h3>
                {payload.auditHistory.length === 0 ? (
                  <p className="adm-meta">
                    No prior staff edits logged for this series ID yet. Saving
                    changes records a structured before/after diff here.
                  </p>
                ) : (
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr>
                          <th>Timestamp (UTC)</th>
                          <th>Action</th>
                          <th>Diff Details</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payload.auditHistory.map((log) => (
                          <tr key={log.id}>
                            <td className="adm-mono text-[12.5px]">
                              {new Date(log.created_at)
                                .toISOString()
                                .replace("T", " ")
                                .slice(0, 19)}
                            </td>
                            <td>
                              <StatusBadge tone="accent" mono>
                                {log.action}
                              </StatusBadge>
                            </td>
                            <td className="adm-mono text-[12px] text-[var(--adm-text-secondary)] max-w-md truncate">
                              {log.details ? JSON.stringify(log.details) : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          ) : null}
        </div>

        {/* Right Split-Pane Inspector: Publication Readiness & Counter Sync */}
        <aside className="space-y-4 self-start">
          <div className="adm-card p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="adm-subsection-title">Publication Readiness</h2>
              <button
                type="button"
                onClick={() => void handleSave(true)}
                disabled={saving}
                title="Recompute stored chapter_count from public.chapters"
                className="adm-btn adm-btn-secondary adm-btn-sm"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sync Count
              </button>
            </div>

            <div className="space-y-2.5">
              {payload.readinessChecklist.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2.5 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-3 py-2"
                >
                  {item.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-[var(--adm-success)] shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-[var(--adm-warning)] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium">{item.label}</div>
                    <div className="adm-meta truncate">{item.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      <StickySaveBar
        dirty={isDirty}
        saving={saving}
        error={saveError}
        versionLabel={lockToken}
        summary={`Unsaved changes to "${draft.title}"`}
        saveLabel="Save Series Workspace"
        onSave={() => void handleSave(false)}
        onDiscard={handleDiscard}
      />

      <ConfirmDangerDialog
        open={archiveDialogOpen}
        title={`Archive "${draft.title}" to Recycle Bin`}
        description="This action stores a complete reversible snapshot (metadata, genres, tags, variant covers, and chapter references) in Recycle Bin for 30 days and unlists the series from public pages. Hosted chapters are preserved."
        impactSummary={`${payload.chapters.length} hosted chapters belong to this series and will remain intact for recovery.`}
        requireReason
        confirmLabel="Archive Series"
        loading={archiving}
        onClose={() => setArchiveDialogOpen(false)}
        onConfirm={(reason) => void handleArchiveSeries(reason)}
      />
    </div>
  );
}
