"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  FileArchive,
  FileText,
  FolderOpen,
  GripVertical,
  ImagePlus,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  extractArchiveImages,
  extractDocxText,
  generateGroupCreditPage,
  naturalSortNames,
  parseChapterNumberFromName,
  processPageFile,
  type ProcessedPage,
} from "@/lib/chapter-upload-pipeline";
import {
  STUDIO_STAGE_META,
  upsertStudioChapter,
  useStudioState,
  type StudioStage,
} from "@/lib/studio-store";
import { createDbChapterWithPages, uploadAdminMedia } from "@/lib/admin-db";
import { analyzeChapterManifest } from "@/lib/chapter-integrity";
import { ContentIntegrityPanel } from "@/components/admin/ContentIntegrityPanel";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import { appendAdminActivity, useAdminProfile } from "@/lib/admin-profile-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

type UploadMode = "single" | "batch" | "novel";

interface BatchQueueItem {
  id: string;
  file: File;
  chapterNumber: number;
  title: string;
  status: "queued" | "processing" | "done" | "error";
  pagesCount: number;
  error?: string;
}

function formatMB(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function UploadStudioInner() {
  const searchParams = useSearchParams();
  const studio = useStudioState();
  const liveSettings = useLiveSiteSettings();
  const adminProfile = useAdminProfile();

  const [mode, setMode] = useState<UploadMode>("single");
  const initialSlug = searchParams.get("series") || "";
  const [selectedSlug, setSelectedSlug] = useState<string>(
    initialSlug || studio.series[0]?.slug || ""
  );

  const selectedSeries = useMemo(
    () => studio.series.find((s) => s.slug === selectedSlug) || studio.series[0],
    [studio.series, selectedSlug]
  );

  // Auto-suggest next chapter number for the selected series
  const nextChapterNum = useMemo(() => {
    const chs = studio.chapters.filter((c) => c.seriesSlug === selectedSeries?.slug);
    const maxNum = chs.reduce((m, c) => Math.max(m, Number(c.chapterNumber) || 0), 0);
    return maxNum + 1;
  }, [studio.chapters, selectedSeries?.slug]);

  const [volume, setVolume] = useState("1");
  const [chapterNumber, setChapterNumber] = useState<string>(String(nextChapterNum));
  const [chapterTitle, setChapterTitle] = useState("");
  const [stage, setStage] = useState<StudioStage>("published");
  const [scheduledAt, setScheduledAt] = useState("");
  const [postDiscord, setPostDiscord] = useState(liveSettings.autoPostReleases);

  const [credits, setCredits] = useState({
    tl: "@luna_tl",
    pr: "@iris_pr",
    cl: "@kai_cl",
    ts: "@sora_ts",
    qc: adminProfile.discordHandle || "@mommyscans_lead",
  });

  // Pipeline settings
  const [autoSplit, setAutoSplit] = useState(true);
  const [maxSliceHeight, setMaxSliceHeight] = useState(3200);
  const [webpQuality, setWebpQuality] = useState(liveSettings.webpQuality || 82);
  const [maxWidth, setMaxWidth] = useState(liveSettings.maxImageWidth || 1280);

  // Single chapter pages
  const [pages, setPages] = useState<ProcessedPage[]>([]);
  const [processing, setProcessing] = useState(false);
  const [processLabel, setProcessLabel] = useState("");
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Batch multi-ZIP queue
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);

  // Novel tab
  const [novelText, setNovelText] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const batchInputRef = useRef<HTMLInputElement>(null);
  const docxInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectedSeries && !selectedSlug) {
      setSelectedSlug(selectedSeries.slug);
    }
  }, [selectedSeries, selectedSlug]);

  useEffect(() => {
    setChapterNumber(String(nextChapterNum));
  }, [nextChapterNum]);

  const telemetry = useMemo(() => {
    const orig = pages.reduce((s, p) => s + p.originalBytes, 0);
    const opt = pages.reduce((s, p) => s + p.optimizedBytes, 0);
    const saved = orig > 0 ? Math.max(0, Math.round(((orig - opt) / orig) * 100)) : 0;
    const splits = pages.filter((p) => p.wasSplit).length;
    return { orig, opt, saved, splits };
  }, [pages]);

  const ingestFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    setProcessing(true);
    try {
      const sources: Array<{ name: string; blob: Blob }> = [];
      for (const file of fileList) {
        if (/\.(zip|cbz)$/i.test(file.name)) {
          setProcessLabel(`Extracting ${file.name}...`);
          const extracted = await extractArchiveImages(file);
          sources.push(...extracted);
          const guess = parseChapterNumberFromName(file.name);
          if (guess !== null && pages.length === 0) {
            setChapterNumber(String(guess));
          }
        } else if (/^image\//i.test(file.type) || /\.(jpe?g|png|webp|avif|gif)$/i.test(file.name)) {
          sources.push({ name: file.name, blob: file });
        }
      }

      sources.sort((a, b) => naturalSortNames(a.name, b.name));
      if (sources.length === 0) {
        toast.error("No supported image files found (.jpg, .png, .webp, .zip, .cbz)");
        return;
      }

      const out: ProcessedPage[] = [];
      for (let i = 0; i < sources.length; i++) {
        setProcessLabel(`Optimizing ${i + 1} / ${sources.length} (${sources[i].name})...`);
        const processed = await processPageFile(sources[i].blob, sources[i].name, {
          autoSplitLongStrip: autoSplit,
          maxSliceHeight,
          maxImageWidth: maxWidth,
          webpQuality,
        });
        out.push(...processed);
      }

      setPages((prev) => [...prev, ...out]);
      toast.success(
        `Processed ${out.length} WebP page${out.length === 1 ? "" : "s"} with 0.00 CLS dimensions`
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to process uploaded files");
    } finally {
      setProcessing(false);
      setProcessLabel("");
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDropActive(false);
    const files = Array.from(e.dataTransfer.files || []);
    await ingestFiles(files);
  };

  const handleMovePage = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const handleInsertCredit = async (position: "start" | "end") => {
    try {
      const page = await generateGroupCreditPage({
        siteName: liveSettings.siteName,
        chapterLabel: `${selectedSeries?.title || "Series"} • Chapter ${chapterNumber}`,
        credits,
        signature: adminProfile.creditSignature,
        accentHex: adminProfile.accentColor,
      });
      setPages((prev) => (position === "start" ? [page, ...prev] : [...prev, page]));
      toast.success(`Inserted ${liveSettings.siteName} credit page at ${position}`);
    } catch {
      toast.error("Failed to generate credit page");
    }
  };

  const handlePublishSingle = async () => {
    if (!selectedSeries) {
      toast.error("Select a series first");
      return;
    }
    if (pages.length === 0) {
      toast.error("Drop images or a .zip/.cbz chapter first");
      return;
    }
    const chNum = Number(chapterNumber) || nextChapterNum;
    const chTitle = chapterTitle.trim() || `Chapter ${chNum}`;

    // Pre-publish SHA-256 content-hash & ordering validation
    const preflight = analyzeChapterManifest({
      chapterType: "image",
      chapterStatus: stage === "published" ? "published" : "draft",
      pages: pages.map((p, idx) => ({
        page_number: idx + 1,
        image_url: p.name,
        width: p.width,
        height: p.height,
        content_sha256: p.contentSha256 ?? null,
        is_credit_page: Boolean(p.isCredit),
      })),
    });
    if (
      stage === "published" &&
      preflight.duplicateHashesWithinChapter.length > 0
    ) {
      toast.warning(
        `Detected ${preflight.duplicateHashesWithinChapter.length} duplicate panel(s) by SHA-256 content hash. Check page order if unintentional.`
      );
    }

    let uploadedPages: Array<{
      url: string;
      key: string;
      width?: number;
      height?: number;
      contentSha256?: string;
      isCredit?: boolean;
    }> = [];
    if (isSupabaseConfigured()) {
      try {
        toast.loading(`Uploading ${pages.length} page(s) to Cloudflare R2...`, { id: "ch-upload" });
        const prefix = `chapters/${selectedSeries.slug}/ch-${chNum}`;
        uploadedPages = [];
        for (let i = 0; i < pages.length; i++) {
          const p = pages[i];
          const res = await fetch(p.previewUrl);
          const blob = await res.blob();
          const file = new File([blob], `page-${String(i + 1).padStart(3, "0")}.webp`, {
            type: blob.type || "image/webp",
          });
          const up = await uploadAdminMedia(file, prefix);
          uploadedPages.push({
            url: up.url,
            key: up.key,
            width: p.width,
            height: p.height,
            contentSha256: p.contentSha256,
            isCredit: Boolean(p.isCredit),
          });
        }
        await createDbChapterWithPages({
          seriesSlug: selectedSeries.slug,
          chapterNumber: chNum,
          title: chTitle,
          stage,
          scheduledAt: stage === "scheduled" ? scheduledAt || undefined : undefined,
          credits: { ...credits },
          pages: uploadedPages,
        });
        toast.dismiss("ch-upload");
      } catch (err: any) {
        toast.dismiss("ch-upload");
        toast.error(err?.message || "Failed to publish chapter to Supabase/R2");
        return;
      }
    }

    upsertStudioChapter({
      id: `${selectedSeries.slug}-ch-${chNum}-${Date.now()}`,
      seriesSlug: selectedSeries.slug,
      seriesTitle: selectedSeries.title,
      volume: volume.trim() || "1",
      chapterNumber: chNum,
      title: chTitle,
      language: "EN",
      stage,
      scheduledAt: stage === "scheduled" ? scheduledAt || undefined : undefined,
      publishedAt: new Date().toISOString(),
      pageCount: pages.length,
      credits: { ...credits },
      discordPosted: postDiscord && stage === "published",
      pages: (uploadedPages.length > 0 ? uploadedPages : pages).slice(0, 6).map((p: any) => ({
        url: p.url || p.previewUrl,
        width: p.width,
        height: p.height,
      })),
    });
    appendAdminActivity(
      `${stage === "published" ? "Published" : `Queued (${stage})`} ${selectedSeries.title} Ch. ${chNum} (${pages.length} WebP pages)`
    );
    toast.success(
      `${selectedSeries.title} Ch. ${chNum} saved as ${STUDIO_STAGE_META[stage].label}!`
    );
    setPages([]);
    setChapterTitle("");
  };

  const handleAddBatchZips = (files: File[]) => {
    const zips = files.filter((f) => /\.(zip|cbz)$/i.test(f.name));
    if (zips.length === 0) {
      toast.error("Select one or more .zip or .cbz archives");
      return;
    }
    const items: BatchQueueItem[] = zips
      .sort((a, b) => naturalSortNames(a.name, b.name))
      .map((file, idx) => {
        const guessed = parseChapterNumberFromName(file.name) ?? nextChapterNum + idx;
        return {
          id: `bq-${Date.now()}-${idx}`,
          file,
          chapterNumber: guessed,
          title: `Chapter ${guessed}`,
          status: "queued",
          pagesCount: 0,
        };
      });
    setBatchQueue((prev) => [...prev, ...items]);
    toast.success(`Added ${items.length} archive(s) to batch queue`);
  };

  const handleRunBatch = async () => {
    if (!selectedSeries || batchQueue.length === 0) return;
    setBatchRunning(true);
    for (const item of batchQueue) {
      if (item.status === "done") continue;
      setBatchQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: "processing" } : q))
      );
      try {
        const extracted = await extractArchiveImages(item.file);
        let totalPages = 0;
        for (const entry of extracted) {
          const out = await processPageFile(entry.blob, entry.name, {
            autoSplitLongStrip: autoSplit,
            maxSliceHeight,
            maxImageWidth: maxWidth,
            webpQuality,
          });
          totalPages += out.length;
        }
        upsertStudioChapter({
          id: `${selectedSeries.slug}-ch-${item.chapterNumber}-${Date.now()}`,
          seriesSlug: selectedSeries.slug,
          seriesTitle: selectedSeries.title,
          volume: volume.trim() || "1",
          chapterNumber: item.chapterNumber,
          title: item.title,
          language: "EN",
          stage,
          publishedAt: new Date().toISOString(),
          pageCount: totalPages,
          credits: { ...credits },
          discordPosted: postDiscord && stage === "published",
        });
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: "done", pagesCount: totalPages } : q
          )
        );
      } catch (err: any) {
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: "error", error: err?.message || "Extract error" }
              : q
          )
        );
      }
    }
    setBatchRunning(false);
    appendAdminActivity(`Completed batch upload (${batchQueue.length} archives) for ${selectedSeries.title}`);
    toast.success("Batch queue completed!");
  };

  const handleDocxImport = async (file: File) => {
    try {
      const text = await extractDocxText(file);
      setNovelText(text);
      toast.success(`Imported ${text.length.toLocaleString()} characters from ${file.name}`);
    } catch (err: any) {
      toast.error(err?.message || "Could not read .docx file");
    }
  };

  const handlePublishNovel = async () => {
    if (!selectedSeries) return;
    if (!novelText.trim()) {
      toast.error("Write or import novel chapter text first");
      return;
    }
    const chNum = Number(chapterNumber) || nextChapterNum;
    const chTitle = chapterTitle.trim() || `Chapter ${chNum}`;
    if (isSupabaseConfigured()) {
      try {
        await createDbChapterWithPages({
          seriesSlug: selectedSeries.slug,
          chapterNumber: chNum,
          title: chTitle,
          stage,
          isNovel: true,
          novelContent: novelText,
          credits: { ...credits },
        });
      } catch (err: any) {
        toast.error(err?.message || "Failed to publish novel chapter");
        return;
      }
    }
    upsertStudioChapter({
      id: `${selectedSeries.slug}-novel-${chNum}-${Date.now()}`,
      seriesSlug: selectedSeries.slug,
      seriesTitle: selectedSeries.title,
      volume: volume.trim() || "1",
      chapterNumber: chNum,
      title: chTitle,
      language: "EN",
      stage,
      publishedAt: new Date().toISOString(),
      pageCount: Math.max(1, Math.ceil(novelText.split(/\s+/).length / 250)),
      isNovel: true,
      novelContent: novelText,
      credits: { ...credits },
      discordPosted: postDiscord && stage === "published",
    });
    appendAdminActivity(`Published novel chapter ${selectedSeries.title} Ch. ${chNum}`);
    toast.success(`Novel chapter ${chNum} saved!`);
    setNovelText("");
    setChapterTitle("");
  };

  return (
    <div className="space-y-6">
      {/* Header + Mode Switcher */}
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="editorial-eyebrow text-purple-300">
            Next-Gen Scanlation Ingest
          </span>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Chapter Upload Studio
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Direct ZIP/CBZ extraction • Gutter-aware Webtoon Auto-Splitter • Live WebP + 0.00 CLS Dimensions • Auto Credit Pages
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-white/10 bg-black/50 p-1 gap-1">
          {[
            { id: "single" as const, label: "Single Chapter", icon: UploadCloud },
            { id: "batch" as const, label: "Batch ZIPs", icon: FileArchive },
            { id: "novel" as const, label: "Light Novel", icon: BookOpen },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                mode === tab.id
                  ? "bg-purple-600 text-white"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              <tab.icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Actionable Manifest & Missing-Asset Readiness Report */}
      <ContentIntegrityPanel defaultExpanded={false} />

      {/* Shared Metadata + Credits Bar */}
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[11px] text-neutral-300">Series</Label>
            <select
              value={selectedSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              className="h-10 w-full rounded-md border border-white/15 bg-black/50 px-3 text-sm text-white"
            >
              {studio.series.map((s) => (
                <option key={s.slug} value={s.slug} className="bg-[var(--surface-1)]">
                  {s.title} ({s.type.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] text-neutral-300">Volume</Label>
            <Input
              value={volume}
              onChange={(e) => setVolume(e.target.value)}
              className="bg-black/50 border-white/15"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] text-neutral-300">Chapter #</Label>
            <Input
              type="number"
              step="0.5"
              value={chapterNumber}
              onChange={(e) => setChapterNumber(e.target.value)}
              className="bg-black/50 border-white/15 font-mono"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] text-neutral-300">Release Stage</Label>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as StudioStage)}
              className="h-10 w-full rounded-md border border-white/15 bg-black/50 px-3 text-sm text-white"
            >
              {Object.entries(STUDIO_STAGE_META).map(([k, m]) => (
                <option key={k} value={k} className="bg-[var(--surface-1)]">
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-[11px] text-neutral-300">Chapter Title (optional)</Label>
            <Input
              value={chapterTitle}
              onChange={(e) => setChapterTitle(e.target.value)}
              placeholder={`e.g. Chapter ${chapterNumber} — Awakening`}
              className="bg-black/50 border-white/15"
            />
          </div>
          {stage === "scheduled" && (
            <div className="space-y-1">
              <Label className="text-[11px] text-neutral-300">Scheduled Publish Time</Label>
              <Input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="bg-black/50 border-white/15"
              />
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-white/10 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {(["tl", "pr", "cl", "ts", "qc"] as const).map((role) => (
            <div key={role} className="space-y-1">
              <Label className="text-[10px] font-mono uppercase text-neutral-400">
                {role === "cl" ? "CL / RD" : role.toUpperCase()}
              </Label>
              <Input
                value={credits[role]}
                onChange={(e) => setCredits((c) => ({ ...c, [role]: e.target.value }))}
                className="h-8 text-xs bg-black/50 border-white/15"
              />
            </div>
          ))}
        </div>
      </div>

      {/* MODE 1: SINGLE CHAPTER */}
      {mode === "single" && (
        <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
          <div className="space-y-4">
            {/* Pipeline Optimization Bar */}
            <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Switch checked={autoSplit} onCheckedChange={setAutoSplit} />
                <div>
                  <div className="text-xs font-semibold text-white">
                    Smart Webtoon Auto-Splitter
                  </div>
                  <div className="text-[11px] text-neutral-400">
                    Slices strips taller than {maxSliceHeight}px on panel gutters
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                {[2400, 3200, 4800].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setMaxSliceHeight(h)}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] cursor-pointer ${
                      maxSliceHeight === h
                        ? "border-purple-500 bg-purple-500/20 text-white"
                        : "border-white/10 bg-black/40 text-neutral-400"
                    }`}
                  >
                    {h}px
                  </button>
                ))}
                <span className="text-neutral-600">|</span>
                <span className="font-mono text-[11px] text-purple-300">
                  WebP {webpQuality}%
                </span>
              </div>
            </div>

            {/* Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDropActive(true);
              }}
              onDragLeave={() => setDropActive(false)}
              onDrop={handleDrop}
              className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
                dropActive
                  ? "border-purple-400 bg-purple-500/15"
                  : "border-white/15 bg-[var(--surface-1)]/70"
              }`}
            >
              {processing ? (
                <div className="flex flex-col items-center gap-2.5 py-4">
                  <Loader2 className="h-8 w-8 animate-spin text-purple-400" />
                  <div className="text-sm font-medium text-white">{processLabel}</div>
                </div>
              ) : (
                <div className="space-y-3">
                  <UploadCloud className="mx-auto h-10 w-10 text-purple-400" />
                  <div>
                    <div className="text-sm font-bold text-white">
                      Drop images, a chapter folder, or a .ZIP / .CBZ archive
                    </div>
                    <p className="text-xs text-neutral-400 mt-1">
                      Automatically sorted numerically, split along gutters, converted to WebP, and pre-measured for 0.00 CLS.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      className="border-white/20 bg-white/5 text-xs"
                    >
                      <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
                      Select Images / ZIP
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => folderInputRef.current?.click()}
                      className="border-white/20 bg-white/5 text-xs"
                    >
                      <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
                      Pick Folder
                    </Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*,.zip,.cbz"
                      className="hidden"
                      onChange={(e) => {
                        ingestFiles(Array.from(e.target.files || []));
                        e.target.value = "";
                      }}
                    />
                    <input
                      ref={folderInputRef}
                      type="file"
                      // @ts-expect-error webkitdirectory supported in Chromium/Safari
                      webkitdirectory=""
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        ingestFiles(Array.from(e.target.files || []));
                        e.target.value = "";
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Telemetry & Quick Credit Page Bar */}
            {pages.length > 0 && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-3 text-emerald-200">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="h-4 w-4" />
                    {pages.length} Pages Ready
                  </span>
                  <span className="font-mono text-[11px] text-neutral-300">
                    {formatMB(telemetry.orig)} → {formatMB(telemetry.opt)} ({telemetry.saved}% saved)
                  </span>
                  {telemetry.splits > 0 && (
                    <Badge variant="outline" className="border-purple-400/40 text-purple-200 text-[10px]">
                      {telemetry.splits} Auto-Split Chunks
                    </Badge>
                  )}
                  <Badge variant="outline" className="border-emerald-400/40 text-emerald-200 text-[10px]">
                    0.00 CLS Dimensions Ready
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleInsertCredit("start")}
                    className="h-7 border-white/15 bg-black/40 text-[11px]"
                  >
                    <Sparkles className="mr-1 h-3 w-3 text-purple-300" />
                    + Credit Start
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleInsertCredit("end")}
                    className="h-7 border-white/15 bg-black/40 text-[11px]"
                  >
                    + Credit End
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setPreviewOpen(true)}
                    className="h-7 border-purple-500/40 bg-purple-500/15 text-[11px] text-purple-100"
                  >
                    <Eye className="mr-1 h-3 w-3" />
                    Live Reader Preview
                  </Button>
                </div>
              </div>
            )}

            {/* Visual Filmstrip Reorder Grid */}
            {pages.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {pages.map((p, idx) => (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null) handleMovePage(dragIdx, idx);
                      setDragIdx(null);
                    }}
                    className="group relative rounded-xl border border-white/10 bg-[var(--surface-1)] overflow-hidden"
                  >
                    <div className="relative aspect-[2/3] bg-black overflow-hidden">
                      <img
                        src={p.previewUrl}
                        alt={p.name}
                        className="h-full w-full object-cover object-top"
                      />
                      <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        <GripVertical className="h-2.5 w-2.5 text-neutral-400" />
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPages((prev) => prev.filter((x) => x.id !== p.id))}
                        className="absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded bg-rose-950/90 text-rose-200 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        aria-label="Remove page"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                      <span className="absolute bottom-1.5 left-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[9px] text-neutral-200">
                        {p.width}×{p.height}
                      </span>
                    </div>
                    <div className="p-2 flex items-center justify-between gap-1 text-[10px]">
                      <span className="truncate text-neutral-300 font-mono">
                        {formatMB(p.optimizedBytes)}
                      </span>
                      <div className="flex gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleMovePage(idx, idx - 1)}
                          className="grid h-5 w-5 place-items-center rounded bg-white/5 hover:bg-white/15 cursor-pointer"
                          aria-label="Move left"
                        >
                          <ArrowLeft className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMovePage(idx, idx + 1)}
                          className="grid h-5 w-5 place-items-center rounded bg-white/5 hover:bg-white/15 cursor-pointer"
                          aria-label="Move right"
                        >
                          <ArrowRight className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Sidebar: Discord Release Embed Preview & Publish */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                  <Send className="h-3.5 w-3.5 text-indigo-400" />
                  Discord Release Embed
                </span>
                <Switch checked={postDiscord} onCheckedChange={setPostDiscord} />
              </div>

              <div className="rounded-lg border-l-4 border-purple-500 bg-[var(--surface-2)] p-3 space-y-2 text-xs">
                <div className="text-[10px] font-bold uppercase text-purple-300">
                  {liveSettings.siteName} • New Release
                </div>
                <div className="font-bold text-white">
                  {selectedSeries?.title} — Ch. {chapterNumber}
                </div>
                {chapterTitle && (
                  <div className="text-neutral-300">{chapterTitle}</div>
                )}
                {selectedSeries?.cover_url && (
                  <img
                    src={selectedSeries.cover_url}
                    alt=""
                    className="h-28 w-20 rounded object-cover"
                  />
                )}
                <div className="text-[10px] text-neutral-400">
                  TL: {credits.tl} • TS: {credits.ts} • QC: {credits.qc}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-4 space-y-3">
              <div className="space-y-1 text-xs">
                <Label className="text-neutral-400">Max Width: {maxWidth}px</Label>
                <div className="grid grid-cols-3 gap-1">
                  {[800, 1080, 1280].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setMaxWidth(w)}
                      className={`rounded border py-1 font-mono text-[10px] cursor-pointer ${
                        maxWidth === w
                          ? "border-purple-500 bg-purple-500/20 text-white"
                          : "border-white/10 text-neutral-400"
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <Button
                onClick={handlePublishSingle}
                className="w-full bg-purple-600 hover:bg-purple-500 text-white font-semibold"
                disabled={processing}
              >
                <UploadCloud className="mr-2 h-4 w-4" />
                {stage === "published" ? "Publish Chapter" : `Save as ${STUDIO_STAGE_META[stage].label}`}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: BATCH MULTI-ZIP QUEUE */}
      {mode === "batch" && (
        <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Batch Multi-ZIP / CBZ Queue</h2>
              <p className="text-xs text-neutral-400">
                Drop 5, 10, or 50 chapter archives at once. Chapter numbers are auto-detected from filenames.
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => batchInputRef.current?.click()}
                className="border-white/20 text-xs"
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Add ZIP / CBZ Files
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={batchQueue.length === 0 || batchRunning}
                onClick={handleRunBatch}
                className="bg-purple-600 hover:bg-purple-500 text-xs"
              >
                {batchRunning ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                Process &amp; Upload Queue
              </Button>
              <input
                ref={batchInputRef}
                type="file"
                multiple
                accept=".zip,.cbz"
                className="hidden"
                onChange={(e) => {
                  handleAddBatchZips(Array.from(e.target.files || []));
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {batchQueue.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 py-12 text-center text-xs text-neutral-400">
              No archives queued yet. Click <span className="text-white font-semibold">Add ZIP / CBZ Files</span> to start a batch.
            </div>
          ) : (
            <div className="space-y-2">
              {batchQueue.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-xs"
                >
                  <FileArchive className="h-4 w-4 text-purple-400 shrink-0" />
                  <div className="min-w-0 flex-1 truncate font-mono text-neutral-300">
                    {item.file.name}
                  </div>
                  <Input
                    type="number"
                    className="h-8 w-20 bg-black/60 border-white/15 font-mono text-xs"
                    value={item.chapterNumber}
                    onChange={(e) =>
                      setBatchQueue((prev) =>
                        prev.map((q) =>
                          q.id === item.id
                            ? { ...q, chapterNumber: Number(e.target.value) || 0 }
                            : q
                        )
                      )
                    }
                  />
                  <Input
                    className="h-8 w-44 bg-black/60 border-white/15 text-xs"
                    value={item.title}
                    onChange={(e) =>
                      setBatchQueue((prev) =>
                        prev.map((q) =>
                          q.id === item.id ? { ...q, title: e.target.value } : q
                        )
                      )
                    }
                  />
                  <Badge variant="outline" className="font-mono text-[10px] capitalize">
                    {item.status} {item.pagesCount > 0 ? `(${item.pagesCount}p)` : ""}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => setBatchQueue((prev) => prev.filter((q) => q.id !== item.id))}
                    className="text-neutral-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODE 3: LIGHT NOVEL (.DOCX / TEXT) */}
      {mode === "novel" && (
        <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Light Novel Chapter Publisher</h2>
              <p className="text-xs text-neutral-400">
                Import a `.docx` file directly in-browser or paste/write clean chapter prose.
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => docxInputRef.current?.click()}
                className="border-white/20 text-xs"
              >
                <FileText className="mr-1.5 h-3.5 w-3.5" />
                Import .DOCX
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handlePublishNovel}
                className="bg-purple-600 hover:bg-purple-500 text-xs"
              >
                Publish Novel Chapter
              </Button>
              <input
                ref={docxInputRef}
                type="file"
                accept=".docx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleDocxImport(f);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          <Textarea
            value={novelText}
            onChange={(e) => setNovelText(e.target.value)}
            rows={14}
            placeholder="Paste chapter text here or import a .docx file..."
            className="bg-black/45 border-white/15 font-novel-lora text-sm leading-relaxed"
          />
          <div className="text-[11px] font-mono text-neutral-500">
            {novelText.trim() ? novelText.trim().split(/\s+/).length : 0} words
          </div>
        </div>
      )}

      {/* Live Reader Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col">
          <div className="flex items-center justify-between border-b border-white/10 bg-[var(--background)] px-5 py-3">
            <div className="text-sm font-bold text-white">
              Live Long-Strip Preview — {selectedSeries?.title} Ch. {chapterNumber} ({pages.length} pages)
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPreviewOpen(false)}
              className="border-white/20 text-xs"
            >
              <X className="mr-1 h-3.5 w-3.5" />
              Close Preview
            </Button>
          </div>
          <div data-lenis-prevent className="flex-1 overflow-y-auto bg-black py-6">
            <div className="mx-auto max-w-[760px]">
              {pages.map((p) => (
                <img
                  key={p.id}
                  src={p.previewUrl}
                  alt={p.name}
                  width={p.width}
                  height={p.height}
                  className="block w-full h-auto"
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UploadStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[50vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      }
    >
      <UploadStudioInner />
    </Suspense>
  );
}
