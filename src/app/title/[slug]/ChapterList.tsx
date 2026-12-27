"use client";

import React from "react";
import { IntentLink as Link } from "@/components/perf/IntentLink";
import {
  ArrowUpDown,
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Trash2,
  CheckCircle2,
  Loader2,
  Lock,
  Unlock,
  Check,
  Pencil,
  Plus,
  Crown,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { revalidateCatalog, seriesCacheTags } from "@/lib/catalog-revalidate";
import { getDemoChaptersForSeries, isDemoSeriesId } from "@/data/demo-catalog";
import { useAuth, useIsAdmin } from "@/hooks/useAuth";
import { useVipAccess } from "@/hooks/useVipAccess";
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
import { AddNewSeriesDialog } from "@/components/admin/AddNewSeriesDialog";
import {
  saveChapterOffline,
  getOfflineChapters,
  deleteOfflineChapter,
} from "@/lib/offlineStorage";
import { DownloadChaptersModal } from "@/components/DownloadChaptersModal";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { formatAppDate } from "@/lib/date";
import { getCleanChapterSlug } from "@/lib/chapter-utils";
import { analyzeChapterManifest } from "@/lib/chapter-integrity";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { LiveChapterModal } from "@/components/admin/LiveChapterModal";

function DownloadSvgIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  ChapterList — ALL chapter interaction state lives here.           */
/*  Pagination clicks, search input, and sort toggles only            */
/*  re-render THIS component, not the entire page.                    */
/* ------------------------------------------------------------------ */

interface ChapterListProps {
  slug: string;
  seriesId: string;
  seriesTitle?: string;
  seriesCoverUrl?: string | null;
  seriesStatus?: string | null;
  seriesType?: string;
  initialChaptersData?: any[];
}

export const ChapterList = React.memo(function ChapterList({
  slug,
  seriesId,
  seriesTitle,
  seriesCoverUrl,
  seriesStatus,
  seriesType,
  initialChaptersData,
}: ChapterListProps) {
  const { user } = useAuth();
  const { isVip, isLoading: vipLoading } = useVipAccess();
  const { isAdmin, isMod, isUploader } = useIsAdmin();
  const canManage = isAdmin || isMod || isUploader;
  const hasOfflineVipAccess = isVip || isAdmin;
  const qc = useQueryClient();
  const { settings } = useReaderSettings();

  const [liveEditOpen, setLiveEditOpen] = React.useState(false);
  const [liveCreateOpen, setLiveCreateOpen] = React.useState(false);
  const [editingChapter, setEditingChapter] = React.useState<any>(null);
  const [deletingChapterId, setDeletingChapterId] = React.useState<string | null>(null);
  const [unlockingChapterId, setUnlockingChapterId] = React.useState<string | null>(null);

  const handleUnlockChapter = async (e: React.MouseEvent, chapterId: string, chapterNumber: number) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(`Unlock Chapter ${chapterNumber} immediately for all readers?`)) {
      return;
    }
    try {
      setUnlockingChapterId(chapterId);
      const toastId = toast.loading(`Unlocking Chapter ${chapterNumber}...`);

      const { error: rpcError } = await (supabase as any).rpc("admin_unlock_chapter", {
        _chapter_id: chapterId,
      });

      if (rpcError) {
        const { error: updateError } = await supabase
          .from("chapters")
          .update({ scheduled_at: null, status: "published" })
          .eq("id", chapterId);
        if (updateError) throw updateError;
      }

      toast.success(`Chapter ${chapterNumber} unlocked successfully!`, { id: toastId });
      void revalidateCatalog(seriesCacheTags(slug));
      qc.invalidateQueries({ queryKey: ["chapters", slug] });
      qc.invalidateQueries({ queryKey: ["series", "detail", slug] });
      qc.invalidateQueries({ queryKey: ["series"] });
    } catch (err: any) {
      toast.error(`Failed to unlock chapter: ${err.message}`);
    } finally {
      setUnlockingChapterId(null);
    }
  };

  // Chapter filtering and ordering state — scoped to this component only
  const [selectedGroup, setSelectedGroup] = React.useState<string>("all");
  const [sortOrder, setSortByOrder] = React.useState<"desc" | "asc">("desc");
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [currentPage, setCurrentPage] = React.useState<number>(1);
  const [viewMode, setViewMode] = React.useState<"chapters" | "volumes">("chapters");
  const [readFilter, setReadFilter] = React.useState<"all" | "unread" | "read">("all");
  const [localReadIds, setLocalReadIds] = React.useState<Set<string>>(new Set());
  const [localLastReadNum, setLocalLastReadNum] = React.useState<number | null>(null);
  const [collapsedVolumes, setCollapsedVolumes] = React.useState<Set<number>>(new Set());
  const ITEMS_PER_PAGE = 15;

  // Sync local read progress for Demo Mode & guest visitors
  React.useEffect(() => {
    const syncLocalRead = () => {
      try {
        const stored = user ? null : localStorage.getItem(`mommyscans_read_chapters_${seriesId}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) setLocalReadIds(new Set(parsed.map(String)));
        } else {
          setLocalReadIds(new Set());
        }
        const lastRaw = localStorage.getItem(`vnr-last-read-${user?.id??"guest"}:${slug}`);
        if (lastRaw) {
          const last = JSON.parse(lastRaw);
          if (last?.chapter_number != null) setLocalLastReadNum(Number(last.chapter_number));
        } else {
          setLocalLastReadNum(null);
        }
      } catch {}
    };
    syncLocalRead();
    window.addEventListener("mommyscans-read-sync", syncLocalRead);
    return () => window.removeEventListener("mommyscans-read-sync", syncLocalRead);
  }, [seriesId, slug,user?.id]);

  const handleDeleteChapter = async (chapterId: string, chapterNumber: number) => {
    if (!window.confirm(`Are you sure you want to delete Chapter ${chapterNumber}? This action cannot be undone.`)) {
      return;
    }
    try {
      setDeletingChapterId(chapterId);
      const toastId = toast.loading(`Deleting Chapter ${chapterNumber}...`);

      const { error } = await supabase.from("chapters").delete().eq("id", chapterId);
      if (error) throw error;

      toast.success(`Chapter ${chapterNumber} deleted successfully!`, { id: toastId });
      void revalidateCatalog(seriesCacheTags(slug));
      qc.invalidateQueries({ queryKey: ["chapters", slug] });
      qc.invalidateQueries({ queryKey: ["series", "detail", slug] });
      qc.invalidateQueries({ queryKey: ["series"] });
    } catch (err: any) {
      toast.error(`Failed to delete chapter: ${err.message}`);
    } finally {
      setDeletingChapterId(null);
    }
  };

  React.useEffect(() => {
    setCurrentPage(1);
  }, [sortOrder, searchQuery, readFilter, viewMode]);

  const chaptersQ = useQuery<any[]>({
    queryKey: ["chapters", slug, sortOrder],
    queryFn: async (): Promise<any[]> => {
      if (!isSupabaseConfigured() || isDemoSeriesId(seriesId)) {
        const list = getDemoChaptersForSeries(seriesId);
        return sortOrder === "asc" ? [...list].reverse() : list;
      }
      const query = (supabase.from("chapters") as any)
        .select("id,slug,chapter_number,title,chapter_type,created_at,status,scheduled_at,source_url,is_sample,manifest_status")
        .eq("series_id", seriesId)
        .in("status", ["published", "scheduled"])
        .order("chapter_number", { ascending: sortOrder === "asc" });

      let { data, error } = await query;
      if (
        error &&
        (error.code === "42703" ||
          error.message?.includes("source_url") ||
          error.message?.includes("is_sample") ||
          error.message?.includes("manifest_status"))
      ) {
        const fallbackRes = await supabase
          .from("chapters")
          .select("id,slug,chapter_number,title,chapter_type,created_at,status,scheduled_at")
          .eq("series_id", seriesId)
          .in("status", ["published", "scheduled"])
          .order("chapter_number", { ascending: sortOrder === "asc" });
        data = (fallbackRes.data ?? []).map((c: any) => ({
          ...c,
          source_url: null,
          is_sample: false,
          manifest_status: null,
        }));
        error = fallbackRes.error;
      }
      if (error) throw error;
      return ((data ?? []) as any[]).filter((c) => c.chapter_number != null);
    },
    initialData: sortOrder === "desc" ? initialChaptersData : undefined,
    staleTime: 1000 * 60 * 2,
    gcTime: 1000 * 60 * 10,
  });

  const readChapters = useQuery({
    queryKey: ["read-chapters", slug, user?.id],
    queryFn: async () => {
      if (!user) return new Set<string>();
      const { data } = await supabase
        .from("reading_history")
        .select("chapter_id")
        .eq("user_id", user.id)
        .eq("series_id", seriesId)
        .gte("progress", 50);
      return new Set<string>(data?.map((r) => r.chapter_id) ?? []);
    },
    enabled: !!user,
    staleTime: 1000 * 5,
  });

  // Set of all unique chapter numbers read across Supabase + localStorage
  const readChapterNumbers = React.useMemo(() => {
    const set = new Set<number>();
    if (localLastReadNum != null && chaptersQ.data) {
      for (const ch of chaptersQ.data) {
        if (Number(ch.chapter_number) <= localLastReadNum) {
          set.add(Number(ch.chapter_number));
        }
      }
    }
    if (chaptersQ.data) {
      for (const ch of chaptersQ.data) {
        if (readChapters.data?.has(ch.id) || localReadIds.has(ch.id)) {
          set.add(Number(ch.chapter_number));
        }
      }
    }
    return set;
  }, [readChapters.data, chaptersQ.data, localReadIds, localLastReadNum]);

  const isChapterRead = React.useCallback(
    (c: any) =>
      Boolean(
        readChapters.data?.has(c.id) ||
          localReadIds.has(c.id) ||
          readChapterNumbers.has(Number(c.chapter_number))
      ),
    [readChapters.data, localReadIds, readChapterNumbers]
  );

  const readCounts = React.useMemo(() => {
    const all = chaptersQ.data || [];
    let read = 0;
    for (const c of all) {
      if (isChapterRead(c)) read++;
    }
    return { all: all.length, read, unread: Math.max(0, all.length - read) };
  }, [chaptersQ.data, isChapterRead]);

  const filteredChapters = React.useMemo(() => {
    if (!chaptersQ.data) return [] as any[];
    let list: any[] = chaptersQ.data as any[];
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      list = list.filter((c) => {
        const chapterNum = c.chapter_number?.toString() || "";
        const chapterTitle = c.title?.toLowerCase() || "";

        return (
          chapterNum.includes(query) ||
          chapterTitle.includes(query)
        );
      });
    }
    if (readFilter === "read") {
      list = list.filter((c) => isChapterRead(c));
    } else if (readFilter === "unread") {
      list = list.filter((c) => !isChapterRead(c));
    }
    return list;
  }, [chaptersQ.data, searchQuery, readFilter, isChapterRead]);

  const groupedVolumes = React.useMemo(() => {
    const map = new Map<number, any[]>();
    for (const ch of filteredChapters) {
      const vol = Math.max(1, Math.ceil(Math.max(1, Number(ch.chapter_number)) / 5));
      if (!map.has(vol)) map.set(vol, []);
      map.get(vol)!.push(ch);
    }
    const entries = Array.from(map.entries());
    entries.sort((a, b) => (sortOrder === "desc" ? b[0] - a[0] : a[0] - b[0]));
    return entries;
  }, [filteredChapters, sortOrder]);

  const totalPages = Math.ceil(filteredChapters.length / ITEMS_PER_PAGE);
  const paginatedChapters = React.useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredChapters.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredChapters, currentPage]);

  const uniqueChapterCount = React.useMemo(() => {
    if (!chaptersQ.data) return 0;
    const uniqueChapters = new Set(
      chaptersQ.data.map((ch) => Math.floor(ch.chapter_number))
    );
    return uniqueChapters.size;
  }, [chaptersQ.data]);

  const chapterAvailabilitySummary = React.useMemo(() => {
    const list = chaptersQ.data ?? [];
    if (list.length === 0) {
      return { minNum: null as number | null, maxNum: null as number | null, sampleCount: 0 };
    }
    const nums = list
      .map((ch: any) => Number(ch.chapter_number))
      .filter((n) => Number.isFinite(n));
    const minNum = nums.length > 0 ? Math.min(...nums) : null;
    const maxNum = nums.length > 0 ? Math.max(...nums) : null;
    const sampleCount = list.filter(
      (ch: any) =>
        ch?.is_sample === true ||
        ch?.manifest_status === "sample_preview" ||
        ch?.manifest_status === "incomplete"
    ).length;
    return { minNum, maxNum, sampleCount };
  }, [chaptersQ.data]);

  // Latest published chapter — used to hint at the catch-up / series-complete
  // bonus on the row the user has to read to unlock it.
  const latestChapterId = React.useMemo(() => {
    if (!chaptersQ.data || chaptersQ.data.length === 0) return null;
    return chaptersQ.data.reduce(
      (best, c) => (best === null || c.chapter_number > best.chapter_number ? c : best),
      null as null | (typeof chaptersQ.data)[number],
    )?.id ?? null;
  }, [chaptersQ.data]);

  const isSeriesCompleted = seriesStatus === "completed";

  // Offline chapter download state
  const [savedOfflineIds, setSavedOfflineIds] = React.useState<Set<string>>(new Set());
  const [downloadingChapterId, setDownloadingChapterId] = React.useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = React.useState<number>(0);
  const [isBatchDownloading, setIsBatchDownloading] = React.useState<boolean>(false);
  const [batchStatus, setBatchStatus] = React.useState<string | null>(null);
  const [downloadModalOpen, setDownloadModalOpen] = React.useState<boolean>(false);

  const refreshOfflineStatus = React.useCallback(() => {
    const offline = getOfflineChapters();
    setSavedOfflineIds(new Set(offline.map((o) => o.chapterId || o.id)));
  }, []);

  React.useEffect(() => {
    refreshOfflineStatus();
    window.addEventListener("vnr-offline-change", refreshOfflineStatus);
    return () => window.removeEventListener("vnr-offline-change", refreshOfflineStatus);
  }, [refreshOfflineStatus]);

  const handleDownloadSingleChapter = async (
    e: React.MouseEvent,
    chapter: { id: string; chapter_number: number; slug: string; title?: string | null }
  ) => {
    e.stopPropagation();
    e.preventDefault();

    if (savedOfflineIds.has(chapter.id)) {
      if (window.confirm(`Chapter ${chapter.chapter_number} is already downloaded. Remove from offline storage?`)) {
        await deleteOfflineChapter(chapter.id);
        refreshOfflineStatus();
        toast.info(`Chapter ${chapter.chapter_number} removed from offline storage.`);
      }
      return;
    }

    if (vipLoading && user) {
      toast.info("Verifying your account access...");
      return;
    }

    if (!hasOfflineVipAccess) {
      toast.error("Offline chapter downloads require VIP", {
        description: "Upgrade from $1/mo to save chapters offline and read anywhere.",
        action: {
          label: "Unlock VIP",
          onClick: () => {
            window.location.href = "/vip";
          },
        },
      });
      return;
    }

    if (downloadingChapterId) {
      toast.error("Another chapter is currently downloading. Please wait.");
      return;
    }

    setDownloadingChapterId(chapter.id);
    setDownloadProgress(0);

    try {
      const { data: pages, error } = await supabase
        .from("chapter_pages")
        .select("id, page_number, image_url")
        .eq("chapter_id", chapter.id)
        .order("page_number");

      if (error) throw error;
      if (!pages || pages.length === 0) {
        throw new Error("No pages found for this chapter.");
      }

      const manifestCheck = analyzeChapterManifest({
        chapterType: seriesType === "novel" ? "novel" : "image",
        pages,
      });
      if (!manifestCheck.isEligibleForPaidDownload) {
        toast.error(`Chapter ${chapter.chapter_number} is a Sample Preview`, {
          description:
            "Sample chapters use shared placeholder panels and are excluded from VIP offline downloads until official scan pages are uploaded.",
        });
        return;
      }

      const chapterMeta = {
        id: chapter.id,
        chapter_number: chapter.chapter_number,
        slug: chapter.slug,
        title: chapter.title,
        series_id: seriesId,
        series: {
          id: seriesId,
          slug: slug,
          title: seriesTitle || slug,
          cover_url: seriesCoverUrl,
        },
      };

      await saveChapterOffline(chapterMeta, pages, (percent) => {
        setDownloadProgress(percent);
      });

      refreshOfflineStatus();
      toast.success(`💾 Chapter ${chapter.chapter_number} Saved Offline!`, {
        description: `Available in your Library under Offline Downloads.`,
      });
    } catch (err: any) {
      toast.error(`Failed to download Chapter ${chapter.chapter_number}: ${err?.message}`);
    } finally {
      setDownloadingChapterId(null);
      setDownloadProgress(0);
    }
  };

  const handleBatchDownload = async (count: number = 5) => {
    if (isBatchDownloading || downloadingChapterId) {
      toast.error("A download is already in progress.");
      return;
    }

    const eligibleChapters = (filteredChapters || [])
      .filter((c) => !savedOfflineIds.has(c.id))
      .slice(0, count);

    if (eligibleChapters.length === 0) {
      toast.info("All selected chapters are already downloaded offline!");
      return;
    }

    setIsBatchDownloading(true);

    for (let i = 0; i < eligibleChapters.length; i++) {
      const ch = eligibleChapters[i];
      setBatchStatus(`Saving Ch. ${ch.chapter_number} (${i + 1}/${eligibleChapters.length})...`);
      setDownloadingChapterId(ch.id);
      setDownloadProgress(0);

      try {
        const { data: pages } = await supabase
          .from("chapter_pages")
          .select("id, page_number, image_url")
          .eq("chapter_id", ch.id)
          .order("page_number");

        if (pages && pages.length > 0) {
          const check = analyzeChapterManifest({
            chapterType: seriesType === "novel" ? "novel" : "image",
            pages,
          });
          if (!check.isEligibleForPaidDownload) {
            continue;
          }
          await saveChapterOffline(
            {
              id: ch.id,
              chapter_number: ch.chapter_number,
              slug: ch.slug,
              title: ch.title,
              series_id: seriesId,
              series: {
                id: seriesId,
                slug: slug,
                title: seriesTitle || slug,
                cover_url: seriesCoverUrl,
              },
            },
            pages,
            (percent) => setDownloadProgress(percent)
          );
          refreshOfflineStatus();
        }
      } catch (err) {
        console.error(`Failed downloading chapter ${ch.chapter_number}`, err);
      }
    }

    setIsBatchDownloading(false);
    setBatchStatus(null);
    setDownloadingChapterId(null);
    toast.success(`💾 Batch Download Complete!`, {
      description: `${eligibleChapters.length} chapters saved for offline reading.`,
    });
  };

  const refreshChapterTable = React.useCallback(async () => {
    await chaptersQ.refetch();
    toast.success("Chapter table refreshed");
  }, [chaptersQ]);

  return (
    <section id="chapters-section">
      <div data-no-snow className="mb-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="type-section text-foreground shrink-0">
              Chapters
            </h2>
            {uniqueChapterCount > 0 && (
              <span className="inline-flex h-6 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2 text-xs font-mono text-[var(--text-secondary)] tabular-nums truncate">
                <strong className="font-semibold text-foreground">{uniqueChapterCount}</strong>
                <span>available</span>
                {chapterAvailabilitySummary.minNum != null &&
                  chapterAvailabilitySummary.maxNum != null && (
                    <span className="text-[var(--text-muted)]">
                      · Ch.{" "}
                      {chapterAvailabilitySummary.minNum === chapterAvailabilitySummary.maxNum
                        ? chapterAvailabilitySummary.minNum
                        : `${chapterAvailabilitySummary.minNum}–${chapterAvailabilitySummary.maxNum}`}
                    </span>
                  )}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSortByOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
              className="h-8 px-2.5 text-xs gap-1.5 border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)]"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              <span>{sortOrder === "desc" ? "Newest First" : "Oldest First"}</span>
            </Button>

            <Button
              variant="outline"
              size="icon"
              onClick={refreshChapterTable}
              disabled={chaptersQ.isFetching}
              title="Refresh chapters"
              aria-label="Refresh chapters"
              className="h-8 w-8 rounded-lg border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${chaptersQ.isFetching ? "animate-spin" : ""}`} />
            </Button>

            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                if (vipLoading && user) {
                  toast.info("Verifying your account access...");
                  return;
                }
                if (!hasOfflineVipAccess) {
                  toast.error("Batch offline downloads require VIP", {
                    description: "Upgrade from $1/mo to unlock offline chapter downloads.",
                    action: {
                      label: "Unlock VIP",
                      onClick: () => {
                        window.location.href = "/vip";
                      },
                    },
                  });
                  return;
                }
                setDownloadModalOpen(true);
              }}
              title="Download Chapters Offline"
              aria-label="Download Chapters Offline"
              className="relative h-8 w-8 rounded-lg border-[var(--border)] bg-[var(--surface-1)] text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
            >
              <DownloadSvgIcon className="h-3.5 w-3.5" />
            </Button>

            {canManage && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLiveCreateOpen(true)}
                title="Add New Chapter Live (Admin)"
                className="h-8 px-2.5 gap-1 border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground hover:bg-primary hover:text-primary-foreground transition-all cursor-pointer font-semibold shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="text-xs">Add Chapter</span>
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0">
            {/* Chapters | Volumes Segmented Switcher */}
            <div className="inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-0.5">
              {(["chapters", "volumes"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`h-7 rounded-md px-2.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                    viewMode === mode
                      ? "bg-[var(--surface-2)] text-foreground shadow-sm border border-[var(--border)]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {/* All | Unread | Read Filter Pills */}
            <div className="inline-flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: "all", label: `All (${readCounts.all})` },
                  { id: "unread", label: `Unread (${readCounts.unread})` },
                  { id: "read", label: `Read (${readCounts.read})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReadFilter(f.id)}
                  className={`shrink-0 h-8 rounded-lg border px-2.5 text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                    readFilter === f.id
                      ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground font-semibold"
                      : "border-[var(--border)] bg-[var(--surface-1)] text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground stroke-[1.8]" />
            <Input
              type="text"
              placeholder="Search chapters by number or title..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-recessed pl-8.5 h-8 rounded-lg border focus-visible:ring-0 text-foreground placeholder:text-muted-foreground text-xs"
            />
          </div>
        </div>

        {((chapterAvailabilitySummary.minNum != null && chapterAvailabilitySummary.minNum > 1) ||
          chapterAvailabilitySummary.sampleCount > 0) && (
          <div
            role="status"
            data-testid="chapter-availability-notice"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
          >
            <span className="tabular-nums">
              {chapterAvailabilitySummary.minNum != null && chapterAvailabilitySummary.minNum > 1 ? (
                <>
                  Chapters 1–{Math.max(1, Math.floor(chapterAvailabilitySummary.minNum) - 1)} are not hosted in this archive.{" "}
                </>
              ) : null}
              {chapterAvailabilitySummary.sampleCount > 0 ? (
                <>
                  Chapters marked <strong className="font-semibold text-amber-400">Sample Preview</strong> contain preview panels and do not award progression Qi.
                </>
              ) : null}
            </span>
          </div>
        )}
      </div>

      {chaptersQ.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-12 rounded-[4px] shimmer-dark" />
          ))}
        </div>
      ) : !filteredChapters || filteredChapters.length === 0 ? (
        <div className="glass-panel rounded-[4px] p-8 text-center text-xs text-muted-foreground font-light">
          {searchQuery ? (
            <>No chapters found matching &quot;{searchQuery}&quot;</>
          ) : readFilter === "read" ? (
            <>No read chapters yet. Start reading to track progress here!</>
          ) : (
            <>No chapters yet. Check back soon.</>
          )}
        </div>
      ) : viewMode === "volumes" ? (
        <div className="space-y-3">
          {groupedVolumes.map(([volNum, items]) => {
            const isCollapsed = collapsedVolumes.has(volNum);
            return (
              <div
                key={volNum}
                className="overflow-hidden rounded-2xl border border-white/10 bg-[#121217]/90"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedVolumes((prev) => {
                      const next = new Set(prev);
                      if (next.has(volNum)) next.delete(volNum);
                      else next.add(volNum);
                      return next;
                    })
                  }
                  className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-white/[0.04] cursor-pointer transition-colors"
                >
                  <span className="text-sm font-bold text-white">
                    Volume {volNum}{" "}
                    <span className="ml-1.5 text-xs font-mono font-normal text-neutral-400">
                      ({items.length} ch.)
                    </span>
                  </span>
                  <span className="text-xs font-mono text-purple-300">
                    {isCollapsed ? "Expand" : "Collapse"}
                  </span>
                </button>
                {!isCollapsed && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-white/[0.08] p-3">
                    {items.map((c) => {
                      const read = isChapterRead(c);
                      return (
                        <Link
                          key={c.id}
                          href={`/title/${slug}/${getCleanChapterSlug(c)}`}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                            read
                              ? "border-purple-500/40 bg-purple-950/25 text-purple-200"
                              : "border-white/[0.08] bg-black/35 text-white"
                          }`}
                        >
                          <span className="font-semibold truncate">
                            Ch. {c.chapter_number}
                            {c.title ? `: ${c.title}` : ""}
                          </span>
                          {read && <Check className="h-3.5 w-3.5 shrink-0 text-purple-400" />}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {/* Mobile card layout */}
          <div className="space-y-2 md:hidden">
            {paginatedChapters.map((c) => {
              const isRead = isChapterRead(c);
              const isNew = new Date(c.created_at) > new Date(Date.now() - 2 * 60 * 60 * 1000);
              const showNewBadge = isNew && !isRead;
              const isScheduledLock =
                settings.enable30MinHold !== false &&
                !!c.scheduled_at &&
                new Date(c.scheduled_at).getTime() > Date.now();
              const remainingMinutes = isScheduledLock
                ? Math.max(1, Math.ceil((new Date(c.scheduled_at!).getTime() - Date.now()) / (1000 * 60)))
                : 0;
              const sourceUrl = (c as any).source_url;

              return (
                <div
                  key={c.id}
                  className={`glass-card block rounded-lg p-3 sm:p-3.5 hover-lift transition-all min-h-[50px] ${
                    isRead ? "border-purple-500/35 bg-purple-950/15" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <TooltipProvider delayDuration={100}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Link
                                href={`/title/${slug}/${getCleanChapterSlug(c)}`}
                                className={`type-chapter tabular-nums transition-colors flex items-center gap-1.5 py-0.5 ${
                                  isRead ? "text-[var(--muted-foreground)] font-medium hover:text-foreground" : "text-foreground font-semibold hover:text-[var(--accent-text)]"
                                }`}
                                title={c.title ? `Chapter ${c.chapter_number}: ${c.title}` : `Chapter ${c.chapter_number}`}
                              >
                                <span>Chapter {c.chapter_number}</span>
                                {(c.is_sample === true || c.manifest_status === "sample_preview") && (
                                  <span
                                    title="Sample preview panels (excluded from verified progression)"
                                    className="shrink-0 rounded border border-amber-500/35 bg-amber-500/12 px-1.5 py-0.5 type-meta font-medium text-amber-400"
                                  >
                                    Sample Preview
                                  </span>
                                )}
                                {isRead && (
                                  <span
                                    className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-emerald-500/25 border border-emerald-400/80 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.5)] shrink-0 transition-transform duration-200 group-hover:scale-125 ml-1"
                                    title="Read & Completed (Qi Claimed)"
                                  >
                                    <Check className="h-3 w-3 stroke-[3.5]" />
                                  </span>
                                )}
                                {showNewBadge && (
                                  <span className="shrink-0 rounded bg-purple-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                                    NEW
                                  </span>
                                )}
                              </Link>
                            </TooltipTrigger>
                            {c.title && (
                              <TooltipContent
                                side="top"
                                align="start"
                                className="max-w-xs border border-purple-500/30 bg-neutral-950 text-neutral-100 shadow-xl backdrop-blur-md px-3 py-2 z-50"
                              >
                                <p className="text-xs font-bold text-purple-300">Chapter {c.chapter_number}</p>
                                <p className="text-xs text-neutral-300 mt-0.5 leading-snug">{c.title}</p>
                              </TooltipContent>
                            )}
                          </Tooltip>
                        </TooltipProvider>
                        {isScheduledLock && (
                          <Link
                            href={`/title/${slug}/${getCleanChapterSlug(c)}`}
                            className="inline-flex items-center text-amber-400 hover:text-amber-300 transition-colors"
                            title={
                              canManage
                                ? "Early Access Hold (Staff/Admin access)"
                                : "Early Access Hold (Locked chapter)"
                            }
                          >
                            <span className="inline-flex items-center justify-center h-5 w-5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-400 shadow-sm transition-transform hover:scale-110">
                              <Lock className="h-3 w-3 text-amber-400" />
                            </span>
                          </Link>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleDownloadSingleChapter(e, c)}
                        title={savedOfflineIds.has(c.id) ? "Downloaded (Click to remove)" : "Download chapter"}
                        aria-label={`Download Chapter ${c.chapter_number}`}
                        className={`min-h-[36px] min-w-[36px] flex items-center justify-center p-1.5 rounded-lg border text-xs transition-colors cursor-pointer shrink-0 ${
                          savedOfflineIds.has(c.id)
                            ? "border-primary/50 bg-primary/15 text-primary"
                            : "border-border/40 bg-secondary/50 hover:bg-primary/15 text-muted-foreground hover:text-primary"
                        }`}
                      >
                        {downloadingChapterId === c.id ? (
                          <div className="flex items-center gap-1">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                            <span className="text-[10px] font-mono">{downloadProgress}%</span>
                          </div>
                        ) : savedOfflineIds.has(c.id) ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                        ) : (
                          <DownloadSvgIcon className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {canManage && isScheduledLock && (
                        <button
                          type="button"
                          onClick={(e) => handleUnlockChapter(e, c.id, c.chapter_number)}
                          disabled={unlockingChapterId === c.id}
                          className="p-1 rounded text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors"
                          title={`Unlock Chapter ${c.chapter_number} Immediately`}
                        >
                          {unlockingChapterId === c.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                          ) : (
                            <Unlock className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setEditingChapter(c);
                            setLiveEditOpen(true);
                          }}
                          className="p-1 rounded text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors"
                          title={`Live Edit Chapter ${c.chapter_number}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleDeleteChapter(c.id, c.chapter_number);
                          }}
                          disabled={deletingChapterId === c.id}
                          className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          title={`Delete Chapter ${c.chapter_number}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 type-meta tabular-nums text-neutral-400">
                    <span>{formatAppDate(c.created_at)}</span>
                    <span>{formatChapterAge(c.created_at)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop & Tablet responsive table layout */}
          <div className="hidden overflow-x-auto rounded-lg border border-hairline glass-panel md:block shadow-sm">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-border/40 bg-surface-1/90 text-neutral-400 text-xs font-medium tracking-wide">
                <tr>
                  <th className="px-3.5 py-2 text-left w-full">Chapter</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap w-px">Upload Date</th>
                  <th className="pl-2 pr-3.5 py-2 text-right whitespace-nowrap w-px">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/20">
                {paginatedChapters.map((c) => {
                  const isRead = isChapterRead(c);
                  const isNew = new Date(c.created_at) > new Date(Date.now() - 2 * 60 * 60 * 1000);
                  const showNewBadge = isNew && !isRead;
                  const isScheduledLock =
                    settings.enable30MinHold !== false &&
                    !!c.scheduled_at &&
                    new Date(c.scheduled_at).getTime() > Date.now();

                  return (
                    <tr key={c.id} className={`transition-colors hover:bg-surface-2/60 group ${isRead ? "bg-purple-950/15" : ""}`}>
                      <td className="px-3.5 py-2 max-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <TooltipProvider delayDuration={100}>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Link
                                  href={`/title/${slug}/${getCleanChapterSlug(c)}`}
                                  className="flex items-center gap-1.5 min-w-0 flex-1"
                                  title={c.title ? `Chapter ${c.chapter_number}: ${c.title}` : `Chapter ${c.chapter_number}`}
                                >
                                  <span
                                    className={`type-chapter tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                                      isRead ? "text-[var(--muted-foreground)] font-medium group-hover:text-foreground" : "text-foreground font-semibold group-hover:text-[var(--accent-text)]"
                                    }`}
                                  >
                                    Chapter {c.chapter_number}
                                  </span>
                                  {c.title && !/^chapter\s+\d+(?:\.\d+)?$/i.test(c.title.trim()) && (
                                    <span className="hidden sm:inline truncate text-xs text-muted-foreground min-w-0">
                                      — {c.title}
                                    </span>
                                  )}
                                  {(c.is_sample === true || c.manifest_status === "sample_preview") && (
                                    <span
                                      title="Sample preview panels (excluded from verified progression)"
                                      className="shrink-0 rounded border border-amber-500/35 bg-amber-500/12 px-1.5 py-0.5 text-[11px] leading-none font-medium text-amber-400"
                                    >
                                      Sample Preview
                                    </span>
                                  )}
                                  {isRead && (
                                    <span
                                      className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-emerald-500/25 border border-emerald-400/80 text-emerald-300 shrink-0 ml-0.5"
                                      title="Read & Completed"
                                    >
                                      <Check className="h-2.5 w-2.5 stroke-[3.5]" />
                                    </span>
                                  )}
                                  {showNewBadge && (
                                    <span className="shrink-0 rounded bg-purple-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                                      NEW
                                    </span>
                                  )}
                                </Link>
                              </TooltipTrigger>
                              {c.title && (
                                <TooltipContent
                                  side="top"
                                  align="start"
                                  className="max-w-xs border border-purple-500/30 bg-neutral-950 text-neutral-100 shadow-xl backdrop-blur-md px-3 py-2 z-50"
                                >
                                  <p className="text-xs font-bold text-purple-300">Chapter {c.chapter_number}</p>
                                  <p className="text-xs text-neutral-300 mt-0.5 leading-snug">{c.title}</p>
                                </TooltipContent>
                              )}
                            </Tooltip>
                          </TooltipProvider>
                          {isScheduledLock && (
                            <Link
                              href={`/title/${slug}/${getCleanChapterSlug(c)}`}
                              className="inline-flex items-center text-amber-400 hover:text-amber-300 transition-colors"
                              title={
                                canManage
                                  ? "Early Access Hold (Staff/Admin access)"
                                  : "Early Access Hold (Locked chapter)"
                              }
                            >
                              <span className="inline-flex items-center justify-center h-5 w-5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-400 shadow-sm transition-transform hover:scale-110">
                                <Lock className="h-3 w-3 text-amber-400" />
                              </span>
                            </Link>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-right">
                        <div
                          className="text-xs tabular-nums text-muted-foreground"
                          title={`${formatAppDate(c.created_at)} · ${new Date(c.created_at).toLocaleString()}`}
                        >
                          <span className="font-medium text-neutral-300">{formatChapterAge(c.created_at)}</span>
                        </div>
                      </td>
                      <td className="pl-2 pr-3.5 py-2 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={(e) => handleDownloadSingleChapter(e, c)}
                            title={savedOfflineIds.has(c.id) ? "Downloaded (Click to remove)" : "Download chapter"}
                            aria-label={`Download Chapter ${c.chapter_number}`}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                              savedOfflineIds.has(c.id)
                                ? "border-primary/50 bg-primary/15 text-primary hover:bg-primary/25"
                                : "border-border/40 bg-secondary/50 hover:bg-primary/15 text-muted-foreground hover:text-primary"
                            }`}
                          >
                            {downloadingChapterId === c.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />
                            ) : savedOfflineIds.has(c.id) ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                            ) : (
                              <DownloadSvgIcon className="h-3.5 w-3.5 shrink-0" />
                            )}
                          </button>
                          {canManage && isScheduledLock && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={(e) => handleUnlockChapter(e, c.id, c.chapter_number)}
                              disabled={unlockingChapterId === c.id}
                              className="h-7 w-7 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors cursor-pointer"
                              title={`Unlock Chapter ${c.chapter_number} Immediately`}
                            >
                              {unlockingChapterId === c.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                              ) : (
                                <Unlock className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                          {canManage && (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setEditingChapter(c);
                                  setLiveEditOpen(true);
                                }}
                                className="h-7 w-7 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors cursor-pointer"
                                title={`Live Edit Chapter ${c.chapter_number}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleDeleteChapter(c.id, c.chapter_number);
                                }}
                                disabled={deletingChapterId === c.id}
                                className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                                title={`Delete Chapter ${c.chapter_number}`}
                              >
                                {deletingChapterId === c.id ? (
                                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-destructive" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div data-no-snow className="mt-3 flex flex-col items-center justify-between gap-4 rounded-lg border border-border/40 bg-card px-4 py-4 sm:flex-row md:mt-0 md:rounded-t-none md:border-t-0">
              <p className="type-control tabular-nums text-muted-foreground">
                Showing <span className="font-semibold text-foreground">{(currentPage - 1) * ITEMS_PER_PAGE + 1}</span> to{" "}
                <span className="font-semibold text-foreground">
                  {Math.min(currentPage * ITEMS_PER_PAGE, filteredChapters.length)}
                </span>{" "}
                of <span className="font-semibold text-foreground">{filteredChapters.length}</span> chapters
              </p>
              <div className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-1">
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Previous chapter page"
                  onClick={() => {
                    setCurrentPage((prev) => Math.max(prev - 1, 1));
                    document.getElementById("chapters-section")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  disabled={currentPage === 1}
                  className="h-8 w-8 p-0"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                {Array.from({ length: totalPages }).map((_, idx) => {
                  const pageNum = idx + 1;
                  if (totalPages > 5) {
                    if (
                      pageNum !== 1 &&
                      pageNum !== totalPages &&
                      Math.abs(pageNum - currentPage) > 1
                    ) {
                      if (pageNum === 2 && currentPage > 3) {
                        return <span key="ellipsis-start" className="px-1 text-muted-foreground select-none">...</span>;
                      }
                      if (pageNum === totalPages - 1 && currentPage < totalPages - 2) {
                        return <span key="ellipsis-end" className="px-1 text-muted-foreground select-none">...</span>;
                      }
                      return null;
                    }
                  }
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setCurrentPage(pageNum);
                        document.getElementById("chapters-section")?.scrollIntoView({ behavior: "smooth" });
                      }}
                      className={`h-8 w-8 text-xs font-semibold ${currentPage === pageNum ? "bg-primary text-primary-foreground hover:bg-primary/95" : "hover:bg-secondary"}`}
                    >
                      {pageNum}
                    </Button>
                  );
                })}
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Next chapter page"
                  onClick={() => {
                    setCurrentPage((prev) => Math.min(prev + 1, totalPages));
                    document.getElementById("chapters-section")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  disabled={currentPage === totalPages}
                  className="h-8 w-8 p-0"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <DownloadChaptersModal
        open={downloadModalOpen}
        onOpenChange={setDownloadModalOpen}
        seriesId={seriesId}
        seriesSlug={slug}
        seriesTitle={seriesTitle || slug}
        seriesCoverUrl={seriesCoverUrl}
        chapters={chaptersQ.data || []}
        scanlationGroups={[]}
        readChapterIds={readChapters.data}
      />

      {/* Admin Live Chapter Modals */}
      {canManage && editingChapter && (
        <LiveChapterModal
          isOpen={liveEditOpen}
          onClose={() => {
            setLiveEditOpen(false);
            setEditingChapter(null);
          }}
          mode="edit"
          seriesId={seriesId}
          seriesSlug={slug}
          seriesTitle={seriesTitle || slug}
          seriesType={seriesType || "manga"}
          chapter={editingChapter}
          onSuccess={() => {
            refreshChapterTable();
            qc.invalidateQueries({ queryKey: ["series", "detail", slug] });
            qc.invalidateQueries({ queryKey: ["series"] });
          }}
        />
      )}

      {canManage && (
        <LiveChapterModal
          isOpen={liveCreateOpen}
          onClose={() => setLiveCreateOpen(false)}
          mode="create"
          seriesId={seriesId}
          seriesSlug={slug}
          seriesTitle={seriesTitle || slug}
          seriesType={seriesType || "manga"}
          initialChapterNumber={
            chaptersQ.data && chaptersQ.data.length > 0
              ? Math.max(...chaptersQ.data.map((c: any) => c.chapter_number || 0)) + 1
              : 1
          }
          onSuccess={() => {
            refreshChapterTable();
            qc.invalidateQueries({ queryKey: ["series", "detail", slug] });
            qc.invalidateQueries({ queryKey: ["series"] });
          }}
        />
      )}
    </section>
  );
});

/* ------------------------------------------------------------------ */

function formatChapterAge(value: string): string {
  const date = new Date(value);
  const diffMs = Date.now() - date.getTime();
  if (!Number.isFinite(diffMs)) return "";

  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const month = 30 * day;
  const year = 365 * day;

  if (diffMs < minute) return "just now";
  if (diffMs < hour) return `${Math.floor(diffMs / minute)}m ago`;
  if (diffMs < day) return `${Math.floor(diffMs / hour)}h ago`;
  if (diffMs < month) return `${Math.floor(diffMs / day)}d ago`;
  if (diffMs < year) return `${Math.floor(diffMs / month)}mo ago`;
  return `${Math.floor(diffMs / year)}y ago`;
}


