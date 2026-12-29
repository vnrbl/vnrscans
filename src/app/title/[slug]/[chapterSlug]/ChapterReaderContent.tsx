"use client";

import {MemberCommentBox,MemberName,MemberPortrait} from "@/components/cosmetics/Identity"
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useEffect, useState, useRef, useMemo, useCallback, memo, startTransition, type ReactNode, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from "react";
import dynamic from "next/dynamic";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  BookOpen,
  Home,
  List,
  Settings,
  Maximize,
  Minimize,
  Flag,
  Heart,
  Smile,
  ThumbsUp,
  Laugh,
  Star,
  MessageSquare,
  Play,
  Pause,
  ArrowUp,
  ArrowDown,
  Send,
  Reply,
  Trash2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Bold,
  Italic,
  Strikethrough,
  Code2,
  Palette,
  Film,
  X,
  Sparkles,
  Flame,
  Download,
  CheckCircle2,
  Loader2,
  SunMoon,
  Search,
  Lock,
  Unlock,
  ExternalLink,
  Clock,
  ShieldCheck,
  RefreshCw,
  Pencil,
  Plus,
  Camera,
} from "lucide-react";
import {useChapterProof} from "@/hooks/useChapterProof";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { getDemoChapterFullData, isDemoSeriesId, isDemoSeriesSlug } from "@/data/demo-catalog";
import { renderCommentMarkdown, COMMENT_TEXT_COLORS } from "@/lib/bbcode";
import { useAuth, useIsAdmin } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  saveChapterReadingPosition,
  getChapterReadingPosition,
  resolveFreshestReadingPosition,
  type ReadingPositionMode,
} from "@/lib/reading-position";
import { syncCloudReadingPosition } from "@/lib/personal-library";
import {
  useReaderSettings,
  resolveReaderContainerLayout,
} from "@/contexts/ReaderSettingsContext";
import {
  buildPanelRetryUrl,
  buildReaderImageFilter,
  capturePanelAnchor,
  computePanelPrefetchCount,
  computeReaderLookaheadMargin,
  getRuntimeNetworkDeviceHints,
  isUnauthorizedSampleSubstitution,
  waitForLayoutStabilization,
} from "@/lib/reader-pipeline";
import { analyzeChapterManifest } from "@/lib/chapter-integrity";
import { isChapterSavedOffline, saveChapterOffline } from "@/lib/offlineStorage";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { safeUrlOrNull, serializeAttachmentUrls, parseSafeAttachmentUrls } from "@/lib/safe-url";
import { CommentAttachmentGrid } from "@/components/comments/CommentAttachmentGrid";
import { sanitizeHtml } from "@/lib/html-sanitizer";
import { resolveChapterImageUrl, getCleanChapterSlug } from "@/lib/chapter-utils";
import {
  canonicalScanlationGroup,
  normalizeScanlationGroup,
  canonicalSourceSite,
  detectImportSource,
} from "@/lib/import-source-utils";
import {
  type NovelReaderSettings,
  DEFAULT_NOVEL_SETTINGS,
  NOVEL_THEMES,
  NOVEL_ACCENTS,
} from "@/components/NovelSettingsPanel";
import {
  loadNovelSettings,
  saveNovelSettings,
  loadSessionNovelSettings,
  cookiesAllowed,
} from "@/lib/cookie-settings";
import { fetchSeriesBySlug } from "@/lib/series-slug";
import { MomentChip } from "@/components/moments/MomentsGrid";
import {
  fetchMomentById,
  fetchMomentsByIds,
  parseMomentAnchor,
  type MomentRecord,
} from "@/lib/moments";

// Code-split secondary reader overlays & modals so initial chapter render pays zero JS cost for them
const AtsuReaderHud = dynamic(
  () => import("@/components/reader/AtsuReaderHud").then((m) => m.AtsuReaderHud),
  { ssr: false }
);
const LiveWebGifPicker = dynamic(
  () => import("@/components/comments/LiveWebGifPicker").then((m) => m.LiveWebGifPicker),
  { ssr: false }
);
const NovelSettingsPanel = dynamic(() => import("@/components/NovelSettingsPanel"), {
  ssr: false,
});
const LiveChapterModal = dynamic(
  () => import("@/components/admin/LiveChapterModal").then((m) => m.LiveChapterModal),
  { ssr: false }
);
const MomentCaptureDialog = dynamic(
  () => import("@/components/moments/MomentCaptureDialog").then((m) => m.MomentCaptureDialog),
  { ssr: false }
);

const isVideoUrl = (url: string) => {
  if (!url) return false;
  const cleanUrl = url.toLowerCase().split("?")[0];
  return cleanUrl.endsWith(".mp4");
};

function Link({ to, params, search, children, ...props }: any) {
  let href = to || "";
  if (params) {
    for (const [key, val] of Object.entries(params)) {
      href = href.replace(`$${key}`, val);
    }
  }
  if (search) {
    const searchStr = new URLSearchParams(search).toString();
    if (searchStr) {
      href = `${href}?${searchStr}`;
    }
  }
  return (
    <NextLink href={href} {...props}>
      {children}
    </NextLink>
  );
}

function useNavigate() {
  const router = useRouter();
  return (opts: any) => {
    if (opts.to && opts.params) {
      let target = opts.to;
      for (const [key, val] of Object.entries(opts.params)) {
        target = target.replace(`$${key}`, val);
      }
      router.push(target);
    } else if (opts.to) {
      router.push(opts.to);
    }
  };
}

export default function Reader({
  slug,
  chapterSlug,
  initialChapterData,
  initialPagesData,
  initialSiblingsData,
}: {
  slug: string;
  chapterSlug: string;
  initialChapterData?: any;
  initialPagesData?: any[];
  initialSiblingsData?: any[];
}) {
  const titleSlug = slug;
  const seriesSlug = titleSlug;
  const { user } = useAuth();
  const navigate = useNavigate();
  const router = useRouter();
  const qc = useQueryClient();

  // All state hooks must be at the top, before any conditional returns
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showChapters, setShowChapters] = useState(false);
  const [showSpeedControl, setShowSpeedControl] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [isAutoScrolling, setIsAutoScrolling] = useState(false);
  const [autoScrollSpeed, setAutoScrollSpeed] = useState(2);
  const lastScrollYRef = useRef(0);
  const autoScrollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const readerWrapperRef = useRef<HTMLDivElement>(null);
  const savedScrollYRef = useRef(0);
  const isPseudoFullscreenRef = useRef(false);

  // Eye-comfort filter sync
  const { settings, updateSettings } = useReaderSettings();
  const currentFilter = settings.readingFilter || "normal";

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("reader-filter-oled", "reader-filter-warm", "reader-filter-dim");
    if (currentFilter !== "normal") {
      root.classList.add(`reader-filter-${currentFilter}`);
    }
    return () => {
      root.classList.remove("reader-filter-oled", "reader-filter-warm", "reader-filter-dim");
    };
  }, [currentFilter]);

  const cycleFilter = () => {
    const filters: Array<"normal" | "warm" | "oled" | "dim"> = ["normal", "warm", "oled", "dim"];
    const nextIdx = (filters.indexOf(currentFilter) + 1) % filters.length;
    const nextFilter = filters[nextIdx];
    updateSettings({ readingFilter: nextFilter });
    toast.info(`Eye Comfort: ${nextFilter.toUpperCase()}`, { duration: 1500 });
  };

  // Offline chapter download state
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [isDownloaded, setIsDownloaded] = useState(false);
  // Admin & staff role check
  const { isAdmin, isMod, isUploader } = useIsAdmin();
  const canManage = isAdmin || isMod || isUploader;
  const [liveEditOpen, setLiveEditOpen] = useState(false);
  const [liveCreateOpen, setLiveCreateOpen] = useState(false);
  const [atsuSettingsOpen, setAtsuSettingsOpen] = useState(false);
  const [novelSettingsOpen, setNovelSettingsOpen] = useState(false);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [scrollPercent, setScrollPercent] = useState(0);
  const [commentsRevealed, setCommentsRevealed] = useState(false);
  // Continuous Multi-Chapter Stream State (atsu.moe seamless scroll)
  const [appendedChapters, setAppendedChapters] = useState<
    Array<{ chapter: any; pages: any[] }>
  >([]);
  const [loadingNextContinuousSlug, setLoadingNextContinuousSlug] = useState<string | null>(
    null
  );
  const [lockedNextContinuousChapter, setLockedNextContinuousChapter] = useState<any | null>(
    null
  );
  const [activeStreamChapterId, setActiveStreamChapterId] = useState<string | null>(null);
  const loadingContinuousSetRef = useRef<Set<string>>(new Set());
  const completedStreamChaptersRef = useRef<Set<string>>(new Set());
  const viewedStreamChaptersRef = useRef<Set<string>>(new Set());
  const visitedPagesRef = useRef<Set<number>>(new Set([0]));
  const cancelPendingPagedTapRef = useRef<(() => void) | null>(null);
  const openCaptureCurrentPageRef = useRef<(() => void) | null>(null);
  const singleClickTimerRef = useRef<number | null>(null);
  const readerPointerDownRef = useRef<{
    id: number;
    x: number;
    y: number;
    time: number;
  } | null>(null);
  const lastReaderTouchTapRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastTouchDoubleTapAtRef = useRef<number>(0);

  const isInteractiveReaderTarget = useCallback((target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        "a, input, textarea, select, label, [role='dialog'], [data-reader-overlay], [data-reader-interactive], #comments-section, button:not([data-paged-nav-zone])"
      )
    );
  }, []);

  // Track vertical reading scroll percentage (scoped to the active chapter block during continuous scroll)
  useEffect(() => {
    let raf = 0;
    const handleScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const activeBlock = document.querySelector(
          '[data-active-stream-block="true"]'
        ) as HTMLElement | null;
        if (activeBlock) {
          const rect = activeBlock.getBoundingClientRect();
          const span = Math.max(1, rect.height - window.innerHeight * 0.55);
          const progressed = Math.max(0, -rect.top + window.innerHeight * 0.15);
          const pct = Math.round(Math.max(0, Math.min(100, (progressed / span) * 100)));
          setScrollPercent((prev) => (prev === pct ? prev : pct));
          return;
        }
        const doc = document.documentElement;
        const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
        const pct = Math.round(Math.max(0, Math.min(100, (window.scrollY / maxScroll) * 100)));
        setScrollPercent((prev) => (prev === pct ? prev : pct));
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [chapterSlug, activeStreamChapterId]);

  // Live auto-scroll driven by atsu.moe settings (creep via delta-timed rAF / jump)
  useEffect(() => {
    if (settings.autoScrollMode === "off" || settings.readingMode !== "webtoon") return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const speed = Math.max(10, Math.min(100, settings.autoScrollSpeed || 50));

    const stopOnUserInput = () => updateSettings({ autoScrollMode: "off" });
    const stopOnEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") updateSettings({ autoScrollMode: "off" });
    };
    window.addEventListener("wheel", stopOnUserInput, { passive: true });
    window.addEventListener("touchmove", stopOnUserInput, { passive: true });
    window.addEventListener("keydown", stopOnEsc);

    if (settings.autoScrollMode === "creep") {
      const pxPerMs = speed / 22 / 16;
      let rafId = 0;
      let lastTime = performance.now();
      let stopped = false;

      const step = (now: number) => {
        if (stopped || document.hidden) {
          lastTime = now;
          return;
        }
        const dt = Math.min(64, Math.max(0, now - lastTime));
        lastTime = now;
        window.scrollBy({ top: pxPerMs * dt, behavior: "auto" });
        rafId = window.requestAnimationFrame(step);
      };

      const onVisibility = () => {
        if (document.hidden) {
          window.cancelAnimationFrame(rafId);
        } else if (!stopped) {
          lastTime = performance.now();
          rafId = window.requestAnimationFrame(step);
        }
      };

      rafId = window.requestAnimationFrame(step);
      document.addEventListener("visibilitychange", onVisibility);
      return () => {
        stopped = true;
        window.cancelAnimationFrame(rafId);
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("wheel", stopOnUserInput);
        window.removeEventListener("touchmove", stopOnUserInput);
        window.removeEventListener("keydown", stopOnEsc);
      };
    }

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      window.scrollBy({ top: Math.round(window.innerHeight * 0.72), behavior: "smooth" });
    }, Math.max(1200, 5200 - speed * 38));

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("wheel", stopOnUserInput);
      window.removeEventListener("touchmove", stopOnUserInput);
      window.removeEventListener("keydown", stopOnEsc);
    };
  }, [settings.autoScrollMode, settings.autoScrollSpeed, settings.readingMode, updateSettings]);

  const [adminViewBypassed, setAdminViewBypassed] = useState<boolean>(() => {
    if (typeof window !== "undefined" && initialChapterData?.id) {
      return sessionStorage.getItem(`admin-view-${initialChapterData.id}`) === "true";
    }
    return false;
  });

  // Mark document root as an active content-first reader route across SPA transitions
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.setAttribute("data-reader-route", "true");
    return () => {
      document.documentElement.removeAttribute("data-reader-route");
    };
  }, []);

  const handleViewAsAdmin = useCallback((chapterId: string, chapterNumber: number) => {
    if (typeof window !== "undefined" && chapterId) {
      sessionStorage.setItem(`admin-view-${chapterId}`, "true");
    }
    setAdminViewBypassed(true);
    // Force immediate refetch of chapter pages for admin preview
    qc.invalidateQueries({ queryKey: ["pages"] });
    qc.refetchQueries({ queryKey: ["pages", chapterId] });
    toast.success(`Admin view enabled for Chapter ${chapterNumber}!`, {
      description: "You are viewing as admin. This chapter remains locked for regular visitors.",
    });
  }, [qc]);

  const chapterQ = useQuery({
    queryKey: ["chapter", titleSlug, chapterSlug],
    queryFn: async () => {
      if (!isSupabaseConfigured()) {
        const demo = getDemoChapterFullData(titleSlug, chapterSlug);
        if (demo?.chapter) return demo.chapter;
        throw new Error(`Chapter "${chapterSlug}" not found`);
      }
      // 1. Resolve series by slug (with encoding/hyphen/punctuation-insensitive fallback)
      const seriesData = await fetchSeriesBySlug(titleSlug, "id, slug, title, type");

      let data: any = null;

      // 2. Look up chapter strictly within the resolved series (never partial ilike or cross-series)
      if (seriesData) {
        const resExact = await supabase
          .from("chapters")
          .select("*, series:series_id(id,slug,title,type)")
          .eq("series_id", seriesData.id)
          .eq("slug", chapterSlug)
          .limit(1);

        if (resExact.data && resExact.data.length > 0) {
          data = resExact.data[0];
        } else {
          const match =
            chapterSlug.match(/chapter[_-]?([0-9]+(?:\.[0-9]+)?)/i) ||
            chapterSlug.match(/^([0-9]+(?:\.[0-9]+)?)$/);
          if (match) {
            const num = parseFloat(match[1]);
            if (!Number.isNaN(num)) {
              const resNum = await supabase
                .from("chapters")
                .select("*, series:series_id(id,slug,title,type)")
                .eq("series_id", seriesData.id)
                .eq("chapter_number", num)
                .order("created_at", { ascending: false })
                .limit(1);

              if (resNum.data && resNum.data.length > 0) {
                data = resNum.data[0];
              }
            }
          }
        }
      }

      if (!data && isDemoSeriesSlug(titleSlug)) {
        const demo = getDemoChapterFullData(titleSlug, chapterSlug);
        if (demo?.chapter) return demo.chapter;
      }

      if (!data) {
        throw new Error(
          `Chapter "${chapterSlug}" not found in series "${seriesData?.title || titleSlug}"`
        );
      }

      return data;
    },
    initialData: initialChapterData,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 20,
  });

  const isFutureScheduledChapter = Boolean(
    chapterQ.data?.scheduled_at &&
      new Date(chapterQ.data.scheduled_at).getTime() > Date.now()
  );
  const effectiveStaffBypass = Boolean(canManage && adminViewBypassed);

  const pagesQ = useQuery({
    queryKey: ["pages", chapterQ.data?.id, effectiveStaffBypass ? "staff" : "public"],
    queryFn: async () => {
      if (!chapterQ.data?.id) return [];
      if (isFutureScheduledChapter && !effectiveStaffBypass) {
        return [];
      }
      if (!isSupabaseConfigured() || isDemoSeriesId(chapterQ.data?.series?.id)) {
        const demo = getDemoChapterFullData(titleSlug, chapterSlug);
        return (demo?.pages ?? []).map((p) => ({
          ...p,
          image_url: resolveChapterImageUrl(p.image_url),
        }));
      }
      // Staff preview of a scheduled/private chapter uses server-authorized `private, no-store` API
      if (isFutureScheduledChapter && effectiveStaffBypass) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token) return [];
        const res = await fetch(`/api/chapters/${chapterQ.data.id}/reader-payload`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });
        if (!res.ok) return [];
        const payload = (await res.json()) as { pages?: any[] };
        return (payload.pages ?? []).map((p: any) => ({
          ...p,
          image_url: resolveChapterImageUrl(p.image_url),
        }));
      }
      const fullRes = await (supabase.from("chapter_pages") as any)
        .select("id,page_number,image_url,width,height,is_credit_page,content_sha256")
        .eq("chapter_id", chapterQ.data.id)
        .order("page_number");
      let rows = fullRes.data;
      if (fullRes.error) {
        const fb = await supabase
          .from("chapter_pages")
          .select("id,page_number,image_url,width,height")
          .eq("chapter_id", chapterQ.data.id)
          .order("page_number");
        if (fb.error) throw fb.error;
        rows = fb.data;
      }
      return (rows ?? []).map((p: any) => ({
        ...p,
        image_url: resolveChapterImageUrl(p.image_url),
      }));
    },
    enabled: Boolean(
      chapterQ.data?.id && (!isFutureScheduledChapter || effectiveStaffBypass)
    ),
    initialData:
      !isFutureScheduledChapter && initialPagesData && initialPagesData.length > 0
        ? initialPagesData.map((p) => ({
            ...p,
            image_url: resolveChapterImageUrl(p.image_url),
          }))
        : undefined,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
  });

  // Trigger at most ONE automatic refetch if SSR passed empty pages on a non-locked chapter
  const emptyRefetchedIdRef = useRef<string | null>(null);
  useEffect(() => {
    const cid = chapterQ.data?.id;
    if (
      cid &&
      (!isFutureScheduledChapter || effectiveStaffBypass) &&
      !pagesQ.isLoading &&
      !pagesQ.isFetching &&
      (!pagesQ.data || pagesQ.data.length === 0) &&
      emptyRefetchedIdRef.current !== cid
    ) {
      emptyRefetchedIdRef.current = cid;
      void pagesQ.refetch();
    }
  }, [
    chapterQ.data?.id,
    isFutureScheduledChapter,
    effectiveStaffBypass,
    pagesQ.data,
    pagesQ.isLoading,
    pagesQ.isFetching,
    pagesQ.refetch,
  ]);

  const activeScanlationGroup = chapterQ.data?.scanlation_group ?? null;

  const siblingsQ = useQuery({
    queryKey: ["chapter-siblings", chapterQ.data?.series?.id],
    queryFn: async () => {
      if (!isSupabaseConfigured() || isDemoSeriesId(chapterQ.data?.series?.id)) {
        const demo = getDemoChapterFullData(titleSlug, chapterSlug);
        return demo?.siblings ?? [];
      }
      const { data, error } = await supabase
        .from("chapters")
        .select("id,slug,chapter_number,title,scanlation_group")
        .eq("series_id", chapterQ.data!.series!.id)
        .in("status", ["published", "scheduled"])
        .order("chapter_number", { ascending: true });

      if (error) {
        throw error;
      }
      return data ?? [];
    },
    enabled: !!chapterQ.data?.series?.id,
    initialData: initialSiblingsData,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 20,
  });

  const alternateGroupsQ = useQuery({
    queryKey: ["chapter-alternate-groups", chapterQ.data?.series_id, chapterQ.data?.chapter_number],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chapters")
        .select("id,slug,scanlation_group,chapter_number")
        .eq("series_id", chapterQ.data!.series_id)
        .eq("chapter_number", chapterQ.data!.chapter_number)
        .in("status", ["published", "scheduled"])
        .order("scanlation_group", { ascending: true, nullsFirst: true });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!chapterQ.data?.series_id && chapterQ.data?.chapter_number != null,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 20,
  });

  const uniqueAlternateGroups = useMemo(() => {
    const list = alternateGroupsQ.data ?? [];
    const seen = new Set<string>();
    const res: typeof list = [];
    for (const item of list) {
      const canon = canonicalScanlationGroup(item.scanlation_group);
      if (!seen.has(canon)) {
        seen.add(canon);
        res.push(item);
      }
    }
    return res;
  }, [alternateGroupsQ.data]);

  useEffect(() => {
    if (chapterQ.data?.id) {
      setIsDownloaded(isChapterSavedOffline(chapterQ.data.id));
    }
  }, [chapterQ.data?.id]);

  const effectiveActiveChapter = useMemo(() => {
    if (settings.continuousScroll && activeStreamChapterId) {
      if (chapterQ.data?.id === activeStreamChapterId) return chapterQ.data;
      const found = appendedChapters.find((entry) => entry.chapter?.id === activeStreamChapterId);
      if (found?.chapter) return found.chapter;
    }
    return chapterQ.data;
  }, [settings.continuousScroll, activeStreamChapterId, chapterQ.data, appendedChapters]);

  const effectiveActivePages = useMemo(() => {
    if (settings.continuousScroll && activeStreamChapterId) {
      if (chapterQ.data?.id === activeStreamChapterId) return pagesQ.data || [];
      const found = appendedChapters.find((entry) => entry.chapter?.id === activeStreamChapterId);
      if (found?.pages) return found.pages;
    }
    return pagesQ.data || [];
  }, [settings.continuousScroll, activeStreamChapterId, chapterQ.data?.id, pagesQ.data, appendedChapters]);

  const activeChapterId = effectiveActiveChapter?.id as string | undefined;
  const activeSeriesId = (effectiveActiveChapter?.series_id ?? chapterQ.data?.series_id) as
    | string
    | undefined;

  const manifestReport = useMemo(
    () =>
      analyzeChapterManifest({
        chapterType: chapterQ.data?.chapter_type,
        novelContent: chapterQ.data?.novel_content,
        chapterStatus: chapterQ.data?.status,
        isSampleFlag: (chapterQ.data as any)?.is_sample,
        manifestStatus: (chapterQ.data as any)?.manifest_status,
        pages: pagesQ.data,
      }),
    [chapterQ.data, pagesQ.data]
  );

  const effectiveManifestReport = useMemo(
    () =>
      effectiveActiveChapter?.id === chapterQ.data?.id
        ? manifestReport
        : analyzeChapterManifest({
            chapterType: effectiveActiveChapter?.chapter_type,
            novelContent: effectiveActiveChapter?.novel_content,
            chapterStatus: effectiveActiveChapter?.status,
            isSampleFlag: (effectiveActiveChapter as any)?.is_sample,
            manifestStatus: (effectiveActiveChapter as any)?.manifest_status,
            pages: effectiveActivePages,
          }),
    [effectiveActiveChapter, effectiveActivePages, chapterQ.data?.id, manifestReport]
  );

  useEffect(() => {
    setActivePageIndex(0);
    setScrollPercent(0);
    setAppendedChapters([]);
    setLoadingNextContinuousSlug(null);
    setLockedNextContinuousChapter(null);
    setActiveStreamChapterId(chapterQ.data?.id ?? null);
    loadingContinuousSetRef.current.clear();
    visitedPagesRef.current = new Set([0]);
  }, [chapterQ.data?.id, chapterSlug]);

  useEffect(() => {
    visitedPagesRef.current.add(activePageIndex);
  }, [activePageIndex]);

  const handleDownload = async () => {
    if (!chapterQ.data || !pagesQ.data || pagesQ.data.length === 0) {
      toast.error("Chapter pages still loading. Please wait.");
      return;
    }
    if (!manifestReport.isEligibleForPaidDownload) {
      toast.error("Sample preview chapter cannot be packaged offline", {
        description:
          manifestReport.readerNotice ||
          "This chapter currently uses shared placeholder panels and awaits official scan uploads.",
      });
      return;
    }
    setIsDownloading(true);
    setDownloadProgress(0);
    try {
      await saveChapterOffline(chapterQ.data, pagesQ.data, (percent) => {
        setDownloadProgress(percent);
      });
      setIsDownloaded(true);
      toast.success("💾 Chapter Saved Offline!", {
        description: `All ${pagesQ.data.length} pages are ready for reading without internet.`,
      });
    } catch (err: any) {
      toast.error("Failed to save chapter offline", { description: err?.message });
    } finally {
      setIsDownloading(false);
    }
  };

  // Top-level Scroll Management on Chapter Change:
  // - New/Unvisited chapters: start cleanly from top (0)
  // - Previously visited chapters: resume from where the reader left off
  const activeChapterIdRef = useRef<string | null>(null);
  const activePageIndexLiveRef = useRef(0);
  useEffect(() => {
    activePageIndexLiveRef.current = activePageIndex;
  }, [activePageIndex]);

  const cloudChapterPosQ = useQuery({
    queryKey: ["chapter-cloud-position", user?.id, chapterQ.data?.id],
    enabled: Boolean(
      isSupabaseConfigured() &&
        user?.id &&
        chapterQ.data?.id &&
        !isDemoSeriesId(chapterQ.data?.series?.id || chapterQ.data?.series_id)
    ),
    staleTime: 10_000,
    queryFn: async () => {
      const full = await (supabase.from("reading_history") as any)
        .select("chapter_id,page_index,page_count,scroll_ratio,progress,updated_at")
        .eq("user_id", user!.id)
        .eq("chapter_id", chapterQ.data!.id)
        .maybeSingle();
      if (!full.error) return full.data ?? null;
      const legacy = await supabase
        .from("reading_history")
        .select("chapter_id,progress,updated_at")
        .eq("user_id", user!.id)
        .eq("chapter_id", chapterQ.data!.id)
        .maybeSingle();
      return legacy.data ?? null;
    },
  });

  useEffect(() => {
    if (!chapterQ.data?.id) return;
    const chId = chapterQ.data.id;

    if (activeChapterIdRef.current !== user?.id + ":" + chId) {
      activeChapterIdRef.current = user?.id + ":" + chId;

      const urlHasTarget =
        typeof window !== "undefined" &&
        (new URLSearchParams(window.location.search).has("p") ||
          new URLSearchParams(window.location.search).has("r"));
      const savedPos = getChapterReadingPosition(chId, user?.id ?? "guest");
      const hasProgress =
        urlHasTarget ||
        (savedPos &&
          ((savedPos.pageIndex != null && savedPos.pageIndex > 0) ||
            savedPos.scrollTop > 80 ||
            (savedPos.scrollRatio && savedPos.scrollRatio > 0.04)));

      if (!hasProgress) {
        // Immediate clean start from top
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        if (typeof document !== "undefined") {
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
        }
      }
    }
  }, [chapterQ.data?.id, chapterSlug, user?.id]);

  useChapterProof(
    effectiveManifestReport.isEligibleForProgression ? user?.id : undefined,
    effectiveActiveChapter?.id,
    activePageIndex,
    effectiveActivePages.length,
    effectiveActivePages[activePageIndex]?.id,
  );
  // Save local + cross-device reading position (strictly separate from verified Qi/completion credit)
  const lastCloudSyncRef = useRef<{ key: string; page: number; progress: number }>({
    key: "",
    page: -1,
    progress: -1,
  });
  useEffect(() => {
    const ch = effectiveActiveChapter ?? chapterQ.data;
    if (!ch?.id) return;
    const totalPages = effectiveActivePages.length > 0 ? effectiveActivePages.length : null;
    const readerKey = user?.id ?? "guest";
    const seriesMeta = ch.series ?? chapterQ.data?.series ?? null;
    const resolvedSeriesId = ch.series_id ?? chapterQ.data?.series_id;

    const computeScrollMetrics = () => {
      const activeBlock = document.querySelector(
        `[data-stream-chapter-block="${CSS.escape(String(ch.id))}"]`
      ) as HTMLElement | null;
      const docScrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
      let scrollRatio = 0;
      let scrollTop = docScrollTop;
      if (activeBlock) {
        const rect = activeBlock.getBoundingClientRect();
        const span = Math.max(1, rect.height - window.innerHeight * 0.5);
        scrollRatio = Math.max(0, Math.min(1, (-rect.top + window.innerHeight * 0.15) / span));
        scrollTop = Math.max(0, Math.round(-rect.top));
      } else {
        const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
        scrollRatio = scrollHeight > 0 ? Math.max(0, Math.min(1, docScrollTop / scrollHeight)) : 0;
      }
      const pIdx = Math.max(0, activePageIndexLiveRef.current);
      const pagePct =
        totalPages && totalPages > 1
          ? Math.min(100, Math.round(((pIdx + 1) / totalPages) * 100))
          : 0;
      const progress = Math.max(Math.round(scrollRatio * 100), pIdx > 0 ? pagePct : 0);
      return { scrollRatio, scrollTop, pIdx, progress };
    };

    const updateProgress = (forceCloud = false) => {
      const { scrollRatio, scrollTop, pIdx, progress } = computeScrollMetrics();

      if (progress >= 0) {
        const lastLocalProgress = parseInt(
          localStorage.getItem(`chapter-progress-${readerKey}:${ch.id}`) || "0",
          10
        );
        if (Math.abs(progress - lastLocalProgress) >= 2 || lastLocalProgress === 0) {
          localStorage.setItem(`chapter-progress-${readerKey}:${ch.id}`, progress.toString());
        }
      }

      // Persist local resume state once reader engages or enters chapter
      if (pIdx > 0 || scrollTop > 30 || progress >= 2 || forceCloud) {
        saveChapterReadingPosition(
          {
            chapterId: ch.id,
            chapterSlug: getCleanChapterSlug(ch) || chapterSlug,
            chapterNumber: Number(ch.chapter_number),
            chapterTitle: ch.title ?? null,
            seriesSlug,
            seriesId: resolvedSeriesId,
            seriesTitle: seriesMeta?.title ?? undefined,
            seriesCoverUrl: seriesMeta?.cover_url ?? null,
            seriesType: seriesMeta?.type ?? null,
            pageIndex: pIdx,
            pageCount: totalPages,
            scrollRatio,
            scrollTop,
            progress,
          },
          readerKey
        );
      }

      // Sync exact page + scroll ratio across devices without awarding completion credit
      if (
        user?.id &&
        resolvedSeriesId &&
        !isDemoSeriesId(resolvedSeriesId) &&
        (pIdx > 0 || progress >= 2)
      ) {
        const syncKey = `${user.id}:${ch.id}`;
        const prev = lastCloudSyncRef.current;
        const pageMoved = prev.key !== syncKey || prev.page !== pIdx;
        const pctMoved = prev.key !== syncKey || Math.abs(progress - prev.progress) >= 4;
        const crossedFinish = progress >= 96 && prev.progress < 96;
        if (forceCloud || pageMoved || pctMoved || crossedFinish) {
          lastCloudSyncRef.current = { key: syncKey, page: pIdx, progress };
          localStorage.setItem(`chapter-db-progress-${user.id}:${ch.id}`, progress.toString());
          void syncCloudReadingPosition({
            chapterId: ch.id,
            seriesId: resolvedSeriesId,
            pageIndex: pIdx,
            pageCount: totalPages,
            scrollRatio,
            progress,
            userId: user.id,
          }).then((ok) => {
            if (ok) {
              void qc.invalidateQueries({ queryKey: ["unified-personal-library", user.id] });
              void qc.invalidateQueries({ queryKey: ["home-reading-history", user.id] });
            }
          });
        }
      }
    };

    let progressTimeout: NodeJS.Timeout | undefined;
    const handleProgressUpdate = () => {
      if (progressTimeout) clearTimeout(progressTimeout);
      progressTimeout = setTimeout(() => updateProgress(false), 1800);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (progressTimeout) clearTimeout(progressTimeout);
        updateProgress(true);
      }
    };

    window.addEventListener("scroll", handleProgressUpdate, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (progressTimeout) clearTimeout(progressTimeout);
      window.removeEventListener("scroll", handleProgressUpdate);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      updateProgress(true);
    };
  }, [
    user,
    effectiveActiveChapter,
    effectiveActivePages.length,
    chapterQ.data,
    seriesSlug,
    chapterSlug,
    qc,
  ]);

  // Completion updates history. Only the verified reading checkpoint credits Qi.
  const completedRef = useRef<string | null>(null);
  const saveCompletion = useCallback(async () => {
    if (!user || !chapterQ.data || !manifestReport.isEligibleForProgression) return;
    const isImageChapter = chapterQ.data.chapter_type !== "novel";
    const totalPgs = pagesQ.data?.length ?? 0;
    if (isImageChapter && totalPgs > 1) {
      const minRequiredVisited = Math.min(totalPgs, Math.max(2, Math.ceil(totalPgs * 0.6)));
      if (visitedPagesRef.current.size < minRequiredVisited) {
        return;
      }
    }
    const chapterId = chapterQ.data.id;
    const key = user.id + ":" + chapterId;
    if (completedRef.current === key) return;
    completedRef.current = key;
    const { error } = await supabase.rpc("award_chapter_completion_xp", { _chapter_id: chapterId });
    if (error) {
      if (completedRef.current === key) completedRef.current = null;
      return;
    }
    for (const name of ["chapter-reader-counts", "read-chapters", "reading-history"]) {
      void qc.invalidateQueries({ queryKey: [name] });
    }
  }, [
    user,
    chapterQ.data,
    manifestReport.isEligibleForProgression,
    pagesQ.data?.length,
    settings.readingMode,
    settings.pageLayout,
    activePageIndex,
    qc,
  ]);

  useEffect(() => {
    if (!user || !chapterQ.data || !manifestReport.isEligibleForProgression) return;

    // IntersectionObserver strictly on the end-of-chapter anchor element in one-scroll vertical/novel modes
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              void saveCompletion();
            }
          }
        },
        { rootMargin: "0px 0px 50px 0px" }
      );

      const anchor = document.getElementById("chapter-bottom-completion-anchor");
      if (anchor) {
        observer.observe(anchor);
      }
    }

    return () => {
      if (observer) observer.disconnect();
    };
  }, [
    user,
    chapterQ.data,
    manifestReport.isEligibleForProgression,
    settings.readingMode,
    settings.pageLayout,
    pagesQ.data?.length,
    activePageIndex,
    saveCompletion,
  ]);


  useEffect(() => {
    const chId = chapterQ.data?.id;
    if (!chId) return;
    // Count each chapter view at most once per browser session
    const sessionKey = `vnr_viewed_ch_${chId}`;
    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, "1");
    } catch {
      // Private browsing can disable storage. Reading must still work.
    }
    supabase.rpc("increment_chapter_view", { _chapter_id: chId }).then(({ error }) => {
      if (error) {
        console.error("Failed to increment chapter view", error);
        return;
      }
      qc.invalidateQueries({ queryKey: ["chapter", chapterSlug] });
    });
  }, [chapterQ.data?.id, chapterSlug, qc]);

  const { prev, next } = useMemo(() => {
    const siblings = siblingsQ.data ?? [];
    const currentNum = chapterQ.data?.chapter_number;

    if (siblings.length === 0 || currentNum == null || isNaN(currentNum)) {
      const idx = siblings.findIndex((c) => c.slug === chapterSlug);
      const p = idx > 0 ? siblings[idx - 1] : null;
      const n = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;
      return { prev: p, next: n };
    }

    const normGroup = (g?: string | null) => normalizeScanlationGroup(g) || null;
    const currentGroup = normGroup(activeScanlationGroup);

    // Candidates strictly greater than current chapter number (never same chapter!)
    const greater = siblings.filter(
      (c) => typeof c.chapter_number === "number" && c.chapter_number > currentNum
    );
    // Candidates strictly lesser than current chapter number (never same chapter!)
    const lesser = siblings.filter(
      (c) => typeof c.chapter_number === "number" && c.chapter_number < currentNum
    );

    let nextChapter: (typeof siblings)[0] | null = null;
    if (greater.length > 0) {
      const minNextNum = Math.min(...greater.map((c) => c.chapter_number));
      const candidates = greater.filter((c) => c.chapter_number === minNextNum);
      // Prefer same scanlation group, fallback to first available
      nextChapter = candidates.find((c) => normGroup(c.scanlation_group) === currentGroup) ?? candidates[0];
    }

    let prevChapter: (typeof siblings)[0] | null = null;
    if (lesser.length > 0) {
      const maxPrevNum = Math.max(...lesser.map((c) => c.chapter_number));
      const candidates = lesser.filter((c) => c.chapter_number === maxPrevNum);
      // Prefer same scanlation group, fallback to first available
      prevChapter = candidates.find((c) => normGroup(c.scanlation_group) === currentGroup) ?? candidates[0];
    }

    return { prev: prevChapter, next: nextChapter };
  }, [siblingsQ.data, chapterQ.data?.chapter_number, chapterSlug, activeScanlationGroup]);

  // Clean deduplicated chapter list for drawer and top bar dropdown (one entry per chapter number)
  const navChapters = useMemo(() => {
    const raw = siblingsQ.data ?? [];
    if (raw.length === 0) return [];

    const normGroup = (g?: string | null) => normalizeScanlationGroup(g) || null;
    const currentGroup = normGroup(activeScanlationGroup);

    const map = new Map<number, (typeof raw)[0]>();
    const sorted = [...raw].sort((a, b) => a.chapter_number - b.chapter_number);

    for (const ch of sorted) {
      const existing = map.get(ch.chapter_number);
      if (!existing) {
        map.set(ch.chapter_number, ch);
        continue;
      }
      // Always keep the current chapter being read
      if (ch.slug === chapterSlug) {
        map.set(ch.chapter_number, ch);
        continue;
      }
      // Otherwise prefer active scanlation group
      if (existing.slug !== chapterSlug) {
        const existingMatches = normGroup(existing.scanlation_group) === currentGroup;
        const chMatches = normGroup(ch.scanlation_group) === currentGroup;
        if (!existingMatches && chMatches) {
          map.set(ch.chapter_number, ch);
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => a.chapter_number - b.chapter_number);
  }, [siblingsQ.data, chapterSlug, activeScanlationGroup]);

  // Defer next-chapter metadata + first-page image prefetch until near end of reading,
  // respecting Save-Data and slow connections.
  const prefetchedNextRef = useRef<string | null>(null);
  const pageCount = pagesQ.data?.length ?? 0;
  const nearEndOfChapter =
    pageCount > 0 && activePageIndex >= Math.max(0, pageCount - 3);
  useEffect(() => {
    if (!next || !chapterQ.data?.series?.id) return;
    const cleanNextSlug = getCleanChapterSlug(next);

    if (!nearEndOfChapter) return;

    // Prefetch Next.js page route bundle when reader nears chapter end
    try {
      router.prefetch(`/title/${seriesSlug}/${cleanNextSlug}`);
    } catch {
      // The page images below can still be prefetched without the route.
    }

    if (prefetchedNextRef.current === cleanNextSlug) return;

    let cancelled = false;
    let prefetchImg: HTMLImageElement | null = null;
    const triggerPrefetch = () => {
      if (cancelled || prefetchedNextRef.current === cleanNextSlug) return;
      prefetchedNextRef.current = cleanNextSlug;

      const nextChapterSlug = cleanNextSlug;
      const seriesData = chapterQ.data?.series;
      if (!seriesData) return;

      qc.prefetchQuery({
        queryKey: ["chapter", titleSlug, nextChapterSlug],
        queryFn: async () => {
          const { data, error } = await supabase
            .from("chapters")
            .select("*, series:series(id,slug,title,type)")
            .eq("slug", nextChapterSlug)
            .eq("series_id", seriesData.id)
            .maybeSingle();

          if (error) throw error;
          if (!data) throw new Error("Next chapter not found");

          if (data.chapter_type === "image") {
            qc.prefetchQuery({
              queryKey: ["pages", data.id],
              queryFn: async () => {
                const fullRes = await (supabase.from("chapter_pages") as any)
                  .select("id,page_number,image_url,width,height,is_credit_page,content_sha256")
                  .eq("chapter_id", data.id)
                  .order("page_number");
                let pageData = fullRes.data;
                if (fullRes.error) {
                  const fb = await supabase
                    .from("chapter_pages")
                    .select("id,page_number,image_url,width,height")
                    .eq("chapter_id", data.id)
                    .order("page_number");
                  if (fb.error) throw fb.error;
                  pageData = fb.data;
                }

                // Prefetch ONLY the first page image, skipping on Save-Data / slow networks
                const conn =
                  typeof navigator !== "undefined"
                    ? (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
                    : undefined;
                const skipImgPrefetch =
                  Boolean(settings.lowPowerMode) ||
                  settings.preloadMode === "none" ||
                  Boolean(conn?.saveData) ||
                  conn?.effectiveType === "slow-2g" ||
                  conn?.effectiveType === "2g" ||
                  conn?.effectiveType === "3g";

                if (!cancelled && !skipImgPrefetch && pageData?.[0]?.image_url && typeof window !== "undefined") {
                  const firstUrl = resolveChapterImageUrl(pageData[0].image_url);
                  if (firstUrl) {
                    const img = new window.Image();
                    (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = "low";
                    img.decoding = "async";
                    img.src = firstUrl;
                    prefetchImg = img;
                  }
                }

                return pageData ?? [];
              },
            });
          }

          return data;
        },
      });
    };

    const idleId =
      typeof window !== "undefined" && "requestIdleCallback" in window
        ? (window as unknown as { requestIdleCallback: (cb: () => void, opts: { timeout: number }) => number }).requestIdleCallback(triggerPrefetch, { timeout: 2500 })
        : setTimeout(triggerPrefetch, 1200);

    return () => {
      cancelled = true;
      if (prefetchImg && !prefetchImg.complete) {
        prefetchImg.src = "";
      }
      if (typeof window !== "undefined" && "cancelIdleCallback" in window && typeof idleId === "number") {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleId);
      } else {
        clearTimeout(idleId as ReturnType<typeof setTimeout>);
      }
    };
  }, [nearEndOfChapter, next, chapterQ.data, titleSlug, seriesSlug, qc, router]);

  // Keyboard navigation (Arrow keys for PC)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input/textarea
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (e.key === "ArrowLeft" && prev) {
        navigate({
          to: "/title/$titleSlug/$chapterSlug",
          params: { titleSlug: seriesSlug, chapterSlug: getCleanChapterSlug(prev) },
        });
      } else if (e.key === "ArrowRight" && next) {
        navigate({
          to: "/title/$titleSlug/$chapterSlug",
          params: { titleSlug: seriesSlug, chapterSlug: getCleanChapterSlug(next) },
        });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [prev, next, navigate, seriesSlug]);

  // Keep reader controls in the last scroll direction state:
  // scrolling down hides them, scrolling up shows them and leaves them visible.
  useEffect(() => {
    let ticking = false;

    const getScrollY = () => {
      if (isPseudoFullscreenRef.current && readerWrapperRef.current) {
        return readerWrapperRef.current.scrollTop;
      }
      return window.scrollY;
    };

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = getScrollY();
          const delta = currentScrollY - lastScrollYRef.current;

          if (currentScrollY <= 8) {
            setControlsVisible(true);
            setShowScrollTop(false);
          } else if (showChapters || showSpeedControl) {
            setControlsVisible(true);
            setShowScrollTop(currentScrollY > 300);
          } else if (Math.abs(delta) > 8) {
            const isScrollingUp = delta < 0;

            if (isScrollingUp) {
              setControlsVisible(true);
            } else {
              setControlsVisible(false);
            }

            setShowScrollTop(currentScrollY > 300 && isScrollingUp);
          }

          lastScrollYRef.current = currentScrollY;
          ticking = false;
        });
        ticking = true;
      }
    };

    lastScrollYRef.current = getScrollY();
    setControlsVisible(getScrollY() <= 8 || showChapters || showSpeedControl);
    setShowScrollTop(false);

    window.addEventListener("scroll", handleScroll, { passive: true });
    // Also listen on the wrapper for pseudo-fullscreen mode
    const wrapper = readerWrapperRef.current;
    if (wrapper) {
      wrapper.addEventListener("scroll", handleScroll, { passive: true });
    }
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (wrapper) {
        wrapper.removeEventListener("scroll", handleScroll);
      }
    };
  }, [showChapters, showSpeedControl]);

  // Fullscreen management — works on mobile (iOS Safari pseudo-fullscreen + Android native)
  const getNativeFullscreenElement = useCallback((): Element | null => {
    return (
      document.fullscreenElement ||
      (document as any).webkitFullscreenElement ||
      (document as any).mozFullScreenElement ||
      (document as any).msFullscreenElement ||
      null
    );
  }, []);

  const requestNativeFullscreen = useCallback(async (el: HTMLElement): Promise<boolean> => {
    try {
      if (el.requestFullscreen) {
        // navigationUI: 'hide' tells Android Chrome to hide ALL system UI (status + nav bars)
        await el.requestFullscreen({ navigationUI: "hide" } as any);
        return true;
      }
      if ((el as any).webkitRequestFullscreen) {
        (el as any).webkitRequestFullscreen();
        return true;
      }
      if ((el as any).mozRequestFullScreen) {
        (el as any).mozRequestFullScreen();
        return true;
      }
      if ((el as any).msRequestFullscreen) {
        (el as any).msRequestFullscreen();
        return true;
      }
    } catch {
      // Native fullscreen not available
    }
    return false;
  }, []);

  const exitNativeFullscreen = useCallback(async (): Promise<boolean> => {
    try {
      if (document.exitFullscreen) {
        await document.exitFullscreen();
        return true;
      }
      if ((document as any).webkitExitFullscreen) {
        (document as any).webkitExitFullscreen();
        return true;
      }
      if ((document as any).mozCancelFullScreen) {
        (document as any).mozCancelFullScreen();
        return true;
      }
      if ((document as any).msExitFullscreen) {
        (document as any).msExitFullscreen();
        return true;
      }
    } catch {
      // Native exit not available
    }
    return false;
  }, []);

  const enterPseudoFullscreen = useCallback(() => {
    savedScrollYRef.current = window.scrollY;
    isPseudoFullscreenRef.current = true;
    document.documentElement.classList.add("reader-pseudo-fullscreen");

    // Set theme-color to black so the status bar / notch area blends with the reader
    let themeMetaTag = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (themeMetaTag) {
      themeMetaTag.setAttribute("data-original-color", themeMetaTag.content);
      themeMetaTag.content = "#000000";
    } else {
      themeMetaTag = document.createElement("meta");
      themeMetaTag.name = "theme-color";
      themeMetaTag.content = "#000000";
      themeMetaTag.setAttribute("data-original-color", "");
      document.head.appendChild(themeMetaTag);
    }

    // Restore scroll position inside the pseudo-fullscreen wrapper
    requestAnimationFrame(() => {
      if (readerWrapperRef.current) {
        readerWrapperRef.current.scrollTop = savedScrollYRef.current;
      }
    });
    setIsFullscreen(true);
    toast.success("Fullscreen mode", { duration: 1200 });
  }, []);

  const exitPseudoFullscreen = useCallback(() => {
    const wrapperScrollTop = readerWrapperRef.current?.scrollTop ?? 0;
    document.documentElement.classList.remove("reader-pseudo-fullscreen");
    isPseudoFullscreenRef.current = false;

    // Restore original theme-color
    const themeMetaTag = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (themeMetaTag) {
      const original = themeMetaTag.getAttribute("data-original-color");
      if (original) {
        themeMetaTag.content = original;
      } else {
        themeMetaTag.remove();
      }
    }

    // Restore scroll position back to the main document
    requestAnimationFrame(() => {
      window.scrollTo(0, wrapperScrollTop);
    });
    setIsFullscreen(false);
  }, []);

  // Sync native fullscreen state changes (also handles Escape key exit)
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isNativeFs = !!getNativeFullscreenElement();
      if (!isNativeFs && !isPseudoFullscreenRef.current) {
        setIsFullscreen(false);
        // Restore theme-color when exiting native fullscreen
        const metaTag = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
        if (metaTag) {
          const original = metaTag.getAttribute("data-original-color");
          if (original) metaTag.content = original;
        }
      } else if (isNativeFs) {
        setIsFullscreen(true);
        // Set theme-color to black for native fullscreen (Android status bar blending)
        const metaTag = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
        if (metaTag) {
          if (!metaTag.hasAttribute("data-original-color")) {
            metaTag.setAttribute("data-original-color", metaTag.content);
          }
          metaTag.content = "#000000";
        }
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    document.addEventListener("mozfullscreenchange", handleFullscreenChange);
    document.addEventListener("MSFullscreenChange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      document.removeEventListener("mozfullscreenchange", handleFullscreenChange);
      document.removeEventListener("MSFullscreenChange", handleFullscreenChange);
    };
  }, [getNativeFullscreenElement]);

  // Cleanup pseudo-fullscreen on unmount (prevent stuck state when navigating)
  useEffect(() => {
    return () => {
      if (isPseudoFullscreenRef.current) {
        document.documentElement.classList.remove("reader-pseudo-fullscreen");
        isPseudoFullscreenRef.current = false;
        // Restore theme-color on unmount
        const metaTag = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
        if (metaTag) {
          const original = metaTag.getAttribute("data-original-color");
          if (original) {
            metaTag.content = original;
          }
        }
      }
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const currentNativeFs = getNativeFullscreenElement();
    const currentPseudoFs = isPseudoFullscreenRef.current;

    // --- EXIT ---
    if (currentNativeFs) {
      await exitNativeFullscreen();
      return;
    }
    if (currentPseudoFs) {
      exitPseudoFullscreen();
      return;
    }

    // --- ENTER ---
    // Try native fullscreen first (works on Android Chrome, desktop browsers)
    const nativeSuccess = await requestNativeFullscreen(document.documentElement);
    if (nativeSuccess) return;

    // Fallback to pseudo-fullscreen (iOS Safari, older browsers)
    enterPseudoFullscreen();
  }, [getNativeFullscreenElement, exitNativeFullscreen, requestNativeFullscreen, enterPseudoFullscreen, exitPseudoFullscreen]);

  const scrollToTop = () => {
    if (isPseudoFullscreenRef.current && readerWrapperRef.current) {
      readerWrapperRef.current.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const toggleAutoScroll = () => {
    setIsAutoScrolling(!isAutoScrolling);
  };

  // Auto-scroll effect (mobile only)
  useEffect(() => {
    if (!isAutoScrolling) {
      if (autoScrollIntervalRef.current) {
        clearInterval(autoScrollIntervalRef.current);
        autoScrollIntervalRef.current = null;
      }
      return;
    }

    // Only enable on mobile
    const isMobile = window.innerWidth < 768;
    if (!isMobile) {
      setIsAutoScrolling(false);
      return;
    }

    // Start hardware-synced 60/120fps auto-scrolling
    let lastTime = performance.now();
    let isRunning = true;

    const tick = (now: number) => {
      if (!isRunning) return;
      const delta = Math.min(now - lastTime, 64);
      lastTime = now;
      const pixels = (delta / 16.67) * autoScrollSpeed;

      // Scroll the correct container
      if (isPseudoFullscreenRef.current && readerWrapperRef.current) {
        readerWrapperRef.current.scrollBy(0, pixels);
        const el = readerWrapperRef.current;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10) {
          setIsAutoScrolling(false);
          return;
        }
      } else {
        window.scrollBy(0, pixels);
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 10) {
          setIsAutoScrolling(false);
          return;
        }
      }

      autoScrollIntervalRef.current = requestAnimationFrame(tick) as unknown as NodeJS.Timeout;
    };

    autoScrollIntervalRef.current = requestAnimationFrame(tick) as unknown as NodeJS.Timeout;

    return () => {
      isRunning = false;
      if (autoScrollIntervalRef.current) {
        cancelAnimationFrame(autoScrollIntervalRef.current as unknown as number);
        autoScrollIntervalRef.current = null;
      }
    };
  }, [isAutoScrolling, autoScrollSpeed]);

  // Next chapter candidate after the tail of the continuous scroll stream
  const nextAfterContinuousStream = useMemo(() => {
    if (!chapterQ.data || chapterQ.data.chapter_type === "novel") return null;
    const tailChapter =
      appendedChapters.length > 0
        ? appendedChapters[appendedChapters.length - 1].chapter
        : chapterQ.data;
    const tailNum = Number(tailChapter?.chapter_number);
    if (!Number.isFinite(tailNum) || navChapters.length === 0) return null;
    return (
      navChapters.find(
        (ch) => typeof ch.chapter_number === "number" && ch.chapter_number > tailNum
      ) ?? null
    );
  }, [chapterQ.data, appendedChapters, navChapters]);

  // Fetch & append the next chapter into the active vertical continuous scroll stream
  const loadNextContinuousChapter = useCallback(async () => {
    if (!settings.continuousScroll || !chapterQ.data || chapterQ.data.chapter_type === "novel") {
      return;
    }
    const candidate = nextAfterContinuousStream;
    if (!candidate) return;
    const nextSlug = getCleanChapterSlug(candidate);
    if (!nextSlug || loadingContinuousSetRef.current.has(nextSlug)) return;
    if (
      candidate.id === chapterQ.data.id ||
      appendedChapters.some((e) => e.chapter?.id === candidate.id)
    ) {
      return;
    }

    loadingContinuousSetRef.current.add(nextSlug);
    setLoadingNextContinuousSlug(nextSlug);
    try {
      let nextCh: any = null;
      let nextPages: any[] = [];

      if (
        !isSupabaseConfigured() ||
        isDemoSeriesId(chapterQ.data?.series?.id || chapterQ.data?.series_id)
      ) {
        const demo = getDemoChapterFullData(titleSlug, nextSlug);
        nextCh = demo?.chapter ?? null;
        nextPages = (demo?.pages ?? []).map((p: any) => ({
          ...p,
          image_url: resolveChapterImageUrl(p.image_url),
        }));
      } else {
        const seriesId = chapterQ.data.series?.id || chapterQ.data.series_id;
        nextCh = await qc.fetchQuery({
          queryKey: ["chapter", titleSlug, nextSlug],
          staleTime: 1000 * 60 * 5,
          queryFn: async () => {
            const byId = await supabase
              .from("chapters")
              .select("*, series:series_id(id,slug,title,type)")
              .eq("id", candidate.id)
              .maybeSingle();
            if (byId.data) return byId.data;
            const bySlug = await supabase
              .from("chapters")
              .select("*, series:series_id(id,slug,title,type)")
              .eq("series_id", seriesId)
              .eq("slug", candidate.slug)
              .maybeSingle();
            if (bySlug.error) throw bySlug.error;
            return bySlug.data;
          },
        });

        if (nextCh?.id) {
          // Respect scheduled hold for non-staff readers (never bypassable via client localStorage)
          if (
            nextCh.scheduled_at &&
            new Date(nextCh.scheduled_at) > new Date() &&
            !canManage
          ) {
            setLockedNextContinuousChapter(nextCh);
            return;
          }

          if (nextCh.chapter_type === "novel") {
            return;
          }

          nextPages = await qc.fetchQuery({
            queryKey: ["pages", nextCh.id],
            staleTime: 1000 * 60 * 5,
            queryFn: async () => {
              const fullRes = await (supabase.from("chapter_pages") as any)
                .select("id,page_number,image_url,width,height,is_credit_page,content_sha256")
                .eq("chapter_id", nextCh.id)
                .order("page_number");
              let pageRows = fullRes.data;
              if (fullRes.error) {
                const fb = await supabase
                  .from("chapter_pages")
                  .select("id,page_number,image_url,width,height")
                  .eq("chapter_id", nextCh.id)
                  .order("page_number");
                if (fb.error) throw fb.error;
                pageRows = fb.data;
              }
              return (pageRows ?? []).map((p: any) => ({
                ...p,
                image_url: resolveChapterImageUrl(p.image_url),
              }));
            },
          });
        }
      }

      if (nextCh && nextPages.length > 0) {
        setLockedNextContinuousChapter(null);
        setAppendedChapters((prevList) => {
          if (prevList.some((e) => e.chapter?.id === nextCh.id)) return prevList;
          return [...prevList, { chapter: nextCh, pages: nextPages }];
        });
      }
    } catch (err) {
      loadingContinuousSetRef.current.delete(nextSlug);
      console.warn("[ContinuousScroll] Could not append next chapter:", err);
    } finally {
      setLoadingNextContinuousSlug((cur) => (cur === nextSlug ? null : cur));
    }
  }, [
    settings.continuousScroll,
    settings.enable30MinHold,
    chapterQ.data,
    nextAfterContinuousStream,
    appendedChapters,
    titleSlug,
    qc,
    canManage,
  ]);

  // Synchronize URL bar, document title, view count & reading history as user scrolls across streamed chapters
  const handleActiveStreamChapterChange = useCallback(
    (streamCh: any, pageIdx: number) => {
      if (!streamCh?.id) return;
      setActiveStreamChapterId((prevId) => (prevId === streamCh.id ? prevId : streamCh.id));
      setActivePageIndex((prevIdx) => (prevIdx === pageIdx ? prevIdx : pageIdx));

      const targetCleanSlug = getCleanChapterSlug(streamCh);
      const targetPath = `/title/${seriesSlug}/${targetCleanSlug}`;
      if (typeof window !== "undefined" && window.location.pathname !== targetPath) {
        window.history.replaceState(window.history.state, "", targetPath + window.location.search);
        const sTitle = streamCh.series?.title || chapterQ.data?.series?.title || seriesSlug;
        document.title = `Read ${sTitle} Chapter ${streamCh.chapter_number} — MommyScans`;
      }

      // Count view once per session for each appended chapter entered
      if (
        streamCh.id !== chapterQ.data?.id &&
        isSupabaseConfigured() &&
        !viewedStreamChaptersRef.current.has(streamCh.id)
      ) {
        viewedStreamChaptersRef.current.add(streamCh.id);
        const sessionKey = `vnr_viewed_ch_${streamCh.id}`;
        let alreadyViewed = false;
        try {
          alreadyViewed = Boolean(sessionStorage.getItem(sessionKey));
          if (!alreadyViewed) sessionStorage.setItem(sessionKey, "1");
        } catch {}
        if (!alreadyViewed) {
          void supabase.rpc("increment_chapter_view", { _chapter_id: streamCh.id });
        }
      }

      // Persist reading history once reader passes midpoint of an appended chapter
      const streamEntry =
        streamCh.id === chapterQ.data?.id
          ? { chapter: chapterQ.data, pages: pagesQ.data || [] }
          : appendedChapters.find((e) => e.chapter?.id === streamCh.id);
      const totalPgs = Math.max(1, streamEntry?.pages?.length || 1);
      const pct = Math.min(100, Math.round(((pageIdx + 1) / totalPgs) * 100));
      if (user && streamCh.id !== chapterQ.data?.id && pct >= 50 && isSupabaseConfigured()) {
        const storageKey = `chapter-db-progress-${user.id}:${streamCh.id}`;
        const prevSaved = parseInt(localStorage.getItem(storageKey) || "-1", 10);
        if (prevSaved === -1 || pct - prevSaved >= 15 || (pct >= 95 && prevSaved < 95)) {
          localStorage.setItem(storageKey, String(pct));
          void supabase.from("reading_history").upsert(
            {
              user_id: user.id,
              series_id: streamCh.series_id || chapterQ.data?.series_id,
              chapter_id: streamCh.id,
              progress: pct,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id,chapter_id" } as any
          );
        }
      }
    },
    [seriesSlug, chapterQ.data, pagesQ.data, appendedChapters, user]
  );

  // Award verified completion XP for appended chapters when their end anchor is crossed
  const handleStreamChapterCompleted = useCallback(
    async (streamCh: any, streamPages: any[]) => {
      if (!user || !streamCh?.id || !isSupabaseConfigured()) return;
      if (streamCh.id === chapterQ.data?.id) {
        void saveCompletion();
        return;
      }
      const key = `${user.id}:${streamCh.id}`;
      if (completedStreamChaptersRef.current.has(key)) return;
      const report = analyzeChapterManifest({
        chapterType: streamCh.chapter_type,
        novelContent: streamCh.novel_content,
        chapterStatus: streamCh.status,
        isSampleFlag: streamCh.is_sample,
        manifestStatus: streamCh.manifest_status,
        pages: streamPages,
      });
      if (!report.isEligibleForProgression) return;
      completedStreamChaptersRef.current.add(key);
      const { error } = await supabase.rpc("award_chapter_completion_xp", {
        _chapter_id: streamCh.id,
      });
      if (error) {
        completedStreamChaptersRef.current.delete(key);
        return;
      }
      for (const name of ["chapter-reader-counts", "read-chapters", "reading-history"]) {
        void qc.invalidateQueries({ queryKey: [name] });
      }
    },
    [user, chapterQ.data?.id, saveCompletion, qc]
  );
  useEffect(() => {
    setCommentsRevealed(false);
    return () => {
      if (singleClickTimerRef.current != null) {
        window.clearTimeout(singleClickTimerRef.current);
        singleClickTimerRef.current = null;
      }
    };
  }, [activeChapterId]);

  // On-demand drawer metadata queries (only fire when Reader Settings drawer opens — 0 cost on load)
  const drawerMetaEnabled =
    atsuSettingsOpen &&
    Boolean(activeChapterId) &&
    isSupabaseConfigured() &&
    !isDemoSeriesId(activeSeriesId);

  const drawerCommentsCountQ = useQuery({
    queryKey: ["chapter-comments-count", activeChapterId],
    queryFn: async () => {
      if (!activeChapterId) return 0;
      const { count, error } = await supabase
        .from("comments")
        .select("*", { count: "exact", head: true })
        .eq("chapter_id", activeChapterId);
      if (error) return 0;
      return count ?? 0;
    },
    enabled: drawerMetaEnabled,
    staleTime: 1000 * 60 * 2,
  });

  const drawerReactionsQ = useQuery({
    queryKey: ["chapter-reactions", activeChapterId],
    queryFn: async () => {
      if (!activeChapterId) return {} as Record<string, number>;
      const { data, error } = await supabase
        .from("chapter_reactions")
        .select("reaction_type")
        .eq("chapter_id", activeChapterId);
      if (error) return {} as Record<string, number>;
      const counts: Record<string, number> = {};
      for (const row of data || []) {
        const k = (row as { reaction_type: string }).reaction_type;
        counts[k] = (counts[k] || 0) + 1;
      }
      return counts;
    },
    enabled: drawerMetaEnabled,
    staleTime: 1000 * 60,
  });

  const drawerUserReactionsQ = useQuery({
    queryKey: ["user-chapter-reactions", activeChapterId, user?.id],
    queryFn: async () => {
      if (!activeChapterId || !user?.id) return [] as string[];
      const { data, error } = await supabase
        .from("chapter_reactions")
        .select("reaction_type")
        .eq("chapter_id", activeChapterId)
        .eq("user_id", user.id);
      if (error) return [] as string[];
      return (data || []).map((r: { reaction_type: string }) => r.reaction_type);
    },
    enabled: drawerMetaEnabled && Boolean(user?.id),
    staleTime: 1000 * 60,
  });

  const drawerToggleLike = useMutation({
    mutationFn: async (hasLiked: boolean) => {
      if (!user || !activeChapterId) {
        throw new Error("Please sign in to like this chapter");
      }
      if (hasLiked) {
        const { error } = await supabase
          .from("chapter_reactions")
          .delete()
          .eq("chapter_id", activeChapterId)
          .eq("user_id", user.id)
          .eq("reaction_type", "heart");
        if (error) throw error;
      } else {
        const { error } = await supabase.from("chapter_reactions").insert({
          chapter_id: activeChapterId,
          user_id: user.id,
          reaction_type: "heart",
        });
        if (error) throw error;
      }
    },
    onSettled: () => {
      if (!activeChapterId) return;
      qc.invalidateQueries({ queryKey: ["chapter-reactions", activeChapterId] });
      qc.invalidateQueries({
        queryKey: ["user-chapter-reactions", activeChapterId, user?.id],
      });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not update chapter like");
    },
  });

  // Redirect stale /covers URLs to the series page (covers are no longer a chapter)
  useEffect(() => {
    if (chapterSlug === "covers") {
      navigate({ to: `/title/${titleSlug}` });
    }
  }, [chapterSlug, titleSlug, navigate]);

  if (chapterSlug === "covers") {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-muted-foreground">
        Redirecting…
      </div>
    );
  }

  if (chapterQ.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-muted-foreground">
        Loading chapter…
      </div>
    );
  }
  if (chapterQ.error) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-4 text-center">
        <div>
          <h1 className="text-2xl font-bold text-destructive">Error loading chapter</h1>
          <p className="mt-2 text-muted-foreground">{(chapterQ.error as Error).message}</p>
          <div className="mt-4 space-x-2">
            <Link to="/home" className="text-primary">
              Go home
            </Link>
            <span className="text-muted-foreground">•</span>
            <Link to="/title/$slug" params={{ slug: titleSlug }} className="text-primary">
              Back to series
            </Link>
          </div>
        </div>
      </div>
    );
  }
  if (!chapterQ.data) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-4 text-center">
        <div>
          <h1 className="text-2xl font-bold">Chapter not found</h1>
          <p className="mt-2 text-muted-foreground">
            Chapter "{chapterSlug}" was not found in series "{titleSlug}"
          </p>
          <div className="mt-4 space-x-2">
            <Link to="/home" className="text-primary">
              Go home
            </Link>
            <span className="text-muted-foreground">•</span>
            <Link to="/title/$slug" params={{ slug: titleSlug }} className="text-primary">
              Back to series
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const c = chapterQ.data;
  const hudChapter = effectiveActiveChapter || c;
  const isNovel = c.chapter_type === "novel";
  const currentChapterSeqIndex = navChapters.findIndex(
    (ch) =>
      ch.id === hudChapter.id ||
      Number(ch.chapter_number) === Number(hudChapter.chapter_number) ||
      getCleanChapterSlug(ch) === getCleanChapterSlug(hudChapter)
  );
  const hudPrevChapter =
    currentChapterSeqIndex > 0 ? navChapters[currentChapterSeqIndex - 1] : prev;
  const hudNextChapter =
    currentChapterSeqIndex >= 0 && currentChapterSeqIndex < navChapters.length - 1
      ? navChapters[currentChapterSeqIndex + 1]
      : next;
  const distinctSequenceTitle =
    currentChapterSeqIndex >= 0 && navChapters.length > 0
      ? `Chapter ${hudChapter.chapter_number} · ${currentChapterSeqIndex + 1} of ${navChapters.length} available`
      : `Chapter ${hudChapter.chapter_number}`;

  return (
    <div
      ref={readerWrapperRef}
      data-reader-canvas
      style={{
        backgroundColor: isNovel ? undefined : "var(--reader-canvas-bg)",
        touchAction: "pan-x pan-y",
      }}
      onPointerDownCapture={(e) => {
        if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
        readerPointerDownRef.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          time: performance.now(),
        };
      }}
      onPointerUpCapture={(e) => {
        if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
        const down = readerPointerDownRef.current;
        readerPointerDownRef.current = null;
        if (!down || down.id !== e.pointerId) return;
        const now = performance.now();
        const moveTol = Math.max(8, settings.wakeDistance ?? 22);
        if (now - down.time > 380 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > moveTol) {
          return;
        }
        if (isInteractiveReaderTarget(e.target)) return;

        // If Click Behavior is "settings", a single tap toggles Settings immediately (wrapped in startTransition for low INP)
        if (!isNovel && settings.clickBehavior === "settings") {
          lastReaderTouchTapRef.current = null;
          lastTouchDoubleTapAtRef.current = Date.now();
          cancelPendingPagedTapRef.current?.();
          startTransition(() => setAtsuSettingsOpen((v) => !v));
          return;
        }

        const prevTap = lastReaderTouchTapRef.current;
        if (
          prevTap &&
          now - prevTap.time <= 340 &&
          Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) <= Math.max(50, moveTol * 2.5)
        ) {
          lastReaderTouchTapRef.current = null;
          lastTouchDoubleTapAtRef.current = Date.now();
          if (singleClickTimerRef.current != null) {
            window.clearTimeout(singleClickTimerRef.current);
            singleClickTimerRef.current = null;
          }
          cancelPendingPagedTapRef.current?.();
          startTransition(() => {
            if (isNovel) setNovelSettingsOpen((v) => !v);
            else setAtsuSettingsOpen((v) => !v);
          });
        } else {
          lastReaderTouchTapRef.current = { x: e.clientX, y: e.clientY, time: now };
          if (
            !isNovel &&
            settings.clickBehavior === "scroll" &&
            settings.readingMode === "webtoon"
          ) {
            const tapY = e.clientY;
            if (singleClickTimerRef.current != null) {
              window.clearTimeout(singleClickTimerRef.current);
            }
            singleClickTimerRef.current = window.setTimeout(() => {
              singleClickTimerRef.current = null;
              const delta = Math.round(window.innerHeight * 0.72);
              window.scrollBy({
                top: tapY < window.innerHeight * 0.3 ? -delta : delta,
                behavior: "smooth",
              });
            }, 250);
          }
        }
      }}
      onClick={(e) => {
        if (Date.now() - lastTouchDoubleTapAtRef.current < 500) return;
        if (isInteractiveReaderTarget(e.target)) return;
        if (typeof window !== "undefined") {
          const sel = window.getSelection?.()?.toString().trim() || "";
          if (sel.length > 0) return;
        }
        if (isNovel) {
          startTransition(() => setNovelSettingsOpen((v) => !v));
          return;
        }
        if (settings.clickBehavior === "settings") {
          cancelPendingPagedTapRef.current?.();
          startTransition(() => setAtsuSettingsOpen((v) => !v));
          return;
        }
        if (settings.clickBehavior === "scroll") {
          const clickY = e.clientY;
          if (singleClickTimerRef.current != null) {
            window.clearTimeout(singleClickTimerRef.current);
          }
          singleClickTimerRef.current = window.setTimeout(() => {
            singleClickTimerRef.current = null;
            const delta = Math.round(window.innerHeight * 0.72);
            window.scrollBy({
              top: clickY < window.innerHeight * 0.3 ? -delta : delta,
              behavior: "smooth",
            });
          }, 240);
        }
      }}
      onDoubleClick={(e) => {
        if (Date.now() - lastTouchDoubleTapAtRef.current < 500) return;
        if (isInteractiveReaderTarget(e.target)) return;
        if (singleClickTimerRef.current != null) {
          window.clearTimeout(singleClickTimerRef.current);
          singleClickTimerRef.current = null;
        }
        cancelPendingPagedTapRef.current?.();
        if (!isNovel && typeof window !== "undefined") {
          window.getSelection?.()?.removeAllRanges();
        }
        startTransition(() => {
          if (isNovel) setNovelSettingsOpen((v) => !v);
          else setAtsuSettingsOpen((v) => !v);
        });
      }}
      className={`min-h-screen w-full max-w-full overflow-x-clip ${
        isNovel ? "bg-background" : ""
      } ${isFullscreen && isPseudoFullscreenRef.current ? "reader-fullscreen-wrapper" : ""} ${
        !isNovel && settings.hideCursorWhileReading && !atsuSettingsOpen
          ? "cursor-none"
          : ""
      }`}
    >
      {/* Screen-reader-only h1 for accessibility & SEO — zero visible chrome at top of screen */}
      <h1 className="sr-only">
        Read {c.series?.title ?? ""} {distinctSequenceTitle} Online Free
      </h1>



      {/* Admin Live Modals */}
      {canManage && c && (
        <>
          <LiveChapterModal
            isOpen={liveEditOpen}
            onClose={() => setLiveEditOpen(false)}
            mode="edit"
            seriesId={c.series_id}
            seriesSlug={seriesSlug}
            seriesTitle={c.series?.title || ""}
            seriesType={c.series?.type || (isNovel ? "novel" : "manga")}
            chapter={c}
            onSuccess={(updatedCh, action) => {
              if (action === "updated") {
                chapterQ.refetch();
                qc.invalidateQueries({ queryKey: ["chapter", slug, chapterSlug] });
                qc.invalidateQueries({ queryKey: ["chapters"] });
              }
            }}
          />

          <LiveChapterModal
            isOpen={liveCreateOpen}
            onClose={() => setLiveCreateOpen(false)}
            mode="create"
            seriesId={c.series_id}
            seriesSlug={seriesSlug}
            seriesTitle={c.series?.title || ""}
            seriesType={c.series?.type || (isNovel ? "novel" : "manga")}
            initialChapterNumber={c.chapter_number + 1}
            onSuccess={() => {
              qc.invalidateQueries({ queryKey: ["chapter"] });
              qc.invalidateQueries({ queryKey: ["chapters"] });
              siblingsQ.refetch();
            }}
          />
        </>
      )}

      {/* Main content */}
      <div className="w-full max-w-full">
        <div className="w-full max-w-full">
          {c.scheduled_at && new Date(c.scheduled_at) > new Date() && !(canManage && adminViewBypassed) ? (
            <ScheduledChapterUnlockView
              chapter={c}
              seriesSlug={seriesSlug}
              onViewAsAdmin={() => handleViewAsAdmin(c.id, c.chapter_number)}
              onUnlock={() => {
                qc.invalidateQueries({ queryKey: ["pages", c.id] });
                qc.invalidateQueries({ queryKey: ["chapter", slug, chapterSlug] });
                qc.invalidateQueries({ queryKey: ["chapters"] });
              }}
            />
          ) : (
            <>
              {c.scheduled_at && new Date(c.scheduled_at) > new Date() && canManage && adminViewBypassed && (
                <div className="mb-3 flex items-center gap-2.5 rounded-lg border border-amber-500/40 bg-amber-950/90 px-4 py-2.5 text-xs shadow-lg text-amber-300">
                  <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    <strong>Viewing as Staff:</strong> Chapter {c.chapter_number} is currently on hold for regular readers until{" "}
                    {new Date(c.scheduled_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. Private preview loaded without CDN caching.
                  </span>
                </div>
              )}
              {isNovel ? (
            <NovelView
              content={c.novel_content ?? ""}
              chapterId={c.id}
              seriesId={c.series_id}
              hasPrev={!!prev}
              hasNext={!!next}
              onPrev={() =>
                prev &&
                navigate({
                  to: "/title/$titleSlug/$chapterSlug",
                  params: { titleSlug: seriesSlug, chapterSlug: getCleanChapterSlug(prev) },
                })
              }
              onNext={() => {
                saveCompletion();
                if (next) {
                  navigate({
                    to: "/title/$titleSlug/$chapterSlug",
                    params: { titleSlug: seriesSlug, chapterSlug: getCleanChapterSlug(next) },
                  });
                }
              }}
              seriesSlug={seriesSlug}
              seriesTitle={c.series?.title ?? ""}
              seriesCoverUrl={c.series?.cover_url ?? null}
              seriesType={c.series?.type ?? null}
              cloudPosition={cloudChapterPosQ.data ?? null}
              chapterNumber={c.chapter_number}
              chapterTitle={c.title}
              chapterSlug={getCleanChapterSlug(c)}
              illustrations={pagesQ.data?.map((p: any) => p.image_url) ?? []}
              allChapters={navChapters}
              settingsOpen={novelSettingsOpen}
              onSettingsOpenChange={setNovelSettingsOpen}
            />
          ) : (
            <ImageView
              pages={pagesQ.data}
              loading={pagesQ.isLoading}
              onRefresh={() => pagesQ.refetch()}
              chapterId={c.id}
              primaryChapter={c}
              seriesId={c.series_id}
              hasPrev={!!prev}
              hasNext={!!next}
              prevChapter={prev}
              nextChapter={next}
              onPrev={() =>
                prev &&
                navigate({
                  to: "/title/$titleSlug/$chapterSlug",
                  params: { titleSlug: seriesSlug, chapterSlug: getCleanChapterSlug(prev) },
                })
              }
              onNext={() => {
                saveCompletion();
                if (next) {
                  navigate({
                    to: "/title/$titleSlug/$chapterSlug",
                    params: { titleSlug: seriesSlug, chapterSlug: getCleanChapterSlug(next) },
                  });
                }
              }}
              seriesSlug={seriesSlug}
              seriesTitle={c.series?.title ?? ""}
              seriesCoverUrl={c.series?.cover_url ?? null}
              seriesType={c.series?.type ?? null}
              cloudPosition={cloudChapterPosQ.data ?? null}
              chapterNumber={c.chapter_number}
              chapterSlug={getCleanChapterSlug(c)}
              activePageIndex={activePageIndex}
              onActivePageChange={setActivePageIndex}
              commentsRevealed={commentsRevealed}
              onRevealComments={() => setCommentsRevealed(true)}
              appendedChapters={appendedChapters}
              nextAfterStream={nextAfterContinuousStream}
              loadingNextContinuousSlug={loadingNextContinuousSlug}
              lockedNextContinuousChapter={lockedNextContinuousChapter}
              activeStreamChapterId={hudChapter.id}
              onLoadNextContinuous={loadNextContinuousChapter}
              onActiveStreamChapterChange={handleActiveStreamChapterChange}
              onStreamChapterCompleted={handleStreamChapterCompleted}
              registerCancelPagedTap={(fn) => {
                cancelPendingPagedTapRef.current = fn;
              }}
              registerOpenCaptureCurrentPage={(fn) => {
                openCaptureCurrentPageRef.current = fn;
              }}
            />
          )}
          {manifestReport.status !== "ready" && !settings.focusMode && (
            <div
              role="status"
              data-reader-interactive="true"
              data-testid="chapter-manifest-banner"
              className="mx-auto my-4 max-w-3xl px-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-100">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="shrink-0 rounded-full border border-amber-400/45 bg-amber-500/20 px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-amber-200">
                    {manifestReport.badgeLabel || "Sample Preview"}
                  </span>
                  <span className="leading-snug text-amber-100/90">
                    {manifestReport.readerNotice}
                  </span>
                </div>
                {canManage && (
                  <NextLink
                    href={`/admin/upload?series=${encodeURIComponent(seriesSlug)}`}
                    className="shrink-0 rounded-lg border border-amber-300/35 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 text-[11px] font-semibold text-amber-100 transition-colors"
                  >
                    Upload Real Scans →
                  </NextLink>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  </div>

      {/* Lightweight inline 2px progress hairline — zero AtsuReaderHud JS loaded until opened */}
      {!isNovel && !settings.focusMode && settings.showProgressBar && !atsuSettingsOpen && !settings.controlBarEnabled && (
        <div
          aria-hidden="true"
          data-no-snow
          className={`pointer-events-none fixed z-40 bg-black/20 ${
            settings.hideControls ? "opacity-20" : "opacity-85"
          } ${
            settings.progressBarEdge === "left"
              ? "inset-y-0 left-0 w-[2px]"
              : settings.progressBarEdge === "right"
                ? "inset-y-0 right-0 w-[2px]"
                : "inset-x-0 bottom-0 h-[2px]"
          }`}
        >
          <div
            className="bg-primary"
            style={
              settings.progressBarEdge === "left" || settings.progressBarEdge === "right"
                ? { height: `${Math.max(0, Math.min(100, Math.round(scrollPercent)))}%`, width: "100%" }
                : { width: `${Math.max(0, Math.min(100, Math.round(scrollPercent)))}%`, height: "100%" }
            }
          />
        </div>
      )}

      {/* Unified atsu.moe In-Reader Settings Drawer (Lazy-loaded on first tap or when control bar enabled) */}
      {!isNovel && (
        <>
          {(atsuSettingsOpen || settings.controlBarEnabled) && (
          <AtsuReaderHud
            open={atsuSettingsOpen}
            onOpenChange={setAtsuSettingsOpen}
            seriesSlug={seriesSlug}
            seriesTitle={c.series?.title ?? ""}
            chapterNumber={hudChapter.chapter_number}
            totalChapters={navChapters.length}
            currentChapterIndex={currentChapterSeqIndex}
            allChapters={navChapters}
            currentChapterSlug={getCleanChapterSlug(hudChapter)}
            onSelectChapter={(targetChSlug) =>
              navigate({
                to: "/title/$titleSlug/$chapterSlug",
                params: { titleSlug: seriesSlug, chapterSlug: getCleanChapterSlug(targetChSlug) },
              })
            }
            hasPrev={!!hudPrevChapter}
            hasNext={!!hudNextChapter}
            onPrevChapter={() =>
              hudPrevChapter &&
              navigate({
                to: "/title/$titleSlug/$chapterSlug",
                params: {
                  titleSlug: seriesSlug,
                  chapterSlug: getCleanChapterSlug(hudPrevChapter),
                },
              })
            }
            onNextChapter={() => {
              void handleStreamChapterCompleted(hudChapter, effectiveActivePages);
              if (hudNextChapter) {
                navigate({
                  to: "/title/$titleSlug/$chapterSlug",
                  params: {
                    titleSlug: seriesSlug,
                    chapterSlug: getCleanChapterSlug(hudNextChapter),
                  },
                });
              }
            }}
            pages={effectiveActivePages}
            activePageIndex={activePageIndex}
            onSelectPage={(idx) => {
              setActivePageIndex(idx);
              const streamEl =
                document.getElementById(`stream-ch-${hudChapter.id}-page-${idx}`) ||
                document.getElementById(`chapter-page-${idx}`);
              if (streamEl) streamEl.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            scrollPercent={scrollPercent}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            onOpenChapters={() => setShowChapters((s) => !s)}
            onReloadPages={() => {
              pagesQ.refetch();
              toast.info("Reloading chapter pages…", { duration: 1200 });
            }}
            isDownloading={isDownloading}
            downloadProgress={downloadProgress}
            isDownloaded={isDownloaded}
            onDownload={handleDownload}
            canManage={canManage}
            onLiveEdit={() => setLiveEditOpen(true)}
            onLiveCreate={() => setLiveCreateOpen(true)}
            scanlationGroup={
              c.scanlation_group
                ? normalizeScanlationGroup(c.scanlation_group)
                : "MommyScans Official"
            }
            commentsCount={drawerCommentsCountQ.data}
            onJumpToComments={() => {
              if (settings.focusMode) updateSettings({ focusMode: false });
              if (settings.commentsDisplayMode === "hidden") {
                updateSettings({ commentsDisplayMode: "visible" });
              }
              setCommentsRevealed(true);
              window.setTimeout(() => {
                const target =
                  document.getElementById("comments-section") ||
                  document.getElementById("chapter-bottom-completion-anchor");
                target?.scrollIntoView({ behavior: "smooth", block: "start" });
              }, 80);
            }}
            likeCount={drawerReactionsQ.data?.["heart"] || 0}
            isLiked={Boolean(drawerUserReactionsQ.data?.includes("heart"))}
            onToggleLike={() => {
              if (!user) {
                toast.error("Please sign in to like this chapter");
                return;
              }
              const liked = Boolean(drawerUserReactionsQ.data?.includes("heart"));
              drawerToggleLike.mutate(liked);
            }}
            onCaptureCurrentPage={() => {
              openCaptureCurrentPageRef.current?.();
            }}
          />
          )}

          {/* Quick Chapters Drawer triggered from Reader Settings */}
          {showChapters && (
            <div
              data-reader-overlay
              data-no-snow
              className="fixed inset-x-3 bottom-6 md:inset-x-auto md:bottom-auto md:right-6 md:top-16 z-[96] md:w-80 max-h-[65vh] md:max-h-[70vh] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] shadow-2xl"
            >
              <div className="sticky top-0 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-1)]/98 px-4 py-3">
                <span className="text-sm font-bold text-foreground">Chapters ({navChapters.length})</span>
                <button
                  type="button"
                  onClick={() => setShowChapters(false)}
                  className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer"
                  aria-label="Close chapters list"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div data-lenis-prevent className="max-h-[calc(65vh-3.5rem)] md:max-h-[calc(70vh-3.5rem)] overflow-y-auto p-2.5 space-y-1">
                {navChapters.map((ch) => {
                  const cleanChSlug = getCleanChapterSlug(ch);
                  const isCurrent = cleanChSlug === getCleanChapterSlug(chapterSlug);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        navigate({
                          to: "/title/$titleSlug/$chapterSlug",
                          params: { titleSlug: seriesSlug, chapterSlug: cleanChSlug },
                        });
                        setShowChapters(false);
                      }}
                      className={`w-full rounded-xl px-3 py-2 text-left type-chapter cursor-pointer transition-colors ${
                        isCurrent
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground"
                      }`}
                    >
                      Chapter {ch.chapter_number}
                      {ch.title ? `: ${ch.title}` : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Auto-scroll Speed Control - Mobile only (only when actively auto-scrolling) */}
      {isAutoScrolling && (
        <div data-reader-overlay className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-1/2 z-40 -translate-x-1/2 rounded-full bg-background px-4 py-2 shadow-lg md:hidden">
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">Speed:</span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0"
                onClick={() => setAutoScrollSpeed((prev) => Math.max(1, prev - 0.5))}
                disabled={autoScrollSpeed <= 1}
              >
                -
              </Button>
              <span className="min-w-[3ch] text-center text-sm font-medium">
                {autoScrollSpeed.toFixed(1)}x
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0"
                onClick={() => setAutoScrollSpeed((prev) => Math.min(10, prev + 0.5))}
                disabled={autoScrollSpeed >= 10}
              >
                +
              </Button>
            </div>
            <div className="h-6 w-px bg-border"></div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={toggleAutoScroll}
              title="Pause Auto-scroll"
            >
              <Pause className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ReaderTopBar({
  title,
  seriesTitle,
  seriesSlug,
  isNovel,
  allChapters,
  currentChapterSlug,
  alternateGroups,
  currentGroup,
  currentFilter,
  onCycleFilter,
  focusMode,
  onToggleFocusMode,
  isDownloading,
  downloadProgress,
  isDownloaded,
  onDownload,
  isSampleChapter,
  canManage,
  onLiveEdit,
  onLiveCreate,
  onOpenSettings,
}: {
  title: string;
  seriesTitle: string;
  seriesSlug: string;
  isNovel: boolean;
  allChapters: Array<{ id: string; slug: string; chapter_number: number }>;
  currentChapterSlug: string;
  alternateGroups: Array<{
    id: string;
    slug: string;
    scanlation_group: string | null;
    chapter_number: number;
  }>;
  currentGroup: string | null;
  currentFilter?: string;
  onCycleFilter?: () => void;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  isDownloading?: boolean;
  downloadProgress?: number;
  isDownloaded?: boolean;
  onDownload?: () => void;
  isSampleChapter?: boolean;
  canManage?: boolean;
  onLiveEdit?: () => void;
  onLiveCreate?: () => void;
  onOpenSettings?: () => void;
}) {
  const navigate = useNavigate();
  const showGroupSwitcher = alternateGroups.length > 1;

  return (
    <header
      data-reader-topbar
      data-no-snow
      className="sticky top-0 z-30 w-full border-b border-border/60 bg-background/95 backdrop-blur-md"
    >
      <div className="w-full max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 py-2 sm:py-2.5">
        <Link
          to="/title/$slug"
          params={{ slug: seriesSlug }}
          className="flex min-w-0 flex-1 items-center gap-2 text-sm hover:opacity-85 transition-opacity sm:max-w-sm md:max-w-md"
        >
          <ArrowLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <div className="truncate font-semibold type-control text-foreground">
              {seriesTitle}
            </div>
            <div className="truncate type-meta text-muted-foreground tabular-nums">{title}</div>
            {/* Screen-reader-only h1 tag for absolute SEO compliance and hierarchy */}
            <h1 className="sr-only">
              Read {seriesTitle} {title.includes("Ch. ") ? `Chapter ${title.replace("Ch. ", "")}` : title} Online Free
            </h1>
          </div>
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Quick Search Shortcut (Desktop/Tablet) */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("open-global-search"))}
            title="Search (Ctrl+K)"
            aria-label="Open search"
            className="hidden sm:grid h-9 w-9 place-items-center rounded-lg border border-border/60 bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)] text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
          >
            <Search className="h-3.5 w-3.5" />
          </button>

          {/* Focus Mode Toggle */}
          {onToggleFocusMode && (
            <button
              type="button"
              onClick={onToggleFocusMode}
              title={focusMode ? "Exit Focus Mode (Z)" : "Focus Mode — hide clutter & comments (Z)"}
              aria-label={focusMode ? "Exit Focus Mode" : "Enable Focus Mode"}
              aria-pressed={Boolean(focusMode)}
              className={`flex items-center justify-center gap-1.5 text-xs h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                focusMode
                  ? "border-emerald-500/50 bg-emerald-950/35 text-emerald-300"
                  : "border-border/60 bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)] text-muted-foreground hover:text-foreground"
              }`}
            >
              {focusMode ? (
                <EyeOff className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Eye className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="hidden md:inline text-xs font-medium">
                {focusMode ? "Focused" : "Focus"}
              </span>
            </button>
          )}

          {/* Eye Comfort Filter Quick Cycle (Desktop — also in Settings → Filters) */}
          {onCycleFilter && (
            <button
              type="button"
              onClick={onCycleFilter}
              title={`Eye Comfort Filter: ${currentFilter?.toUpperCase()}`}
              aria-label={`Eye comfort filter: ${currentFilter}`}
              className="hidden md:flex items-center justify-center gap-1.5 text-xs h-9 px-2.5 rounded-lg border border-border/60 bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)] text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
            >
              <SunMoon className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="capitalize text-xs font-medium">{currentFilter}</span>
            </button>
          )}

          {/* Offline Download Button (Tablet/Desktop) */}
          {!isNovel && onDownload && (
            <button
              type="button"
              onClick={onDownload}
              disabled={isDownloading || isDownloaded}
              title={
                isDownloaded
                  ? "Saved Offline"
                  : isSampleChapter
                    ? "Sample Preview — official scans required for offline download"
                    : "Save Chapter Offline"
              }
              aria-label={isDownloaded ? "Saved Offline" : "Save Chapter Offline"}
              className={`hidden sm:flex items-center justify-center gap-1.5 text-xs h-9 px-2.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                isDownloaded
                  ? "border-emerald-500/50 bg-emerald-950/30 text-emerald-400"
                  : isSampleChapter
                    ? "border-amber-500/35 bg-amber-950/20 text-amber-300/80"
                    : "border-border/60 bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)] text-muted-foreground hover:text-foreground"
              }`}
            >
              {isDownloading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />
                  <span className="text-xs font-mono">{downloadProgress}%</span>
                </>
              ) : isDownloaded ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span className="hidden lg:inline text-xs font-medium">Offline</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden lg:inline text-xs font-medium">Save</span>
                </>
              )}
            </button>
          )}

          {showGroupSwitcher && (
            <Select
              value={getCleanChapterSlug(currentChapterSlug)}
              onValueChange={(slug) =>
                navigate({
                  to: "/title/$titleSlug/$chapterSlug",
                  params: { titleSlug: seriesSlug, chapterSlug: getCleanChapterSlug(slug) },
                })
              }
            >
              <SelectTrigger className="w-[82px] sm:w-[130px] text-xs h-8 sm:h-9 px-2 shrink-0">
                <SelectValue placeholder="Group" />
              </SelectTrigger>
              <SelectContent>
                {alternateGroups.map((ch) => (
                  <SelectItem key={ch.id} value={getCleanChapterSlug(ch)}>
                    {canonicalScanlationGroup(ch.scanlation_group) || "Default"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {!showGroupSwitcher && currentGroup && (
            <span className="hidden text-xs text-muted-foreground lg:inline">{currentGroup}</span>
          )}
          {allChapters.length > 0 && (
            <Select
              value={getCleanChapterSlug(currentChapterSlug)}
              onValueChange={(slug) =>
                navigate({
                  to: "/title/$titleSlug/$chapterSlug",
                  params: { titleSlug: seriesSlug, chapterSlug: getCleanChapterSlug(slug) },
                })
              }
            >
              <SelectTrigger className="w-[96px] min-[400px]:w-[108px] sm:w-[148px] md:w-[164px] text-xs h-8 sm:h-9 px-2 sm:px-2.5 shrink-0">
                <List className="mr-1 h-3.5 w-3.5 shrink-0 text-muted-foreground hidden sm:inline-block" />
                <SelectValue placeholder="Chapter" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {allChapters.map((ch) => (
                  <SelectItem key={ch.id} value={getCleanChapterSlug(ch)} className="text-xs">
                    <span className="sm:hidden">Ch. {ch.chapter_number}</span>
                    <span className="hidden sm:inline">Chapter {ch.chapter_number}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {/* Reader Settings Drawer Trigger */}
          {!isNovel && onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              title="Reader Settings (S)"
              aria-label="Open reader settings"
              className="flex items-center justify-center gap-1.5 text-xs h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] hover:bg-primary hover:text-primary-foreground text-foreground transition-colors cursor-pointer shrink-0"
            >
              <Settings className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline text-xs font-semibold">Settings</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

function ScheduledChapterUnlockView({
  chapter,
  seriesSlug,
  onUnlock,
  onViewAsAdmin,
}: {
  chapter: any;
  seriesSlug: string;
  onUnlock: () => void;
  onViewAsAdmin?: () => void;
}) {
  const { isAdmin, isMod, isUploader } = useIsAdmin();
  const canManage = isAdmin || isMod || isUploader;
  const [isVerifyingAdmin, setIsVerifyingAdmin] = useState(false);
  const [timeLeft, setTimeLeft] = useState<{ hours: number; minutes: number; seconds: number } | null>(null);
  const targetDate = useMemo(() => new Date(chapter.scheduled_at), [chapter.scheduled_at]);

  const handleAdminVerificationAndView = async () => {
    setIsVerifyingAdmin(true);
    try {
      const { data: authData, error: authErr } = await supabase.auth.getUser();
      if (authErr || !authData.user) {
        toast.error("Access denied: Please sign in with an administrator or staff account.");
        return;
      }

      // Query roles from user_roles table
      const { data: rolesData, error: rolesError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", authData.user.id);

      if (rolesError) {
        throw rolesError;
      }

      const roles = (rolesData ?? []).map((r: any) => r.role);
      const isStaff =
        isAdmin ||
        isMod ||
        isUploader ||
        roles.includes("admin") ||
        roles.includes("moderator") ||
        roles.includes("uploader");

      if (!isStaff) {
        toast.error("Access denied: You do not have administrator or staff permissions.");
        return;
      }

      toast.success("Administrator verified! Opening chapter reader...");
      if (typeof window !== "undefined") {
        sessionStorage.setItem(`admin-view-${chapter.id}`, "true");
      }
      onViewAsAdmin?.();
    } catch (err: any) {
      toast.error(`Verification error: ${err.message || "Failed to verify administrator status"}`);
    } finally {
      setIsVerifyingAdmin(false);
    }
  };

  useEffect(() => {
    const updateCountdown = () => {
      const now = Date.now();
      const diff = targetDate.getTime() - now;
      if (diff <= 0) {
        setTimeLeft({ hours: 0, minutes: 0, seconds: 0 });
        onUnlock();
        return;
      }
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setTimeLeft({ hours, minutes, seconds });
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [targetDate, onUnlock]);

  const sourceUrl = chapter.source_url;
  const getScanGroupName = () => {
    if (chapter.scanlation_group && chapter.scanlation_group.trim()) {
      return canonicalScanlationGroup(chapter.scanlation_group.trim());
    }
    if ((chapter as any).source_site && (chapter as any).source_site.trim()) {
      return canonicalSourceSite((chapter as any).source_site.trim());
    }
    if (chapter.source_url) {
      try {
        const detected = detectImportSource(chapter.source_url);
        if (detected.scanlationGroup) return detected.scanlationGroup;
        const hostname = new URL(chapter.source_url).hostname.replace(/^www\./, "");
        const main = hostname.split(".")[0];
        if (main && main.toLowerCase().includes("hive")) return "Hive Toons";
        if (main && main.toLowerCase().includes("qi")) return "Qi Scans";
        if (main && main.toLowerCase().includes("asura")) return "Asura Scans";
        if (main && main.toLowerCase().includes("flame")) return "Flame Comics";
        if (main && main.toLowerCase().includes("reaper")) return "Reaper Scans";
        if (main) return main.charAt(0).toUpperCase() + main.slice(1);
      } catch {
        return "Official Scans Source";
      }
    }
    return "Official Scans Source";
  };
  const sourceName = getScanGroupName();

  return (
    <div className="flex min-h-[65vh] items-center justify-center px-4 py-12">
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-b from-card/95 via-card/75 to-background/95 p-6 sm:p-8 text-center shadow-2xl backdrop-blur-xl">
        {/* Glow backdrop */}
        <div className="absolute -top-20 left-1/2 -translate-x-1/2 h-44 w-44 rounded-full bg-amber-500/20 blur-3xl pointer-events-none" />

        {/* Lock Icon */}
        <div className="relative mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 shadow-inner animate-pulse">
          <Lock className="h-8 w-8" />
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-bold text-amber-300">
          <Clock className="h-3.5 w-3.5" />
          30-Minute Early Access Hold
        </span>

        <h2 className="mt-4 text-2xl sm:text-3xl font-black tracking-tight text-white">
          Chapter {chapter.chapter_number} Unlocks Soon!
        </h2>

        <p className="mt-2 text-sm text-neutral-300 leading-relaxed">
          This newly imported chapter has a 30-minute early-access hold on MommyScans before unlocking for free.
        </p>

        {/* Live Timer Box */}
        <div className="mt-5 flex items-center justify-center gap-3">
          {(timeLeft?.hours ?? 0) > 0 && (
            <>
              <div className="flex flex-col items-center rounded-xl bg-background/90 border border-amber-500/40 px-4 py-2 min-w-[70px]">
                <span className="font-mono text-2xl font-black text-amber-300">
                  {String(timeLeft?.hours ?? 0).padStart(2, "0")}
                </span>
                <span className="text-[10px] uppercase font-semibold text-neutral-400">Hours</span>
              </div>
              <span className="font-mono text-xl font-bold text-amber-400 animate-pulse">:</span>
            </>
          )}
          <div className="flex flex-col items-center rounded-xl bg-background/90 border border-amber-500/40 px-4 py-2 min-w-[70px]">
            <span className="font-mono text-2xl font-black text-amber-300">
              {String(timeLeft?.minutes ?? 0).padStart(2, "0")}
            </span>
            <span className="text-[10px] uppercase font-semibold text-neutral-400">Minutes</span>
          </div>
          <span className="font-mono text-xl font-bold text-amber-400 animate-pulse">:</span>
          <div className="flex flex-col items-center rounded-xl bg-background/90 border border-amber-500/40 px-4 py-2 min-w-[70px]">
            <span className="font-mono text-2xl font-black text-amber-300">
              {String(timeLeft?.seconds ?? 0).padStart(2, "0")}
            </span>
            <span className="text-[10px] uppercase font-semibold text-neutral-400">Seconds</span>
          </div>
        </div>

        {/* Action card for Read Now on source */}
        {sourceUrl && (
          <div className="mt-6 rounded-xl border border-primary/40 bg-primary/10 p-4 text-left">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-primary uppercase tracking-wider">
                Support the Scans Group
              </span>
              <span className="text-[11px] text-neutral-400">{sourceName}</span>
            </div>
            <p className="mt-1 text-xs text-neutral-300">
              Want to read right now without waiting? Read Chapter {chapter.chapter_number} directly on the scan source:
            </p>
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-purple-600/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <span>(Read now) on {sourceName}</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        )}

        {/* Staff / Admin Section with "View as Admin" */}
        <div className="mt-6 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-left shadow-lg backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
              Staff / Admin Access
            </span>
            <span className="text-[10px] font-mono rounded bg-amber-500/20 px-2 py-0.5 text-amber-300 font-semibold border border-amber-500/30">
              Admin Only
            </span>
          </div>
          <p className="mt-1 text-xs text-neutral-300 leading-relaxed">
            Staff and administrators can verify privileges to immediately read this chapter without unlocking it for regular visitors.
          </p>
          <div className="mt-3">
            <Button
              type="button"
              onClick={handleAdminVerificationAndView}
              disabled={isVerifyingAdmin}
              className="w-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 hover:from-amber-500 hover:to-amber-400 text-white font-bold text-xs sm:text-sm py-2.5 gap-2 cursor-pointer shadow-md transition-all hover:scale-[1.01] active:scale-[0.99]"
              title="Verify administrator status and view chapter immediately"
            >
              {isVerifyingAdmin ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-white" />
                  <span>Verifying Admin Access...</span>
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" />
                  <span>View as Admin</span>
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <NextLink
            href={`/title/${seriesSlug}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Chapter List
          </NextLink>
        </div>
      </div>
    </div>
  );
}

// Shared bounded IntersectionObserver virtualizer for 50-300+ panel chapters
let sharedReaderPageObserver: IntersectionObserver | null = null;
const readerPageCallbacks = new WeakMap<Element, (inRange: boolean) => void>();

function getSharedReaderPageObserver(): IntersectionObserver | null {
  if (typeof window === "undefined" || !("IntersectionObserver" in window)) return null;
  if (!sharedReaderPageObserver) {
    sharedReaderPageObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const cb = readerPageCallbacks.get(entry.target);
          if (cb) cb(entry.isIntersecting);
        }
      },
      { rootMargin: computeReaderLookaheadMargin(getRuntimeNetworkDeviceHints()) }
    );
  }
  return sharedReaderPageObserver;
}

export interface ChapterPageItemProps {
  page: {
    id: string;
    image_url: string;
    page_number: number;
    width?: number | null;
    height?: number | null;
  };
  index: number;
  domId?: string;
  streamChapterId?: string;
  seriesTitle?: string;
  chapterNumber?: number;
  isPriority: boolean;
  forceMount?: boolean;
  highlightOffset?: number | null;
  retryEpoch?: number;
  onErrorStateChange?: (pageId: string, failed: boolean) => void;
}

export const ChapterPageItem = memo(function ChapterPageItem({
  page,
  index,
  domId,
  streamChapterId,
  seriesTitle,
  chapterNumber,
  isPriority,
  forceMount = false,
  highlightOffset,
  retryEpoch = 0,
  onErrorStateChange,
}: ChapterPageItemProps) {
  const isFirstVisible = isPriority && index === 0;
  const [isLoading, setIsLoading] = useState(!isFirstVisible);
  const [hasError, setHasError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [imgSrc, setImgSrc] = useState(page.image_url);
  const [isInRange, setIsInRange] = useState(isPriority || forceMount);
  const [measuredDims, setMeasuredDims] = useState<{ w: number; h: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const retryTimerRef = useRef<number | null>(null);

  const clearPendingRetry = useCallback(() => {
    if (retryTimerRef.current != null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  // Reset state ONLY when panel identity or URL genuinely changes (never wipe pre-hydration errors on mount)
  const prevPageKeyRef = useRef(`${page.id}|${page.image_url}`);
  useEffect(() => {
    const nextKey = `${page.id}|${page.image_url}`;
    if (prevPageKeyRef.current === nextKey) return;
    prevPageKeyRef.current = nextKey;
    clearPendingRetry();
    setImgSrc(page.image_url);
    setHasError(false);
    setRetryCount(0);
    setIsLoading(!(isPriority && index === 0));
  }, [page.id, page.image_url, isPriority, index, clearPendingRetry]);

  // Keep parent batch retry bar strictly synchronized with this panel's error state
  useEffect(() => {
    onErrorStateChange?.(page.id, hasError);
  }, [page.id, hasError, onErrorStateChange]);

  const syncCompletedImage = useCallback(
    (el: HTMLImageElement | null) => {
      imgRef.current = el;
      if (!el || !el.complete) return;
      if (el.naturalWidth > 0 && el.naturalHeight > 0) {
        setMeasuredDims((prev) =>
          prev && prev.w === el.naturalWidth && prev.h === el.naturalHeight
            ? prev
            : { w: el.naturalWidth, h: el.naturalHeight }
        );
        setIsLoading(false);
      } else if (el.getAttribute("src")) {
        // Image already failed with HTTP error before React hydrated onError -> kick off retry/error pipeline
        setIsLoading(false);
        setHasError(true);
        onErrorStateChange?.(page.id, true);
      }
    },
    [onErrorStateChange, page.id]
  );

  useEffect(() => {
    if (isInRange && imgRef.current) {
      syncCompletedImage(imgRef.current);
    }
  }, [isInRange, imgSrc, syncCompletedImage]);

  // Cancel any in-flight decode/fetch and release decoded bitmap memory when leaving range or unmounting
  useEffect(() => {
    if (!isInRange && imgRef.current) {
      const el = imgRef.current;
      if (!el.complete) {
        el.src = "";
      }
    }
    return () => {
      clearPendingRetry();
      if (imgRef.current && !imgRef.current.complete) {
        imgRef.current.src = "";
      }
    };
  }, [isInRange, clearPendingRetry]);

  useEffect(() => {
    if (forceMount) {
      setIsInRange(true);
      return;
    }

    const el = containerRef.current;
    if (!el) return;

    const observer = getSharedReaderPageObserver();
    if (!observer) {
      setIsInRange(true);
      return;
    }

    readerPageCallbacks.set(el, (inRange) => {
      setIsInRange(inRange);
    });

    observer.observe(el);

    return () => {
      observer.unobserve(el);
      readerPageCallbacks.delete(el);
    };
  }, [forceMount]);

  const handleRetry = useCallback(() => {
    clearPendingRetry();
    setHasError(false);
    setIsLoading(true);
    onErrorStateChange?.(page.id, false);
    setRetryCount((prev) => {
      const next = prev + 1;
      const candidate = buildPanelRetryUrl(page.image_url, next);
      if (candidate && !isUnauthorizedSampleSubstitution(page.image_url, candidate)) {
        setImgSrc(candidate);
      }
      return next;
    });
  }, [page.id, page.image_url, clearPendingRetry, onErrorStateChange]);

  // Support batch "Retry failed panels" trigger from ImageView
  const lastRetryEpochRef = useRef(retryEpoch);
  useEffect(() => {
    if (retryEpoch !== lastRetryEpochRef.current) {
      lastRetryEpochRef.current = retryEpoch;
      if (hasError) {
        handleRetry();
      }
    }
  }, [retryEpoch, hasError, handleRetry]);

  // Auto-recover failed panels when browser reconnects after interrupted connection
  useEffect(() => {
    if (!hasError || typeof window === "undefined") return;
    const onOnline = () => handleRetry();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [hasError, handleRetry]);

  const onError = useCallback(() => {
    clearPendingRetry();
    if (retryCount < 2 && (typeof navigator === "undefined" || navigator.onLine !== false)) {
      const next = retryCount + 1;
      setRetryCount(next);
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        const candidate = buildPanelRetryUrl(page.image_url, next);
        if (candidate && !isUnauthorizedSampleSubstitution(page.image_url, candidate)) {
          setImgSrc(candidate);
        }
      }, 900 * next);
    } else {
      setIsLoading(false);
      setHasError(true);
      onErrorStateChange?.(page.id, true);
    }
  }, [page.id, page.image_url, retryCount, clearPendingRetry, onErrorStateChange]);

  const onLoad = useCallback(
    (e?: { currentTarget?: HTMLImageElement | HTMLVideoElement | null }) => {
      clearPendingRetry();
      const el = e?.currentTarget;
      if (el && "naturalWidth" in el && el.naturalWidth > 0 && el.naturalHeight > 0) {
        setMeasuredDims((prev) =>
          prev && prev.w === el.naturalWidth && prev.h === el.naturalHeight
            ? prev
            : { w: el.naturalWidth, h: el.naturalHeight }
        );
      }
      setIsLoading(false);
      if (hasError) {
        setHasError(false);
        onErrorStateChange?.(page.id, false);
      }
    },
    [clearPendingRetry, hasError, onErrorStateChange, page.id]
  );

  const isVideo = isVideoUrl(page.image_url);
  const w =
    typeof page.width === "number" && page.width > 0
      ? page.width
      : measuredDims?.w ?? 0;
  const h =
    typeof page.height === "number" && page.height > 0
      ? page.height
      : measuredDims?.h ?? 0;
  const hasDims = w > 0 && h > 0;
  const estimatedIntrinsicHeight = hasDims ? Math.round((800 * h) / Math.max(1, w)) : 960;
  const imgLoading: "eager" | "lazy" = isPriority || index <= 1 ? "eager" : "lazy";
  const imgFetchPriority: "high" | "auto" | "low" =
    index === 0 ? "high" : isPriority || index === 1 ? "auto" : "low";

  return (
    <div
      ref={containerRef}
      id={domId || `chapter-page-${index}`}
      data-stream-page="true"
      data-stream-chapter-id={streamChapterId}
      data-page-index={index}
      className={
        hasDims
          ? `relative scroll-mt-14 reader-page-container w-full max-w-full overflow-hidden ${
              isLoading && !hasError ? "bg-secondary/30" : ""
            }`
          : `relative scroll-mt-14 reader-page-container w-full max-w-full overflow-hidden ${
              isLoading && !hasError ? "min-h-[420px] sm:min-h-[600px] bg-secondary/30" : "min-h-0"
            }`
      }
      style={
        hasDims
          ? {
              aspectRatio: `${w} / ${h}`,
              contentVisibility: isPriority ? "visible" : "auto",
              containIntrinsicSize: isPriority
                ? undefined
                : `auto ${estimatedIntrinsicHeight}px`,
            }
          : {
              contentVisibility: isPriority ? "visible" : "auto",
              containIntrinsicSize: isPriority ? undefined : "auto 960px",
            }
      }
    >
      {!isInRange ? (
        <div
          className={
            hasDims
              ? "w-full h-full bg-secondary/20"
              : "w-full min-h-[420px] sm:min-h-[600px] bg-secondary/20"
          }
        />
      ) : hasError ? (
        <div
          role="alert"
          data-testid={`panel-error-${page.page_number}`}
          className={`mx-auto flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-secondary/50 px-4 py-6 text-center ${
            hasDims ? "h-full min-h-[260px]" : "aspect-[2/3]"
          }`}
        >
          <div className="rounded-full bg-destructive/20 p-3.5 text-destructive">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <p className="mt-3 text-sm font-semibold text-foreground">
            Failed to load Page {page.page_number}
          </p>
          <p className="mt-1 text-xs text-muted-foreground max-w-xs">
            {typeof navigator !== "undefined" && navigator.onLine === false
              ? "You appear to be offline. This panel will retry automatically when reconnected."
              : "The panel image could not be fetched. Retry to reload the original page."}
          </p>
          <button
            type="button"
            data-reader-interactive="true"
            onClick={(e) => {
              e.stopPropagation();
              handleRetry();
            }}
            className="mt-4 inline-flex min-h-[44px] min-w-[120px] items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry Page {page.page_number}</span>
          </button>
        </div>
      ) : (
        <>
          {isLoading && !isFirstVisible && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[var(--surface-2)]/35 select-none pointer-events-none">
              <span className="type-meta font-mono tabular-nums text-[var(--muted-foreground)]">
                Page {page.page_number}
              </span>
            </div>
          )}
          {isVideo ? (
            <video
              data-page-id={page.id}
              src={imgSrc}
              autoPlay
              loop
              muted
              playsInline
              className="mx-auto block w-full"
              style={{
                opacity: isLoading ? 0.3 : 1,
              }}
              onLoadedData={onLoad}
              onError={onError}
            />
          ) : (
            <img
              ref={syncCompletedImage}
              data-page-id={page.id}
              data-moment-page-number={page.page_number}
              src={imgSrc}
              width={hasDims ? w : undefined}
              height={hasDims ? h : undefined}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 90vw, 820px"
              alt={`${seriesTitle || "Manga"} Chapter ${chapterNumber} Page ${page.page_number} - MommyScans`}
              loading={imgLoading}
              decoding={isFirstVisible ? "sync" : "async"}
              fetchPriority={imgFetchPriority}
              draggable={false}
              className={
                hasDims
                  ? "mx-auto block w-full h-full max-w-full object-contain select-none"
                  : "mx-auto block w-full max-w-full h-auto object-contain select-none"
              }
              referrerPolicy="no-referrer"
              style={{
                opacity: isLoading && !isFirstVisible ? 0.25 : 1,
              }}
              onLoad={onLoad}
              onError={onError}
            />
          )}
          {highlightOffset != null && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
              style={{ top: `${Math.max(2, Math.min(98, highlightOffset * 100))}%` }}
            >
              <span className="block h-16 w-16 rounded-full border-2 border-purple-300/90 bg-purple-500/25 shadow-[0_0_32px_rgba(168,85,247,0.9)] sm:h-24 sm:w-24" />
            </div>
          )}
        </>
      )}
    </div>
  );
});

function ImageView({
  pages,
  loading,
  onRefresh,
  chapterId,
  primaryChapter,
  seriesId,
  hasPrev,
  hasNext,
  prevChapter,
  nextChapter,
  onPrev,
  onNext,
  seriesSlug,
  seriesTitle,
  seriesCoverUrl,
  seriesType,
  cloudPosition,
  chapterNumber,
  chapterSlug,
  activePageIndex = 0,
  onActivePageChange,
  commentsRevealed = false,
  onRevealComments,
  appendedChapters = [],
  nextAfterStream = null,
  loadingNextContinuousSlug = null,
  lockedNextContinuousChapter = null,
  activeStreamChapterId,
  onLoadNextContinuous,
  onActiveStreamChapterChange,
  onStreamChapterCompleted,
  registerCancelPagedTap,
  registerOpenCaptureCurrentPage,
}: {
  pages?: any[];
  loading: boolean;
  onRefresh?: () => void;
  chapterId: string;
  primaryChapter?: any;
  seriesId: string;
  hasPrev: boolean;
  hasNext: boolean;
  prevChapter?: any;
  nextChapter?: any;
  onPrev: () => void;
  onNext: () => void;
  seriesSlug: string;
  seriesTitle: string;
  seriesCoverUrl?: string | null;
  seriesType?: string | null;
  cloudPosition?: any | null;
  chapterNumber: number;
  chapterSlug?: string;
  activePageIndex?: number;
  onActivePageChange?: (idx: number) => void;
  commentsRevealed?: boolean;
  onRevealComments?: () => void;
  appendedChapters?: Array<{ chapter: any; pages: any[] }>;
  nextAfterStream?: any | null;
  loadingNextContinuousSlug?: string | null;
  lockedNextContinuousChapter?: any | null;
  activeStreamChapterId?: string;
  onLoadNextContinuous?: () => void;
  onActiveStreamChapterChange?: (ch: any, pageIdx: number) => void;
  onStreamChapterCompleted?: (ch: any, pages: any[]) => void;
  registerCancelPagedTap?: (cancelFn: () => void) => void;
  registerOpenCaptureCurrentPage?: (openFn: () => void) => void;
}) {
  // ALL HOOKS MUST BE AT THE TOP - BEFORE ANY CONDITIONAL RETURNS
  const { user } = useAuth();
  const { settings, updateSettings } = useReaderSettings();
  const [viewportWidth, setViewportWidth] = useState(1280);
  const [openSeamComments, setOpenSeamComments] = useState<Record<string, boolean>>({});
  const [failedPageIds, setFailedPageIds] = useState<Record<string, boolean>>({});
  const [retryEpoch, setRetryEpoch] = useState(0);
  const continuousSentinelRef = useRef<HTMLDivElement>(null);
  const userScrolledForContinuousRef = useRef(false);

  const failedPageCount = useMemo(
    () => Object.values(failedPageIds).filter(Boolean).length,
    [failedPageIds]
  );

  const handlePanelErrorStateChange = useCallback((pageId: string, failed: boolean) => {
    setFailedPageIds((prev) => {
      if (Boolean(prev[pageId]) === failed) return prev;
      if (!failed) {
        const next = { ...prev };
        delete next[pageId];
        return next;
      }
      return { ...prev, [pageId]: true };
    });
  }, []);

  useEffect(() => {
    setFailedPageIds({});
  }, [chapterId]);

  const noopCancelTap = useCallback(() => {}, []);
  useEffect(() => {
    registerCancelPagedTap?.(noopCancelTap);
  }, [registerCancelPagedTap, noopCancelTap]);

  // Preserve the exact active panel + intra-panel offset across orientationchange & viewport resizes
  useEffect(() => {
    let resizeRaf = 0;
    const syncViewport = () => {
      const anchor = capturePanelAnchor(String(activeStreamChapterId || chapterId), 56);
      setViewportWidth(window.innerWidth);
      if (anchor && anchor.scrollTop > 40) {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            const targetId = String(activeStreamChapterId || chapterId);
            const el =
              document.getElementById(`stream-ch-${targetId}-page-${anchor.pageIndex}`) ||
              document.getElementById(`chapter-page-${anchor.pageIndex}`);
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const docTop = window.pageYOffset || document.documentElement.scrollTop || 0;
            const nextTop = rect.top + docTop + rect.height * anchor.pageOffsetRatio - 56;
            window.scrollTo({ top: Math.max(0, Math.round(nextTop)), behavior: "instant" });
          });
        });
      }
    };
    setViewportWidth(window.innerWidth);
    window.addEventListener("resize", syncViewport, { passive: true });
    window.addEventListener("orientationchange", syncViewport);
    return () => {
      cancelAnimationFrame(resizeRaf);
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("orientationchange", syncViewport);
    };
  }, [activeStreamChapterId, chapterId]);

  const readerLayout = useMemo(
    () => resolveReaderContainerLayout(settings, viewportWidth),
    [settings, viewportWidth]
  );
  const imageFilterCss = useMemo(() => buildReaderImageFilter(settings), [settings]);

  // Unified One-Scroll Stream: [initialChapter, ...appendedChapters] when Continuous Scroll is ON
  const streamEntries = useMemo(() => {
    const rootChapter = primaryChapter || {
      id: chapterId,
      chapter_number: chapterNumber,
      slug: chapterSlug || `chapter-${chapterNumber}`,
      series_id: seriesId,
    };
    const base = [{ chapter: rootChapter, pages: pages || [] }];
    if (!settings.continuousScroll || !appendedChapters.length) return base;
    return [...base, ...appendedChapters];
  }, [
    primaryChapter,
    chapterId,
    chapterNumber,
    chapterSlug,
    seriesId,
    pages,
    settings.continuousScroll,
    appendedChapters,
  ]);

  // ---------------------------------------------------------------
  // Moments: hold-any-panel capture + deep-link highlighting
  // ---------------------------------------------------------------
  type CaptureTarget = {
    imageUrl: string;
    offsetRatio: number;
    pageNumber: number;
    pageIndex: number;
    targetChapterId: string;
    targetChapterNumber: number;
    targetChapterSlug: string;
  };
  const [captureTarget, setCaptureTarget] = useState<CaptureTarget | null>(null);
  const [highlightTarget, setHighlightTarget] = useState<{ index: number; offset: number } | null>(null);
  const [linkedMoment, setLinkedMoment] = useState<MomentRecord | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdOriginRef = useRef<{ x: number; y: number } | null>(null);
  const deepLinkDoneRef = useRef(false);
  const captureRootRef = useRef<HTMLDivElement>(null);

  const clearHold = useCallback(() => {
    if (holdTimerRef.current != null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdOriginRef.current = null;
  }, []);

  useEffect(() => {
    registerOpenCaptureCurrentPage?.(() => {
      const activeEntry =
        streamEntries.find((e) => String(e.chapter?.id) === String(activeStreamChapterId)) ||
        streamEntries[0];
      const entryPages = activeEntry?.pages || [];
      if (entryPages.length === 0) return;
      const idx = Math.max(0, Math.min(entryPages.length - 1, activePageIndex));
      const pg = entryPages[idx];
      if (!pg?.image_url) return;
      const ch = activeEntry.chapter;
      setCaptureTarget({
        imageUrl: pg.image_url,
        offsetRatio: 0.5,
        pageNumber: Number(pg.page_number ?? idx + 1),
        pageIndex: idx,
        targetChapterId: String(ch?.id || chapterId),
        targetChapterNumber: Number(ch?.chapter_number ?? chapterNumber),
        targetChapterSlug: getCleanChapterSlug(
          ch || chapterSlug || chapterNumber.toString()
        ),
      });
    });
  }, [
    registerOpenCaptureCurrentPage,
    streamEntries,
    activeStreamChapterId,
    activePageIndex,
    chapterId,
    chapterNumber,
    chapterSlug,
  ]);

  useEffect(() => {
    return () => clearHold();
  }, [clearHold]);

  // Resolve ?momentId=<id> and/or #rs=p:<page>;o:<offset> anchors once pages are ready.
  useEffect(() => {
    if (!pages || pages.length === 0 || deepLinkDoneRef.current) return;
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const momentId = params.get("momentId");
    const initialAnchor = parseMomentAnchor(window.location.hash, window.location.search);
    if (!initialAnchor && !momentId) return;
    deepLinkDoneRef.current = true;
    let cancelled = false;

    const applyAnchor = async () => {
      let targetAnchor = initialAnchor;
      let moment: MomentRecord | null = null;
      if (momentId) {
        try {
          moment = await fetchMomentById(momentId, user?.id ?? null);
        } catch {
          moment = null;
        }
        if (cancelled) return;
        if (moment) {
          setLinkedMoment(moment);
          targetAnchor = targetAnchor || {
            page: moment.page_number,
            offset: moment.page_offset,
          };
        }
      }
      if (!targetAnchor) return;
      const byNumber = pages.findIndex(
        (p: any) => Number(p.page_number) === Number(targetAnchor!.page)
      );
      const idx =
        byNumber >= 0
          ? byNumber
          : Math.max(0, Math.min(pages.length - 1, targetAnchor.page - 1));
      const offset = Math.max(0, Math.min(1, targetAnchor.offset));
      setHighlightTarget({ index: idx, offset });

      const scrollToAnchor = () => {
        const el = document.getElementById(`chapter-page-${idx}`);
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        const scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
        const top =
          rect.top + scrollTop + rect.height * offset - window.innerHeight * 0.35;
        window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
        return true;
      };
      let attempts = 0;
      const attempt = () => {
        if (cancelled) return;
        if (!scrollToAnchor() && attempts++ < 20) {
          window.setTimeout(attempt, 120);
        }
      };
      window.setTimeout(attempt, 200);
    };

    void applyAnchor();
    return () => {
      cancelled = true;
    };
  }, [pages, user?.id]);

  useEffect(() => {
    if (!highlightTarget || linkedMoment) return;
    const timer = window.setTimeout(() => setHighlightTarget(null), 10000);
    return () => window.clearTimeout(timer);
  }, [highlightTarget, linkedMoment]);

  const handleCapturePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      const img = target?.closest?.("img[data-page-id]") as HTMLImageElement | null;
      if (!img) return;

      const container = img.closest("[data-page-index]") as HTMLElement | null;
      const streamChId = container?.getAttribute("data-stream-chapter-id") || chapterId;
      const matchedEntry =
        streamEntries.find((entry) => String(entry.chapter?.id) === String(streamChId)) ||
        streamEntries[0];
      const entryPages = matchedEntry?.pages || [];
      if (entryPages.length === 0) return;

      let idx = Number(container?.getAttribute("data-page-index") ?? NaN);
      if (!Number.isFinite(idx) || idx < 0 || idx >= entryPages.length) {
        const pageNumber = Number(img.getAttribute("data-moment-page-number"));
        idx = entryPages.findIndex((p: any) => Number(p.page_number) === pageNumber);
      }
      if (!Number.isFinite(idx) || idx < 0 || idx >= entryPages.length) return;

      const rect = img.getBoundingClientRect();
      if (rect.height <= 0) return;
      const offsetRatio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

      clearHold();
      holdOriginRef.current = { x: e.clientX, y: e.clientY };
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        holdOriginRef.current = null;
        const page = entryPages[idx];
        const imageUrl = img.currentSrc || img.src || page?.image_url || "";
        if (!imageUrl) return;
        const ch = matchedEntry.chapter;
        setCaptureTarget({
          imageUrl,
          offsetRatio,
          pageNumber: Number(page?.page_number ?? idx + 1),
          pageIndex: idx,
          targetChapterId: String(ch?.id || chapterId),
          targetChapterNumber: Number(ch?.chapter_number ?? chapterNumber),
          targetChapterSlug: getCleanChapterSlug(
            ch || chapterSlug || chapterNumber.toString()
          ),
        });
      }, 550);
    },
    [clearHold, chapterId, chapterNumber, chapterSlug, streamEntries]
  );

  const handleCapturePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const origin = holdOriginRef.current;
      if (!origin) return;
      if (Math.abs(e.clientX - origin.x) > 12 || Math.abs(e.clientY - origin.y) > 12) {
        clearHold();
      }
    },
    [clearHold]
  );

  const handleCaptureContextMenu = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("img[data-page-id]")) {
        e.preventDefault();
      }
    },
    []
  );

  // Reset active page & scroll flag when route chapterId changes
  useEffect(() => {
    userScrolledForContinuousRef.current = false;
    setOpenSeamComments({});
    onActivePageChange?.(0);
  }, [chapterId]);

  // Exact reading position tracking & continue where left off prompt
  type ContinuePromptData = {
    targetPage: number;
    pageOffsetRatio: number;
    percent: number;
    scrollRatio: number;
    scrollTop: number;
  };
  const [continuePrompt, setContinuePrompt] = useState<ContinuePromptData | null>(null);
  const restoredChapterRef = useRef<string | null>(null);
  const activePageRef = useRef(0);
  const isRestoringRef = useRef(true);
  const restoreLockUntilRef = useRef(0);
  const currentChapterSlug = getCleanChapterSlug(chapterSlug || chapterNumber.toString());
  const activeReadingMode: ReadingPositionMode =
    settings.readingMode === "page" ? "page" : "webtoon";

  // Release restoration guard ONLY after restoration lock window has passed
  useEffect(() => {
    const handleUserInteraction = () => {
      if (Date.now() < restoreLockUntilRef.current) return;
      isRestoringRef.current = false;
    };
    window.addEventListener("wheel", handleUserInteraction, { passive: true });
    window.addEventListener("touchstart", handleUserInteraction, { passive: true });
    window.addEventListener("keydown", handleUserInteraction, { passive: true });
    return () => {
      window.removeEventListener("wheel", handleUserInteraction);
      window.removeEventListener("touchstart", handleUserInteraction);
      window.removeEventListener("keydown", handleUserInteraction);
    };
  }, []);

  // Safe scroll helper that locks restoration guard and scrolls accurately to panel + intra-panel offset
  const performScrollToTarget = useCallback(
    (
      targetPg: number,
      sRatio?: number,
      sTop?: number,
      smooth: boolean = false,
      pageOffsetRatio: number = 0
    ) => {
      isRestoringRef.current = true;
      restoreLockUntilRef.current = Date.now() + (smooth ? 1200 : 420);

      let scrolled = false;
      if (targetPg > 0 || pageOffsetRatio > 0.02) {
        const targetEl = document.getElementById(`chapter-page-${targetPg}`);
        if (targetEl) {
          const rect = targetEl.getBoundingClientRect();
          const safeOffset = Math.max(0, Math.min(0.95, pageOffsetRatio || 0));
          const targetY =
            rect.top +
            (window.pageYOffset || document.documentElement.scrollTop) +
            rect.height * safeOffset -
            56;
          window.scrollTo({
            top: Math.max(0, Math.round(targetY)),
            behavior: smooth ? "smooth" : "instant",
          });
          scrolled = true;
        }
      }

      if (!scrolled) {
        const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
        if (scrollHeight > 0 && sRatio != null && sRatio > 0) {
          window.scrollTo({
            top: Math.round(sRatio * scrollHeight),
            behavior: smooth ? "smooth" : "instant",
          });
          scrolled = true;
        } else if (sTop != null && sTop > 50) {
          window.scrollTo({
            top: Math.round(sTop),
            behavior: smooth ? "smooth" : "instant",
          });
          scrolled = true;
        }
      }

      if (scrolled) {
        const releaseGuard = () => {
          const remaining = Math.max(0, restoreLockUntilRef.current - Date.now());
          setTimeout(() => {
            isRestoringRef.current = false;
          }, remaining);
        };

        if (typeof window !== "undefined" && "onscrollend" in window) {
          const onEnd = () => {
            window.removeEventListener("scrollend", onEnd);
            releaseGuard();
          };
          window.addEventListener("scrollend", onEnd, { once: true, passive: true });
          setTimeout(onEnd, smooth ? 1200 : 280);
        } else {
          setTimeout(releaseGuard, smooth ? 1200 : 280);
        }
      }

      return scrolled;
    },
    []
  );

  // Anchor reading position across theme / width / gap changes so panels never jump
  const prevLayoutSigRef = useRef<string>("");
  useEffect(() => {
    const sig = `${readerLayout.maxWidthCss}|${settings.pageGap || 0}|${settings.colorTheme}`;
    if (!prevLayoutSigRef.current) {
      prevLayoutSigRef.current = sig;
      return;
    }
    if (prevLayoutSigRef.current === sig || isRestoringRef.current) return;
    prevLayoutSigRef.current = sig;

    const targetId = String(activeStreamChapterId || chapterId);
    const anchor = capturePanelAnchor(targetId, 56);
    if (!anchor || anchor.scrollTop <= 40) return;

    let cancelled = false;
    const raf1 = window.requestAnimationFrame(() => {
      if (cancelled) return;
      window.requestAnimationFrame(() => {
        if (cancelled) return;
        const el =
          document.getElementById(`stream-ch-${targetId}-page-${anchor.pageIndex}`) ||
          document.getElementById(`chapter-page-${anchor.pageIndex}`);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const docTop = window.pageYOffset || document.documentElement.scrollTop || 0;
        const nextTop = rect.top + docTop + rect.height * anchor.pageOffsetRatio - 56;
        window.scrollTo({ top: Math.max(0, Math.round(nextTop)), behavior: "instant" });
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
    };
  }, [
    readerLayout.maxWidthCss,
    settings.pageGap,
    settings.colorTheme,
    activeStreamChapterId,
    chapterId,
  ]);

  // 1. Mid-viewport IntersectionObserver across all streamed chapters:
  // tracks active chapter + page index, updates URL/title, and preloads 2 lookahead panels
  useEffect(() => {
    if (!streamEntries.length || typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
      return;
    }
    const root = captureRootRef.current;
    if (!root) return;

    const prefetchAheadCount = computePanelPrefetchCount(
      getRuntimeNetworkDeviceHints({
        lowPowerMode: settings.lowPowerMode,
        preloadMode: settings.preloadMode,
      })
    );

    const inFlightLookaheads = new Set<HTMLImageElement>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const idxStr = entry.target.getAttribute("data-page-index");
          const chIdAttr = entry.target.getAttribute("data-stream-chapter-id");
          const idx = idxStr != null ? parseInt(idxStr, 10) : NaN;
          if (isNaN(idx)) continue;

          activePageRef.current = idx;
          const matchedIdx = streamEntries.findIndex(
            (e) => String(e.chapter?.id) === String(chIdAttr)
          );
          const matchedEntry = matchedIdx >= 0 ? streamEntries[matchedIdx] : streamEntries[0];

          if (settings.continuousScroll && onActiveStreamChapterChange) {
            onActiveStreamChapterChange(matchedEntry.chapter, idx);
          } else {
            onActivePageChange?.(idx);
          }

          if (prefetchAheadCount > 0 && matchedEntry?.pages) {
            for (let offset = 1; offset <= prefetchAheadCount; offset++) {
              let nextPg = matchedEntry.pages[idx + offset];
              if (!nextPg && matchedIdx >= 0 && streamEntries[matchedIdx + 1]?.pages?.length) {
                nextPg = streamEntries[matchedIdx + 1].pages[idx + offset - matchedEntry.pages.length];
              }
              if (nextPg?.image_url && !isVideoUrl(nextPg.image_url)) {
                const img = new window.Image();
                (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = "low";
                img.decoding = "async";
                const release = () => inFlightLookaheads.delete(img);
                img.onload = release;
                img.onerror = release;
                inFlightLookaheads.add(img);
                img.src = nextPg.image_url;
              }
            }
          }
        }
      },
      {
        rootMargin: "-35% 0px -35% 0px",
        threshold: 0,
      }
    );

    const nodes = root.querySelectorAll('[data-stream-page="true"]');
    nodes.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
      inFlightLookaheads.forEach((img) => {
        if (!img.complete) img.src = "";
      });
      inFlightLookaheads.clear();
    };
  }, [streamEntries, settings.continuousScroll, onActiveStreamChapterChange, onActivePageChange]);

  // 2. Per-chapter bottom completion anchor IntersectionObserver across streamed chapters
  useEffect(() => {
    if (
      !onStreamChapterCompleted ||
      !streamEntries.length ||
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }
    const root = captureRootRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const chIdAttr = entry.target.getAttribute("data-stream-completion-id");
          const matched = streamEntries.find(
            (e) => String(e.chapter?.id) === String(chIdAttr)
          );
          if (matched) {
            onStreamChapterCompleted(matched.chapter, matched.pages);
          }
        }
      },
      { rootMargin: "0px 0px 80px 0px", threshold: 0 }
    );

    const anchors = root.querySelectorAll("[data-stream-completion-id]");
    anchors.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [streamEntries, onStreamChapterCompleted]);

  // 3. Continuous Multi-Chapter Pre-Fetch & Auto-Append Sentinel (atsu.moe continuous scroll)
  useEffect(() => {
    if (
      !settings.continuousScroll ||
      !nextAfterStream ||
      loadingNextContinuousSlug ||
      lockedNextContinuousChapter ||
      !onLoadNextContinuous ||
      typeof window === "undefined"
    ) {
      return;
    }

    const sentinel = continuousSentinelRef.current;
    if (!sentinel) return;

    const maybeTriggerLoad = () => {
      const rect = sentinel.getBoundingClientRect();
      const withinLookahead = rect.top <= window.innerHeight + 1400;
      if (!withinLookahead) return;
      const pageTooShortToScroll =
        document.documentElement.scrollHeight <= window.innerHeight * 1.18 &&
        appendedChapters.length === 0;
      if (userScrolledForContinuousRef.current || window.scrollY > 36 || pageTooShortToScroll) {
        onLoadNextContinuous();
      }
    };

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              maybeTriggerLoad();
            }
          }
        },
        { rootMargin: "0px 0px 1400px 0px", threshold: 0 }
      );
      observer.observe(sentinel);
    }

    let rafId = 0;
    const onScrollCheck = () => {
      if (window.scrollY > 24) {
        userScrolledForContinuousRef.current = true;
      }
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        maybeTriggerLoad();
      });
    };

    window.addEventListener("scroll", onScrollCheck, { passive: true });
    return () => {
      if (observer) observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScrollCheck);
    };
  }, [
    settings.continuousScroll,
    nextAfterStream,
    loadingNextContinuousSlug,
    lockedNextContinuousChapter,
    onLoadNextContinuous,
    appendedChapters.length,
  ]);

  // Track scroll position and save reading progress for active chapter throttled without forced reflows
  useEffect(() => {
    if (!chapterId || loading || !pages?.length) return;

    let ticking = false;
    let saveTimeout: NodeJS.Timeout | null = null;

    const handleScroll = () => {
      if (isRestoringRef.current || Date.now() < restoreLockUntilRef.current) return;

      const activeEntry =
        (settings.continuousScroll &&
          streamEntries.find((e) => String(e.chapter?.id) === String(activeStreamChapterId))) ||
        streamEntries[0];
      const activeCh = activeEntry?.chapter;
      const targetId = String(activeCh?.id || chapterId);
      const targetNum = Number(activeCh?.chapter_number ?? chapterNumber);
      const targetSlug = getCleanChapterSlug(activeCh || currentChapterSlug);

      const activeBlock = document.querySelector(
        `[data-stream-chapter-block="${CSS.escape(targetId)}"]`
      ) as HTMLElement | null;

      let scrollRatio = 0;
      let scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      if (activeBlock) {
        const rect = activeBlock.getBoundingClientRect();
        const span = Math.max(1, rect.height - window.innerHeight * 0.5);
        scrollRatio = Math.max(0, Math.min(1, (-rect.top + window.innerHeight * 0.15) / span));
        scrollTop = Math.max(0, Math.round(-rect.top));
      } else {
        const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
        scrollRatio = scrollHeight > 0 ? scrollTop / scrollHeight : 0;
      }

      const anchor = capturePanelAnchor(targetId, 56);
      saveChapterReadingPosition(
        {
          chapterId: targetId,
          seriesId,
          seriesSlug,
          seriesTitle,
          seriesCoverUrl: seriesCoverUrl ?? null,
          seriesType: seriesType ?? null,
          readingMode: activeReadingMode,
          chapterSlug: targetSlug,
          chapterNumber: targetNum,
          chapterTitle: activeCh?.title ?? null,
          pageIndex: anchor?.pageIndex ?? activePageRef.current,
          pageOffsetRatio: anchor?.pageOffsetRatio ?? 0,
          pageCount: activeEntry?.pages?.length ?? pages?.length ?? null,
          scrollRatio,
          scrollTop,
        },
        user?.id ?? "guest"
      );
    };

    const onScroll = () => {
      if (isRestoringRef.current || Date.now() < restoreLockUntilRef.current) return;
      if (!ticking) {
        window.requestAnimationFrame(() => {
          ticking = false;
        });
        ticking = true;
      }
      if (saveTimeout) clearTimeout(saveTimeout);
      saveTimeout = setTimeout(handleScroll, 220);
    };

    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      if (saveTimeout) clearTimeout(saveTimeout);
      window.removeEventListener("scroll", onScroll);
      if (!isRestoringRef.current && Date.now() >= restoreLockUntilRef.current) {
        handleScroll();
      }
    };
  }, [
    user?.id,
    chapterId,
    seriesSlug,
    chapterNumber,
    currentChapterSlug,
    loading,
    pages?.length,
    settings.continuousScroll,
    streamEntries,
    activeStreamChapterId,
  ]);

  // Restore exact left-off place for visited chapters OR start from top for new chapters
  // Restore exact left-off place across devices (URL ?p=/r=, cloud reading_history, or localStorage)
  const appliedCloudTsRef = useRef<string | null>(null);
  useEffect(() => {
    if (!chapterId || loading || !pages?.length) return;

    const sessionRestoreKey =
      (user?.id ?? "guest") + ":" + chapterId + ":" + activeReadingMode;
    const cloudStamp = cloudPosition?.updated_at ? String(cloudPosition.updated_at) : null;
    const isFirstMountForChapter = restoredChapterRef.current !== sessionRestoreKey;
    const isLateCloudArrival =
      !isFirstMountForChapter &&
      Boolean(cloudStamp && appliedCloudTsRef.current !== cloudStamp) &&
      (typeof window !== "undefined" ? (window.scrollY || 0) < 60 : false);

    if (!isFirstMountForChapter && !isLateCloudArrival) return;

    restoredChapterRef.current = sessionRestoreKey;
    if (cloudStamp) appliedCloudTsRef.current = cloudStamp;
    isRestoringRef.current = true;
    restoreLockUntilRef.current = Date.now() + 1200;

    if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }

    let urlPageIdx: number | null = null;
    let urlRatio: number | null = null;
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const pParam = sp.get("p");
      const rParam = sp.get("r");
      if (pParam && /^\d+$/.test(pParam)) {
        const parsed1Based = parseInt(pParam, 10);
        if (parsed1Based >= 2) {
          urlPageIdx = Math.min(pages.length - 1, parsed1Based - 1);
        }
      }
      if (rParam && !Number.isNaN(Number(rParam))) {
        const rNum = Number(rParam);
        if (rNum >= 0.03 && rNum <= 1) urlRatio = rNum;
      }
    }

    const savedPos = getChapterReadingPosition(
      chapterId,
      user?.id ?? "guest",
      activeReadingMode
    );
    const savedLocalProgress = parseInt(
      localStorage.getItem(`chapter-progress-${user?.id ?? "guest"}:${chapterId}`) || "0",
      10
    );

    const merged = resolveFreshestReadingPosition(
      savedPos,
      cloudPosition
        ? {
            chapterId,
            chapterSlug: currentChapterSlug,
            chapterNumber,
            seriesSlug,
            pageIndex: cloudPosition.page_index,
            pageCount: cloudPosition.page_count ?? pages.length,
            scrollRatio: cloudPosition.scroll_ratio,
            progress: cloudPosition.progress,
            updatedAt: cloudPosition.updated_at,
          }
        : null
    );

    let targetPage =
      urlPageIdx != null
        ? urlPageIdx
        : merged
          ? Math.min(Math.max(0, merged.pageIndex || 0), pages.length - 1)
          : 0;
    const targetOffsetRatio = urlPageIdx != null ? 0 : merged?.pageOffsetRatio ?? 0;
    const resolvedRatio =
      urlRatio != null
        ? urlRatio
        : merged?.scrollRatio
          ? merged.scrollRatio
          : savedLocalProgress > 0
            ? savedLocalProgress / 100
            : 0;
    const percent = Math.max(
      merged?.progress ?? 0,
      Math.round(resolvedRatio * 100),
      savedLocalProgress
    );
    if (targetPage === 0 && percent > 5 && pages.length > 1) {
      targetPage = Math.min(Math.floor((percent / 100) * pages.length), pages.length - 1);
    }

    const hasExplicitUrlJump = urlPageIdx != null || urlRatio != null;
    const hasProgress =
      hasExplicitUrlJump ||
      ((targetPage > 0 ||
        targetOffsetRatio >= 0.08 ||
        resolvedRatio >= 0.04 ||
        (merged?.scrollTop != null && merged.scrollTop > 80) ||
        savedLocalProgress > 5) &&
        percent < 98);

    if (!hasProgress) {
      if (isFirstMountForChapter) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        if (typeof document !== "undefined") {
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
        }
      }
      setContinuePrompt(null);
      // Fresh chapter needs no 1.2s restore lock — release immediately so fast initial scrolls save reliably
      restoreLockUntilRef.current = 0;
      isRestoringRef.current = false;
      return;
    }

    const finalPercent = Math.min(
      99,
      Math.max(
        percent,
        targetPage > 0 ? Math.round(((targetPage + 1) / pages.length) * 100) : 0
      )
    );
    const promptData: ContinuePromptData = {
      targetPage,
      pageOffsetRatio: targetOffsetRatio,
      percent: finalPercent,
      scrollRatio: resolvedRatio || finalPercent / 100,
      scrollTop: merged?.scrollTop || 0,
    };
    setContinuePrompt(promptData);
    activePageRef.current = targetPage;
    onActivePageChange?.(targetPage);

    const abort = new AbortController();
    void (async () => {
      await waitForLayoutStabilization(
        () => document.getElementById(`chapter-page-${targetPage}`),
        { signal: abort.signal, maxFrames: 10, fontTimeoutMs: 140 }
      );
      if (abort.signal.aborted) return;
      // Restore instantaneously once layout stabilizes so readers see zero restoration jump
      performScrollToTarget(
        targetPage,
        promptData.scrollRatio,
        promptData.scrollTop,
        false,
        promptData.pageOffsetRatio
      );
      window.setTimeout(() => {
        if (!abort.signal.aborted) {
          isRestoringRef.current = false;
        }
      }, 360);
    })();

    return () => {
      abort.abort();
    };
  }, [
    user?.id,
    chapterId,
    activeReadingMode,
    loading,
    pages,
    cloudPosition,
    currentChapterSlug,
    chapterNumber,
    seriesSlug,
    onActivePageChange,
    performScrollToTarget,
  ]);

  // Clean up old scroll positions (keep only last 10 chapters per user)
  useEffect(() => {
    const cleanupOldScrollPositions = () => {
      const keys = Object.keys(localStorage).filter((key) => key.startsWith("vnr-reading-pos-"));
      if (keys.length > 20) {
        keys
          .sort()
          .slice(0, keys.length - 20)
          .forEach((key) => {
            localStorage.removeItem(key);
          });
      }
    };

    cleanupOldScrollPositions();
  }, [chapterId]);

  // NOW safe to have conditional returns - all hooks are declared above
  if (loading) {
    return (
      <div className="container mx-auto max-w-3xl px-2 py-6 space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="aspect-[2/3] animate-pulse rounded bg-secondary" />
        ))}
      </div>
    );
  }
  if (!pages || pages.length === 0) {
    return (
      <div className="grid min-h-[50vh] place-items-center text-muted-foreground p-6 text-center">
        <div className="max-w-md space-y-4">
          <p className="text-base text-neutral-300 font-medium">No pages loaded for this chapter yet.</p>
          <p className="text-xs text-neutral-400">
            Pages may be loading or finalizing from the server. Click below to load pages.
          </p>
          {onRefresh && (
            <Button
              onClick={onRefresh}
              variant="outline"
              size="sm"
              className="gap-2 border-primary/40 hover:bg-primary/20 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Load / Refresh Pages</span>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Subtle Bottom-Docked Continue Where You Left Off Prompt (Zero UI at top of screen) */}
      {continuePrompt && (
        <div
          data-reader-overlay
          data-no-snow
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 animate-in fade-in slide-in-from-bottom-3 duration-250 pointer-events-auto select-none max-w-[calc(100vw-1.5rem)]"
        >
          <div className="flex items-center gap-1.5 sm:gap-2 px-3 sm:pl-3.5 sm:pr-2 py-2 rounded-full bg-[var(--surface-1)]/96 text-foreground shadow-xl border border-[var(--accent-border)] backdrop-blur-md transition-all">
            <button
              type="button"
              onClick={() => {
                performScrollToTarget(
                  continuePrompt.targetPage,
                  continuePrompt.scrollRatio,
                  continuePrompt.scrollTop,
                  !settings.reducedMotion,
                  continuePrompt.pageOffsetRatio
                );
              }}
              className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-[13px] font-semibold text-foreground hover:text-primary transition-colors cursor-pointer truncate"
            >
              <ArrowDown className="h-3.5 w-3.5 text-primary stroke-[2.5] shrink-0" />
              <span className="truncate">Continue where you left off</span>
              {continuePrompt.percent > 0 && (
                <span className="text-[11px] bg-primary text-primary-foreground px-1.5 py-0.5 rounded-full font-mono font-bold shrink-0 tabular-nums">
                  {continuePrompt.percent}%
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setContinuePrompt(null);
              }}
              className="ml-0.5 p-1 rounded-full hover:bg-[var(--surface-2)] text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
              title="Dismiss"
              aria-label="Dismiss continue prompt"
            >
              <X className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
          </div>
        </div>
      )}

      {/* Non-intrusive batch retry bar if any panels failed to load */}
      {failedPageCount > 0 && (
        <div
          role="alert"
          data-reader-overlay
          data-reader-interactive="true"
          data-testid="reader-failed-panels-bar"
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom,0px))] left-1/2 z-40 -translate-x-1/2 max-w-[calc(100vw-1.5rem)]"
        >
          <div className="flex items-center gap-2.5 rounded-full border border-destructive/45 bg-[var(--surface-1)]/96 px-4 py-2 text-xs text-foreground shadow-xl">
            <span className="font-medium tabular-nums">
              {failedPageCount} {failedPageCount === 1 ? "panel" : "panels"} failed to load
            </span>
            <button
              type="button"
              onClick={() => setRetryEpoch((v) => v + 1)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-primary px-3.5 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry failed</span>
            </button>
          </div>
        </div>
      )}

      {/* Pages — Unified One-Scroll Vertical & atsu.moe Continuous Multi-Chapter Stream */}
      <div
        ref={captureRootRef}
        className="w-full"
        onPointerDown={handleCapturePointerDown}
        onPointerMove={handleCapturePointerMove}
        onPointerUp={clearHold}
        onPointerCancel={clearHold}
        onPointerLeave={clearHold}
        onContextMenu={handleCaptureContextMenu}
      >
        <div
          className={`mx-auto w-full ${readerLayout.paddingClass} py-0 transition-[max-width] duration-200`}
          style={{
            maxWidth: readerLayout.maxWidthCss,
          }}
        >
          <div
            className="flex flex-col w-full"
            style={{
              gap: `${Math.max(0, settings.pageGap || 0)}px`,
            }}
          >
            {streamEntries.map((entry, streamIdx) => {
              const entryCh = entry.chapter;
              const entryChId = String(entryCh?.id || `${chapterId}-${streamIdx}`);
              const entryChNum = Number(entryCh?.chapter_number ?? chapterNumber);
              const prevEntry = streamIdx > 0 ? streamEntries[streamIdx - 1] : null;
              const prevChId = prevEntry ? String(prevEntry.chapter?.id) : "";
              const isSeamCommentsOpen = Boolean(prevChId && openSeamComments[prevChId]);
              const isActiveStreamBlock =
                String(activeStreamChapterId || chapterId) === entryChId;
              const cleanSub =
                entryCh?.title &&
                !/^chapter\s+\d+(?:\.\d+)?$/i.test(String(entryCh.title).trim())
                  ? String(entryCh.title).trim()
                  : "";

              return (
                <div
                  key={entryChId}
                  data-stream-chapter-block={entryChId}
                  data-active-stream-block={isActiveStreamBlock ? "true" : undefined}
                  className="flex flex-col w-full"
                >
                  {/* atsu.moe Chapter Seam Divider (only between streamed chapters when Seam is ON) */}
                  {streamIdx > 0 && settings.chapterTransition && !settings.focusMode && (
                    <div
                      data-testid="continuous-chapter-seam"
                      data-reader-interactive="true"
                      data-no-snow
                      className="my-5 px-2 sm:px-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]/92 px-3.5 py-2.5 text-xs shadow-sm backdrop-blur-sm">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="inline-flex h-5 items-center rounded-md bg-emerald-500/15 px-1.5 font-mono text-[10.5px] font-semibold text-emerald-300 tabular-nums">
                            Ch. {prevEntry?.chapter?.chapter_number} done
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate font-semibold text-foreground tabular-nums">
                            Chapter {entryChNum}
                            {cleanSub ? ` — ${cleanSub}` : ""}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {prevChId && settings.commentsDisplayMode !== "hidden" && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenSeamComments((prev) => ({
                                  ...prev,
                                  [prevChId]: !prev[prevChId],
                                }))
                              }
                              aria-expanded={isSeamCommentsOpen}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                            >
                              <MessageSquare className="h-3 w-3" />
                              <span>
                                {isSeamCommentsOpen
                                  ? `Hide Ch. ${prevEntry?.chapter?.chapter_number} comments`
                                  : `Ch. ${prevEntry?.chapter?.chapter_number} comments`}
                              </span>
                            </button>
                          )}
                          <NextLink
                            href={`/title/${seriesSlug}`}
                            className="inline-flex h-7 items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                          >
                            Series
                          </NextLink>
                        </div>
                      </div>

                      {isSeamCommentsOpen && prevChId && (
                        <div className="mt-3">
                          <ChapterLikeAndMemes chapterId={prevChId} seriesId={seriesId} />
                        </div>
                      )}
                    </div>
                  )}

                  {/* One-Scroll Vertical Panels for This Chapter */}
                  <div
                    className="flex flex-col w-full"
                    style={{
                      gap: `${Math.max(0, settings.pageGap || 0)}px`,
                      filter: imageFilterCss !== "none" ? imageFilterCss : undefined,
                    }}
                  >
                    {(entry.pages || []).map((p: any, idx: number) => (
                      <ChapterPageItem
                        key={p.id || `${entryChId}-${idx}`}
                        page={p}
                        index={idx}
                        domId={
                          streamIdx === 0
                            ? `chapter-page-${idx}`
                            : `stream-ch-${entryChId}-page-${idx}`
                        }
                        streamChapterId={entryChId}
                        seriesTitle={seriesTitle}
                        chapterNumber={entryChNum}
                        forceMount={settings.loadingStrategy === "eager"}
                        retryEpoch={retryEpoch}
                        onErrorStateChange={handlePanelErrorStateChange}
                        isPriority={
                          settings.loadingStrategy === "eager" ||
                          (streamIdx === 0 &&
                            (idx < 2 ||
                              (continuePrompt?.targetPage != null &&
                                Math.abs(idx - continuePrompt.targetPage) <= 2))) ||
                          (streamIdx > 0 && idx === 0)
                        }
                        highlightOffset={
                          streamIdx === 0 && highlightTarget?.index === idx
                            ? highlightTarget.offset
                            : null
                        }
                      />
                    ))}
                  </div>

                  {/* Per-Chapter Completion Anchor */}
                  <div
                    id={streamIdx === 0 ? "chapter-bottom-completion-anchor" : undefined}
                    data-stream-completion-id={entryChId}
                    className="h-2 w-full"
                  />
                </div>
              );
            })}
          </div>

          {/* Continuous Next-Chapter Auto-Load Sentinel */}
          <div
            ref={continuousSentinelRef}
            data-testid="continuous-scroll-sentinel"
            className="h-4 w-full"
          />

          {/* Stream Footer: Seamless Auto-Stream when Continuous is ON, or Clean 3-Col Bar when OFF */}
          <div data-reader-interactive="true" data-no-snow className="pb-12">
            {settings.continuousScroll ? (
              <>
                {loadingNextContinuousSlug ? (
                  <div
                    data-testid="continuous-loading-pill"
                    className="my-6 flex items-center justify-center gap-2 text-xs font-medium text-muted-foreground"
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>
                      Loading Chapter {nextAfterStream?.chapter_number ?? ""}…
                    </span>
                  </div>
                ) : lockedNextContinuousChapter ? (
                  <div className="my-6 mx-2 sm:mx-0 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-950/30 px-4 py-3 text-xs text-amber-100">
                    <div className="flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      <span>
                        Chapter {lockedNextContinuousChapter.chapter_number} is scheduled for early hold.
                      </span>
                    </div>
                    <NextLink
                      href={`/title/${seriesSlug}/${getCleanChapterSlug(lockedNextContinuousChapter)}`}
                      className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1 font-semibold text-amber-100 hover:bg-amber-500/30 transition-colors"
                    >
                      View timer
                    </NextLink>
                  </div>
                ) : nextAfterStream ? (
                  <div className="my-6 flex justify-center">
                    <button
                      type="button"
                      data-testid="continuous-next-indicator"
                      onClick={() => onLoadNextContinuous?.()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-1)]/85 px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary/45 hover:text-foreground cursor-pointer transition-colors"
                    >
                      <ArrowDown className="h-3.5 w-3.5 text-primary" />
                      <span>
                        Continue scrolling for Chapter {nextAfterStream.chapter_number}
                      </span>
                    </button>
                  </div>
                ) : (
                  (() => {
                    const tailEntry = streamEntries[streamEntries.length - 1];
                    const tailChId = String(tailEntry?.chapter?.id || chapterId);
                    const tailChNum = Number(tailEntry?.chapter?.chapter_number ?? chapterNumber);
                    return (
                      <div className="mt-6 space-y-5 px-2 sm:px-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]/92 px-4 py-3 text-xs">
                          <div className="flex items-center gap-2 text-foreground font-medium">
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                            <span>Caught up through Chapter {tailChNum}</span>
                          </div>
                          <NextLink
                            href={`/title/${seriesSlug}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 font-semibold text-foreground hover:border-primary/45 transition-colors"
                          >
                            <BookOpen className="h-3.5 w-3.5 text-primary" />
                            <span>Back to {seriesTitle || "Series"}</span>
                          </NextLink>
                        </div>

                        {settings.focusMode ? (
                          <div className="flex justify-center">
                            <button
                              type="button"
                              onClick={() => updateSettings({ focusMode: false })}
                              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-4 py-1.5 text-xs font-semibold text-neutral-200 cursor-pointer transition-colors"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Exit Focus Mode to view comments
                            </button>
                          </div>
                        ) : settings.commentsDisplayMode === "hidden" ? (
                          <div className="flex justify-center">
                            <button
                              type="button"
                              onClick={() => updateSettings({ commentsDisplayMode: "visible" })}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-1)]/85 hover:bg-[var(--surface-2)] px-4 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              Comments hidden · Show comments
                            </button>
                          </div>
                        ) : settings.commentsDisplayMode === "click-to-reveal" &&
                          !commentsRevealed ? (
                          <div className="flex justify-center">
                            <button
                              type="button"
                              onClick={() => onRevealComments?.()}
                              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] px-5 py-2.5 text-xs font-semibold text-foreground shadow-sm cursor-pointer transition-colors"
                            >
                              <MessageSquare className="h-3.5 w-3.5 text-primary" />
                              Click to reveal comments &amp; reactions
                            </button>
                          </div>
                        ) : (
                          <ChapterLikeAndMemes chapterId={tailChId} seriesId={seriesId} />
                        )}
                      </div>
                    );
                  })()
                )}
              </>
            ) : (
              /* Non-Continuous Single-Chapter Footer (only shown if user turns Continuous Scroll OFF) */
              <div className="mt-6 space-y-5 px-2 sm:px-0">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={!hasPrev}
                    onClick={onPrev}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 text-xs font-semibold text-foreground hover:bg-[var(--surface-2)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {prevChapter ? `Ch. ${prevChapter.chapter_number}` : "Previous"}
                    </span>
                  </button>
                  <NextLink
                    href={`/title/${seriesSlug}`}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 text-xs font-semibold text-foreground hover:bg-[var(--surface-2)] transition-colors"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span className="truncate">Series</span>
                  </NextLink>
                  <button
                    type="button"
                    disabled={!hasNext}
                    onClick={onNext}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-primary/45 bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <span className="truncate">
                      {nextChapter ? `Ch. ${nextChapter.chapter_number}` : "Next"}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </button>
                </div>

                {settings.focusMode ? (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => updateSettings({ focusMode: false })}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-4 py-1.5 text-xs font-semibold text-neutral-200 cursor-pointer transition-colors"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Exit Focus Mode to view comments
                    </button>
                  </div>
                ) : settings.commentsDisplayMode === "hidden" ? (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => updateSettings({ commentsDisplayMode: "visible" })}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-1)]/85 hover:bg-[var(--surface-2)] px-4 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Comments hidden · Show comments
                    </button>
                  </div>
                ) : settings.commentsDisplayMode === "click-to-reveal" && !commentsRevealed ? (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => onRevealComments?.()}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] px-5 py-2.5 text-xs font-semibold text-foreground shadow-sm cursor-pointer transition-colors"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-primary" />
                      Click to reveal comments &amp; reactions
                    </button>
                  </div>
                ) : (
                  <ChapterLikeAndMemes chapterId={chapterId} seriesId={seriesId} />
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {linkedMoment && (
        <div className="fixed bottom-20 left-3 z-[70] w-[min(340px,calc(100vw-1.5rem))] rounded-2xl border border-purple-400/35 bg-[#111116]/95 p-2.5 shadow-2xl backdrop-blur-md sm:bottom-5 sm:left-5">
          <div className="flex gap-3">
            <img
              src={linkedMoment.media_url}
              alt={linkedMoment.caption || "Linked Moment"}
              className="h-24 w-20 shrink-0 rounded-xl bg-black/50 object-cover"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/35 bg-purple-500/15 px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-purple-200">
                  <Sparkles className="h-3 w-3" />
                  Moment
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLinkedMoment(null);
                    setHighlightTarget(null);
                  }}
                  aria-label="Dismiss linked Moment"
                  className="grid h-6 w-6 place-items-center rounded-lg text-neutral-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="line-clamp-2 text-xs text-neutral-100">
                {linkedMoment.caption ||
                  `Captured from Chapter ${linkedMoment.chapter_number ?? chapterNumber} Page ${linkedMoment.page_number}.`}
              </p>
              <div className="truncate text-[10px] font-mono text-neutral-400">
                @{linkedMoment.username || "Reader"} · Ch.{" "}
                {linkedMoment.chapter_number ?? chapterNumber} · Page {linkedMoment.page_number}
              </div>
              <NextLink
                href={`/title/${encodeURIComponent(linkedMoment.series_slug || seriesSlug)}?tab=moments`}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300 transition-colors hover:text-purple-200"
              >
                View series Moments
                <ExternalLink className="h-3 w-3" />
              </NextLink>
            </div>
          </div>
        </div>
      )}

      {captureTarget && (
        <MomentCaptureDialog
          imageUrl={captureTarget.imageUrl}
          offsetRatio={captureTarget.offsetRatio}
          seriesId={seriesId}
          seriesSlug={seriesSlug}
          seriesTitle={seriesTitle}
          chapterId={captureTarget.targetChapterId}
          chapterNumber={captureTarget.targetChapterNumber}
          chapterSlug={captureTarget.targetChapterSlug}
          pageNumber={captureTarget.pageNumber}
          onClose={() => setCaptureTarget(null)}
          onSaved={(moment) => {
            setLinkedMoment(moment);
            setHighlightTarget({
              index: captureTarget.pageIndex,
              offset: captureTarget.offsetRatio,
            });
          }}
        />
      )}
    </>
  );
}

function NovelView({
  content,
  chapterId,
  seriesId,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  seriesSlug,
  seriesTitle,
  seriesCoverUrl,
  seriesType,
  cloudPosition,
  chapterNumber,
  chapterTitle,
  illustrations = [],
  chapterSlug,
  allChapters = [],
  settingsOpen,
  onSettingsOpenChange,
}: {
  content: string;
  chapterId: string;
  seriesId: string;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  seriesSlug: string;
  seriesTitle: string;
  seriesCoverUrl?: string | null;
  seriesType?: string | null;
  cloudPosition?: any | null;
  chapterNumber: number;
  chapterTitle?: string | null;
  illustrations?: string[];
  chapterSlug?: string;
  allChapters?: Array<{ id: string; slug: string; chapter_number: number; title?: string | null }>;
  settingsOpen?: boolean;
  onSettingsOpenChange?: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [settings, setSettings] = useState<NovelReaderSettings>(DEFAULT_NOVEL_SETTINGS);
  const [internalSettingsOpen, setInternalSettingsOpen] = useState(false);
  const isSettingsOpen = settingsOpen ?? internalSettingsOpen;
  const setIsSettingsOpen = useCallback(
    (next: boolean) => {
      setInternalSettingsOpen(next);
      onSettingsOpenChange?.(next);
    },
    [onSettingsOpenChange]
  );
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isBookmarked, setIsBookmarked] = useState(false);

  // Keep a ref so the consent-change handler always sees the latest settings
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Load preferences: cookie (cross-subdomain, persists a year) or sessionStorage
  // fallback for visitors who rejected cookies. Runs on mount.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const loaded = loadNovelSettings();
    if (!cookiesAllowed()) {
      // Rejected consent: overlay any in-session settings from sessionStorage
      const sessionPartial = loadSessionNovelSettings();
      setSettings({ ...loaded, ...(sessionPartial || {}) });
    } else {
      setSettings(loaded);
    }
    // If consent flips to accepted mid-session, re-save so session settings
    // graduate into the persistent cookie.
    const onConsentChange = () => {
      if (cookiesAllowed()) saveNovelSettings(settingsRef.current);
    };
    window.addEventListener("vnr-cookie-consent-change", onConsentChange);
    return () => window.removeEventListener("vnr-cookie-consent-change", onConsentChange);
  }, []);

  const updateSettings = useCallback((updater: Partial<NovelReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...updater };
      saveNovelSettings(next);
      return next;
    });
  }, []);

  // Sync bookmark state for series
  useEffect(() => {
    if (!seriesId) return;
    if (!user) {
      try {
        const favs: string[] = JSON.parse(localStorage.getItem("vnr_favorites") || "[]");
        setIsBookmarked(favs.includes(seriesId));
      } catch {
        setIsBookmarked(false);
      }
      return;
    }

    supabase
      .from("bookmarks")
      .select("id")
      .eq("user_id", user.id)
      .eq("series_id", seriesId)
      .maybeSingle()
      .then(({ data }) => {
        setIsBookmarked(!!data);
      });
  }, [seriesId, user]);

  const handleToggleBookmark = useCallback(async () => {
    if (!seriesId) return;
    if (!user) {
      try {
        const favs: string[] = JSON.parse(localStorage.getItem("vnr_favorites") || "[]");
        const already = favs.includes(seriesId);
        const next = already ? favs.filter((id) => id !== seriesId) : [...favs, seriesId];
        localStorage.setItem("vnr_favorites", JSON.stringify(next));
        setIsBookmarked(!already);
        toast.success(!already ? "Added to your bookmarks" : "Removed from bookmarks");
      } catch {
        toast.error("Could not update bookmarks");
      }
      return;
    }

    if (isBookmarked) {
      const { error } = await supabase
        .from("bookmarks")
        .delete()
        .eq("user_id", user.id)
        .eq("series_id", seriesId);
      if (!error) {
        setIsBookmarked(false);
        toast.success("Removed from bookmarks");
      }
    } else {
      const { error } = await supabase
        .from("bookmarks")
        .insert({
          user_id: user.id,
          series_id: seriesId,
        });
      if (!error) {
        setIsBookmarked(true);
        toast.success("Added to your bookmarks");
      }
    }
  }, [seriesId, user, isBookmarked]);

  // Exact reading position tracking & continue where left off prompt for novels
  type NovelContinuePromptData = {
    percent: number;
    scrollRatio: number;
    scrollTop: number;
  };
  const [continuePrompt, setContinuePrompt] = useState<NovelContinuePromptData | null>(null);
  const restoredNovelChapterRef = useRef<string | null>(null);
  const isRestoringRef = useRef(true);
  const restoreLockUntilRef = useRef(0);
  const currentChapterSlug = getCleanChapterSlug(chapterSlug || chapterNumber.toString());

  // Resolve chapter title nicely
  const resolvedChapterTitle = useMemo(() => {
    const raw = (
      chapterTitle ||
      allChapters?.find(
        (c) =>
          c.id === chapterId ||
          c.chapter_number === chapterNumber ||
          c.slug === chapterSlug ||
          getCleanChapterSlug(c) === getCleanChapterSlug(chapterSlug || "")
      )?.title ||
      ""
    ).trim();

    if (!raw) return "";

    const prefixRegex = new RegExp(`^(?:chapter|ch\\.?)\\s*${chapterNumber}\\s*[:\\-–—]?\\s*`, "i");
    if (prefixRegex.test(raw)) {
      return raw.replace(prefixRegex, "").trim();
    }
    return raw;
  }, [chapterTitle, allChapters, chapterId, chapterNumber, chapterSlug]);

  // Release restoration guard ONLY after restoration grace window has passed
  useEffect(() => {
    const handleUserInteraction = () => {
      if (Date.now() < restoreLockUntilRef.current) return;
      isRestoringRef.current = false;
    };
    window.addEventListener("wheel", handleUserInteraction, { passive: true });
    window.addEventListener("touchstart", handleUserInteraction, { passive: true });
    window.addEventListener("keydown", handleUserInteraction, { passive: true });
    return () => {
      window.removeEventListener("wheel", handleUserInteraction);
      window.removeEventListener("touchstart", handleUserInteraction);
      window.removeEventListener("keydown", handleUserInteraction);
    };
  }, []);

  // Safe scroll helper that locks restoration guard and scrolls accurately
  const performNovelScrollToTarget = useCallback(
    (sRatio?: number, sTop?: number, smooth: boolean = true) => {
      isRestoringRef.current = true;
      restoreLockUntilRef.current = Date.now() + (smooth ? 1500 : 400);

      let scrolled = false;
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollHeight > 0 && sRatio != null && sRatio > 0) {
        window.scrollTo({ top: sRatio * scrollHeight, behavior: smooth ? "smooth" : "instant" });
        scrolled = true;
      } else if (sTop != null && sTop > 50) {
        window.scrollTo({ top: sTop, behavior: smooth ? "smooth" : "instant" });
        scrolled = true;
      }

      if (scrolled) {
        const releaseGuard = () => {
          const remaining = Math.max(0, restoreLockUntilRef.current - Date.now());
          setTimeout(() => {
            isRestoringRef.current = false;
          }, remaining);
        };

        if (typeof window !== "undefined" && "onscrollend" in window) {
          const onEnd = () => {
            window.removeEventListener("scrollend", onEnd);
            releaseGuard();
          };
          window.addEventListener("scrollend", onEnd, { once: true, passive: true });
          setTimeout(onEnd, smooth ? 1400 : 300);
        } else {
          setTimeout(releaseGuard, smooth ? 1400 : 300);
        }
      }

      return scrolled;
    },
    []
  );

  // Track page scroll progress for the top progress bar & position saving
  useEffect(() => {
    if (!chapterId || !content) return;

    const handleScroll = () => {
      if (isRestoringRef.current || Date.now() < restoreLockUntilRef.current) return;

      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      const scrollRatio = scrollHeight > 0 ? scrollTop / scrollHeight : 0;
      const progress = scrollHeight > 0 ? Math.round((scrollTop / scrollHeight) * 100) : 0;
      setScrollProgress((prev) => (prev === progress ? prev : progress));

      saveChapterReadingPosition(
        {
          chapterId,
          seriesId,
          seriesSlug,
          seriesTitle,
          seriesCoverUrl: seriesCoverUrl ?? null,
          seriesType: seriesType ?? "novel",
          readingMode: "novel",
          chapterSlug: currentChapterSlug,
          chapterNumber,
          chapterTitle: chapterTitle ?? null,
          pageIndex: 0,
          pageCount: null,
          scrollRatio,
          scrollTop,
        },
        user?.id ?? "guest"
      );
    };

    let scrollTimeout: NodeJS.Timeout;
    const throttledScroll = () => {
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(handleScroll, 120);
    };

    window.addEventListener("scroll", throttledScroll, { passive: true });

    return () => {
      clearTimeout(scrollTimeout);
      window.removeEventListener("scroll", throttledScroll);
      if (!isRestoringRef.current && Date.now() >= restoreLockUntilRef.current) {
        handleScroll();
      }
    };
  }, [user?.id,chapterId, content, seriesSlug, chapterNumber, currentChapterSlug]);

  // Restore exact scroll position on visited novel chapters across devices
  useEffect(() => {
    if (!chapterId || !content) return;

    if (restoredNovelChapterRef.current !== (user?.id ?? "guest") + ":" + chapterId) {
      restoredNovelChapterRef.current = (user?.id ?? "guest") + ":" + chapterId;
      isRestoringRef.current = true;
      restoreLockUntilRef.current = Date.now() + 1200;

      if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
        window.history.scrollRestoration = "manual";
      }

      let urlRatio: number | null = null;
      if (typeof window !== "undefined") {
        const rParam = new URLSearchParams(window.location.search).get("r");
        if (rParam && !Number.isNaN(Number(rParam)) && Number(rParam) >= 0.03) {
          urlRatio = Math.min(1, Number(rParam));
        }
      }

      const savedPos = getChapterReadingPosition(chapterId, user?.id ?? "guest", "novel");
      const savedLocalProgress = parseInt(
        localStorage.getItem(`chapter-progress-${user?.id ?? "guest"}:${chapterId}`) || "0",
        10
      );
      const merged = resolveFreshestReadingPosition(
        savedPos,
        cloudPosition
          ? {
              chapterId,
              chapterSlug: currentChapterSlug,
              chapterNumber,
              seriesSlug,
              pageIndex: 0,
              pageCount: null,
              scrollRatio: cloudPosition.scroll_ratio,
              progress: cloudPosition.progress,
              updatedAt: cloudPosition.updated_at,
            }
          : null
      );

      const resolvedRatio =
        urlRatio ?? merged?.scrollRatio ?? (savedLocalProgress > 0 ? savedLocalProgress / 100 : 0);
      const percent = Math.max(merged?.progress ?? 0, Math.round(resolvedRatio * 100), savedLocalProgress);
      const hasProgress =
        urlRatio != null ||
        ((resolvedRatio >= 0.04 || (merged?.scrollTop != null && merged.scrollTop > 60) || savedLocalProgress > 5) &&
          percent < 98);

      if (!hasProgress) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        if (typeof document !== "undefined") {
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
        }
        setContinuePrompt(null);
        restoreLockUntilRef.current = 0;
        isRestoringRef.current = false;
        return;
      }

      const promptData: NovelContinuePromptData = {
        percent,
        scrollRatio: savedPos?.scrollRatio || percent / 100,
        scrollTop: savedPos?.scrollTop || 0,
      };
      setContinuePrompt(promptData);

      const abort = new AbortController();
      void (async () => {
        await waitForLayoutStabilization(
          () => document.querySelector("article.font-novel") as HTMLElement | null,
          { signal: abort.signal, maxFrames: 8, fontTimeoutMs: 160 }
        );
        if (abort.signal.aborted) return;
        performNovelScrollToTarget(promptData.scrollRatio, promptData.scrollTop, false);
      })();

      return () => abort.abort();
    }
  }, [user?.id,chapterId, content, performNovelScrollToTarget]);

  // Auto Scroll Engine
  useEffect(() => {
    if (!settings.autoScroll) return;
    let rafId: number;
    let lastTime = performance.now();
    const pxPerSec = settings.autoScrollSpeed * 18;

    const step = (now: number) => {
      const delta = (now - lastTime) / 1000;
      lastTime = now;
      window.scrollBy(0, pxPerSec * delta);
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [settings.autoScroll, settings.autoScrollSpeed]);

  // Auto Next upon reaching bottom (rAF throttled)
  useEffect(() => {
    if (!settings.autoNext || !hasNext) return;
    let raf = 0;
    const checkBottom = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (
          window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 60
        ) {
          onNext();
        }
      });
    };
    window.addEventListener("scroll", checkBottom, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", checkBottom);
    };
  }, [settings.autoNext, hasNext, onNext]);

  // Word count calculation
  const wordCount = useMemo(() => {
    if (!content) return 0;
    const clean = content.replace(/<[^>]+>/g, " ").trim();
    if (!clean) return 0;
    return clean.split(/\s+/).length;
  }, [content]);

  // Bionic Reading formatter
  const renderBionicParagraph = useCallback((text: string) => {
    const tokens = text.split(/(\s+)/);
    return tokens.map((token, idx) => {
      if (/^\s+$/.test(token)) return token;
      const match = token.match(/^([^a-zA-Z0-9]*)([a-zA-Z0-9]+)([^a-zA-Z0-9]*)$/);
      if (!match) return token;
      const [, leading, word, trailing] = match;
      const mid = Math.ceil(word.length / 2);
      const boldPart = word.slice(0, mid);
      const restPart = word.slice(mid);
      return (
        <span key={idx}>
          {leading}
          <strong className="font-extrabold opacity-100">{boldPart}</strong>
          <span className="opacity-80">{restPart}</span>
          {trailing}
        </span>
      );
    });
  }, []);

  // Determine content mode (HTML vs Plain Text split)
  const isHtml = useMemo(
    () => /<\/?(p|div|br|strong|b|em|i|h[1-6]|blockquote|span|ul|ol|li)[>\s]/i.test(content),
    [content]
  );

  const plainTextParagraphs = useMemo(() => {
    if (isHtml) return [];
    const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const rawLines = normalized.split("\n");

    return rawLines
      .map((line) => line.replace(/[ \t]+$/, ""))
      .filter((line) => line.trim().length > 0);
  }, [content, isHtml]);

  // Theme & Accent Configurations
  const activeTheme = useMemo(() => {
    return NOVEL_THEMES.find((t) => t.id === settings.theme) || NOVEL_THEMES[0];
  }, [settings.theme]);

  const activeAccent = useMemo(() => {
    return NOVEL_ACCENTS.find((a) => a.id === settings.accentColor) || NOVEL_ACCENTS[0];
  }, [settings.accentColor]);

  const resolvedFontFamily = useMemo(() => {
    switch (settings.fontFamily) {
      case "source-serif":
        return "'Source Serif 4', 'Source Serif 4 Fallback', 'Lora', Georgia, 'Times New Roman', serif";
      case "dyslexic":
        return "'OpenDyslexic', 'Open-Dyslexic', 'Comic Sans MS', sans-serif";
      case "roboto":
        return "'Roboto', 'Inter', sans-serif";
      case "lora":
        return "'Lora', 'Lora Fallback', Georgia, 'Times New Roman', serif";
      case "mono":
        return "'JetBrains Mono', 'JetBrains Mono Fallback', monospace";
      default:
        return "var(--font-theme-body, 'Inter', 'Inter Fallback', system-ui, -apple-system, sans-serif)";
    }
  }, [settings.fontFamily]);

  const isLightTheme = settings.theme === "sepia" || settings.theme === "cream";

  return (
    <div
      className="relative min-h-screen transition-colors duration-300"
      style={{
        backgroundColor: activeTheme.bgHex,
        color: activeTheme.textHex,
        borderColor: activeTheme.borderHex,
        ["--background" as any]: activeTheme.bgHex,
        ["--color-background" as any]: activeTheme.bgHex,
        ["--foreground" as any]: activeTheme.textHex,
        ["--color-foreground" as any]: activeTheme.textHex,
        ["--card" as any]: activeTheme.cardHex,
        ["--color-card" as any]: activeTheme.cardHex,
        ["--card-foreground" as any]: activeTheme.textHex,
        ["--color-card-foreground" as any]: activeTheme.textHex,
        ["--popover" as any]: activeTheme.panelHex,
        ["--color-popover" as any]: activeTheme.panelHex,
        ["--popover-foreground" as any]: activeTheme.textHex,
        ["--color-popover-foreground" as any]: activeTheme.textHex,
        ["--border" as any]: activeTheme.borderHex,
        ["--color-border" as any]: activeTheme.borderHex,
        ["--muted" as any]: activeTheme.panelHex,
        ["--color-muted" as any]: activeTheme.panelHex,
        ["--muted-foreground" as any]: activeTheme.metaHex,
        ["--color-muted-foreground" as any]: activeTheme.metaHex,
        ["--secondary" as any]: isLightTheme ? "rgba(0, 0, 0, 0.05)" : "rgba(255, 255, 255, 0.08)",
        ["--color-secondary" as any]: isLightTheme ? "rgba(0, 0, 0, 0.05)" : "rgba(255, 255, 255, 0.08)",
        ["--secondary-foreground" as any]: activeTheme.textHex,
        ["--input" as any]: activeTheme.cardHex,
        ["--color-input" as any]: activeTheme.cardHex,
        ["--primary" as any]: activeAccent.hex,
        ["--color-primary" as any]: activeAccent.hex,
        ["--primary-foreground" as any]: "#ffffff",
        ["--accent" as any]: activeAccent.hex,
        ["--color-accent" as any]: activeAccent.hex,
        ["--accent-foreground" as any]: "#ffffff",
      }}
    >
      {/* Subtle Bottom-Docked Continue Where You Left Off Prompt (Zero UI at top of screen) */}
      {continuePrompt && (
        <div
          data-reader-overlay
          data-no-snow
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 animate-in fade-in slide-in-from-bottom-3 duration-250 pointer-events-auto select-none max-w-[calc(100vw-1.5rem)]"
        >
          <div
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:pl-3.5 sm:pr-2 py-2 rounded-full text-white shadow-xl border border-white/20 backdrop-blur-md transition-all"
            style={{ backgroundColor: activeAccent.hex }}
          >
            <button
              type="button"
              onClick={() => {
                performNovelScrollToTarget(continuePrompt.scrollRatio, continuePrompt.scrollTop, true);
              }}
              className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-[13px] font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer truncate"
            >
              <ArrowDown className="h-3.5 w-3.5 stroke-[2.5] shrink-0" />
              <span className="truncate">Continue where you left off</span>
              {continuePrompt.percent > 0 && (
                <span className="text-[11px] bg-black/25 px-1.5 py-0.5 rounded-full font-mono font-bold shrink-0 tabular-nums">
                  {continuePrompt.percent}%
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setContinuePrompt(null);
              }}
              className="ml-0.5 p-1 rounded-full hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer shrink-0"
              title="Dismiss"
              aria-label="Dismiss continue prompt"
            >
              <X className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
          </div>
        </div>
      )}

      {/* Dynamic Max-Width Container */}
      <div
        className="mx-auto px-4 sm:px-6 py-10 transition-all duration-300"
        style={{
          maxWidth: `${settings.pageWidth}%`,
          width: "100%",
        }}
      >
        {/* Title Header */}
        <div
          className="mb-8 border-b pb-6 text-center"
          style={{ borderColor: activeTheme.borderHex }}
        >
          <p
            className="text-xs uppercase tracking-widest mb-1.5 font-bold"
            style={{ color: activeAccent.textHex }}
          >
            {seriesTitle}
          </p>

          <h1 className="type-page-title mb-2">
            Chapter {chapterNumber}{resolvedChapterTitle ? `: ${resolvedChapterTitle}` : ""}
          </h1>

          {wordCount > 0 && (
            <p className="type-meta font-mono font-medium tabular-nums opacity-75">
              [ {wordCount.toLocaleString()} words ]
            </p>
          )}
        </div>

        {/* Content Body */}
        <article
          className={`font-novel ${
            settings.copyText ? "select-text" : "select-none"
          }`}
          style={{
            fontSize: `${(settings.fontSize / 16).toFixed(4)}rem`,
            fontFamily: resolvedFontFamily,
            lineHeight: settings.lineHeight,
            textAlign: settings.textAlign,
            textJustify: settings.textAlign === "justify" ? "inter-word" : undefined,
            textAlignLast: settings.textAlign === "justify" ? "left" : (settings.textAlign as any),
            ["--novel-font-family" as any]: resolvedFontFamily,
            ["--novel-paragraph-spacing" as any]: `${Math.max(5, settings.paragraphSpacing)}px`,
            ["--novel-text-indent" as any]: settings.textIndent ? "2rem" : "0px",
            ["--novel-text-align" as any]: settings.textAlign,
            ["--novel-text-justify" as any]: settings.textAlign === "justify" ? "inter-word" : "auto",
            ["--novel-text-align-last" as any]: settings.textAlign === "justify" ? "left" : settings.textAlign,
            ["--novel-white-space" as any]: settings.textAlign === "justify" ? "normal" : "pre-wrap",
          }}
        >
          {/* Illustrations if any exist */}
          {illustrations && illustrations.length > 0 && (
            <div className="mb-8 space-y-4">
              {illustrations.map((url, idx) => (
                <div
                  key={idx}
                  className="rounded-lg overflow-hidden border shadow-md"
                  style={{ borderColor: activeTheme.borderHex }}
                >
                  {isVideoUrl(url) ? (
                    <video
                      src={url}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-auto max-h-[600px] object-contain mx-auto"
                    />
                  ) : (
                    <img
                      src={url}
                      alt={`Illustration ${idx + 1}`}
                      className="w-full h-auto max-h-[600px] object-contain mx-auto"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {isHtml ? (
            <div
              className={`novel-body-text select-text ${settings.textAlign === "justify" ? "whitespace-normal" : "whitespace-pre-wrap"}`}
              style={{
                fontFamily: resolvedFontFamily,
                textAlign: settings.textAlign,
                textJustify: settings.textAlign === "justify" ? "inter-word" : undefined,
                textAlignLast: settings.textAlign === "justify" ? "left" : undefined,
                whiteSpace: settings.textAlign === "justify" ? "normal" : "pre-wrap",
                ["--novel-font-family" as any]: resolvedFontFamily,
                ["--novel-paragraph-spacing" as any]: `${Math.max(5, settings.paragraphSpacing)}px`,
                ["--novel-text-indent" as any]: settings.textIndent ? "2rem" : "0px",
                ["--novel-text-align" as any]: settings.textAlign,
                ["--novel-text-justify" as any]: settings.textAlign === "justify" ? "inter-word" : "auto",
                ["--novel-text-align-last" as any]: settings.textAlign === "justify" ? "left" : settings.textAlign,
                ["--novel-white-space" as any]: settings.textAlign === "justify" ? "normal" : "pre-wrap",
              }}
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(content) }}
            />
          ) : (
            <div
              className={`novel-body-text select-text ${settings.textAlign === "justify" ? "whitespace-normal" : "whitespace-pre-wrap"}`}
              style={{
                fontFamily: resolvedFontFamily,
                textAlign: settings.textAlign,
                textJustify: settings.textAlign === "justify" ? "inter-word" : undefined,
                textAlignLast: settings.textAlign === "justify" ? "left" : undefined,
                whiteSpace: settings.textAlign === "justify" ? "normal" : "pre-wrap",
                ["--novel-font-family" as any]: resolvedFontFamily,
                ["--novel-paragraph-spacing" as any]: `${Math.max(5, settings.paragraphSpacing)}px`,
                ["--novel-text-indent" as any]: settings.textIndent ? "2rem" : "0px",
                ["--novel-text-align" as any]: settings.textAlign,
                ["--novel-text-justify" as any]: settings.textAlign === "justify" ? "inter-word" : "auto",
                ["--novel-text-align-last" as any]: settings.textAlign === "justify" ? "left" : settings.textAlign,
                ["--novel-white-space" as any]: settings.textAlign === "justify" ? "normal" : "pre-wrap",
              }}
            >
              {plainTextParagraphs.map((p, i) => (
                <p
                  key={i}
                  className={settings.textAlign === "justify" ? "whitespace-normal" : "whitespace-pre-wrap"}
                  style={{
                    fontFamily: resolvedFontFamily,
                    marginBottom: `${Math.max(5, settings.paragraphSpacing)}px`,
                    textIndent: settings.textIndent ? "2rem" : undefined,
                    textAlign: settings.textAlign,
                    textJustify: settings.textAlign === "justify" ? "inter-word" : undefined,
                    textAlignLast: settings.textAlign === "justify" ? "left" : undefined,
                    whiteSpace: settings.textAlign === "justify" ? "normal" : "pre-wrap",
                  }}
                >
                  {settings.bionicReading ? renderBionicParagraph(p) : p}
                </p>
              ))}
            </div>
          )}
        </article>

        {/* Chapter bottom completion anchor */}
        <div id="chapter-bottom-completion-anchor" className="h-4 w-full" />

        <div
          data-reader-interactive="true"
          className="mt-8 border-t pt-6"
          style={{ borderColor: activeTheme.borderHex }}
        >
          <ChapterLikeAndMemes
            chapterId={chapterId}
            seriesId={seriesId}
            theme={activeTheme}
            accent={activeAccent}
          />
        </div>
      </div>

      {/* Typography, Themes, Spacing, and Reading Preferences Drawer */}
      <NovelSettingsPanel
        settings={settings}
        updateSettings={updateSettings}
        isOpen={isSettingsOpen}
        onOpen={() => setIsSettingsOpen(true)}
        onClose={() => setIsSettingsOpen(false)}
        chapterTitle={resolvedChapterTitle}
        chapterNumber={chapterNumber}
        seriesSlug={seriesSlug}
        hasPrev={hasPrev}
        hasNext={hasNext}
        onPrev={onPrev}
        onNext={onNext}
        isBookmarked={isBookmarked}
        onToggleBookmark={handleToggleBookmark}
        novelTextContent={content}
      />
    </div>
  );
}

// Chapter Navigation Component
function ChapterNavigation({
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  seriesSlug,
}: {
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  seriesSlug?: string;
}) {
  return (
    <div data-no-snow className="my-6 sm:my-8 flex items-center justify-between gap-2 sm:gap-3">
      {/* Previous Chapter Button */}
      <Button
        variant="outline"
        size="lg"
        disabled={!hasPrev}
        onClick={onPrev}
        className="flex-1 h-10 sm:h-11 px-2.5 sm:px-4 text-xs sm:text-sm font-semibold"
      >
        <ChevronLeft className="mr-1 sm:mr-2 h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
        <span className="hidden sm:inline">Previous Chapter</span>
        <span className="sm:hidden">Prev Chapter</span>
      </Button>

      {/* Series Info Button (Middle) */}
      {seriesSlug && (
        <Button
          asChild
          variant="secondary"
          size="lg"
          className="h-10 sm:h-11 px-3 sm:px-5 shrink-0"
        >
          <NextLink
            href={`/title/${seriesSlug}`}
            title="Series Info"
            aria-label="Back to series info"
          >
            <BookOpen className="h-4 w-4 sm:h-5 sm:w-5" />
          </NextLink>
        </Button>
      )}

      {/* Next Chapter or Home Button */}
      {hasNext ? (
        <Button
          size="lg"
          onClick={onNext}
          className="flex-1 h-10 sm:h-11 px-2.5 sm:px-4 text-xs sm:text-sm font-semibold"
        >
          <span className="hidden sm:inline">Next Chapter</span>
          <span className="sm:hidden">Next Chapter</span>
          <ChevronRight className="ml-1 sm:ml-2 h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
        </Button>
      ) : (
        <Button
          asChild
          size="lg"
          className="flex-1 h-10 sm:h-11 px-2.5 sm:px-4 text-xs sm:text-sm font-semibold"
        >
          <NextLink href="/home">
            <Home className="mr-1 sm:mr-2 h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
            <span>Home</span>
          </NextLink>
        </Button>
      )}
    </div>
  );
}

// Floating Controls Sidebar (like in the image)
function FloatingControls({
  isFullscreen,
  toggleFullscreen,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  seriesSlug,
  allChapters,
  currentChapterSlug,
  chapterId,
  seriesId,
  seriesTitle,
  showChapters,
  setShowChapters,
  showSpeedControl,
  setShowSpeedControl,
  canManage,
  onLiveEdit,
  onLiveCreate,
}: {
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  seriesSlug: string;
  allChapters: Array<{ id: string; slug: string; chapter_number: number; title?: string | null }>;
  currentChapterSlug: string;
  chapterId: string;
  seriesId: string;
  seriesTitle: string;
  showChapters: boolean;
  setShowChapters: (show: boolean) => void;
  showSpeedControl: boolean;
  setShowSpeedControl: (show: boolean) => void;
  canManage?: boolean;
  onLiveEdit?: () => void;
  onLiveCreate?: () => void;
}) {
  const navigate = useNavigate();
  const [showReport, setShowReport] = useState(false);
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(3); // 1-10 scale, 3 = slow
  const scrollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-scroll logic
  useEffect(() => {
    if (autoScrollEnabled) {
      // Clear any existing interval
      if (scrollIntervalRef.current) {
        clearInterval(scrollIntervalRef.current);
      }

      // Calculate scroll amount based on speed (1-10 scale)
      // Speed 1 = 0.5px per 16ms, Speed 10 = 5px per 16ms
      const scrollAmount = scrollSpeed * 0.5;

      scrollIntervalRef.current = setInterval(() => {
        window.scrollBy({ top: scrollAmount, behavior: "auto" });

        // Stop if reached bottom
        if (window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight) {
          setAutoScrollEnabled(false);
        }
      }, 16); // ~60fps

      return () => {
        if (scrollIntervalRef.current) {
          clearInterval(scrollIntervalRef.current);
        }
      };
    } else {
      if (scrollIntervalRef.current) {
        clearInterval(scrollIntervalRef.current);
      }
    }
  }, [autoScrollEnabled, scrollSpeed]);

  // Stop auto-scroll on manual scroll or interaction
  useEffect(() => {
    const handleUserScroll = (e: WheelEvent | TouchEvent) => {
      if (autoScrollEnabled) {
        setAutoScrollEnabled(false);
      }
    };

    const handleKeyPress = (e: KeyboardEvent) => {
      if (
        autoScrollEnabled &&
        ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Space"].includes(e.key)
      ) {
        setAutoScrollEnabled(false);
      }
    };

    window.addEventListener("wheel", handleUserScroll, { passive: true });
    window.addEventListener("touchmove", handleUserScroll, { passive: true });
    window.addEventListener("keydown", handleKeyPress);

    return () => {
      window.removeEventListener("wheel", handleUserScroll);
      window.removeEventListener("touchmove", handleUserScroll);
      window.removeEventListener("keydown", handleKeyPress);
    };
  }, [autoScrollEnabled]);

  const toggleAutoScroll = () => {
    setAutoScrollEnabled((prev) => !prev);
    if (!autoScrollEnabled) {
      setShowSpeedControl(false);
    }
  };

  return (
    <>
      {/* Floating Vertical Sidebar */}
      <div className="fixed right-2 min-[1280px]:right-4 min-[1536px]:right-6 top-1/2 -translate-y-1/2 z-50 hidden md:flex flex-col gap-1.5 lg:gap-2 bg-card rounded-full p-1.5 lg:p-2 border border-border/50 shadow-xl">
        {/* Previous Chapter */}
        <button
          onClick={onPrev}
          disabled={!hasPrev}
          className="p-2 lg:p-2.5 xl:p-3 rounded-full hover:bg-primary/20 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          title="Previous Chapter"
        >
          <ChevronLeft className="h-4 w-4 lg:h-5 lg:w-5" />
        </button>

        {/* Auto Scroll Toggle */}
        <button
          onClick={toggleAutoScroll}
          className={`p-2 lg:p-2.5 xl:p-3 rounded-full transition-colors ${
            autoScrollEnabled
              ? "bg-violet-600 text-white hover:bg-violet-700 shadow-md shadow-violet-900/40"
              : "hover:bg-primary/20"
          }`}
          title={autoScrollEnabled ? "Pause Auto Scroll" : "Start Auto Scroll"}
        >
          {autoScrollEnabled ? <Pause className="h-4 w-4 lg:h-5 lg:w-5" /> : <Play className="h-4 w-4 lg:h-5 lg:w-5" />}
        </button>

        {/* Speed Control Button */}
        {autoScrollEnabled && (
          <button
            onClick={() => setShowSpeedControl(!showSpeedControl)}
            className="p-2 lg:p-2.5 xl:p-3 rounded-full hover:bg-primary/20 transition-colors text-xs font-bold"
            title="Adjust Speed"
          >
            {scrollSpeed}x
          </button>
        )}

        {/* Chapter List */}
        <button
          onClick={() => setShowChapters(!showChapters)}
          className="p-2 lg:p-2.5 xl:p-3 rounded-full hover:bg-primary/20 transition-colors"
          title="Chapters"
        >
          <List className="h-4 w-4 lg:h-5 lg:w-5" />
        </button>

        {/* Home */}
        <Link
          to="/home"
          className="p-2 lg:p-2.5 xl:p-3 rounded-full hover:bg-primary/20 transition-colors"
          title="Home"
        >
          <Home className="h-4 w-4 lg:h-5 lg:w-5" />
        </Link>

        {/* Back to series */}
        <Link
          to="/title/$slug"
          params={{ slug: seriesSlug }}
          className="p-2 lg:p-2.5 xl:p-3 rounded-full hover:bg-primary/20 transition-colors"
          title="Back to title"
        >
          <BookOpen className="h-4 w-4 lg:h-5 lg:w-5" />
        </Link>

        {/* Fullscreen Toggle */}
        <button
          onClick={toggleFullscreen}
          className="p-2 lg:p-2.5 xl:p-3 rounded-full hover:bg-primary/20 transition-colors"
          title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
        >
          {isFullscreen ? <Minimize className="h-4 w-4 lg:h-5 lg:w-5" /> : <Maximize className="h-4 w-4 lg:h-5 lg:w-5" />}
        </button>

        {/* Report */}
        <button
          onClick={() => setShowReport(!showReport)}
          className="p-2 lg:p-2.5 xl:p-3 rounded-full hover:bg-primary/20 transition-colors"
          title="Report"
        >
          <Flag className="h-4 w-4 lg:h-5 lg:w-5" />
        </button>



        {/* Next Chapter */}
        <button
          onClick={onNext}
          disabled={!hasNext}
          className="p-2 lg:p-2.5 xl:p-3 rounded-full hover:bg-primary/20 disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
          title="Next Chapter"
        >
          <ChevronRight className="h-4 w-4 lg:h-5 lg:w-5" />
        </button>
      </div>

      {/* Speed Control Panel */}
      {showSpeedControl && autoScrollEnabled && (
        <div className="fixed right-14 lg:right-20 top-1/2 -translate-y-1/2 z-40 w-52 sm:w-56 max-w-[calc(100vw-4.5rem)] bg-card rounded-xl border border-border/50 shadow-2xl p-3.5 sm:p-4 animate-in fade-in zoom-in-95 duration-200">
          <div className="mb-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold">Scroll Speed</span>
              <button onClick={() => setShowSpeedControl(false)} className="hover:text-primary p-1 rounded-full hover:bg-primary/10" aria-label="Close speed control">
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>
            <div className="text-xs text-muted-foreground mb-3">
              {scrollSpeed <= 3 ? "Slow" : scrollSpeed <= 6 ? "Medium" : "Fast"}
            </div>
          </div>

          {/* Speed Slider */}
          <input
            type="range"
            min="1"
            max="10"
            value={scrollSpeed}
            onChange={(e) => setScrollSpeed(Number(e.target.value))}
            className="w-full h-2 bg-secondary rounded-lg appearance-none cursor-pointer accent-violet-600"
          />

          {/* Speed Presets */}
          <div className="flex justify-between mt-3 gap-2">
            <Button
              variant={scrollSpeed === 2 ? "default" : "outline"}
              size="sm"
              onClick={() => setScrollSpeed(2)}
              className="flex-1 text-xs"
            >
              Slow
            </Button>
            <Button
              variant={scrollSpeed === 5 ? "default" : "outline"}
              size="sm"
              onClick={() => setScrollSpeed(5)}
              className="flex-1 text-xs"
            >
              Medium
            </Button>
            <Button
              variant={scrollSpeed === 8 ? "default" : "outline"}
              size="sm"
              onClick={() => setScrollSpeed(8)}
              className="flex-1 text-xs"
            >
              Fast
            </Button>
          </div>
        </div>
      )}

      {/* Chapters Panel */}
      {showChapters && (
        <div className="fixed right-14 lg:right-20 top-1/2 -translate-y-1/2 z-40 w-72 sm:w-80 max-w-[calc(100vw-4.5rem)] max-h-[70vh] sm:max-h-[500px] overflow-hidden bg-card rounded-xl border border-border/50 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
          <div className="sticky top-0 bg-card p-3.5 sm:p-4 border-b border-border/50 flex items-center justify-between">
            <span className="text-sm sm:text-base font-bold">Chapters</span>
            <button
              onClick={() => setShowChapters(false)}
              className="hover:text-primary transition-colors p-1 rounded-full hover:bg-primary/10"
              aria-label="Close chapter list"
            >
              <ArrowLeft className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
            </button>
          </div>
          <div className="overflow-y-auto max-h-[calc(70vh-4rem)] sm:max-h-[420px] p-2.5 sm:p-3 space-y-1.5 scrollbar-thin">
            {allChapters.map((ch) => {
              const cleanChSlug = getCleanChapterSlug(ch);
              const isCurrent = cleanChSlug === getCleanChapterSlug(currentChapterSlug);
              return (
                <button
                  key={ch.id}
                  onClick={() => {
                    navigate({
                      to: "/title/$titleSlug/$chapterSlug",
                      params: { titleSlug: seriesSlug, chapterSlug: cleanChSlug },
                    });
                    setShowChapters(false);
                  }}
                  className={`w-full text-left px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg text-xs sm:text-sm hover:bg-primary/20 transition-all ${
                    isCurrent
                      ? "bg-violet-600 text-white font-semibold shadow-md"
                      : "hover:shadow-sm"
                  }`}
                >
                  Chapter {ch.chapter_number}{ch.title ? `: ${ch.title}` : ""}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Report Panel */}
      {showReport && (
        <FloatingReportPanel
          onClose={() => setShowReport(false)}
          chapterId={chapterId}
          seriesId={seriesId}
          seriesTitle={seriesTitle}
        />
      )}
    </>
  );
}

// Floating Report Panel
function FloatingReportPanel({
  onClose,
  chapterId,
  seriesId,
  seriesTitle,
}: {
  onClose: () => void;
  chapterId: string;
  seriesId: string;
  seriesTitle: string;
}) {
  const { user } = useAuth();
  const [reason, setReason] = useState("");
  const [reportType, setReportType] = useState<"chapter" | "series">("chapter");

  const submitReport = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to report");
      if (!reason.trim() || reason.length < 10)
        throw new Error("Please provide a detailed reason (min 10 characters)");

      const { error } = await supabase.from("reports").insert({
        user_id: user.id,
        target_type: reportType,
        target_id: reportType === "chapter" ? chapterId : seriesId,
        reason: reason.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Report submitted successfully");
      setReason("");
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="fixed right-14 lg:right-20 top-1/2 -translate-y-1/2 z-40 w-72 max-w-[calc(100vw-4.5rem)] bg-card rounded-xl border border-border/50 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
      <div className="sticky top-0 bg-card p-3 border-b border-border/50 flex items-center justify-between">
        <span className="text-sm font-semibold">Report Issue</span>
        <button onClick={onClose} className="hover:text-primary p-1 rounded-full hover:bg-primary/10" aria-label="Close report panel">
          <ArrowLeft className="h-4 w-4" />
        </button>
      </div>
      <div className="p-4 space-y-3">
        <Select value={reportType} onValueChange={(v: any) => setReportType(v)}>
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="chapter">Report Chapter</SelectItem>
            <SelectItem value="series">Report Title</SelectItem>
          </SelectContent>
        </Select>

        <div className="text-xs text-muted-foreground">
          {reportType === "chapter" ? "Report issues with this chapter" : `Report "${seriesTitle}"`}
        </div>

        <Textarea
          placeholder="Describe the issue (min 10 characters)..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={5}
          className="resize-none text-sm"
        />

        <Button
          size="sm"
          onClick={() => submitReport.mutate()}
          disabled={!user || submitReport.isPending}
          className="w-full"
        >
          Submit Report
        </Button>
      </div>
    </div>
  );
}

// Report Button for Mobile
function ReportButton({
  chapterId,
  seriesId,
  seriesTitle,
}: {
  chapterId: string;
  seriesId: string;
  seriesTitle: string;
}) {
  const { user } = useAuth();
  const [reason, setReason] = useState("");
  const [reportType, setReportType] = useState<"chapter" | "series">("chapter");

  const submitReport = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to report");
      if (!reason.trim() || reason.length < 10)
        throw new Error("Please provide a detailed reason (min 10 characters)");

      const { error } = await supabase.from("reports").insert({
        user_id: user.id,
        target_type: reportType,
        target_id: reportType === "chapter" ? chapterId : seriesId,
        reason: reason.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Report submitted successfully");
      setReason("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 min-[380px]:h-8.5 min-[380px]:w-8.5 p-0 rounded-lg"
          title="Report issue"
        >
          <Flag className="h-3.5 w-3.5 min-[380px]:h-4 min-[380px]:w-4" />
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="h-[400px]">
        <SheetHeader>
          <SheetTitle>Report Issue</SheetTitle>
        </SheetHeader>
        <div className="mt-6 space-y-4">
          <Select value={reportType} onValueChange={(v: any) => setReportType(v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="chapter">Report Chapter</SelectItem>
              <SelectItem value="series">Report Title</SelectItem>
            </SelectContent>
          </Select>

          <div className="text-sm text-muted-foreground">
            {reportType === "chapter"
              ? "Report issues with this chapter"
              : `Report "${seriesTitle}"`}
          </div>

          <Textarea
            placeholder="Describe the issue (min 10 characters)..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={6}
            className="resize-none"
          />

          <Button
            className="w-full"
            onClick={() => submitReport.mutate()}
            disabled={!user || submitReport.isPending}
          >
            Submit Report
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// Chapter Like and Memes Component
function ChapterLikeAndMemes({
  chapterId,
  seriesId,
  theme,
  accent,
}: {
  chapterId: string;
  seriesId: string;
  theme?: (typeof NOVEL_THEMES)[0];
  accent?: (typeof NOVEL_ACCENTS)[0];
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [likeBurst, setLikeBurst] = useState(false);
  const isLight = theme ? theme.id === "sepia" || theme.id === "cream" : false;

  // Chapter hype and community reaction types
  const memeReactions = [
    { type: "star", emoji: "🗿", label: "Peak Fiction" },
    { type: "thumbs_up", emoji: "🔥", label: "Nah, I'd Win" },
    { type: "smile", emoji: "🍿", label: "Absolute Cinema" },
    { type: "laugh", emoji: "😭", label: "Emotional Damage" },
    { type: "skull", emoji: "💀", label: "Bro is Cooked" },
    { type: "mindblown", emoji: "🤯", label: "Mind Blown" },
    { type: "goat", emoji: "🐐", label: "He is HIM" },
    { type: "cliffhanger", emoji: "⏳", label: "Cliffhanger Pain" },
  ];

  // Fetch reaction counts
  const reactionsQ = useQuery({
    queryKey: ["chapter-reactions", chapterId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chapter_reactions")
        .select("reaction_type")
        .eq("chapter_id", chapterId);

      if (error) throw error;

      const counts: Record<string, number> = {};
      data?.forEach((r) => {
        counts[r.reaction_type] = (counts[r.reaction_type] || 0) + 1;
      });
      return counts;
    },
    staleTime: 1000 * 60 * 2,
  });

  // Fetch user's reactions
  const userReactionsQ = useQuery({
    queryKey: ["user-chapter-reactions", chapterId, user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("chapter_reactions")
        .select("reaction_type")
        .eq("chapter_id", chapterId)
        .eq("user_id", user.id);

      if (error) throw error;
      return data?.map((r) => r.reaction_type) || [];
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 2,
  });

  const toggleReaction = useMutation({
    mutationFn: async ({
      reactionType,
      hasReacted,
    }: {
      reactionType: string;
      hasReacted: boolean;
    }) => {
      if (!user) throw new Error("Sign in to react");

      if (hasReacted) {
        const { error } = await supabase
          .from("chapter_reactions")
          .delete()
          .eq("chapter_id", chapterId)
          .eq("user_id", user.id)
          .eq("reaction_type", reactionType);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("chapter_reactions").insert({
          chapter_id: chapterId,
          user_id: user.id,
          reaction_type: reactionType,
        });
        if (error) throw error;
      }
    },
    onMutate: async ({ reactionType, hasReacted }) => {
      // Cancel queries to prevent race conditions
      await qc.cancelQueries({ queryKey: ["chapter-reactions", chapterId] });
      await qc.cancelQueries({ queryKey: ["user-chapter-reactions", chapterId, user?.id] });

      const prevReactions = qc.getQueryData<Record<string, number>>(["chapter-reactions", chapterId]) || {};
      const prevUserReactions = qc.getQueryData<string[]>(["user-chapter-reactions", chapterId, user?.id]) || [];

      // Optimistically calculate new reaction counts
      const currentCount = prevReactions[reactionType] || 0;
      const nextCount = hasReacted ? Math.max(0, currentCount - 1) : currentCount + 1;
      const nextReactions = { ...prevReactions, [reactionType]: nextCount };

      // Optimistically update user reacted list
      const nextUserReactions = hasReacted
        ? prevUserReactions.filter((r) => r !== reactionType)
        : [...prevUserReactions, reactionType];

      qc.setQueryData(["chapter-reactions", chapterId], nextReactions);
      qc.setQueryData(["user-chapter-reactions", chapterId, user?.id], nextUserReactions);

      if (reactionType === "heart" && !hasReacted) {
        setLikeBurst(true);
        setTimeout(() => setLikeBurst(false), 1200);
      }

      return { prevReactions, prevUserReactions };
    },
    onError: (e: Error, _, context) => {
      if (context) {
        qc.setQueryData(["chapter-reactions", chapterId], context.prevReactions);
        qc.setQueryData(["user-chapter-reactions", chapterId, user?.id], context.prevUserReactions);
      }
      toast.error(e.message || "Failed to update reaction");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["chapter-reactions", chapterId] });
      qc.invalidateQueries({ queryKey: ["user-chapter-reactions", chapterId, user?.id] });
    },
  });

  const handleToggleReaction = (reactionType: string) => {
    if (!user) {
      toast.error("Please sign in to react or like this chapter");
      return;
    }
    const hasReacted = userReactionsQ.data?.includes(reactionType) ?? false;
    toggleReaction.mutate({ reactionType, hasReacted });
  };

  const isLiked = userReactionsQ.data?.includes("heart");
  const likeCount = reactionsQ.data?.["heart"] || 0;

  const scrollToComments = () => {
    const el = document.getElementById("comments-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div
      className="mt-12 mb-8 border-t pt-8"
      style={{ borderColor: theme ? theme.borderHex : undefined }}
    >
      {/* Primary Like Feature */}
      <div
        className="mb-8 rounded-2xl border p-6 sm:p-8 shadow-lg text-center flex flex-col items-center justify-center relative overflow-hidden transition-colors"
        style={{
          backgroundColor: theme ? theme.cardHex : undefined,
          borderColor: theme ? theme.borderHex : undefined,
          color: theme ? theme.textHex : undefined,
        }}
      >
        <h3
          className="text-xl font-black tracking-tight sm:text-2xl flex items-center justify-center gap-2"
          style={{ color: theme ? theme.textHex : undefined }}
        >
          <span>Show Some Love for This Chapter!</span>
        </h3>
        <p
          className="text-xs sm:text-sm mt-1.5 max-w-md"
          style={{ color: theme ? theme.metaHex : undefined }}
        >
          Enjoyed reading? Drop a like to support the scans and climb the hype ladder.
        </p>

        {/* Big Animated Like Button */}
        <div className="mt-6 flex flex-col items-center">
          <button
            onClick={() => handleToggleReaction("heart")}
            style={
              isLiked
                ? { backgroundColor: accent ? accent.hex : undefined }
                : {
                    backgroundColor: theme
                      ? (isLight ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.08)")
                      : undefined,
                    borderColor: theme ? theme.borderHex : undefined,
                    color: theme ? theme.textHex : undefined,
                  }
            }
            className={`group relative flex items-center gap-3 px-9 py-4 rounded-full font-bold text-base transition-all duration-300 transform active:scale-95 cursor-pointer shadow-xl select-none ${
              isLiked
                ? "text-white shadow-lg ring-2 ring-white/30 scale-105"
                : "bg-secondary/80 hover:bg-pink-500/10 text-foreground border border-border hover:text-pink-400"
            }`}
          >
            <Heart
              className={`h-6 w-6 transition-all duration-300 ${
                isLiked ? "fill-current scale-110 animate-bounce" : "group-hover:scale-110 text-pink-400"
              }`}
            />
            <span>{isLiked ? "Liked!" : "Like Chapter"}</span>
            <span
              className="ml-1 text-xs font-mono font-bold px-2.5 py-0.5 rounded-full transition-colors"
              style={{
                backgroundColor: isLiked
                  ? "rgba(255,255,255,0.25)"
                  : (theme ? (isLight ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.1)") : undefined),
                color: isLiked ? "#ffffff" : (theme ? theme.metaHex : undefined),
              }}
            >
              {likeCount.toLocaleString()}
            </span>

            {/* Like burst floating hearts */}
            {likeBurst && (
              <span className="absolute -top-6 text-2xl animate-ping pointer-events-none">
                💖
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Chapter Memes & Reactions Stats Bar */}
      <div data-no-snow className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <h4
            className="text-base font-bold flex items-center gap-2"
            style={{ color: theme ? theme.textHex : undefined }}
          >
            <span className="text-xl">🏆</span>
            <span>Quick Chapter Hype & Reactions</span>
          </h4>
          <button
            onClick={scrollToComments}
            className="text-xs font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            style={{ color: accent ? accent.textHex : undefined }}
          >
            <span>Jump to comments</span>
            <span>⬇</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {memeReactions.map((reaction) => {
            const count = reactionsQ.data?.[reaction.type] || 0;
            const hasReacted = userReactionsQ.data?.includes(reaction.type) || false;

            return (
              <button
                key={reaction.type}
                onClick={() => handleToggleReaction(reaction.type)}
                style={{
                  backgroundColor: hasReacted
                    ? (accent ? `${accent.hex}25` : undefined)
                    : (theme ? theme.cardHex : undefined),
                  borderColor: hasReacted
                    ? (accent ? accent.hex : undefined)
                    : (theme ? theme.borderHex : undefined),
                  color: hasReacted && accent ? accent.textHex : (theme ? theme.textHex : undefined),
                }}
                className={`group flex items-center justify-between p-3.5 rounded-xl border transition-all duration-200 transform active:scale-95 cursor-pointer select-none ${
                  hasReacted
                    ? "font-bold shadow-md scale-[1.02]"
                    : "hover:shadow-sm"
                }`}
                title={reaction.label}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-2xl transition-transform duration-200 group-hover:scale-125 select-none">{reaction.emoji}</span>
                  <span className="text-xs font-bold truncate">{reaction.label}</span>
                </div>
                <span
                  className="text-xs font-mono font-bold px-2 py-0.5 rounded-md transition-all shrink-0 ml-1.5"
                  style={{
                    backgroundColor: hasReacted
                      ? (accent ? accent.hex : undefined)
                      : (theme ? (isLight ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.08)") : undefined),
                    color: hasReacted ? "#ffffff" : (theme ? theme.metaHex : undefined),
                  }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Comments section — deferred until user reaches near bottom */}
      <LazyChapterComments
        chapterId={chapterId}
        seriesId={seriesId}
        theme={theme}
        accent={accent}
      />
    </div>
  );
}

function LazyChapterComments({
  chapterId,
  seriesId,
  theme,
  accent,
}: {
  chapterId: string;
  seriesId: string;
  theme?: (typeof NOVEL_THEMES)[0];
  accent?: (typeof NOVEL_ACCENTS)[0];
}) {
  const [shouldLoad, setShouldLoad] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || shouldLoad) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "700px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoad]);

  return (
    <div ref={containerRef} id="comments-section" className="min-h-[200px]">
      {shouldLoad ? (
        <ChapterComments
          chapterId={chapterId}
          seriesId={seriesId}
          theme={theme}
          accent={accent}
        />
      ) : (
        <div
          className="flex h-24 items-center justify-center text-xs animate-pulse border rounded-xl"
          style={{
            backgroundColor: theme ? theme.cardHex : undefined,
            borderColor: theme ? theme.borderHex : undefined,
            color: theme ? theme.metaHex : undefined,
          }}
        >
          Loading discussion and comments...
        </div>
      )}
    </div>
  );
}

type ChapterComment = {
  id: string;
  user_id: string;
  series_id: string | null;
  chapter_id: string | null;
  parent_id: string | null;
  content: string;
  attachment_type: "image" | "gif" | null;
  attachment_url: string | null;
  attachment_alt: string | null;
  is_hidden: boolean;
  is_spoiler: boolean;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
  moment_id?: string | null;
  moment?: MomentRecord | null;
};

type CommentProfile = {
  user_id: string;
  username: string;
  avatar_url: string | null;
  avatar_frame?: string | null;
  accent_color?: string | null;
  user_level?: number | null;
  is_vip?: boolean | null;
  earned_tag?: string | null;
};

const COMMENT_REACTIONS = [
  { type: "like", label: "Like", icon: ThumbsUp },
  { type: "funny", label: "Funny", icon: Laugh },
  { type: "shock", label: "Shock", icon: Smile },
  { type: "sad", label: "Sad", icon: Heart },
  { type: "angry", label: "Angry", icon: Flag },
] as const;

type CommentDraft = {
  body: string;
  parentId: string | null;
  spoiler: boolean;
  attachmentType: "image" | "gif" | null;
  attachmentUrl: string | null;
  attachmentAlt: string | null;
};

// Media attachment renderer with multi-image support (up to 5 images), responsive grid, and interactive lightbox
function CommentAttachmentMedia({
  urls,
  alt,
  type,
}: {
  urls: string | string[] | null | undefined;
  alt?: string | null;
  type?: "image" | "gif" | null;
}) {
  return <CommentAttachmentGrid urls={urls} alt={alt} type={type} />;
}

export function CommentAvatarFrame({avatarUrl,username,userId,size=36,personal}:{avatarUrl?:string|null;username?:string|null;userId?:string;size?:number;personal?:boolean;avatarFrame?:string|null;accentColor?:string|null}){
 return <MemberPortrait id={userId} displayName={username||"Reader"} avatarUrl={avatarUrl} size={size} personal={personal}/>
}

function ChapterComments({
  chapterId,
  seriesId,
  pendingMeme,
  onClearPendingMeme,
  theme,
  accent,
}: {
  chapterId: string;
  seriesId: string;
  pendingMeme?: { url: string; name: string } | null;
  onClearPendingMeme?: () => void;
  theme?: (typeof NOVEL_THEMES)[0];
  accent?: (typeof NOVEL_ACCENTS)[0];
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const currentUserProfile = useQuery({
    queryKey: ["current-user-profile", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("avatar_url,avatar_frame,accent_color,username")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) return null;
      return data;
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });
  const [content, setContent] = useState("");
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [attachmentType, setAttachmentType] = useState<"image" | "gif" | null>(null);
  const [attachmentUrls, setAttachmentUrls] = useState<string[]>([]);
  const [attachmentAlt, setAttachmentAlt] = useState<string | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [sort, setSort] = useState<"newest" | "top" | "oldest">("newest");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [replySpoiler, setReplySpoiler] = useState(false);
  const [replyAttachmentType, setReplyAttachmentType] = useState<"image" | "gif" | null>(null);
  const [replyAttachmentUrls, setReplyAttachmentUrls] = useState<string[]>([]);
  const [replyAttachmentAlt, setReplyAttachmentAlt] = useState<string | null>(null);
  const [replyUploadingAttachment, setReplyUploadingAttachment] = useState(false);
  const [replyUploadProgressText, setReplyUploadProgressText] = useState<string | null>(null);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(new Set());
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const replyContentRef = useRef<HTMLTextAreaElement | null>(null);
  const [showMemePicker, setShowMemePicker] = useState(false);
  const [replyShowMemePicker, setReplyShowMemePicker] = useState(false);

  const attachmentUrl = serializeAttachmentUrls(attachmentUrls);
  const replyAttachmentUrl = serializeAttachmentUrls(replyAttachmentUrls);

  // Sync incoming meme from external Chapter Meme Vault
  useEffect(() => {
    if (pendingMeme) {
      setAttachmentType(pendingMeme.url.endsWith(".gif") ? "gif" : "image");
      setAttachmentUrls([pendingMeme.url]);
      setAttachmentAlt(pendingMeme.name);
      onClearPendingMeme?.();
      requestAnimationFrame(() => {
        contentRef.current?.focus();
      });
    }
  }, [pendingMeme, onClearPendingMeme]);

  const commentsQ = useQuery({
    queryKey: ["chapter-comments", chapterId],
    queryFn: async () => {
      const { data, error } = await (supabase.from("comments") as any)
        .select("*")
        .eq("chapter_id", chapterId)
        .order("is_pinned", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as ChapterComment[];
      const momentMap = await fetchMomentsByIds(rows.map((r) => r.moment_id));
      return rows.map((r) => ({
        ...r,
        moment: r.moment_id ? momentMap.get(r.moment_id) || null : null,
      }));
    },
    staleTime: 1000 * 30,
  });

  const userIds = Array.from(new Set((commentsQ.data ?? []).map((comment) => comment.user_id)));

  const profilesQ = useQuery({
    queryKey: ["comment-profiles", userIds.join(",")],
    queryFn: async () => {
      if (userIds.length === 0) return new Map<string, CommentProfile>();

      const [profilesRes, rolesRes, badgesRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("user_id,username,avatar_url,avatar_frame,accent_color,user_level,is_vip")
          .in("user_id", userIds),
        supabase
          .from("user_roles")
          .select("user_id,role")
          .in("user_id", userIds),
        supabase
          .from("user_badges")
          .select("user_id,is_equipped,badge:badge_id(name,color)")
          .in("user_id", userIds)
          .eq("is_equipped", true),
      ]);

      if (profilesRes.error) throw profilesRes.error;

      const rolesMap = new Map<string, string[]>();
      (rolesRes.data ?? []).forEach((r: any) => {
        const existing = rolesMap.get(r.user_id) ?? [];
        existing.push(r.role);
        rolesMap.set(r.user_id, existing);
      });

      const equippedBadgeMap = new Map<string, string>();
      (badgesRes.data ?? []).forEach((b: any) => {
        if (b.badge?.name) {
          equippedBadgeMap.set(b.user_id, b.badge.name);
        }
      });

      const profileMap = new Map<string, CommentProfile>();
      (profilesRes.data ?? []).forEach((profile) => {
        const uRoles = rolesMap.get(profile.user_id) ?? [];
        let tag: string | null = null;

        if (uRoles.includes("creator")) {
          tag = "Creator";
        } else if (uRoles.includes("admin")) {
          tag = "Admin";
        } else if (equippedBadgeMap.has(profile.user_id)) {
          tag = equippedBadgeMap.get(profile.user_id)!;
        }

        profileMap.set(profile.user_id, {
          ...profile,
          earned_tag: tag,
        } as CommentProfile);
      });

      return profileMap;
    },
    enabled: userIds.length > 0,
    staleTime: 1000 * 60 * 5,
  });

  const reactionsQ = useQuery({
    queryKey: ["comment-reactions", chapterId],
    queryFn: async () => {
      const commentIds = (commentsQ.data ?? []).map((comment) => comment.id);
      if (commentIds.length === 0)
        return { counts: new Map<string, Record<string, number>>(), mine: new Set<string>() };

      const { data, error } = await (supabase.from("comment_reactions") as any)
        .select("comment_id,user_id,reaction_type")
        .in("comment_id", commentIds);
      if (error) throw error;

      const counts = new Map<string, Record<string, number>>();
      const mine = new Set<string>();
      (data ?? []).forEach((reaction: any) => {
        const bucket = counts.get(reaction.comment_id) ?? {};
        bucket[reaction.reaction_type] = (bucket[reaction.reaction_type] ?? 0) + 1;
        counts.set(reaction.comment_id, bucket);
        if (user && reaction.user_id === user.id) {
          mine.add(`${reaction.comment_id}:${reaction.reaction_type}`);
        }
      });

      return { counts, mine };
    },
    enabled: (commentsQ.data?.length ?? 0) > 0,
    staleTime: 1000 * 30,
  });

  // Auto scroll to target comment from URL hash
  useEffect(() => {
    if (!commentsQ.isLoading && commentsQ.data && typeof window !== "undefined") {
      const hash = window.location.hash;
      if (hash && hash.startsWith("#comment-")) {
        const id = hash.replace("#comment-", "");
        const timer = setTimeout(() => {
          const element = document.getElementById(`comment-${id}`);
          if (element) {
            element.scrollIntoView({ behavior: "smooth", block: "center" });
            element.classList.add("ring-2", "ring-primary", "ring-offset-2", "transition-all", "duration-1000");
            setTimeout(() => {
              element.classList.remove("ring-2", "ring-primary", "ring-offset-2");
            }, 3000);
          }
        }, 300);
        return () => clearTimeout(timer);
      }
    }
  }, [commentsQ.isLoading, commentsQ.data]);

  const comments = commentsQ.data ?? [];
  const repliesByParent = new Map<string, ChapterComment[]>();
  comments
    .filter((comment) => comment.parent_id)
    .forEach((comment) => {
      const replies = repliesByParent.get(comment.parent_id!) ?? [];
      replies.push(comment);
      repliesByParent.set(comment.parent_id!, replies);
    });

  const topLevelComments = comments
    .filter((comment) => !comment.parent_id)
    .sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      if (sort === "oldest")
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sort === "top") {
        const aTotal = Object.values(reactionsQ.data?.counts.get(a.id) ?? {}).reduce(
          (sum, count) => sum + count,
          0,
        );
        const bTotal = Object.values(reactionsQ.data?.counts.get(b.id) ?? {}).reduce(
          (sum, count) => sum + count,
          0,
        );
        if (bTotal !== aTotal) return bTotal - aTotal;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const uploadCommentImage = async (file: File) => {
    if (!user) throw new Error("Sign in to upload images");
    if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
    if (file.size > 5 * 1024 * 1024) throw new Error("Image must be under 5MB");

    const extension =
      file.name
        .split(".")
        .pop()
        ?.toLowerCase()
        .replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from("comment-media").upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    if (error) throw error;

    const { data } = supabase.storage.from("comment-media").getPublicUrl(path);
    return data.publicUrl;
  };

  const createComment = useMutation({
    mutationFn: async ({
      body,
      parentId,
      spoiler,
      attachmentType,
      attachmentUrl,
      attachmentAlt,
    }: CommentDraft) => {
      if (!user) throw new Error("Sign in to comment");
      const cleanBody = body.trim();
      if (cleanBody.length < 2 && !attachmentUrl) throw new Error("Add text or attach media");
      if (cleanBody.length > 2000) throw new Error("Comment is too long");

      const { error } = await (supabase.from("comments") as any).insert({
        user_id: user.id,
        series_id: seriesId || null,
        chapter_id: chapterId || null,
        parent_id: parentId || null,
        content: cleanBody || (attachmentType === "gif" ? "[GIF]" : "[Meme]"),
        attachment_type: attachmentType,
        attachment_url: attachmentUrl,
        attachment_alt: attachmentAlt,
        is_spoiler: spoiler,
      });
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      toast.success(variables.parentId ? "Reply posted" : "Comment posted");
      setContent("");
      setIsSpoiler(false);
      setAttachmentType(null);
      setAttachmentUrls([]);
      setAttachmentAlt(null);
      setReplyTo(null);
      setReplyContent("");
      setReplySpoiler(false);
      setReplyAttachmentType(null);
      setReplyAttachmentUrls([]);
      setReplyAttachmentAlt(null);
      qc.invalidateQueries({ queryKey: ["chapter-comments", chapterId] });
      qc.invalidateQueries({ queryKey: ["admin", "comments"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["xp-history"] });
      qc.invalidateQueries({ queryKey: ["user-stats"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const deleteComment = useMutation({
    mutationFn: async (commentId: string) => {
      const { error } = await supabase.from("comments").delete().eq("id", commentId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Comment deleted");
      qc.invalidateQueries({ queryKey: ["chapter-comments", chapterId] });
      qc.invalidateQueries({ queryKey: ["admin", "comments"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["xp-history"] });
      qc.invalidateQueries({ queryKey: ["user-stats"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const toggleCommentReaction = useMutation({
    mutationFn: async ({
      commentId,
      reactionType,
      hasReacted,
    }: {
      commentId: string;
      reactionType: string;
      hasReacted: boolean;
    }) => {
      if (!user) throw new Error("Sign in to react");

      if (hasReacted) {
        const { error } = await (supabase.from("comment_reactions") as any)
          .delete()
          .eq("comment_id", commentId)
          .eq("user_id", user.id)
          .eq("reaction_type", reactionType);
        if (error) throw error;
        return;
      }

      const { error } = await (supabase.from("comment_reactions") as any).insert({
        comment_id: commentId,
        user_id: user.id,
        reaction_type: reactionType,
      });
      if (error) throw error;
    },
    onMutate: async ({ commentId, reactionType, hasReacted }) => {
      await qc.cancelQueries({ queryKey: ["comment-reactions", chapterId] });

      const prevData = qc.getQueryData<{
        counts: Map<string, Record<string, number>>;
        mine: Set<string>;
      }>(["comment-reactions", chapterId]);

      if (prevData) {
        const nextCounts = new Map(prevData.counts);
        const nextMine = new Set(prevData.mine);
        const key = `${commentId}:${reactionType}`;

        const commentBucket = { ...(nextCounts.get(commentId) || {}) };
        const currentCount = commentBucket[reactionType] || 0;

        if (hasReacted) {
          nextMine.delete(key);
          commentBucket[reactionType] = Math.max(0, currentCount - 1);
        } else {
          nextMine.add(key);
          commentBucket[reactionType] = currentCount + 1;
        }

        nextCounts.set(commentId, commentBucket);
        qc.setQueryData(["comment-reactions", chapterId], { counts: nextCounts, mine: nextMine });
      }

      return { prevData };
    },
    onError: (error: Error, _, context) => {
      if (context?.prevData) {
        qc.setQueryData(["comment-reactions", chapterId], context.prevData);
      }
      toast.error(error.message || "Failed to update reaction");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["comment-reactions", chapterId] }),
  });

  const reportComment = useMutation({
    mutationFn: async (commentId: string) => {
      if (!user) throw new Error("Sign in to report");
      const { error } = await supabase.from("reports").insert({
        user_id: user.id,
        target_type: "comment",
        target_id: commentId,
        reason: "Reported from chapter comments",
      });
      if (error) throw error;
    },
    onSuccess: () => toast.success("Comment reported"),
    onError: (error: Error) => toast.error(error.message),
  });

  const toggleSpoiler = (commentId: string) => {
    setRevealedSpoilers((current) => {
      const next = new Set(current);
      if (next.has(commentId)) {
        next.delete(commentId);
      } else {
        next.add(commentId);
      }
      return next;
    });
  };

  const handleAttachmentUpload = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    if (!user) {
      toast.error("Please sign in to upload images");
      return;
    }
    const files = Array.from(fileList);
    const maxAllowed = 5;
    const currentCount = attachmentUrls.length;
    const remainingSlots = maxAllowed - currentCount;

    if (remainingSlots <= 0) {
      toast.error("Maximum 5 images allowed per comment");
      return;
    }

    let filesToUpload = files;
    if (files.length > remainingSlots) {
      toast.warning(`Maximum 5 images allowed. Uploading first ${remainingSlots} image${remainingSlots === 1 ? "" : "s"}.`);
      filesToUpload = files.slice(0, remainingSlots);
    }

    try {
      setUploadingAttachment(true);
      const newUrls: string[] = [];
      for (let i = 0; i < filesToUpload.length; i++) {
        const file = filesToUpload[i];
        setUploadProgressText(`Uploading ${i + 1}/${filesToUpload.length}...`);
        try {
          const url = await uploadCommentImage(file);
          newUrls.push(url);
        } catch (err) {
          toast.error(`Failed to upload ${file.name}: ${err instanceof Error ? err.message : "Error"}`);
        }
      }

      if (newUrls.length > 0) {
        setAttachmentType("image");
        setAttachmentUrls((prev) => [...prev, ...newUrls].slice(0, 5));
        setAttachmentAlt(filesToUpload[0]?.name || "Comment image");
        toast.success(`Attached ${newUrls.length} image${newUrls.length > 1 ? "s" : ""}`);
      }
    } finally {
      setUploadingAttachment(false);
      setUploadProgressText(null);
    }
  };

  const handleReplyAttachmentUpload = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    if (!user) {
      toast.error("Please sign in to upload images");
      return;
    }
    const files = Array.from(fileList);
    const maxAllowed = 5;
    const currentCount = replyAttachmentUrls.length;
    const remainingSlots = maxAllowed - currentCount;

    if (remainingSlots <= 0) {
      toast.error("Maximum 5 images allowed per comment");
      return;
    }

    let filesToUpload = files;
    if (files.length > remainingSlots) {
      toast.warning(`Maximum 5 images allowed. Uploading first ${remainingSlots} image${remainingSlots === 1 ? "" : "s"}.`);
      filesToUpload = files.slice(0, remainingSlots);
    }

    try {
      setReplyUploadingAttachment(true);
      const newUrls: string[] = [];
      for (let i = 0; i < filesToUpload.length; i++) {
        const file = filesToUpload[i];
        setReplyUploadProgressText(`Uploading ${i + 1}/${filesToUpload.length}...`);
        try {
          const url = await uploadCommentImage(file);
          newUrls.push(url);
        } catch (err) {
          toast.error(`Failed to upload ${file.name}: ${err instanceof Error ? err.message : "Error"}`);
        }
      }

      if (newUrls.length > 0) {
        setReplyAttachmentType("image");
        setReplyAttachmentUrls((prev) => [...prev, ...newUrls].slice(0, 5));
        setReplyAttachmentAlt(filesToUpload[0]?.name || "Reply image");
        toast.success(`Attached ${newUrls.length} image${newUrls.length > 1 ? "s" : ""}`);
      }
    } finally {
      setReplyUploadingAttachment(false);
      setReplyUploadProgressText(null);
    }
  };

  const removeAttachment = (indexToRemove: number) => {
    setAttachmentUrls((prev) => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      if (next.length === 0) {
        setAttachmentType(null);
        setAttachmentAlt(null);
      }
      return next;
    });
  };

  const clearAttachment = () => {
    setAttachmentType(null);
    setAttachmentUrls([]);
    setAttachmentAlt(null);
  };

  const removeReplyAttachment = (indexToRemove: number) => {
    setReplyAttachmentUrls((prev) => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      if (next.length === 0) {
        setReplyAttachmentType(null);
        setReplyAttachmentAlt(null);
      }
      return next;
    });
  };

  const clearReplyAttachment = () => {
    setReplyAttachmentType(null);
    setReplyAttachmentUrls([]);
    setReplyAttachmentAlt(null);
  };

  const insertMarkdown = (
    textarea: HTMLTextAreaElement | null,
    value: string,
    setValue: (next: string) => void,
    before: string,
    after = before,
    fallback = "text",
  ) => {
    if (!textarea) {
      setValue(`${value}${before}${fallback}${after}`);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = value.slice(start, end) || fallback;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    setValue(next);

    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const MarkdownToolbar = ({
    textarea,
    value,
    setValue,
    disabled,
  }: {
    textarea: HTMLTextAreaElement | null;
    value: string;
    setValue: (next: string) => void;
    disabled?: boolean;
  }) => (
    <div className="flex flex-wrap gap-1 rounded-md border border-border/40 bg-background/60 p-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        disabled={disabled}
        title="Bold"
        onClick={() => insertMarkdown(textarea, value, setValue, "**", "**", "bold text")}
      >
        <Bold className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        disabled={disabled}
        title="Italic"
        onClick={() => insertMarkdown(textarea, value, setValue, "*", "*", "italic text")}
      >
        <Italic className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        disabled={disabled}
        title="Strikethrough"
        onClick={() => insertMarkdown(textarea, value, setValue, "~~", "~~", "struck text")}
      >
        <Strikethrough className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        disabled={disabled}
        title="Inline code"
        onClick={() => insertMarkdown(textarea, value, setValue, "`", "`", "code")}
      >
        <Code2 className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        disabled={disabled}
        title="Color"
        onClick={() =>
          insertMarkdown(textarea, value, setValue, "[color=purple]", "[/color]", "colored text")
        }
      >
        <Palette className="h-4 w-4" />
      </Button>
      {Object.entries(COMMENT_TEXT_COLORS).map(([name, color]) => (
        <button
          key={name}
          type="button"
          className="h-8 w-8 rounded-md border border-border/50 p-1 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={disabled}
          title={`${name[0].toUpperCase()}${name.slice(1)}`}
          onClick={() =>
            insertMarkdown(textarea, value, setValue, `[color=${name}]`, "[/color]", "colored text")
          }
        >
          <span className="block h-full w-full rounded-sm" style={{ backgroundColor: color }} />
        </button>
      ))}
    </div>
  );

  const renderComment = (comment: ChapterComment, isReply = false, isLastReply = false) => {
    const profile = profilesQ.data?.get(comment.user_id);
    const reactionCounts = reactionsQ.data?.counts.get(comment.id) ?? {};
    const isOwnComment = user?.id === comment.user_id;
    const spoilerHidden = comment.is_spoiler && !revealedSpoilers.has(comment.id);

    return (
      <article
        key={comment.id}
        id={`comment-${comment.id}`}
        className={`${isReply ? "ml-6 pl-5 relative" : ""}`}
      >
        {isReply && (
          <>
            {/* Curved Connector Elbow */}
            <div className="absolute left-0 top-0 w-5 h-[34px] border-l-2 border-b-2 border-border/25 rounded-bl-xl pointer-events-none" />
            {/* Vertical thread continuation */}
            {!isLastReply && (
              <div className="absolute left-0 top-[34px] bottom-0 w-[2px] bg-border/25 pointer-events-none" />
            )}
          </>
        )}
        <MemberCommentBox
          userId={comment.user_id}
          personal={isOwnComment}
          fallbackColor={profile?.accent_color}
          className="p-4 transition-all duration-300 hover:shadow-md"
          style={
            theme
              ? {
                  backgroundColor: theme.panelHex,
                  borderColor: theme.borderHex,
                  color: theme.textHex,
                }
              : undefined
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="shrink-0">
                <CommentAvatarFrame userId={comment.user_id}
                  avatarUrl={profile?.avatar_url}
                  avatarFrame={profile?.avatar_frame || 'none'}
                  accentColor={profile?.accent_color || '#8B5CF6'}
                  username={profile?.username}
                  size={36}
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="truncate text-sm font-semibold hover:underline cursor-pointer transition-colors"
                    onClick={() => navigate({ to: "/user/$username", params: { username: profile?.username || "" } })}
                  >
                    <MemberName id={comment.user_id} name={profile?.username ?? "Reader"}/>
                  </span>

                  {profile?.earned_tag && (
                    <span
                      className="rounded bg-gradient-to-r from-amber-500/20 to-yellow-500/20 text-amber-400 border border-amber-500/40 font-black text-[9px] tracking-wider px-1.5 py-0.5 uppercase shadow-sm"
                      style={{
                        borderColor: profile.accent_color ? `${profile.accent_color}60` : undefined,
                        color: profile.accent_color || undefined,
                      }}
                    >
                      {profile.earned_tag}
                    </span>
                  )}

                  {profile?.user_level && (
                    <span className="rounded-full bg-secondary/80 px-1.5 py-0.5 text-[9px] font-bold text-muted-foreground border border-border/20">
                      Lvl {profile.user_level}
                    </span>
                  )}

                  {comment.is_pinned && (
                    <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold text-primary border border-primary/20">
                      PINNED
                    </span>
                  )}
                  {comment.is_spoiler && (
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-500 border border-amber-500/20">
                      SPOILER
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  {formatTimeAgo(comment.created_at)}
                </div>
              </div>
            </div>
            <div data-no-snow className="flex shrink-0 items-center gap-1">
              {comment.is_spoiler && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-full text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors"
                  onClick={() => toggleSpoiler(comment.id)}
                  title={spoilerHidden ? "Show spoiler" : "Hide spoiler"}
                >
                  {spoilerHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full text-muted-foreground hover:bg-amber-500/10 hover:text-amber-500 transition-colors"
                onClick={() => reportComment.mutate(comment.id)}
                disabled={!user || reportComment.isPending}
                title="Report comment"
              >
                <Flag className="h-4 w-4" />
              </Button>
              {isOwnComment && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                  onClick={() => deleteComment.mutate(comment.id)}
                  disabled={deleteComment.isPending}
                  title="Delete comment"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          {Boolean(
            comment.content &&
            !["[gif]", "[meme]", "[media]", "[attachment]", "shared a meme/image", "shared a gif", "shared a meme", "shared an image", "shared a sticker"].includes(comment.content.trim().toLowerCase())
          ) && (
            <div
              className={`mt-2.5 whitespace-pre-wrap text-xs sm:text-sm leading-relaxed text-foreground/90 ${spoilerHidden ? "select-none rounded bg-secondary p-2.5 sm:p-3 text-transparent blur-sm" : ""}`}
            >
              {spoilerHidden ? comment.content : renderCommentMarkdown(comment.content)}
            </div>
          )}

          {comment.attachment_url && !spoilerHidden && (
            <CommentAttachmentMedia
              urls={comment.attachment_url}
              alt={comment.attachment_alt}
              type={comment.attachment_type}
            />
          )}

          {comment.moment && (
            <div className="mt-2.5">
              <MomentChip moment={comment.moment} />
            </div>
          )}

          {spoilerHidden && (
            <Button
              variant="secondary"
              size="sm"
              className="mt-3 h-8"
              onClick={() => toggleSpoiler(comment.id)}
            >
              Show spoiler
            </Button>
          )}

          <div data-no-snow className="mt-4 flex flex-wrap items-center gap-2">
            {COMMENT_REACTIONS.map((reaction) => {
              const Icon = reaction.icon;
              const count = reactionCounts[reaction.type] ?? 0;
              const active = reactionsQ.data?.mine.has(`${comment.id}:${reaction.type}`);
              return (
                <button
                  key={reaction.type}
                  onClick={() => {
                    if (!user) {
                      toast.error("Please sign in to react");
                      return;
                    }
                    toggleCommentReaction.mutate({
                      commentId: comment.id,
                      reactionType: reaction.type,
                      hasReacted: Boolean(active),
                    });
                  }}
                  className={`flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer select-none ${
                    active
                      ? "border-primary/60 bg-primary/10 text-primary shadow-[0_0_10px_rgba(139,92,246,0.15)]"
                      : "border-border/50 bg-background/30 hover:bg-muted/40 hover:text-foreground text-muted-foreground"
                  }`}
                  title={reaction.label}
                >
                  <Icon className={`h-3.5 w-3.5 transition-transform duration-200 ${active ? "scale-110" : "hover:scale-110"}`} />
                  {count > 0 && <span className="font-semibold">{count}</span>}
                </button>
              );
            })}

            {!isReply && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2.5 text-xs rounded-full hover:bg-muted/50 transition-colors"
                onClick={() => setReplyTo(replyTo === comment.id ? null : comment.id)}
              >
                <Reply className="h-3.5 w-3.5" />
                Reply
              </Button>
            )}
          </div>

          {replyTo === comment.id && (
            <div
              className="mt-4 rounded-xl border p-3 transition-all duration-300"
              style={{
                backgroundColor: theme ? theme.cardHex : undefined,
                borderColor: theme ? theme.borderHex : undefined,
                color: theme ? theme.textHex : undefined,
              }}
            >
              <div className="flex gap-3 items-start">
                <div className="shrink-0 mt-1">
                  <CommentAvatarFrame personal userId={user?.id}
                    avatarUrl={currentUserProfile.data?.avatar_url}
                    avatarFrame={currentUserProfile.data?.avatar_frame || 'none'}
                    accentColor={currentUserProfile.data?.accent_color || '#8B5CF6'}
                    username={currentUserProfile.data?.username || user?.email}
                    size={28}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <Textarea
                    ref={replyContentRef}
                    value={replyContent}
                    onChange={(event) => setReplyContent(event.target.value)}
                    placeholder="Write a reply..."
                    className="min-h-16 resize-none border-0 bg-transparent p-0 focus-visible:ring-0 focus-visible:ring-offset-0 text-sm leading-relaxed"
                    style={{ color: theme ? theme.textHex : undefined }}
                  />
                </div>
              </div>

              {replyAttachmentUrls.length > 0 && (
                <div className="mt-2.5 rounded-lg border border-border/50 bg-background/70 p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-border/30">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                      {replyAttachmentType === "gif" ? (
                        <Film className="h-3.5 w-3.5" />
                      ) : (
                        <Flame className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {replyAttachmentType === "gif"
                          ? "GIF attached"
                          : `Attached Images (${replyAttachmentUrls.length}/5)`}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-5 px-1.5 text-[11px] text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      onClick={clearReplyAttachment}
                    >
                      <X className="mr-1 h-3 w-3" />
                      Remove all
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {replyAttachmentUrls.map((url, idx) => (
                      <div
                        key={idx}
                        className="group relative h-16 w-20 rounded-md overflow-hidden border border-border/60 bg-black/40 shrink-0 shadow-sm"
                      >
                        <img
                          src={url}
                          alt={`Reply attachment ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-1 left-1 px-1 py-0.2 rounded bg-black/75 text-[9px] font-bold text-white">
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeReplyAttachment(idx)}
                          className="absolute top-1 right-1 p-0.5 rounded-full bg-black/80 hover:bg-destructive text-white opacity-80 hover:opacity-100 transition-all cursor-pointer"
                          title="Remove image"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div data-no-snow className="mt-3 pt-3 border-t border-border/30 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={`h-8 gap-1.5 transition-colors text-xs font-semibold cursor-pointer ${
                      replyShowMemePicker
                        ? "bg-primary text-primary-foreground border-primary shadow-sm"
                        : "bg-primary/10 border-primary/30 hover:bg-primary/20 text-primary"
                    }`}
                    onClick={() => setReplyShowMemePicker((prev) => !prev)}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{replyShowMemePicker ? "Hide Memes & GIFs" : "Search Memes & GIFs"}</span>
                    {replyShowMemePicker ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </Button>

                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-7 gap-2 bg-background/50 hover:bg-background transition-colors text-[10px] cursor-pointer"
                    disabled={!user || replyUploadingAttachment || replyAttachmentUrls.length >= 5}
                  >
                    <label className={replyAttachmentUrls.length >= 5 ? "cursor-not-allowed opacity-60" : "cursor-pointer"}>
                      <ImageIcon className="h-3.5 w-3.5" />
                      {replyUploadingAttachment
                        ? (replyUploadProgressText || "Uploading...")
                        : replyAttachmentUrls.length > 0
                        ? `Add Image (${replyAttachmentUrls.length}/5)`
                        : "Attach Image"}
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        disabled={!user || replyUploadingAttachment || replyAttachmentUrls.length >= 5}
                        onChange={(event) => {
                          void handleReplyAttachmentUpload(event.target.files);
                          event.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </Button>
                  
                  <MarkdownToolbar
                    textarea={replyContentRef.current}
                    value={replyContent}
                    setValue={setReplyContent}
                    disabled={!user}
                  />
                </div>
                
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground select-none cursor-pointer hover:text-foreground transition-colors">
                    <input
                      type="checkbox"
                      checked={replySpoiler}
                      onChange={(event) => setReplySpoiler(event.target.checked)}
                      className="rounded border-border bg-background text-primary focus:ring-primary"
                    />
                    Mark as spoiler
                  </label>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setReplyTo(null)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 gap-2 px-3 text-xs cursor-pointer"
                      disabled={
                        createComment.isPending ||
                        replyUploadingAttachment ||
                        (replyContent.trim().length < 2 && replyAttachmentUrls.length === 0)
                      }
                      onClick={() =>
                        createComment.mutate({
                          body: replyContent,
                          parentId: comment.id,
                          spoiler: replySpoiler,
                          attachmentType: replyAttachmentType,
                          attachmentUrl: replyAttachmentUrl,
                          attachmentAlt: replyAttachmentAlt,
                        })
                      }
                    >
                      <Send className="h-3.5 w-3.5" />
                      Reply
                    </Button>
                  </div>
                </div>
              </div>

              {/* Inline Reply Live Web GIF Picker */}
              {replyShowMemePicker && (
                <LiveWebGifPicker
                  compact
                  onSelectGif={(gif) => {
                    setReplyAttachmentType("gif");
                    setReplyAttachmentUrls([gif.url]);
                    setReplyAttachmentAlt(gif.title);
                    toast.success("Attached GIF!");
                    setReplyShowMemePicker(false);
                  }}
                  onClose={() => setReplyShowMemePicker(false)}
                />
              )}
            </div>
          )}
        </MemberCommentBox>

        {!isReply && (repliesByParent.get(comment.id) ?? []).length > 0 && (
          <div className="mt-3 space-y-3">
            {(repliesByParent.get(comment.id) ?? [])
              .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
              .map((reply, index, arr) => renderComment(reply, true, index === arr.length - 1))}
          </div>
        )}
      </article>
    );
  };

  return (
    <section
      className="rounded-2xl border p-5 sm:p-6 shadow-xl relative overflow-hidden transition-colors"
      style={{
        backgroundColor: theme ? theme.cardHex : undefined,
        borderColor: theme ? theme.borderHex : undefined,
        color: theme ? theme.textHex : undefined,
      }}
    >

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 relative z-10">
        <div>
          <h3
            className="flex items-center gap-2 text-lg font-bold tracking-tight"
            style={{ color: theme ? theme.textHex : undefined }}
          >
            <MessageSquare
              className="h-5 w-5"
              style={{ color: accent ? accent.hex : undefined }}
            />
            Comments
          </h3>
          <p
            className="text-xs mt-0.5"
            style={{ color: theme ? theme.metaHex : undefined }}
          >
            Discuss this chapter with other readers.
          </p>
        </div>
        <Select value={sort} onValueChange={(value: any) => setSort(value)}>
          <SelectTrigger
            className="h-9 w-[130px]"
            style={{
              backgroundColor: theme ? theme.panelHex : undefined,
              borderColor: theme ? theme.borderHex : undefined,
              color: theme ? theme.textHex : undefined,
            }}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            style={{
              backgroundColor: theme ? theme.panelHex : undefined,
              borderColor: theme ? theme.borderHex : undefined,
              color: theme ? theme.textHex : undefined,
            }}
          >
            <SelectItem value="newest">Newest</SelectItem>
            <SelectItem value="top">Top</SelectItem>
            <SelectItem value="oldest">Oldest</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <MemberCommentBox
        personal={Boolean(user)}
        userId={user?.id}
        className="mb-6 p-4 transition-all duration-300 relative z-10"
        style={
          theme
            ? {
                backgroundColor: theme.panelHex,
                borderColor: theme.borderHex,
                color: theme.textHex,
              }
            : undefined
        }
      >
        <div className="flex gap-4 items-start">
          {/* Active User Avatar with Frame */}
          <div className="shrink-0 mt-1">
            <CommentAvatarFrame personal userId={user?.id}
              avatarUrl={currentUserProfile.data?.avatar_url}
              avatarFrame={currentUserProfile.data?.avatar_frame || 'none'}
              accentColor={currentUserProfile.data?.accent_color || '#8B5CF6'}
              username={currentUserProfile.data?.username || user?.email}
              size={36}
            />
          </div>
          
          <div className="flex-1 min-w-0">
            <Textarea
              ref={contentRef}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder={user ? "Share your thoughts or drop a meme..." : "Sign in to comment"}
              disabled={!user}
              className="min-h-20 resize-none border-0 bg-transparent p-0 focus-visible:ring-0 focus-visible:ring-offset-0 text-sm leading-relaxed"
              style={{ color: theme ? theme.textHex : undefined }}
            />
          </div>
        </div>

        {/* Attachment preview area */}
        {attachmentUrls.length > 0 && (
          <div className="mt-3 rounded-xl border border-border/50 bg-background/80 p-3 shadow-inner">
            <div className="flex items-center justify-between gap-2 mb-2 pb-2 border-b border-border/30">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                {attachmentType === "gif" ? (
                  <Film className="h-3.5 w-3.5" />
                ) : (
                  <Flame className="h-3.5 w-3.5" />
                )}
                <span>
                  {attachmentType === "gif"
                    ? "GIF attached"
                    : `Attached Images (${attachmentUrls.length}/5)`}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                onClick={clearAttachment}
              >
                <X className="mr-1 h-3 w-3" />
                Remove all
              </Button>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {attachmentUrls.map((url, idx) => (
                <div
                  key={idx}
                  className="group relative h-20 w-24 sm:h-24 sm:w-28 rounded-lg overflow-hidden border border-border/60 bg-black/40 shadow-sm shrink-0"
                >
                  <img
                    src={url}
                    alt={`Preview ${idx + 1}`}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-white/90">
                    {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeAttachment(idx)}
                    className="absolute top-1 right-1 p-1 rounded-full bg-black/80 hover:bg-destructive text-white opacity-80 hover:opacity-100 transition-all shadow cursor-pointer"
                    title="Remove this image"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div data-no-snow className="mt-4 pt-3 border-t border-border/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Live Web Meme & GIF Search Trigger Button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={`h-8 gap-1.5 transition-colors text-xs font-semibold cursor-pointer ${
                showMemePicker
                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
                  : "bg-primary/10 border-primary/30 hover:bg-primary/20 text-primary"
              }`}
              disabled={!user}
              onClick={() => setShowMemePicker((prev) => !prev)}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{showMemePicker ? "Hide Memes & GIFs" : "Search Memes & GIFs"}</span>
              {showMemePicker ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </Button>

            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 gap-2 bg-background/50 hover:bg-background transition-colors text-xs cursor-pointer"
              disabled={!user || uploadingAttachment || attachmentUrls.length >= 5}
            >
              <label className={attachmentUrls.length >= 5 ? "cursor-not-allowed opacity-60" : "cursor-pointer"}>
                <ImageIcon className="h-3.5 w-3.5" />
                {uploadingAttachment
                  ? (uploadProgressText || "Uploading...")
                  : attachmentUrls.length > 0
                  ? `Add Image (${attachmentUrls.length}/5)`
                  : "Attach Image"}
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="sr-only"
                  disabled={!user || uploadingAttachment || attachmentUrls.length >= 5}
                  onChange={(event) => {
                    void handleAttachmentUpload(event.target.files);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
            </Button>
            
            <MarkdownToolbar
              textarea={contentRef.current}
              value={content}
              setValue={setContent}
              disabled={!user}
            />
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-muted-foreground select-none cursor-pointer hover:text-foreground transition-colors">
              <input
                type="checkbox"
                checked={isSpoiler}
                onChange={(event) => setIsSpoiler(event.target.checked)}
                className="rounded border-border bg-background text-primary focus:ring-primary"
                disabled={!user}
              />
              Mark as spoiler
            </label>
            <Button
              className="h-8 gap-2 px-4 text-xs font-semibold shadow-md shadow-primary/10 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer"
              disabled={
                !user ||
                createComment.isPending ||
                uploadingAttachment ||
                (content.trim().length < 2 && attachmentUrls.length === 0)
              }
              onClick={() =>
                createComment.mutate({
                  body: content,
                  parentId: null,
                  spoiler: isSpoiler,
                  attachmentType,
                  attachmentUrl,
                  attachmentAlt,
                })
              }
            >
              <Send className="h-3.5 w-3.5" />
              Post Comment
            </Button>
          </div>
        </div>

        {/* Inline Live Web GIF Picker */}
        {showMemePicker && (
          <LiveWebGifPicker
            onSelectGif={(gif) => {
              setAttachmentType("gif");
              setAttachmentUrls([gif.url]);
              setAttachmentAlt(gif.title);
              toast.success("Attached GIF!");
              setShowMemePicker(false);
            }}
            onClose={() => setShowMemePicker(false)}
          />
        )}
      </MemberCommentBox>

      {commentsQ.isLoading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-lg bg-secondary" />
          ))}
        </div>
      ) : topLevelComments.length > 0 ? (
        <div className="space-y-4">{topLevelComments.map((comment) => renderComment(comment))}</div>
      ) : (
        <div className="rounded-lg border border-border/50 p-8 text-center text-muted-foreground">
          No comments yet. Be the first to start the discussion.
        </div>
      )}
    </section>
  );
}

function formatTimeAgo(date: string): string {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(days / 365);
  return `${years}y ago`;
}
