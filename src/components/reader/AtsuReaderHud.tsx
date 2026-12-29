"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  EyeOff,
  Heart,
  Home,
  Info,
  Loader2,
  Maximize,
  MessageSquare,
  Minimize,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  useReaderSettings,
  resolveReaderContainerLayout,
  type ReaderClickBehavior,
  type ReaderCommentsDisplayMode,
  type ReaderControlBarItems,
  type ReaderProgressBarEdge,
  type ReaderSettings,
} from "@/contexts/ReaderSettingsContext";

export function buildReaderImageFilter(settings: ReaderSettings): string {
  const parts: string[] = [];
  const dim = Math.max(0, Math.min(70, settings.imageDim || 0));
  const warmth = Math.max(0, Math.min(60, settings.imageWarmth || 0));
  const grayscale = Math.max(0, Math.min(100, settings.imageGrayscale || 0));
  const saturation = Math.max(0, Math.min(200, settings.imageSaturation ?? 100));
  const contrast = Math.max(50, Math.min(150, settings.imageContrast ?? 100));

  if (dim > 0) parts.push(`brightness(${(100 - dim) / 100})`);
  if (warmth > 0) parts.push(`sepia(${warmth / 100})`);
  if (grayscale > 0) parts.push(`grayscale(${grayscale / 100})`);
  if (saturation !== 100) parts.push(`saturate(${saturation / 100})`);
  if (contrast !== 100) parts.push(`contrast(${contrast / 100})`);

  return parts.length > 0 ? parts.join(" ") : "none";
}

const BG_SWATCHES = [
  { hex: "", label: "Theme", preview: "var(--bg-canvas)" },
  { hex: "#000000", label: "OLED", preview: "#000000" },
  { hex: "#0b0c10", label: "Obsidian", preview: "#0b0c10" },
  { hex: "#14151a", label: "Charcoal", preview: "#14151a" },
  { hex: "#1c1917", label: "Warm", preview: "#1c1917" },
  { hex: "#f4efe4", label: "Paper", preview: "#f4efe4" },
];

const PROGRESS_EDGES: Array<{
  id: ReaderProgressBarEdge;
  label: string;
}> = [
  { id: "bottom", label: "Bottom" },
  { id: "left", label: "Left" },
  { id: "top", label: "Top" },
  { id: "right", label: "Right" },
];

const CLICK_BEHAVIORS: Array<{
  id: ReaderClickBehavior;
  label: string;
}> = [
  { id: "settings", label: "Single tap settings" },
  { id: "scroll", label: "Tap to scroll (2-tap settings)" },
  { id: "nothing", label: "Double-tap settings only" },
];

const COMMENTS_MODES: Array<{
  id: ReaderCommentsDisplayMode;
  label: string;
}> = [
  { id: "visible", label: "Show below" },
  { id: "click-to-reveal", label: "Click to reveal" },
  { id: "hidden", label: "Hidden" },
];

const GAP_STEPS = [0, 8, 16, 32] as const;

interface ReaderPageThumb {
  id: string;
  image_url: string;
  page_number?: number;
}

export interface AtsuReaderHudProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seriesSlug: string;
  seriesTitle: string;
  chapterNumber: number;
  totalChapters: number;
  currentChapterIndex: number;
  allChapters?: Array<{ id: string; slug: string; chapter_number: number; title?: string | null }>;
  currentChapterSlug?: string;
  onSelectChapter?: (chapterSlug: string) => void;
  hasPrev: boolean;
  hasNext: boolean;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  pages: ReaderPageThumb[];
  activePageIndex: number;
  onSelectPage: (idx: number) => void;
  scrollPercent: number;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenChapters: () => void;
  onReloadPages: () => void;
  isDownloading?: boolean;
  downloadProgress?: number;
  isDownloaded?: boolean;
  onDownload?: () => void;
  canManage?: boolean;
  onLiveEdit?: () => void;
  onLiveCreate?: () => void;
  scanlationGroup?: string | null;
  commentsCount?: number;
  onJumpToComments?: () => void;
  likeCount?: number;
  isLiked?: boolean;
  onToggleLike?: () => void;
  onCaptureCurrentPage?: () => void;
}

function MiniSwitch({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors duration-150 ${
        checked ? "border-primary bg-primary" : "border-white/15 bg-black/35"
      }`}
    >
      <span
        className={`inline-block h-2.5 w-2.5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
          checked ? "translate-x-[13px]" : "translate-x-[2px]"
        }`}
      />
    </span>
  );
}

function SeamIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M3.5 2.5v4h9v-4M3.5 13.5v-4h9v4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AtsuReaderHud({
  open,
  onOpenChange,
  seriesSlug,
  seriesTitle,
  chapterNumber,
  totalChapters,
  currentChapterIndex,
  allChapters = [],
  currentChapterSlug,
  onSelectChapter,
  hasPrev,
  hasNext,
  onPrevChapter,
  onNextChapter,
  pages,
  activePageIndex,
  onSelectPage,
  scrollPercent,
  isFullscreen,
  onToggleFullscreen,
  onOpenChapters,
  onReloadPages,
  isDownloading,
  downloadProgress = 0,
  isDownloaded,
  onDownload,
  canManage,
  onLiveEdit,
  onLiveCreate,
  commentsCount,
  onJumpToComments,
  likeCount = 0,
  isLiked = false,
  onToggleLike,
  onCaptureCurrentPage,
}: AtsuReaderHudProps) {
  const { settings, updateSettings } = useReaderSettings();
  const [viewportWidth, setViewportWidth] = useState(1280);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const syncWidth = () => setViewportWidth(window.innerWidth);
    syncWidth();
    window.addEventListener("resize", syncWidth, { passive: true });
    window.addEventListener("orientationchange", syncWidth);
    return () => {
      window.removeEventListener("resize", syncWidth);
      window.removeEventListener("orientationchange", syncWidth);
    };
  }, []);

  // Reset back to compact/shrunk view whenever closed so every single-tap reveal opens compact
  useEffect(() => {
    if (!open) {
      setExpanded(false);
    }
  }, [open]);

  const notify = (msg: string) => {
    if (settings.showReaderToasts !== false) {
      toast.info(msg, { duration: 1250 });
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable);

      if (e.key === "Escape" && open) {
        e.preventDefault();
        if (expanded) setExpanded(false);
        else onOpenChange(false);
        return;
      }
      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (k === "f") {
        e.preventDefault();
        onToggleFullscreen();
      } else if (k === "z") {
        e.preventDefault();
        const nextFocus = !settings.focusMode;
        updateSettings({ focusMode: nextFocus });
        notify(nextFocus ? "Focus mode on" : "Focus mode off");
      } else if (k === "c" && onJumpToComments) {
        e.preventDefault();
        onOpenChange(false);
        onJumpToComments();
      } else if (k === "m" && onCaptureCurrentPage) {
        e.preventDefault();
        onOpenChange(false);
        onCaptureCurrentPage();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    open,
    expanded,
    onOpenChange,
    onToggleFullscreen,
    onJumpToComments,
    onCaptureCurrentPage,
    settings.focusMode,
    settings.showReaderToasts,
    updateSettings,
  ]);

  const readerLayout = resolveReaderContainerLayout(settings, viewportWidth);
  const totalPages = Math.max(1, pages.length);
  const clampedPage = Math.max(0, Math.min(totalPages - 1, activePageIndex));
  const computedPct = Math.max(0, Math.min(100, Math.round(scrollPercent)));

  const safeTotalChapters = Math.max(1, totalChapters);
  const sequencePosition =
    currentChapterIndex >= 0 ? Math.min(safeTotalChapters, currentChapterIndex + 1) : null;
  const compactMetaText =
    sequencePosition != null
      ? `Ch. ${chapterNumber} (${sequencePosition}/${safeTotalChapters}) · ${computedPct}%`
      : `Ch. ${chapterNumber} · ${computedPct}%`;

  const hasActiveFilter =
    (settings.imageDim || 0) > 0 ||
    (settings.imageWarmth || 0) > 0 ||
    (settings.imageGrayscale || 0) > 0 ||
    (settings.imageSaturation ?? 100) !== 100 ||
    (settings.imageContrast ?? 100) !== 100;

  const handleResetAll = () => {
    updateSettings({
      preloadMode: "partial",
      loadingStrategy: "lazy",
      imageQuality: "high",
      imageDim: 0,
      imageWarmth: 0,
      imageGrayscale: 0,
      imageSaturation: 100,
      imageContrast: 100,
      readerWidth: 75,
      readerWidthScale: 100,
      sizePreset: "auto",
      deviceWidths: { mobile: 100, tablet: 84, desktop: 780 },
      pageGap: 0,
      sizingMode: "clamp",
      continuousScroll: true,
      chapterTransition: true,
      autoScrollMode: "off",
      clickBehavior: "settings",
      commentsDisplayMode: "visible",
      progressPosition: "bc",
      progressBarEdge: "bottom",
      showProgressBar: true,
      showPageProgress: true,
      showChapterProgress: true,
      hideControls: false,
      hideCursorWhileReading: false,
      focusMode: false,
      controlBarEnabled: false,
      wakeDistance: 22,
      readerBgMode: "theme",
      readerBgColor: "",
    });
    notify("Reader settings reset");
  };

  const cycleGapQuick = () => {
    const current = settings.pageGap || 0;
    const idx = GAP_STEPS.findIndex((g) => g === current);
    const next = GAP_STEPS[(idx + 1) % GAP_STEPS.length];
    updateSettings({ pageGap: next });
  };

  const cycleAutoScrollQuick = () => {
    const order: Array<ReaderSettings["autoScrollMode"]> = ["off", "creep", "jump"];
    const idx = order.indexOf(settings.autoScrollMode || "off");
    const next = order[(idx + 1) % order.length];
    updateSettings({ autoScrollMode: next });
  };

  const showEdgeBar = !settings.focusMode && settings.showProgressBar;
  const barEdge =
    settings.progressBarEdge === "top" ? "bottom" : settings.progressBarEdge || "bottom";
  const controlItems: ReaderControlBarItems = settings.controlBarItems || {
    fullscreen: true,
    focusMode: true,
    seriesInfo: true,
    home: true,
    captureMoment: true,
    download: true,
    reloadPages: true,
    comments: true,
  };

  return (
    <>
      {/* 1. Ultra-Thin Ambient Bottom/Side Progress Hairline (Never floats over top of panels) */}
      {showEdgeBar && (
        <div
          aria-hidden="true"
          data-no-snow
          className={`pointer-events-none fixed z-40 bg-black/20 transition-opacity duration-200 ${
            settings.hideControls && !open ? "opacity-20" : "opacity-85"
          } ${
            barEdge === "bottom"
              ? "inset-x-0 bottom-0 h-[2px]"
              : barEdge === "left"
                ? "inset-y-0 left-0 w-[2px]"
                : "inset-y-0 right-0 w-[2px]"
          }`}
        >
          <div
            className="bg-primary transition-[width,height] duration-150 ease-out"
            style={
              barEdge === "bottom"
                ? { width: `${computedPct}%`, height: "100%" }
                : { height: `${computedPct}%`, width: "100%" }
            }
          />
        </div>
      )}

      {/* 2. Optional User-Enabled Floating Mini Dock (OFF by default so reading canvas is 100% pure) */}
      {!open && settings.controlBarEnabled && !settings.focusMode && (
        <div
          data-reader-overlay
          data-no-snow
          className="fixed bottom-11 right-3 z-40 flex flex-col items-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]/92 p-1.5 shadow-2xl backdrop-blur-md"
        >
          {controlItems.home && (
            <Link
              href="/home"
              title="Reader Home"
              aria-label="Reader Home"
              className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground transition-colors"
            >
              <Home className="h-4 w-4" />
            </Link>
          )}
          {controlItems.seriesInfo && (
            <Link
              href={`/title/${seriesSlug}`}
              title="Series Info"
              aria-label="Series Info"
              className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground transition-colors"
            >
              <Info className="h-4 w-4" />
            </Link>
          )}
          {controlItems.fullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label="Toggle Fullscreen"
              className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label="Open Compact Reader Settings"
            className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--accent-soft)] text-primary cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 3. Shrunk / Compact Single-Tap Floating Reader HUD & Settings Card (Zero scroll lock, zero full-screen wall) */}
      {open && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="Compact Reader Settings"
          data-testid="compact-reader-hud"
          data-reader-overlay
          data-no-snow
          onClick={(e) => e.stopPropagation()}
          className={`fixed bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] left-1/2 z-[95] flex w-[min(392px,calc(100vw-1rem))] -translate-x-1/2 flex-col rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-1)]/98 p-2.5 text-foreground shadow-[0_12px_32px_rgba(0,0,0,0.62)] ${
            settings.reducedMotion ? "" : "animate-in fade-in slide-in-from-bottom-2 duration-150"
          }`}
        >
          {/* Optional Expandable "More Settings" Section (Opens ABOVE the compact HUD rows when clicked) */}
          {expanded && (
            <div
              data-testid="compact-reader-more-panel"
              data-lenis-prevent
              className="mb-2.5 max-h-[min(360px,52dvh)] space-y-2.5 overflow-y-auto overscroll-contain rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/55 p-2.5 pr-2"
            >
              {/* Fine Gap & Conditional Auto-Scroll Speed Sliders */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                  <span>Panel gap</span>
                  <button
                    type="button"
                    onClick={() => updateSettings({ pageGap: 0 })}
                    className="font-mono text-foreground hover:text-primary tabular-nums cursor-pointer"
                  >
                    {settings.pageGap || 0}px
                  </button>
                </div>
                <input
                  type="range"
                  aria-label="Panel gap"
                  min={0}
                  max={100}
                  step={2}
                  value={settings.pageGap || 0}
                  onChange={(e) => updateSettings({ pageGap: Number(e.target.value) })}
                  className="h-1.5 w-full accent-[var(--primary)] cursor-pointer"
                />
              </div>

              {settings.autoScrollMode !== "off" && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                    <span>Auto-scroll speed</span>
                    <span className="font-mono text-foreground tabular-nums">
                      {settings.autoScrollSpeed}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Auto-scroll speed"
                    min={10}
                    max={100}
                    step={5}
                    value={settings.autoScrollSpeed}
                    onChange={(e) => updateSettings({ autoScrollSpeed: Number(e.target.value) })}
                    className="h-1.5 w-full accent-[var(--primary)] cursor-pointer"
                  />
                </div>
              )}

              {/* Eye Comfort Presets + Dim/Warmth */}
              <div className="space-y-1.5 border-t border-[var(--border)]/60 pt-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                  <span>Eye comfort</span>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          imageDim: 0,
                          imageWarmth: 0,
                          imageGrayscale: 0,
                          imageSaturation: 100,
                          imageContrast: 100,
                        })
                      }
                      className="text-primary hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      {
                        label: "Normal",
                        vals: {
                          imageDim: 0,
                          imageWarmth: 0,
                          imageGrayscale: 0,
                          imageSaturation: 100,
                          imageContrast: 100,
                        },
                      },
                      {
                        label: "OLED",
                        vals: {
                          imageDim: 25,
                          imageWarmth: 0,
                          imageGrayscale: 0,
                          imageSaturation: 95,
                          imageContrast: 105,
                        },
                      },
                      {
                        label: "Warm",
                        vals: {
                          imageDim: 10,
                          imageWarmth: 30,
                          imageGrayscale: 0,
                          imageSaturation: 95,
                          imageContrast: 100,
                        },
                      },
                      {
                        label: "E-Ink",
                        vals: {
                          imageDim: 5,
                          imageWarmth: 10,
                          imageGrayscale: 100,
                          imageSaturation: 100,
                          imageContrast: 110,
                        },
                      },
                      {
                        label: "Crisp",
                        vals: {
                          imageDim: 0,
                          imageWarmth: 0,
                          imageGrayscale: 0,
                          imageSaturation: 110,
                          imageContrast: 115,
                        },
                      },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => updateSettings(preset.vals)}
                      className="h-7 rounded-md border border-[var(--border)] bg-[var(--surface-1)] text-[11px] font-medium text-foreground hover:border-primary/50 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <div>
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>Dim</span>
                      <span className="font-mono tabular-nums">{settings.imageDim || 0}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Dim"
                      min={0}
                      max={70}
                      step={5}
                      value={settings.imageDim || 0}
                      onChange={(e) => updateSettings({ imageDim: Number(e.target.value) })}
                      className="h-1.5 w-full accent-[var(--primary)] cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>Warmth</span>
                      <span className="font-mono tabular-nums">{settings.imageWarmth || 0}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Warmth"
                      min={0}
                      max={60}
                      step={5}
                      value={settings.imageWarmth || 0}
                      onChange={(e) => updateSettings({ imageWarmth: Number(e.target.value) })}
                      className="h-1.5 w-full accent-[var(--primary)] cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Background Swatches */}
              <div className="space-y-1 border-t border-[var(--border)]/60 pt-2">
                <div className="text-[11px] font-semibold text-muted-foreground">Background</div>
                <div className="grid grid-cols-6 gap-1">
                  {BG_SWATCHES.map((sw) => {
                    const active =
                      (settings.readerBgColor || "").toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.label}
                        type="button"
                        onClick={() =>
                          updateSettings({ readerBgMode: "theme", readerBgColor: sw.hex })
                        }
                        title={sw.label}
                        className={`flex flex-col items-center gap-0.5 rounded-md border py-1 text-[10px] cursor-pointer ${
                          active
                            ? "border-primary bg-[var(--accent-soft)] text-foreground font-semibold"
                            : "border-[var(--border)] bg-[var(--surface-1)] text-muted-foreground"
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-white/20"
                          style={{ background: sw.preview }}
                        />
                        <span className="truncate max-w-full px-0.5">{sw.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Toggles & Selectors */}
              <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--border)]/60 pt-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.focusMode}
                  onClick={() => updateSettings({ focusMode: !settings.focusMode })}
                  className="flex h-8 items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2.5 text-xs font-medium text-foreground cursor-pointer"
                >
                  <span>Focus mode</span>
                  <MiniSwitch checked={settings.focusMode} />
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.showProgressBar}
                  onClick={() => updateSettings({ showProgressBar: !settings.showProgressBar })}
                  className="flex h-8 items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2.5 text-xs font-medium text-foreground cursor-pointer"
                >
                  <span>Progress bar</span>
                  <MiniSwitch checked={settings.showProgressBar} />
                </button>

                <select
                  aria-label="Tap behavior"
                  value={
                    CLICK_BEHAVIORS.some((b) => b.id === settings.clickBehavior)
                      ? settings.clickBehavior
                      : "settings"
                  }
                  onChange={(e) =>
                    updateSettings({ clickBehavior: e.target.value as ReaderClickBehavior })
                  }
                  className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 text-[11px] font-medium text-foreground cursor-pointer"
                >
                  {CLICK_BEHAVIORS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Comments display"
                  value={settings.commentsDisplayMode || "visible"}
                  onChange={(e) =>
                    updateSettings({
                      commentsDisplayMode: e.target.value as ReaderCommentsDisplayMode,
                    })
                  }
                  className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 text-[11px] font-medium text-foreground cursor-pointer"
                >
                  {COMMENTS_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      Comments: {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {settings.showProgressBar && (
                <div className="grid grid-cols-4 gap-1">
                  {PROGRESS_EDGES.map((edge) => {
                    const active = (settings.progressBarEdge || "bottom") === edge.id;
                    return (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => updateSettings({ progressBarEdge: edge.id })}
                        className={`h-7 rounded-md border text-[11px] font-medium cursor-pointer ${
                          active
                            ? "border-primary bg-[var(--accent-soft)] text-foreground"
                            : "border-[var(--border)] bg-[var(--surface-1)] text-muted-foreground"
                        }`}
                      >
                        {edge.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Utility Actions: Clip Moment, Offline Download, Reload, Reset, Admin */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border)]/60 pt-2">
                {onCaptureCurrentPage && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onCaptureCurrentPage();
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2 text-[11px] font-medium text-foreground hover:border-primary/50 cursor-pointer"
                  >
                    <Camera className="h-3 w-3 text-muted-foreground" />
                    <span>Clip panel</span>
                  </button>
                )}

                {onDownload && (
                  <button
                    type="button"
                    onClick={onDownload}
                    disabled={isDownloading || isDownloaded}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2 text-[11px] font-medium text-foreground disabled:opacity-65 cursor-pointer"
                  >
                    {isDownloading ? (
                      <Loader2 className="h-3 w-3 animate-spin text-primary" />
                    ) : isDownloaded ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Download className="h-3 w-3 text-muted-foreground" />
                    )}
                    <span>
                      {isDownloaded
                        ? "Saved"
                        : isDownloading
                          ? `${downloadProgress}%`
                          : "Offline"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onReloadPages}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2 text-[11px] font-medium text-foreground cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3 text-muted-foreground" />
                  <span>Reload</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2 text-[11px] font-medium text-foreground cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3 text-muted-foreground" />
                  <span>Reset</span>
                </button>

                {canManage && onLiveEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onLiveEdit();
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-500/35 bg-amber-950/25 px-2 text-[11px] font-semibold text-amber-200 cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Edit</span>
                  </button>
                )}

                {canManage && onLiveCreate && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onLiveCreate();
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 text-[11px] font-semibold text-foreground cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>+Ch</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ── Compact Always-Visible 4-Row Core (~158px tall) ────────────────── */}
          <div className="space-y-2">
            {/* Row 1: Series Back Link + Compact Progress + Quick Icons (Comments, Fullscreen, More, Close) */}
            <div className="flex items-center justify-between gap-1.5">
              <Link
                href={`/title/${seriesSlug}`}
                title="Back to series"
                className="group flex min-w-0 flex-1 items-center gap-1.5 text-left"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
                <span className="truncate text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
                  {seriesTitle || "Series"}
                </span>
              </Link>

              <span className="shrink-0 rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-muted-foreground tabular-nums">
                {compactMetaText}
              </span>

              <div className="flex shrink-0 items-center gap-0.5">
                {onJumpToComments && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onJumpToComments();
                    }}
                    title="Comments (C)"
                    aria-label="Jump to comments"
                    className="inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-[11px] text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {typeof commentsCount === "number" && commentsCount > 0 && (
                      <span className="font-mono tabular-nums">{commentsCount}</span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  title={isFullscreen ? "Exit Fullscreen (F)" : "Fullscreen (F)"}
                  aria-label="Toggle Fullscreen"
                  className="grid h-10 w-10 sm:h-8 sm:w-8 place-items-center rounded-lg text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
                >
                  {isFullscreen ? (
                    <Minimize className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-expanded={expanded}
                  data-testid="reader-hud-expand-btn"
                  title={expanded ? "Shrink settings" : "More settings"}
                  className={`inline-flex h-10 sm:h-8 items-center gap-0.5 rounded-lg border px-2 text-[11px] font-medium cursor-pointer transition-colors ${
                    expanded
                      ? "border-primary/50 bg-[var(--accent-soft)] text-foreground"
                      : "border-[var(--border)] bg-[var(--surface-2)] text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  {expanded ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronUp className="h-3 w-3" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  data-testid="reader-hud-close-btn"
                  aria-label="Close reader settings"
                  className="grid h-10 w-10 sm:h-8 sm:w-8 place-items-center rounded-lg text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Row 2: Compact Chapter Stepper + Page Jumper + Quick Heart Like */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!hasPrev}
                onClick={onPrevChapter}
                aria-label="Previous chapter"
                className="grid h-10 w-10 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {allChapters.length > 0 && onSelectChapter ? (
                <select
                  aria-label="Select chapter"
                  value={currentChapterSlug || ""}
                  onChange={(e) => {
                    onSelectChapter(e.target.value);
                    onOpenChange(false);
                  }}
                  className="h-10 sm:h-9 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 text-xs font-medium text-foreground focus:outline-none cursor-pointer tabular-nums"
                >
                  {allChapters.map((ch) => {
                    const val = ch.slug || `chapter-${ch.chapter_number}`;
                    const cleanSub =
                      ch.title && !/^chapter\s+\d+(?:\.\d+)?$/i.test(ch.title.trim())
                        ? ` — ${ch.title.trim()}`
                        : "";
                    return (
                      <option
                        key={ch.id}
                        value={val}
                        className="bg-[var(--surface-1)] text-foreground"
                      >
                        Ch. {ch.chapter_number}
                        {cleanSub}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    onOpenChapters();
                  }}
                  className="h-10 sm:h-9 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-left text-xs font-medium text-foreground cursor-pointer tabular-nums"
                >
                  Ch. {chapterNumber}
                </button>
              )}

              <button
                type="button"
                disabled={!hasNext}
                onClick={onNextChapter}
                aria-label="Next chapter"
                className="grid h-10 w-10 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {pages.length > 0 && (
                <select
                  aria-label="Jump to page"
                  value={clampedPage}
                  onChange={(e) => onSelectPage(Number(e.target.value))}
                  className="h-10 sm:h-9 w-[86px] shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-1.5 text-[11px] font-medium text-foreground focus:outline-none cursor-pointer tabular-nums"
                >
                  {pages.map((_, idx) => (
                    <option
                      key={idx}
                      value={idx}
                      className="bg-[var(--surface-1)] text-foreground"
                    >
                      Pg {idx + 1}/{pages.length}
                    </option>
                  ))}
                </select>
              )}

              {onToggleLike && (
                <button
                  type="button"
                  onClick={onToggleLike}
                  aria-pressed={isLiked}
                  title={isLiked ? "Unlike chapter" : "Like chapter"}
                  className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold tabular-nums cursor-pointer transition-colors ${
                    isLiked
                      ? "border-pink-500/45 bg-pink-500/15 text-pink-300"
                      : "border-[var(--border)] bg-[var(--surface-2)] text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Heart
                    className={`h-3 w-3 ${isLiked ? "fill-current text-pink-400" : ""}`}
                  />
                  <span>{likeCount}</span>
                </button>
              )}
            </div>

            {/* Row 3: Compact Width Slider (10-200) + Clamp/Natural Toggle on One Line */}
            <div className="flex h-8 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 px-2.5">
              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    sizingMode: "clamp",
                    sizePreset: "auto",
                    readerWidthScale: 100,
                  })
                }
                title="Click to reset width to 100"
                className="shrink-0 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer tabular-nums"
              >
                W:{" "}
                <strong className="text-foreground">
                  {settings.sizingMode === "natural"
                    ? "1:1"
                    : readerLayout.readableLabel}
                </strong>
              </button>

              <input
                type="range"
                aria-label="Reader width"
                min={10}
                max={200}
                step={2}
                value={readerLayout.scaleValue}
                onChange={(e) =>
                  updateSettings({
                    sizingMode: "clamp",
                    sizePreset: "custom",
                    readerWidthScale: Number(e.target.value),
                  })
                }
                className="h-1.5 min-w-0 flex-1 accent-[var(--primary)] cursor-pointer"
              />

              <div className="inline-flex shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface-1)] p-0.5 text-[10.5px] font-semibold">
                <button
                  type="button"
                  onClick={() => updateSettings({ sizingMode: "clamp" })}
                  className={`rounded px-1.5 py-0.5 cursor-pointer transition-colors ${
                    settings.sizingMode === "clamp"
                      ? "bg-primary/25 text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Clamp
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ sizingMode: "natural" })}
                  className={`rounded px-1.5 py-0.5 cursor-pointer transition-colors ${
                    settings.sizingMode === "natural"
                      ? "bg-primary/25 text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Natural
                </button>
              </div>
            </div>

            {/* Row 4: Continuous Scroll + Seam + Quick Gap + Auto-Scroll Chips on One Line */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                role="switch"
                aria-checked={settings.continuousScroll}
                data-testid="reader-continuous-toggle"
                onClick={() =>
                  updateSettings({ continuousScroll: !settings.continuousScroll })
                }
                className={`inline-flex h-8 flex-1 items-center justify-between gap-1.5 rounded-lg border px-2 text-[11px] font-semibold cursor-pointer transition-colors ${
                  settings.continuousScroll
                    ? "border-primary/50 bg-[var(--accent-soft)] text-foreground"
                    : "border-[var(--border)] bg-[var(--surface-2)] text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="inline-flex items-center gap-1 truncate">
                  <SeamIcon />
                  <span className="truncate">Continuous</span>
                </span>
                <MiniSwitch checked={settings.continuousScroll} />
              </button>

              {settings.continuousScroll && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.chapterTransition}
                  data-testid="reader-seam-toggle"
                  onClick={() =>
                    updateSettings({ chapterTransition: !settings.chapterTransition })
                  }
                  title="Show chapter transition banner between streamed chapters"
                  className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium cursor-pointer transition-colors ${
                    settings.chapterTransition
                      ? "border-[var(--border-strong)] bg-[var(--surface-2)] text-foreground"
                      : "border-[var(--border)] bg-[var(--surface-2)]/60 text-muted-foreground"
                  }`}
                >
                  <span>Seam</span>
                  <MiniSwitch checked={settings.chapterTransition} />
                </button>
              )}

              <button
                type="button"
                onClick={cycleGapQuick}
                title="Cycle vertical gap between panels"
                className="h-8 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 font-mono text-[11px] font-medium text-foreground hover:border-[var(--border-strong)] tabular-nums cursor-pointer"
              >
                Gap {settings.pageGap || 0}
              </button>

              <button
                type="button"
                onClick={cycleAutoScrollQuick}
                title="Cycle auto-scroll (Off / Creep / Jump)"
                className={`h-8 shrink-0 rounded-lg border px-2 text-[11px] font-medium capitalize cursor-pointer transition-colors ${
                  settings.autoScrollMode !== "off"
                    ? "border-primary/50 bg-[var(--accent-soft)] text-foreground font-semibold"
                    : "border-[var(--border)] bg-[var(--surface-2)] text-muted-foreground hover:text-foreground"
                }`}
              >
                Auto: {settings.autoScrollMode || "off"}
              </button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
