"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileArchive,
  FolderOpen,
  ImagePlus,
  Loader2,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
  XCircle,
} from "lucide-react";
import {
  extractArchiveImages,
  extractDocxText,
  generateGroupCreditPage,
  naturalSortNames,
  parseChapterNumberFromName,
  processPageFile,
  type ProcessedPage,
} from "@/lib/chapter-upload-pipeline";
import { analyzeChapterManifest } from "@/lib/chapter-integrity";
import { supabase } from "@/integrations/supabase/client";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import { adminApiFetch } from "@/lib/admin/api-client";
import { adminHref, publicReaderHref } from "@/lib/admin-routing";
import {
  AdminPageHeader,
  EmptyWorkspaceState,
  ErrorBanner,
  InlineSuccessNotice,
  StatusBadge,
} from "@/components/admin/enterprise/AdminPrimitives";

type UploadMode = "single" | "batch" | "novel";
type WorkflowStage =
  | "raw"
  | "translating"
  | "redrawing"
  | "typesetting"
  | "qc"
  | "scheduled"
  | "published";

type AuthoritativeSeriesOption = {
  id: string;
  slug: string;
  title: string;
  type: "manhwa" | "manga" | "manhua" | "novel";
  chapterCount: number;
  minPublishedChapter: number | null;
  maxPublishedChapter: number | null;
};

type StaffMemberOption = {
  userId: string;
  displayName: string;
  username: string;
  roles: string[];
};

type PageUploadTrack = {
  status: "pending" | "uploading" | "uploaded" | "error";
  r2Url?: string;
  r2Key?: string;
  error?: string;
};

type BatchArchiveItem = {
  id: string;
  file: File;
  chapterNumber: number;
  title: string;
  status: "queued" | "processing" | "uploading" | "done" | "error";
  pageCount: number;
  error?: string;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function uploadBlobToR2WithAbort(
  blob: Blob,
  filename: string,
  prefix: string,
  signal: AbortSignal
): Promise<{ url: string; key: string }> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) throw new Error("Staff session expired. Sign in again.");

  const file = new File([blob], filename, {
    type: blob.type || "image/webp",
  });
  const form = new FormData();
  form.append("file", file);

  const res = await fetch(
    `/api/media/upload?prefix=${encodeURIComponent(prefix)}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      signal,
    }
  );
  const payload = (await res.json().catch(() => ({}))) as {
    url?: string;
    key?: string;
    error?: string;
  };
  if (!res.ok || !payload.url) {
    throw new Error(payload.error || `R2 upload HTTP ${res.status}`);
  }
  return { url: payload.url, key: payload.key || "" };
}

function UploadStudioWorkspace() {
  const searchParams = useSearchParams();
  const liveSettings = useLiveSiteSettings();

  const [hostname, setHostname] = useState<string | null>(null);
  const [allSeries, setAllSeries] = useState<AuthoritativeSeriesOption[]>([]);
  const [staffRoster, setStaffRoster] = useState<StaffMemberOption[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [mode, setMode] = useState<UploadMode>("single");
  const [selectedSeriesId, setSelectedSeriesId] = useState("");
  const [chapterNumber, setChapterNumber] = useState("1");
  const [chapterTitle, setChapterTitle] = useState("");
  // Default to Draft (QC) — NEVER auto-default to Published (DEF-05 fix)
  const [stage, setStage] = useState<WorkflowStage>("qc");
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [scanlationGroup, setScanlationGroup] = useState(
    liveSettings.siteName || "MommyScans"
  );

  // Real DB-backed staff assignments (empty until explicitly chosen — no fake @luna_tl handles)
  const [credits, setCredits] = useState({
    tl: "",
    pr: "",
    cl: "",
    ts: "",
    qc: "",
  });

  // Webtoon & Compression Pipeline Settings
  const [autoSplit, setAutoSplit] = useState(true);
  const [maxSliceHeight, setMaxSliceHeight] = useState(3200);
  const [webpQuality, setWebpQuality] = useState(
    liveSettings.webpQuality || 84
  );
  const [maxWidth, setMaxWidth] = useState(liveSettings.maxImageWidth || 1280);

  // Single Comic Pages & Resumable Upload Map
  const [pages, setPages] = useState<ProcessedPage[]>([]);
  const [uploadTracks, setUploadTracks] = useState<
    Record<string, PageUploadTrack>
  >({});
  const [processingLocal, setProcessingLocal] = useState(false);
  const [processLabel, setProcessLabel] = useState("");
  const [uploadingR2, setUploadingR2] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Batch Archive Queue
  const [batchQueue, setBatchQueue] = useState<BatchArchiveItem[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);

  // Novel Prose state
  const [novelProse, setNovelProse] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [resultNotice, setResultNotice] = useState<{
    message: string;
    readerUrl?: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") setHostname(window.location.hostname);
  }, []);

  const comicSeries = useMemo(
    () => allSeries.filter((s) => s.type !== "novel"),
    [allSeries]
  );
  const novelSeries = useMemo(
    () => allSeries.filter((s) => s.type === "novel"),
    [allSeries]
  );

  const eligibleSeries = mode === "novel" ? novelSeries : comicSeries;

  const computeNextCanonicalChapter = useCallback(
    (s: AuthoritativeSeriesOption | undefined) => {
      if (!s) return "1";
      const maxCh = s.maxPublishedChapter ?? s.chapterCount ?? 0;
      return String(Math.floor(Number(maxCh)) + 1);
    },
    []
  );

  const loadInitialData = useCallback(async () => {
    setLoadingCatalog(true);
    setError(null);
    try {
      const [serRes, staffRes] = await Promise.all([
        adminApiFetch<{ items: AuthoritativeSeriesOption[] }>(
          "/api/admin/series?pageSize=100"
        ),
        adminApiFetch<{ staffRoster?: StaffMemberOption[] }>(
          "/api/admin/chapters?includeStaff=1&pageSize=1"
        ),
      ]);

      const list = serRes.items || [];
      setAllSeries(list);
      setStaffRoster(staffRes.staffRoster || []);

      const qSeriesId = searchParams.get("seriesId") || "";
      const qSlug = searchParams.get("series") || "";
      const qChapter = searchParams.get("chapter") || "";

      const target =
        list.find((s) => s.id === qSeriesId) ||
        list.find((s) => s.slug === qSlug) ||
        list.find((s) => s.type !== "novel") ||
        list[0];

      if (target) {
        if (target.type === "novel") setMode("novel");
        setSelectedSeriesId(target.id);
        if (qChapter) {
          setChapterNumber(qChapter);
          setReplaceExisting(true);
        } else {
          setChapterNumber(computeNextCanonicalChapter(target));
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load catalog for Upload Studio."
      );
    } finally {
      setLoadingCatalog(false);
    }
  }, [searchParams, computeNextCanonicalChapter]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  // Enforce strict format separation when switching between Comic and Novel tabs
  const handleSwitchMode = (nextMode: UploadMode) => {
    setMode(nextMode);
    setError(null);
    const pool = nextMode === "novel" ? novelSeries : comicSeries;
    if (!pool.some((s) => s.id === selectedSeriesId)) {
      const first = pool[0];
      setSelectedSeriesId(first?.id || "");
      setChapterNumber(computeNextCanonicalChapter(first));
      setReplaceExisting(false);
    }
  };

  const selectedSeries = useMemo(
    () => eligibleSeries.find((s) => s.id === selectedSeriesId) || null,
    [eligibleSeries, selectedSeriesId]
  );

  // Ingest image files or ZIP/CBZ archives locally and run gutter-aware WebP pipeline
  const ingestComicFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setProcessingLocal(true);
    setError(null);

    try {
      const rawImages: Array<{ name: string; fileOrBlob: File | Blob }> = [];
      for (const f of incoming) {
        if (/\.(zip|cbz)$/i.test(f.name)) {
          setProcessLabel(`Extracting archive ${f.name}…`);
          const extracted = await extractArchiveImages(f);
          for (const ex of extracted) {
            rawImages.push({ name: ex.name, fileOrBlob: ex.blob });
          }
          const parsedCh = parseChapterNumberFromName(f.name);
          if (parsedCh !== null && pages.length === 0) {
            setChapterNumber(String(parsedCh));
          }
        } else if (/\.(jpe?g|png|webp|avif|gif)$/i.test(f.name)) {
          rawImages.push({ name: f.name, fileOrBlob: f });
        }
      }

      rawImages.sort((a, b) => naturalSortNames(a.name, b.name));

      const generated: ProcessedPage[] = [];
      for (let i = 0; i < rawImages.length; i++) {
        const item = rawImages[i];
        setProcessLabel(
          `Optimizing & checking Webtoon gutters (${i + 1}/${rawImages.length}): ${item.name}`
        );
        const slices = await processPageFile(item.fileOrBlob, item.name, {
          autoSplitLongStrip: autoSplit,
          maxSliceHeight,
          maxImageWidth: maxWidth,
          webpQuality,
        });
        generated.push(...slices);
      }

      setPages((prev) => [...prev, ...generated]);
      setUploadTracks((prev) => {
        const next = { ...prev };
        for (const p of generated) {
          next[p.id] = { status: "pending" };
        }
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process image files."
      );
    } finally {
      setProcessingLocal(false);
      setProcessLabel("");
    }
  };

  const handleAppendCreditCard = async () => {
    try {
      const creditPage = await generateGroupCreditPage({
        siteName: scanlationGroup || "MommyScans",
        chapterLabel: `${selectedSeries?.title || "Release"} · Chapter ${Number(chapterNumber) || 1}`,
        credits,
        signature: `Read verified releases on ${liveSettings.siteName || "vnrscans.com"}`,
      });
      setPages((prev) => [...prev, creditPage]);
      setUploadTracks((prev) => ({
        ...prev,
        [creditPage.id]: { status: "pending" },
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate credit page."
      );
    }
  };

  const manifestInspection = useMemo(() => {
    return analyzeChapterManifest({
      chapterType: "image",
      pages: pages.map((p, idx) => ({
        page_number: idx + 1,
        image_url: p.name,
        width: p.width,
        height: p.height,
        content_sha256: p.contentSha256 || null,
        is_credit_page: Boolean(p.isCredit),
      })),
    });
  }, [pages]);

  const scheduledUtcIso = useMemo(() => {
    if (!scheduledLocal) return null;
    const ms = Date.parse(scheduledLocal);
    if (!Number.isFinite(ms)) return null;
    return new Date(ms).toISOString();
  }, [scheduledLocal]);

  // Bounded-concurrency R2 upload + atomic chapter database commit
  const handleStageOrPublishSingle = async () => {
    if (!selectedSeries) {
      setError("Select a target series first.");
      return;
    }
    const chNum = Number(chapterNumber);
    if (!Number.isFinite(chNum) || chNum < 0) {
      setError("Enter a valid non-negative chapter number.");
      return;
    }
    if (
      (stage === "published" || stage === "scheduled") &&
      pages.length === 0
    ) {
      setError(
        "Attach at least 1 comic page before publishing or scheduling, or save as Draft (Raw/QC)."
      );
      return;
    }
    if (stage === "scheduled" && !scheduledUtcIso) {
      setError("Choose a valid release date & time for scheduled drops.");
      return;
    }

    setUploadingR2(true);
    setError(null);
    setResultNotice(null);

    const controller = new AbortController();
    abortRef.current = controller;

    const prefix = `chapters/${selectedSeries.slug}/ch-${String(chNum).replace(".", "-")}`;
    const resolvedTracks: Record<string, PageUploadTrack> = {
      ...uploadTracks,
    };

    // Upload only pages not already uploaded (resumable retry!) with concurrency = 3
    const queue = pages
      .map((p, index) => ({ page: p, index }))
      .filter((item) => resolvedTracks[item.page.id]?.status !== "uploaded");

    const CONCURRENCY = 3;
    let cursor = 0;

    async function worker() {
      while (cursor < queue.length) {
        if (controller.signal.aborted) return;
        const current = queue[cursor++];
        const pg = current.page;
        const filename = `page-${String(current.index + 1).padStart(3, "0")}.webp`;

        setUploadTracks((prev) => ({
          ...prev,
          [pg.id]: { status: "uploading" },
        }));

        try {
          const uploaded = await uploadBlobToR2WithAbort(
            pg.blob,
            filename,
            prefix,
            controller.signal
          );
          const track: PageUploadTrack = {
            status: "uploaded",
            r2Url: uploaded.url,
            r2Key: uploaded.key,
          };
          resolvedTracks[pg.id] = track;
          setUploadTracks((prev) => ({ ...prev, [pg.id]: track }));
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Failed to upload page";
          const track: PageUploadTrack = { status: "error", error: msg };
          resolvedTracks[pg.id] = track;
          setUploadTracks((prev) => ({ ...prev, [pg.id]: track }));
        }
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, Math.max(1, queue.length)) }).map(
        () => worker()
      )
    );

    if (controller.signal.aborted) {
      setUploadingR2(false);
      setError("Upload cancelled by staff. Uploaded pages are cached for retry.");
      return;
    }

    const failedPages = pages.filter(
      (p) => resolvedTracks[p.id]?.status !== "uploaded"
    );
    if (pages.length > 0 && failedPages.length > 0) {
      setUploadingR2(false);
      setError(
        `${failedPages.length} of ${pages.length} pages failed to upload to R2. Click "Retry Failed & Commit" to resume without re-uploading completed pages.`
      );
      return;
    }

    // All pages staged in R2 -> commit atomic chapter + ordered manifest to Postgres
    try {
      const cleanCredits = Object.fromEntries(
        Object.entries(credits).filter(([, v]) => v.trim().length > 0)
      );

      const commitRes = await adminApiFetch<{
        chapterId: string;
        seriesSlug: string;
        chapterSlug: string;
        status: string;
        pageCount: number;
      }>("/api/admin/chapters", {
        method: "POST",
        body: JSON.stringify({
          seriesId: selectedSeries.id,
          chapterNumber: chNum,
          title: chapterTitle.trim() || null,
          chapterType: "comic",
          workflowStage: stage,
          status:
            stage === "published"
              ? "published"
              : stage === "scheduled"
                ? "scheduled"
                : "draft",
          scheduledAt: stage === "scheduled" ? scheduledUtcIso : null,
          scanlationGroup: scanlationGroup.trim() || null,
          credits: cleanCredits,
          replaceExisting,
          pages: pages.map((p, idx) => ({
            pageNumber: idx + 1,
            imageUrl: resolvedTracks[p.id]?.r2Url || "",
            storageKey: resolvedTracks[p.id]?.r2Key || null,
            width: p.width,
            height: p.height,
            isCreditPage: Boolean(p.isCredit),
          })),
        }),
      });

      setResultNotice({
        message: `${
          commitRes.status === "published"
            ? "Published"
            : commitRes.status === "scheduled"
              ? "Scheduled"
              : "Saved Draft"
        } ${selectedSeries.title} Chapter ${chNum} (${commitRes.pageCount} verified pages).`,
        readerUrl: publicReaderHref(
          `/title/${commitRes.seriesSlug}/${commitRes.chapterSlug}`,
          hostname
        ),
      });

      setPages([]);
      setUploadTracks({});
      setChapterTitle("");
      setReplaceExisting(false);
      setChapterNumber(String(Math.floor(chNum) + 1));
      await loadInitialData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Database commit failed. Uploaded R2 pages remain staged so you can retry immediately."
      );
    } finally {
      setUploadingR2(false);
      abortRef.current = null;
    }
  };

  // Batch ZIP/CBZ Uploader -> Real R2 + Authoritative Postgres (not localStorage!)
  const handleEnqueueBatchArchives = (files: FileList | null) => {
    if (!files) return;
    const baseNext = Number(chapterNumber) || 1;
    const items: BatchArchiveItem[] = Array.from(files)
      .filter((f) => /\.(zip|cbz)$/i.test(f.name))
      .sort((a, b) => naturalSortNames(a.name, b.name))
      .map((f, idx) => ({
        id: `${f.name}-${f.size}-${idx}`,
        file: f,
        chapterNumber: parseChapterNumberFromName(f.name) ?? baseNext + idx,
        title: "",
        status: "queued",
        pageCount: 0,
      }));
    setBatchQueue((prev) => [...prev, ...items]);
  };

  const handleRunBatchArchives = async () => {
    if (!selectedSeries || batchQueue.length === 0) return;
    setBatchRunning(true);
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;

    for (const item of batchQueue) {
      if (item.status === "done") continue;
      if (controller.signal.aborted) break;

      setBatchQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: "processing", error: undefined } : q
        )
      );

      try {
        const extracted = await extractArchiveImages(item.file);
        const processed: ProcessedPage[] = [];
        for (const ex of extracted) {
          const slices = await processPageFile(ex.blob, ex.name, {
            autoSplitLongStrip: autoSplit,
            maxSliceHeight,
            maxImageWidth: maxWidth,
            webpQuality,
          });
          processed.push(...slices);
        }

        setBatchQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: "uploading", pageCount: processed.length }
              : q
          )
        );

        const prefix = `chapters/${selectedSeries.slug}/ch-${String(item.chapterNumber).replace(".", "-")}`;
        const uploadedPages: Array<{
          pageNumber: number;
          imageUrl: string;
          storageKey: string;
          width: number;
          height: number;
        }> = [];

        for (let idx = 0; idx < processed.length; idx++) {
          const pg = processed[idx];
          const up = await uploadBlobToR2WithAbort(
            pg.blob,
            `page-${String(idx + 1).padStart(3, "0")}.webp`,
            prefix,
            controller.signal
          );
          uploadedPages.push({
            pageNumber: idx + 1,
            imageUrl: up.url,
            storageKey: up.key,
            width: pg.width,
            height: pg.height,
          });
        }

        await adminApiFetch("/api/admin/chapters", {
          method: "POST",
          body: JSON.stringify({
            seriesId: selectedSeries.id,
            chapterNumber: item.chapterNumber,
            title: item.title || null,
            chapterType: "comic",
            workflowStage: stage,
            status:
              stage === "published"
                ? "published"
                : stage === "scheduled"
                  ? "scheduled"
                  : "draft",
            scheduledAt: stage === "scheduled" ? scheduledUtcIso : null,
            replaceExisting,
            pages: uploadedPages,
          }),
        });

        setBatchQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: "done" } : q))
        );
      } catch (err) {
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: "error",
                  error: err instanceof Error ? err.message : "Batch error",
                }
              : q
          )
        );
      }
    }

    setBatchRunning(false);
    abortRef.current = null;
    await loadInitialData();
  };

  // Novel Chapter Submit
  const handleSaveNovel = async () => {
    if (!selectedSeries || selectedSeries.type !== "novel") {
      setError("Select an actual Light Novel series first.");
      return;
    }
    setUploadingR2(true);
    setError(null);
    setResultNotice(null);
    try {
      const chNum = Number(chapterNumber);
      const res = await adminApiFetch<{
        seriesSlug: string;
        chapterSlug: string;
        status: string;
      }>("/api/admin/chapters", {
        method: "POST",
        body: JSON.stringify({
          seriesId: selectedSeries.id,
          chapterNumber: chNum,
          title: chapterTitle.trim() || null,
          chapterType: "novel",
          workflowStage: stage,
          status:
            stage === "published"
              ? "published"
              : stage === "scheduled"
                ? "scheduled"
                : "draft",
          scheduledAt: stage === "scheduled" ? scheduledUtcIso : null,
          novelContent: novelProse,
          replaceExisting,
        }),
      });

      setResultNotice({
        message: `Saved ${selectedSeries.title} Chapter ${chNum} (${res.status.toUpperCase()}).`,
        readerUrl: publicReaderHref(
          `/title/${res.seriesSlug}/${res.chapterSlug}`,
          hostname
        ),
      });
      setNovelProse("");
      setChapterTitle("");
      setChapterNumber(String(Math.floor(chNum) + 1));
      await loadInitialData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save novel chapter."
      );
    } finally {
      setUploadingR2(false);
    }
  };

  const uploadedCount = pages.filter(
    (p) => uploadTracks[p.id]?.status === "uploaded"
  ).length;
  const failedCount = pages.filter(
    (p) => uploadTracks[p.id]?.status === "error"
  ).length;

  const localTz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "Local";

  return (
    <div className="space-y-5 pb-12">
      <AdminPageHeader
        eyebrow="Content Studio · Stage-Then-Publish Media Ingestion"
        title="Upload & Publishing Studio"
        description="Authoritative R2 & Postgres publishing workflow with canonical next-chapter numbering, safe Draft (QC) defaults, gutter-aware Webtoon splitting, resumable uploads, and revision snapshots."
        badges={
          <>
            <StatusBadge tone="info">Default: Draft (QC)</StatusBadge>
            {selectedSeries ? (
              <StatusBadge tone="accent" mono>
                {selectedSeries.title} · Next Ch.{" "}
                {computeNextCanonicalChapter(selectedSeries)}
              </StatusBadge>
            ) : null}
          </>
        }
      />

      {error ? <ErrorBanner message={error} /> : null}

      {resultNotice ? (
        <div className="rounded-lg border border-[var(--adm-success-border)] bg-[var(--adm-success-bg)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[14px] text-[var(--adm-success)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{resultNotice.message}</span>
          </div>
          {resultNotice.readerUrl ? (
            <a
              href={resultNotice.readerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="adm-btn adm-btn-secondary adm-btn-sm"
            >
              Verify in Reader
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : null}
        </div>
      ) : null}

      {/* Strict Format-Separated Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--adm-border-subtle)] pb-3">
        <button
          type="button"
          onClick={() => handleSwitchMode("single")}
          className={`adm-btn ${
            mode === "single" ? "adm-btn-primary" : "adm-btn-secondary"
          }`}
        >
          <ImagePlus className="h-4 w-4" />
          Single Comic Chapter ({comicSeries.length} series)
        </button>
        <button
          type="button"
          onClick={() => handleSwitchMode("batch")}
          className={`adm-btn ${
            mode === "batch" ? "adm-btn-primary" : "adm-btn-secondary"
          }`}
        >
          <FileArchive className="h-4 w-4" />
          Batch ZIP / CBZ Archives
        </button>
        <button
          type="button"
          onClick={() => handleSwitchMode("novel")}
          className={`adm-btn ${
            mode === "novel" ? "adm-btn-primary" : "adm-btn-secondary"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Light Novel Prose ({novelSeries.length} series)
        </button>
      </div>

      {loadingCatalog ? (
        <div className="adm-card p-10 flex items-center justify-center gap-2.5 text-[14px] text-[var(--adm-text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading authoritative series &amp; staff roster…</span>
        </div>
      ) : mode === "novel" && novelSeries.length === 0 ? (
        <EmptyWorkspaceState
          icon={<BookOpen className="h-5 w-5" />}
          title="No Light Novel series exist in the catalog yet"
          description="Comic/Manhwa series cannot be selected in the Light Novel editor. Create a Light Novel series first to publish prose chapters."
          action={
            <Link
              href={adminHref("/admin/novels", hostname)}
              className="adm-btn adm-btn-primary"
            >
              Open Novels Studio &amp; Create Novel Series
            </Link>
          }
        />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
          {/* Left Configuration Column */}
          <aside className="space-y-4 self-start">
            <section className="adm-card p-4 space-y-3.5">
              <h2 className="adm-subsection-title">
                1. Target Series &amp; Release Stage
              </h2>

              <div>
                <label className="adm-label" htmlFor="up-series">
                  {mode === "novel"
                    ? "Novel Series (type = novel)"
                    : "Comic Series (Manhwa / Manga / Manhua)"}
                </label>
                <select
                  id="up-series"
                  value={selectedSeriesId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedSeriesId(nextId);
                    const found = eligibleSeries.find((s) => s.id === nextId);
                    setChapterNumber(computeNextCanonicalChapter(found));
                    setReplaceExisting(false);
                  }}
                  className="adm-select"
                >
                  {eligibleSeries.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.type.toUpperCase()} ·{" "}
                      {s.minPublishedChapter !== null &&
                      s.maxPublishedChapter !== null
                        ? `Ch. ${s.minPublishedChapter}–${s.maxPublishedChapter}`
                        : `${s.chapterCount} chs`}
                      )
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="adm-label" htmlFor="up-ch-num">
                    Canonical Chapter #
                  </label>
                  <input
                    id="up-ch-num"
                    type="number"
                    step="0.1"
                    min="0"
                    value={chapterNumber}
                    onChange={(e) => setChapterNumber(e.target.value)}
                    className="adm-input adm-tabular"
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="up-stage">
                    Workflow Stage
                  </label>
                  <select
                    id="up-stage"
                    value={stage}
                    onChange={(e) =>
                      setStage(e.target.value as WorkflowStage)
                    }
                    className="adm-select"
                  >
                    <option value="qc">Draft · Ready for QC (Default)</option>
                    <option value="raw">Draft · Raw Ingest</option>
                    <option value="translating">Draft · Translating</option>
                    <option value="redrawing">Draft · Redrawing</option>
                    <option value="typesetting">Draft · Typesetting</option>
                    <option value="scheduled">Schedule Release (UTC)</option>
                    <option value="published">Publish Immediately</option>
                  </select>
                </div>
              </div>

              {stage === "scheduled" ? (
                <div className="rounded-lg border border-[var(--adm-info-border)] bg-[var(--adm-info-bg)] p-3 space-y-2">
                  <label className="adm-label" htmlFor="up-schedule">
                    Release Date &amp; Time ({localTz})
                  </label>
                  <input
                    id="up-schedule"
                    type="datetime-local"
                    value={scheduledLocal}
                    onChange={(e) => setScheduledLocal(e.target.value)}
                    className="adm-input"
                  />
                  {scheduledUtcIso ? (
                    <div className="adm-mono text-[12px] text-[var(--adm-info)]">
                      Stored UTC: {scheduledUtcIso}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div>
                <label className="adm-label" htmlFor="up-ch-title">
                  Episode / Chapter Subtitle (optional)
                </label>
                <input
                  id="up-ch-title"
                  value={chapterTitle}
                  onChange={(e) => setChapterTitle(e.target.value)}
                  placeholder="Optional chapter title"
                  className="adm-input"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-3 text-[13px]">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Replace existing chapter if present (automatically saves a
                  1-click rollback snapshot in Recycle Bin &amp; upgrades sample
                  preview to verified)
                </span>
              </label>
            </section>

            {/* Real Staff Credits Section */}
            <section className="adm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="adm-subsection-title">2. Staff Assignments</h2>
                <StatusBadge tone="neutral" mono>
                  {staffRoster.length} staff
                </StatusBadge>
              </div>
              <datalist id="adm-real-staff-roster">
                {staffRoster.map((st) => (
                  <option key={st.userId} value={st.displayName}>
                    @{st.username} ({st.roles.join(", ")})
                  </option>
                ))}
              </datalist>

              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { key: "tl", label: "Translator" },
                    { key: "pr", label: "Proofreader" },
                    { key: "cl", label: "Cleaner / Redraw" },
                    { key: "ts", label: "Typesetter" },
                    { key: "qc", label: "Quality Check" },
                  ] as const
                ).map((roleField) => (
                  <div key={roleField.key}>
                    <label
                      className="adm-label"
                      htmlFor={`cred-${roleField.key}`}
                    >
                      {roleField.label}
                    </label>
                    <input
                      id={`cred-${roleField.key}`}
                      list="adm-real-staff-roster"
                      value={credits[roleField.key]}
                      onChange={(e) =>
                        setCredits((prev) => ({
                          ...prev,
                          [roleField.key]: e.target.value,
                        }))
                      }
                      placeholder="Select or type staff…"
                      className="adm-input"
                    />
                  </div>
                ))}
                <div>
                  <label className="adm-label" htmlFor="cred-group">
                    Release Group
                  </label>
                  <input
                    id="cred-group"
                    value={scanlationGroup}
                    onChange={(e) => setScanlationGroup(e.target.value)}
                    className="adm-input"
                  />
                </div>
              </div>
            </section>

            {/* Webtoon Splitter & WebP Pipeline Controls */}
            {mode !== "novel" ? (
              <section className="adm-card p-4 space-y-3">
                <h2 className="adm-subsection-title">
                  3. Webtoon Gutter Splitter &amp; WebP
                </h2>
                <label className="flex items-center justify-between text-[13.5px]">
                  <span>Auto-split tall vertical strips</span>
                  <input
                    type="checkbox"
                    checked={autoSplit}
                    onChange={(e) => setAutoSplit(e.target.checked)}
                  />
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="adm-label" htmlFor="pipe-slice">
                      Max Slice H
                    </label>
                    <input
                      id="pipe-slice"
                      type="number"
                      value={maxSliceHeight}
                      onChange={(e) =>
                        setMaxSliceHeight(Number(e.target.value) || 3200)
                      }
                      className="adm-input adm-tabular"
                    />
                  </div>
                  <div>
                    <label className="adm-label" htmlFor="pipe-w">
                      Max Width
                    </label>
                    <input
                      id="pipe-w"
                      type="number"
                      value={maxWidth}
                      onChange={(e) =>
                        setMaxWidth(Number(e.target.value) || 1280)
                      }
                      className="adm-input adm-tabular"
                    />
                  </div>
                  <div>
                    <label className="adm-label" htmlFor="pipe-q">
                      WebP Q%
                    </label>
                    <input
                      id="pipe-q"
                      type="number"
                      min={55}
                      max={98}
                      value={webpQuality}
                      onChange={(e) =>
                        setWebpQuality(Number(e.target.value) || 84)
                      }
                      className="adm-input adm-tabular"
                    />
                  </div>
                </div>
              </section>
            ) : null}
          </aside>

          {/* Right Ingestion & Preview Workspace */}
          <div className="space-y-4 min-w-0">
            {mode === "single" ? (
              <section className="adm-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="adm-section-title">
                      Ordered Page Manifest ({pages.length} pages)
                    </h2>
                    <p className="adm-meta">
                      Drop `.zip`, `.cbz`, an entire chapter folder, or ordered
                      page images.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAppendCreditCard()}
                      className="adm-btn adm-btn-secondary adm-btn-sm"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Add Credit Page
                    </button>
                    {pages.length > 0 ? (
                      <button
                        type="button"
                        disabled={uploadingR2}
                        onClick={() => {
                          setPages([]);
                          setUploadTracks({});
                        }}
                        className="adm-btn adm-btn-ghost adm-btn-sm text-[var(--adm-danger)]"
                      >
                        Clear All
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Dropzone & File/Folder Pickers */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files?.length) {
                      void ingestComicFiles(e.dataTransfer.files);
                    }
                  }}
                  className="rounded-xl border-2 border-dashed border-[var(--adm-border-default)] bg-[var(--adm-bg-elevated)] p-6 text-center space-y-3"
                >
                  <UploadCloud className="h-8 w-8 mx-auto text-[var(--adm-accent)]" />
                  <div className="text-[14px] font-medium">
                    {processingLocal
                      ? processLabel || "Processing pages…"
                      : "Drag & drop ZIP, CBZ, or comic images here"}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <label className="adm-btn adm-btn-primary adm-btn-sm cursor-pointer">
                      <ImagePlus className="h-3.5 w-3.5" />
                      Select Images / ZIP / CBZ
                      <input
                        type="file"
                        multiple
                        accept=".zip,.cbz,image/*"
                        disabled={processingLocal || uploadingR2}
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files) void ingestComicFiles(e.target.files);
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                    <label className="adm-btn adm-btn-secondary adm-btn-sm cursor-pointer">
                      <FolderOpen className="h-3.5 w-3.5" />
                      Select Chapter Folder
                      <input
                        type="file"
                        multiple
                        // @ts-expect-error webkitdirectory is standard across Chromium/Firefox/Safari
                        webkitdirectory="true"
                        disabled={processingLocal || uploadingR2}
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files) void ingestComicFiles(e.target.files);
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* Duplicate SHA-256 Page Warning */}
                {manifestInspection.duplicateHashesWithinChapter.length > 0 ? (
                  <div className="rounded-lg border border-[var(--adm-warning-border)] bg-[var(--adm-warning-bg)] px-3.5 py-2.5 flex items-center gap-2.5 text-[13px] text-[var(--adm-warning)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Duplicate SHA-256 page hashes detected inside this
                      manifest (
                      {manifestInspection.duplicateHashesWithinChapter.length}{" "}
                      duplicate slots). Verify page order before publishing.
                    </span>
                  </div>
                ) : null}

                {/* Upload Progress & Cancel/Retry Controls */}
                {pages.length > 0 ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] px-3.5 py-2.5 text-[13px]">
                      <span className="adm-tabular">
                        R2 Staging: <strong>{uploadedCount}</strong> /{" "}
                        <strong>{pages.length}</strong> uploaded
                        {failedCount > 0 ? (
                          <span className="text-[var(--adm-danger)] ml-2">
                            ({failedCount} failed — click Retry)
                          </span>
                        ) : null}
                      </span>
                      <div className="flex items-center gap-2">
                        {uploadingR2 ? (
                          <button
                            type="button"
                            onClick={() => abortRef.current?.abort()}
                            className="adm-btn adm-btn-danger adm-btn-sm"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel Upload
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={uploadingR2 || processingLocal}
                          onClick={() => void handleStageOrPublishSingle()}
                          className="adm-btn adm-btn-primary"
                        >
                          {uploadingR2 ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : failedCount > 0 ? (
                            <RotateCcw className="h-4 w-4" />
                          ) : stage === "published" ? (
                            <Send className="h-4 w-4" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          {uploadingR2
                            ? "Uploading to R2…"
                            : failedCount > 0
                              ? "Retry Failed & Commit"
                              : stage === "published"
                                ? "Stage to R2 & Publish Chapter"
                                : stage === "scheduled"
                                  ? "Stage to R2 & Schedule Drop"
                                  : `Stage to R2 & Save Draft (${stage.toUpperCase()})`}
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 max-h-[560px] overflow-y-auto pr-1">
                      {pages.map((pg, idx) => {
                        const track = uploadTracks[pg.id];
                        return (
                          <div
                            key={pg.id}
                            className="rounded-lg border border-[var(--adm-border-subtle)] bg-[var(--adm-bg-elevated)] p-2 space-y-1.5"
                          >
                            <div className="aspect-[3/4] rounded overflow-hidden bg-[var(--adm-bg-canvas)] relative">
                              <img
                                src={pg.previewUrl}
                                alt={pg.name}
                                className="h-full w-full object-contain"
                              />
                              <span className="absolute top-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[12px] text-white adm-mono">
                                #{idx + 1}
                              </span>
                              {track?.status === "uploaded" ? (
                                <span className="absolute top-1.5 right-1.5">
                                  <StatusBadge tone="success">R2 OK</StatusBadge>
                                </span>
                              ) : track?.status === "error" ? (
                                <span className="absolute top-1.5 right-1.5">
                                  <StatusBadge tone="danger">Failed</StatusBadge>
                                </span>
                              ) : null}
                            </div>
                            <div className="adm-meta adm-tabular truncate">
                              {pg.width}×{pg.height} ·{" "}
                              {formatBytes(pg.optimizedBytes)}
                              {pg.wasSplit ? " · Split" : ""}
                            </div>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  aria-label={`Move page ${idx + 1} earlier`}
                                  disabled={idx === 0 || uploadingR2}
                                  onClick={() =>
                                    setPages((prev) => {
                                      const next = [...prev];
                                      [next[idx - 1], next[idx]] = [
                                        next[idx],
                                        next[idx - 1],
                                      ];
                                      return next;
                                    })
                                  }
                                  className="adm-btn adm-btn-ghost adm-btn-sm px-1"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Move page ${idx + 1} later`}
                                  disabled={
                                    idx === pages.length - 1 || uploadingR2
                                  }
                                  onClick={() =>
                                    setPages((prev) => {
                                      const next = [...prev];
                                      [next[idx], next[idx + 1]] = [
                                        next[idx + 1],
                                        next[idx],
                                      ];
                                      return next;
                                    })
                                  }
                                  className="adm-btn adm-btn-ghost adm-btn-sm px-1"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <button
                                type="button"
                                aria-label={`Remove page ${idx + 1}`}
                                disabled={uploadingR2}
                                onClick={() =>
                                  setPages((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
                                }
                                className="adm-btn adm-btn-ghost adm-btn-sm px-1 text-[var(--adm-danger)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={
                        uploadingR2 ||
                        stage === "published" ||
                        stage === "scheduled"
                      }
                      onClick={() => void handleStageOrPublishSingle()}
                      className="adm-btn adm-btn-secondary"
                    >
                      <Save className="h-4 w-4" />
                      Create Empty Pipeline Placeholder ({stage.toUpperCase()})
                    </button>
                  </div>
                )}
              </section>
            ) : null}

            {mode === "batch" ? (
              <section className="adm-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="adm-section-title">
                      Batch ZIP / CBZ Multi-Chapter Ingestion
                    </h2>
                    <p className="adm-meta">
                      Each archive is extracted, Webtoon-split, uploaded to R2,
                      and committed atomically to `public.chapters`.
                    </p>
                  </div>
                  <label className="adm-btn adm-btn-primary cursor-pointer">
                    <FileArchive className="h-4 w-4" />
                    Add .ZIP / .CBZ Archives
                    <input
                      type="file"
                      multiple
                      accept=".zip,.cbz"
                      disabled={batchRunning}
                      className="hidden"
                      onChange={(e) => {
                        handleEnqueueBatchArchives(e.target.files);
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                </div>

                {batchQueue.length === 0 ? (
                  <EmptyWorkspaceState
                    icon={<FileArchive className="h-5 w-5" />}
                    title="No archives queued"
                    description="Select multiple chapter .zip or .cbz archives. Chapter numbers are detected automatically from filenames and editable before running."
                  />
                ) : (
                  <>
                    <div className="adm-table-wrap">
                      <table className="adm-table">
                        <thead>
                          <tr>
                            <th>Archive File</th>
                            <th>Chapter #</th>
                            <th>Pages</th>
                            <th>Status</th>
                            <th className="text-right">Remove</th>
                          </tr>
                        </thead>
                        <tbody>
                          {batchQueue.map((item) => (
                            <tr key={item.id}>
                              <td className="adm-mono text-[13px]">
                                {item.file.name}
                              </td>
                              <td>
                                <input
                                  type="number"
                                  step="0.1"
                                  disabled={batchRunning}
                                  value={item.chapterNumber}
                                  onChange={(e) =>
                                    setBatchQueue((prev) =>
                                      prev.map((q) =>
                                        q.id === item.id
                                          ? {
                                              ...q,
                                              chapterNumber: Number(
                                                e.target.value
                                              ),
                                            }
                                          : q
                                      )
                                    )
                                  }
                                  className="adm-input w-24 adm-tabular"
                                />
                              </td>
                              <td className="adm-tabular adm-meta">
                                {item.pageCount || "—"}
                              </td>
                              <td>
                                <StatusBadge
                                  tone={
                                    item.status === "done"
                                      ? "success"
                                      : item.status === "error"
                                        ? "danger"
                                        : item.status === "queued"
                                          ? "neutral"
                                          : "info"
                                  }
                                >
                                  {item.status}
                                </StatusBadge>
                                {item.error ? (
                                  <div className="text-[12px] text-[var(--adm-danger)] mt-0.5">
                                    {item.error}
                                  </div>
                                ) : null}
                              </td>
                              <td className="text-right">
                                <button
                                  type="button"
                                  disabled={batchRunning}
                                  aria-label={`Remove ${item.file.name}`}
                                  onClick={() =>
                                    setBatchQueue((prev) =>
                                      prev.filter((q) => q.id !== item.id)
                                    )
                                  }
                                  className="adm-btn adm-btn-ghost adm-btn-sm text-[var(--adm-danger)]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      {batchRunning ? (
                        <button
                          type="button"
                          onClick={() => abortRef.current?.abort()}
                          className="adm-btn adm-btn-danger"
                        >
                          Cancel Batch
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={batchRunning}
                        onClick={() => void handleRunBatchArchives()}
                        className="adm-btn adm-btn-primary"
                      >
                        {batchRunning ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <UploadCloud className="h-4 w-4" />
                        )}
                        {batchRunning
                          ? "Processing Batch…"
                          : `Ingest ${batchQueue.length} Archives (${stage.toUpperCase()})`}
                      </button>
                    </div>
                  </>
                )}
              </section>
            ) : null}

            {mode === "novel" ? (
              <section className="adm-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="adm-section-title">
                      Light Novel Prose Chapter
                    </h2>
                    <p className="adm-meta adm-tabular">
                      {novelProse.trim()
                        ? novelProse.trim().split(/\s+/).length.toLocaleString()
                        : 0}{" "}
                      words
                    </p>
                  </div>
                  <label className="adm-btn adm-btn-secondary adm-btn-sm cursor-pointer">
                    Import .DOCX / .TXT / .MD
                    <input
                      type="file"
                      accept=".docx,.txt,.md"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.currentTarget.value = "";
                        if (!f) return;
                        try {
                          const text = f.name.toLowerCase().endsWith(".docx")
                            ? await extractDocxText(f)
                            : await f.text();
                          setNovelProse(text);
                        } catch (err) {
                          setError(
                            err instanceof Error
                              ? err.message
                              : "Could not import document."
                          );
                        }
                      }}
                    />
                  </label>
                </div>

                <textarea
                  rows={16}
                  value={novelProse}
                  onChange={(e) => setNovelProse(e.target.value)}
                  placeholder="Paste or import novel chapter prose…"
                  className="adm-textarea leading-relaxed"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={uploadingR2}
                    onClick={() => void handleSaveNovel()}
                    className="adm-btn adm-btn-primary"
                  >
                    {uploadingR2 ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : stage === "published" ? (
                      <Send className="h-4 w-4" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {stage === "published"
                      ? "Publish Novel Chapter"
                      : `Save Draft (${stage.toUpperCase()})`}
                  </button>
                </div>
              </section>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminUploadStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="adm-card p-10 flex items-center justify-center gap-2 text-[14px] text-[var(--adm-text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Initializing Upload Studio…</span>
        </div>
      }
    >
      <UploadStudioWorkspace />
    </Suspense>
  );
}
