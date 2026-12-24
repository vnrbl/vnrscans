"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Heart,
  Home,
  Info,
  Keyboard,
  Loader2,
  Maximize,
  MessageSquare,
  Minimize,
  PanelBottom,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Wrench,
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
  type ReaderSizePreset,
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
  { hex: "", label: "Site theme", preview: "var(--bg-canvas)" },
  { hex: "#000000", label: "OLED black", preview: "#000000" },
  { hex: "#0b0c10", label: "Obsidian", preview: "#0b0c10" },
  { hex: "#14151a", label: "Charcoal", preview: "#14151a" },
  { hex: "#1c1917", label: "Warm dark", preview: "#1c1917" },
  { hex: "#f4efe4", label: "Warm paper", preview: "#f4efe4" },
];

const CORNER_POSITIONS: Array<{
  id: ReaderSettings["progressPosition"];
  label: string;
  className: string;
  dotPos: { x: number; y: number };
}> = [
  { id: "tl", label: "Top left", className: "top-3 left-3", dotPos: { x: 5, y: 4.5 } },
  {
    id: "tc",
    label: "Top center",
    className: "top-3 left-1/2 -translate-x-1/2",
    dotPos: { x: 11, y: 4.5 },
  },
  { id: "tr", label: "Top right", className: "top-3 right-3", dotPos: { x: 17, y: 4.5 } },
  { id: "bl", label: "Bottom left", className: "bottom-3.5 left-3", dotPos: { x: 5, y: 11.5 } },
  {
    id: "bc",
    label: "Bottom center",
    className: "bottom-3.5 left-1/2 -translate-x-1/2",
    dotPos: { x: 11, y: 11.5 },
  },
  { id: "br", label: "Bottom right", className: "bottom-3.5 right-3", dotPos: { x: 17, y: 11.5 } },
];

const PROGRESS_EDGES: Array<{
  id: ReaderProgressBarEdge;
  label: string;
}> = [
  { id: "bottom", label: "Bottom edge" },
  { id: "left", label: "Left edge" },
  { id: "top", label: "Top edge" },
  { id: "right", label: "Right edge" },
];

const CLICK_BEHAVIORS: Array<{
  id: ReaderClickBehavior;
  label: string;
  hint: string;
}> = [
  {
    id: "hybrid",
    label: "Hybrid",
    hint: "Paged left/right turns pages · Double-tap opens Settings",
  },
  {
    id: "scroll",
    label: "Tap to scroll",
    hint: "Single tap scrolls down/up · Double-tap opens Settings",
  },
  {
    id: "settings",
    label: "Single tap settings",
    hint: "Single tap anywhere on canvas toggles Settings",
  },
  {
    id: "nothing",
    label: "Nothing",
    hint: "Disable single-tap actions · Double-tap or S opens Settings",
  },
];

const COMMENTS_MODES: Array<{
  id: ReaderCommentsDisplayMode;
  label: string;
}> = [
  { id: "visible", label: "Show below chapter" },
  { id: "click-to-reveal", label: "Click to reveal" },
  { id: "hidden", label: "Hidden" },
];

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
  // Enhanced atsu.moe live reader integrations
  scanlationGroup?: string | null;
  commentsCount?: number;
  onJumpToComments?: () => void;
  likeCount?: number;
  isLiked?: boolean;
  onToggleLike?: () => void;
  onCaptureCurrentPage?: () => void;
}

type ActiveSubModal = "advanced" | "shortcuts" | "control-bar" | null;

function PillSwitch({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex h-[20px] w-[35px] shrink-0 items-center rounded-full border transition-colors duration-200 ${
        checked
          ? "border-primary bg-primary"
          : "border-white/15 bg-black/35 dark:bg-black/45"
      }`}
    >
      <span
        className={`inline-block h-[14px] w-[14px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-[17px]" : "translate-x-[2px]"
        }`}
      />
    </span>
  );
}

function SwitchRow({
  label,
  checked,
  onChange,
  icon,
  compact,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  icon?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center justify-between gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3.5 ${
        compact ? "h-9" : "h-10"
      } text-left text-[13px] font-medium text-foreground cursor-pointer select-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
    >
      <span className="flex min-w-0 items-center gap-2 truncate">
        {icon && <span className="text-muted-foreground shrink-0">{icon}</span>}
        <span className="truncate">{label}</span>
      </span>
      <PillSwitch checked={checked} />
    </button>
  );
}

/**
 * Atsu-style In-Box Track Slider:
 * Renders min/max labels inside a tactile rounded box flanking the range track,
 * with the section label and live tabular readout directly above.
 */
function InBoxSlider({
  label,
  readout,
  min,
  max,
  step = 1,
  value,
  minLabel,
  maxLabel,
  onChange,
  onReadoutClick,
}: {
  label: string;
  readout: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  minLabel: string;
  maxLabel: string;
  onChange: (val: number) => void;
  onReadoutClick?: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
        <span>{label}</span>
        {onReadoutClick ? (
          <button
            type="button"
            onClick={onReadoutClick}
            title="Click to reset"
            className="font-mono text-foreground hover:text-primary tabular-nums cursor-pointer transition-colors"
          >
            {readout}
          </button>
        ) : (
          <span className="font-mono text-foreground tabular-nums">{readout}</span>
        )}
      </div>
      <div className="flex h-10 items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 px-3">
        <span className="text-[11px] font-mono text-muted-foreground tabular-nums shrink-0 select-none">
          {minLabel}
        </span>
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-1.5 w-full flex-1 accent-[var(--primary)] cursor-pointer"
        />
        <span className="text-[11px] font-mono text-muted-foreground tabular-nums shrink-0 select-none">
          {maxLabel}
        </span>
      </div>
    </div>
  );
}

function ClampSizingIcon({ natural }: { natural?: boolean }) {
  return natural ? (
    <svg viewBox="0 0 20 16" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
      <rect x="1.5" y="2" width="17" height="12" rx="2" stroke="currentColor" strokeWidth="1.4" strokeDasharray="2 1.5" />
      <rect x="5" y="4.5" width="10" height="7" rx="1" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 16" className="h-3.5 w-4 shrink-0" fill="none" aria-hidden="true">
      <path d="M4 2.5v11M16 2.5v11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="6.5" y="4" width="7" height="8" rx="1" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function SeamIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" aria-hidden="true">
      <path d="M3.5 2.5v4h9v-4M3.5 13.5v-4h9v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ScreenPositionIcon({ dotX, dotY }: { dotX: number; dotY: number }) {
  return (
    <svg viewBox="0 0 22 16" className="h-4 w-5" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="19" height="13" rx="2.2" stroke="currentColor" strokeWidth="1.4" opacity="0.72" />
      <circle cx={dotX} cy={dotY} r="1.8" fill="currentColor" />
    </svg>
  );
}

function ScreenEdgeIcon({ edge }: { edge: ReaderProgressBarEdge }) {
  return (
    <svg viewBox="0 0 22 16" className="h-4 w-5" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="19" height="13" rx="2.2" stroke="currentColor" strokeWidth="1.35" opacity="0.55" />
      {edge === "bottom" && (
        <line x1="3.5" y1="13" x2="18.5" y2="13" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      )}
      {edge === "top" && (
        <line x1="3.5" y1="3" x2="18.5" y2="3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      )}
      {edge === "left" && (
        <line x1="3.3" y1="3.5" x2="3.3" y2="12.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      )}
      {edge === "right" && (
        <line x1="18.7" y1="3.5" x2="18.7" y2="12.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      )}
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
  scanlationGroup,
  commentsCount,
  onJumpToComments,
  likeCount = 0,
  isLiked = false,
  onToggleLike,
  onCaptureCurrentPage,
}: AtsuReaderHudProps) {
  const { settings, updateSettings } = useReaderSettings();
  const [viewportWidth, setViewportWidth] = useState(1280);
  const [subModal, setSubModal] = useState<ActiveSubModal>(null);
  const [bgPickerOpen, setBgPickerOpen] = useState(false);
  const [stripHovered, setStripHovered] = useState(false);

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

  // Close sub-modals when main drawer closes, and lock body scroll while open
  useEffect(() => {
    if (!open) {
      setSubModal(null);
      setBgPickerOpen(false);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const notify = (msg: string) => {
    if (settings.showReaderToasts !== false) {
      toast.info(msg, { duration: 1350 });
    }
  };

  const readerLayout = resolveReaderContainerLayout(settings, viewportWidth);
  const isVertical = settings.readingMode === "webtoon";
  const activeModeKey: "vertical" | "rtl" | "ltr" = isVertical
    ? "vertical"
    : settings.readingDirection === "rtl"
      ? "rtl"
      : "ltr";

  const setReadingModePreset = (preset: "vertical" | "rtl" | "ltr") => {
    if (preset === "vertical") {
      updateSettings({ readingMode: "webtoon", readingDirection: "vertical" });
      notify("Reading mode: Vertical scroll");
    } else if (preset === "rtl") {
      updateSettings({ readingMode: "page", readingDirection: "rtl" });
      notify("Reading mode: RTL Paged (Manga)");
    } else {
      updateSettings({ readingMode: "page", readingDirection: "ltr" });
      notify("Reading mode: LTR Paged");
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (subModal) {
          e.preventDefault();
          setSubModal(null);
          return;
        }
        if (open) {
          e.preventDefault();
          onOpenChange(false);
        }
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
        notify(
          nextFocus
            ? "Focus mode on — reactions & comments hidden"
            : "Focus mode off"
        );
      } else if (k === "c" && onJumpToComments) {
        e.preventDefault();
        onOpenChange(false);
        onJumpToComments();
      } else if (k === "m" && onCaptureCurrentPage) {
        e.preventDefault();
        onOpenChange(false);
        onCaptureCurrentPage();
      } else if (e.key === "?") {
        e.preventDefault();
        if (!open) onOpenChange(true);
        setSubModal((prev) => (prev === "shortcuts" ? null : "shortcuts"));
      } else if (e.key === "1") {
        setReadingModePreset("vertical");
      } else if (e.key === "2") {
        setReadingModePreset("rtl");
      } else if (e.key === "3") {
        setReadingModePreset("ltr");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    open,
    subModal,
    onOpenChange,
    onToggleFullscreen,
    onJumpToComments,
    onCaptureCurrentPage,
    settings.focusMode,
    settings.showReaderToasts,
    updateSettings,
  ]);

  const totalPages = Math.max(1, pages.length);
  const clampedPage = Math.max(0, Math.min(totalPages - 1, activePageIndex));
  const computedPct = isVertical
    ? Math.max(0, Math.min(100, Math.round(scrollPercent)))
    : Math.round(((clampedPage + 1) / totalPages) * 100);

  const safeTotalChapters = Math.max(1, totalChapters);
  const sequencePosition =
    currentChapterIndex >= 0 ? Math.min(safeTotalChapters, currentChapterIndex + 1) : null;
  const sequenceSummary =
    sequencePosition != null
      ? `Ch. ${chapterNumber} · ${sequencePosition}/${safeTotalChapters}`
      : `Ch. ${chapterNumber}`;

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
      pagedZoom: 1,
      pageLayout: "single",
      spreadOffsetCover: true,
      autoScrollMode: "off",
      clickBehavior: "hybrid",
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
    if (settings.showReaderToasts !== false) {
      toast.success("Reader settings reset to defaults", { duration: 1300 });
    }
  };

  // Cycle Click behavior (••••)
  const clickIdx = Math.max(
    0,
    CLICK_BEHAVIORS.findIndex((b) => b.id === (settings.clickBehavior || "hybrid"))
  );
  const currentClickMeta = CLICK_BEHAVIORS[clickIdx] || CLICK_BEHAVIORS[0];
  const cycleClickBehavior = () => {
    const next = CLICK_BEHAVIORS[(clickIdx + 1) % CLICK_BEHAVIORS.length];
    updateSettings({ clickBehavior: next.id });
    notify(`Click behavior: ${next.label}`);
  };

  // Cycle Comments display mode (•••)
  const commentsIdx = Math.max(
    0,
    COMMENTS_MODES.findIndex(
      (m) => m.id === (settings.commentsDisplayMode || "visible")
    )
  );
  const currentCommentsMeta = COMMENTS_MODES[commentsIdx] || COMMENTS_MODES[0];
  const cycleCommentsMode = () => {
    const next = COMMENTS_MODES[(commentsIdx + 1) % COMMENTS_MODES.length];
    updateSettings({ commentsDisplayMode: next.id });
    notify(`Comments: ${next.label}`);
  };

  // Ambient HUD visibility while reading (when drawer is closed)
  const showProgressPill =
    !settings.focusMode &&
    (settings.showPageProgress || settings.showChapterProgress);
  const showEdgeBar = !settings.focusMode && settings.showProgressBar;
  const showDesktopThumbStrip =
    !isVertical &&
    !settings.focusMode &&
    settings.previewStripMode !== "off" &&
    pages.length > 1;
  const cornerMeta =
    CORNER_POSITIONS.find((c) => c.id === settings.progressPosition) ||
    CORNER_POSITIONS[4]; // bc default
  const resolvedCornerClass =
    showDesktopThumbStrip && cornerMeta.id === "bc"
      ? "bottom-20 left-1/2 -translate-x-1/2"
      : cornerMeta.className;

  const pillParts: string[] = [];
  if (settings.showChapterProgress) pillParts.push(`${computedPct}%`);
  if (settings.showPageProgress) pillParts.push(`${clampedPage + 1} / ${totalPages}`);
  const pillText = pillParts.join(" · ");

  const barEdge = settings.progressBarEdge || "bottom";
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
      {/* 1. Ambient Edge Progress Hairline (Defaults to Bottom so nothing covers the top of the screen) */}
      {showEdgeBar && (
        <div
          aria-hidden="true"
          data-no-snow
          className={`pointer-events-none fixed z-40 bg-black/20 transition-opacity duration-200 ${
            settings.hideControls && !open ? "opacity-25" : "opacity-90"
          } ${
            barEdge === "bottom"
              ? "inset-x-0 bottom-0 h-[2.5px]"
              : barEdge === "top"
                ? "inset-x-0 top-0 h-[2.5px]"
                : barEdge === "left"
                  ? "inset-y-0 left-0 w-[2.5px]"
                  : "inset-y-0 right-0 w-[2.5px]"
          }`}
        >
          <div
            className="bg-primary transition-[width,height] duration-150 ease-out"
            style={
              barEdge === "bottom" || barEdge === "top"
                ? { width: `${computedPct}%`, height: "100%" }
                : { height: `${computedPct}%`, width: "100%" }
            }
          />
        </div>
      )}

      {/* 2. Compact Atsu Progress Pill (e.g. "25% · 5 / 20" at Bottom-Center; clickable to open Settings) */}
      {!open && showProgressPill && pillText && (
        <button
          type="button"
          data-reader-overlay
          data-no-snow
          onClick={() => onOpenChange(true)}
          title="Open Reader Settings (S)"
          aria-label={`Reading progress ${pillText}. Click to open Reader Settings`}
          className={`fixed z-40 ${resolvedCornerClass} rounded-lg border border-white/10 bg-[#181920]/85 px-2.5 py-1 text-[11px] font-mono font-semibold text-neutral-200 shadow-lg backdrop-blur-md tabular-nums cursor-pointer select-none transition-opacity duration-200 hover:opacity-100 hover:border-white/25 ${
            settings.hideControls ? "opacity-15" : "opacity-85"
          }`}
        >
          {pillText}
        </button>
      )}

      {/* 3. Paged Mode Thumbnail Filmstrip (Attached or Hover) */}
      {!open && showDesktopThumbStrip && (
        <div
          data-reader-overlay
          data-no-snow
          onMouseEnter={() => setStripHovered(true)}
          onMouseLeave={() => setStripHovered(false)}
          className={`hidden sm:flex fixed inset-x-0 bottom-0 z-40 justify-center px-4 pb-2.5 pt-4 transition-opacity duration-200 ${
            settings.previewStripMode === "hover" && !stripHovered
              ? "opacity-0 hover:opacity-100"
              : settings.hideControls
                ? "opacity-25 hover:opacity-100"
                : "opacity-100"
          }`}
        >
          <div className="flex max-w-[min(92vw,960px)] items-center gap-1.5 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface-1)]/92 px-2.5 py-1.5 shadow-2xl backdrop-blur-md">
            {pages.map((pg, idx) => {
              const active = idx === clampedPage;
              return (
                <button
                  key={pg.id || idx}
                  type="button"
                  onClick={() => onSelectPage(idx)}
                  aria-label={`Jump to page ${idx + 1}`}
                  className={`relative h-12 w-9 shrink-0 overflow-hidden rounded border transition-all cursor-pointer ${
                    active
                      ? "border-primary ring-2 ring-primary/40 scale-105"
                      : "border-white/10 opacity-65 hover:opacity-100"
                  }`}
                >
                  <img
                    src={pg.image_url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute inset-x-0 bottom-0 bg-black/70 text-[9px] font-mono font-bold text-white tabular-nums">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Optional User-Enabled Floating Control Bar (OFF by default so screen stays pure artwork) */}
      {!open && settings.controlBarEnabled && !settings.focusMode && (
        <div
          data-reader-overlay
          data-no-snow
          className={`fixed bottom-11 right-3.5 z-40 flex flex-col items-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]/92 p-1.5 shadow-2xl backdrop-blur-md transition-opacity duration-200 ${
            settings.hideControls ? "opacity-20 hover:opacity-100" : "opacity-95"
          }`}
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
              title={isFullscreen ? "Exit Fullscreen (F)" : "Fullscreen (F)"}
              aria-label="Toggle Fullscreen"
              className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          )}
          {controlItems.focusMode && (
            <button
              type="button"
              onClick={() => updateSettings({ focusMode: !settings.focusMode })}
              title="Focus Mode (Z)"
              aria-label="Toggle Focus Mode"
              className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
            >
              <EyeOff className="h-4 w-4" />
            </button>
          )}
          {controlItems.captureMoment && onCaptureCurrentPage && (
            <button
              type="button"
              onClick={onCaptureCurrentPage}
              title="Capture Moment (M)"
              aria-label="Capture Moment"
              className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
            >
              <Camera className="h-4 w-4" />
            </button>
          )}
          {controlItems.download && onDownload && (
            <button
              type="button"
              onClick={onDownload}
              disabled={isDownloading || isDownloaded}
              title={isDownloaded ? "Saved Offline" : "Save Offline"}
              aria-label="Save Chapter Offline"
              className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
            >
              {isDownloading ? (
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
              ) : isDownloaded ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <Download className="h-4 w-4" />
              )}
            </button>
          )}
          {controlItems.reloadPages && (
            <button
              type="button"
              onClick={onReloadPages}
              title="Reload Pages"
              aria-label="Reload Pages"
              className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
          {controlItems.comments && onJumpToComments && (
            <button
              type="button"
              onClick={onJumpToComments}
              title="Comments (C)"
              aria-label="Jump to Comments"
              className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            title="Reader Settings (S)"
            aria-label="Open Reader Settings"
            className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--accent-soft)] text-primary hover:opacity-90 cursor-pointer transition-colors"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 5. Main Atsu-Style Right Settings Drawer + Floating Companion Modals */}
      {open && (
        <div
          data-reader-overlay
          data-no-snow
          className="fixed inset-0 z-[70] flex items-stretch justify-end bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-150"
          onClick={() => {
            if (subModal) {
              setSubModal(null);
            } else {
              onOpenChange(false);
            }
          }}
        >
          {/* Floating Companion Sub-Modal (Positioned directly beside the drawer on desktop like atsu.moe, centered on mobile) */}
          {subModal && (
            <div
              data-lenis-prevent
              role="dialog"
              aria-modal="true"
              aria-label={
                subModal === "advanced"
                  ? "Advanced reader settings"
                  : subModal === "shortcuts"
                    ? "Keyboard shortcuts"
                    : "Control bar settings"
              }
              onClick={(e) => e.stopPropagation()}
              className="fixed inset-x-3 top-1/2 z-[80] max-h-[86svh] -translate-y-1/2 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 text-foreground shadow-2xl sm:inset-x-auto sm:right-[372px] sm:w-[360px]"
            >
              {subModal === "advanced" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold tracking-tight text-foreground">
                      Advanced settings
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSubModal(null)}
                      aria-label="Close advanced settings"
                      className="grid h-8 w-8 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Preloading Radio Cards (atsu.moe 1:1) */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-muted-foreground">
                      Preloading
                    </div>
                    {(
                      [
                        { id: "none", label: "No preloading" },
                        { id: "partial", label: "Partial, start of next chapter" },
                        { id: "full", label: "Full, this chapter and the next" },
                      ] as const
                    ).map((opt) => {
                      const active = settings.preloadMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateSettings({ preloadMode: opt.id })}
                          className={`flex h-10 w-full items-center justify-between rounded-lg border px-3.5 text-[13px] font-medium cursor-pointer transition-colors ${
                            active
                              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                              : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <span>{opt.label}</span>
                          <span
                            className={`grid h-4 w-4 place-items-center rounded-full border ${
                              active ? "border-primary bg-primary" : "border-white/25"
                            }`}
                          >
                            {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Loading Strategy */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-muted-foreground">
                      Loading strategy
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: "eager", label: "Eager" },
                          { id: "lazy", label: "Lazy" },
                        ] as const
                      ).map((st) => {
                        const active = settings.loadingStrategy === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => updateSettings({ loadingStrategy: st.id })}
                            className={`h-9 rounded-lg border text-[13px] font-semibold cursor-pointer transition-colors ${
                              active
                                ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                                : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Image Quality / Data Saver (Upgrade beyond atsu.moe) */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-muted-foreground">
                      Image quality
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "high", label: "Original" },
                          { id: "medium", label: "Balanced" },
                          { id: "low", label: "Data saver" },
                        ] as const
                      ).map((q) => {
                        const active = (settings.imageQuality || "high") === q.id;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => updateSettings({ imageQuality: q.id })}
                            className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                              active
                                ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                                : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {q.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 1-Tap Eye Comfort Presets + 5 Precision In-Box Sliders */}
                  <div className="space-y-2.5 border-t border-[var(--border)] pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        Eye comfort presets
                      </span>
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
                          className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                        >
                          Clear filters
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
                          className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--accent-soft)] text-[11px] font-semibold text-foreground cursor-pointer transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <InBoxSlider
                      label="Dim"
                      readout={`${settings.imageDim || 0}%`}
                      min={0}
                      max={70}
                      step={5}
                      value={settings.imageDim || 0}
                      minLabel="0%"
                      maxLabel="70%"
                      onChange={(v) => updateSettings({ imageDim: v })}
                      onReadoutClick={() => updateSettings({ imageDim: 0 })}
                    />
                    <InBoxSlider
                      label="Warmth"
                      readout={`${settings.imageWarmth || 0}%`}
                      min={0}
                      max={60}
                      step={5}
                      value={settings.imageWarmth || 0}
                      minLabel="0%"
                      maxLabel="60%"
                      onChange={(v) => updateSettings({ imageWarmth: v })}
                      onReadoutClick={() => updateSettings({ imageWarmth: 0 })}
                    />
                    <InBoxSlider
                      label="Grayscale"
                      readout={`${settings.imageGrayscale || 0}%`}
                      min={0}
                      max={100}
                      step={5}
                      value={settings.imageGrayscale || 0}
                      minLabel="0%"
                      maxLabel="100%"
                      onChange={(v) => updateSettings({ imageGrayscale: v })}
                      onReadoutClick={() => updateSettings({ imageGrayscale: 0 })}
                    />
                    <InBoxSlider
                      label="Saturation"
                      readout={`${settings.imageSaturation ?? 100}%`}
                      min={0}
                      max={200}
                      step={5}
                      value={settings.imageSaturation ?? 100}
                      minLabel="0%"
                      maxLabel="200%"
                      onChange={(v) => updateSettings({ imageSaturation: v })}
                      onReadoutClick={() => updateSettings({ imageSaturation: 100 })}
                    />
                    <InBoxSlider
                      label="Contrast"
                      readout={`${settings.imageContrast ?? 100}%`}
                      min={50}
                      max={150}
                      step={5}
                      value={settings.imageContrast ?? 100}
                      minLabel="50%"
                      maxLabel="150%"
                      onChange={(v) => updateSettings({ imageContrast: v })}
                      onReadoutClick={() => updateSettings({ imageContrast: 100 })}
                    />
                    <InBoxSlider
                      label="Wake distance"
                      readout={`${settings.wakeDistance ?? 22}px`}
                      min={0}
                      max={50}
                      step={2}
                      value={settings.wakeDistance ?? 22}
                      minLabel="0px"
                      maxLabel="50px"
                      onChange={(v) => updateSettings({ wakeDistance: v })}
                      onReadoutClick={() => updateSettings({ wakeDistance: 22 })}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--accent-soft)] text-[13px] font-semibold text-foreground cursor-pointer transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset to defaults</span>
                  </button>
                </div>
              )}

              {subModal === "shortcuts" && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold tracking-tight text-foreground">
                      Keyboard shortcuts
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSubModal(null)}
                      aria-label="Close keyboard shortcuts"
                      className="grid h-8 w-8 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs text-foreground">
                    Active mode:{" "}
                    <strong className="font-semibold">
                      {activeModeKey === "vertical"
                        ? "Vertical scroll (TTB)"
                        : activeModeKey === "rtl"
                          ? "RTL Paged (Manga)"
                          : "LTR Paged"}
                    </strong>{" "}
                    · Double-tap / double-click canvas toggles Settings.
                  </div>

                  <div className="space-y-1.5 text-xs">
                    {[
                      { key: "S", desc: "Toggle Reader Settings" },
                      { key: "Z", desc: "Toggle Focus mode (hide clutter)" },
                      { key: "F", desc: "Toggle Fullscreen" },
                      { key: "1 / 2 / 3", desc: "Switch Vertical / RTL / LTR mode" },
                      { key: "← / →", desc: "Turn page or jump chapter in Paged mode" },
                      { key: "M", desc: "Capture Moment from current panel" },
                      { key: "C", desc: "Jump to chapter comments" },
                      { key: "?", desc: "Show this shortcuts reference" },
                      { key: "Esc", desc: "Close active modal, drawer, or auto-scroll" },
                    ].map((row) => (
                      <div
                        key={row.key}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/75 px-3 py-2"
                      >
                        <span className="text-foreground">{row.desc}</span>
                        <kbd className="shrink-0 rounded border border-[var(--border)] bg-[var(--surface-1)] px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                          {row.key}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {subModal === "control-bar" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold tracking-tight text-foreground">
                      Control bar
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSubModal(null)}
                      aria-label="Close control bar settings"
                      className="grid h-8 w-8 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Keep off for a completely clean reading screen, or enable a minimal floating dock with your chosen shortcuts.
                  </p>

                  <SwitchRow
                    label="Show floating control bar"
                    checked={Boolean(settings.controlBarEnabled)}
                    onChange={(v) => updateSettings({ controlBarEnabled: v })}
                  />

                  <div className="space-y-1.5 border-t border-[var(--border)] pt-2.5">
                    {(
                      [
                        { key: "fullscreen", label: "Fullscreen", icon: <Maximize className="h-3.5 w-3.5" /> },
                        { key: "focusMode", label: "Focus mode", icon: <EyeOff className="h-3.5 w-3.5" /> },
                        { key: "seriesInfo", label: "Series info", icon: <Info className="h-3.5 w-3.5" /> },
                        { key: "home", label: "Home", icon: <Home className="h-3.5 w-3.5" /> },
                        { key: "captureMoment", label: "Capture moment", icon: <Camera className="h-3.5 w-3.5" /> },
                        { key: "download", label: "Save offline", icon: <Download className="h-3.5 w-3.5" /> },
                        { key: "reloadPages", label: "Reload pages", icon: <RefreshCw className="h-3.5 w-3.5" /> },
                        { key: "comments", label: "Comments", icon: <MessageSquare className="h-3.5 w-3.5" /> },
                      ] as Array<{ key: keyof ReaderControlBarItems; label: string; icon: React.ReactNode }>
                    ).map((item) => (
                      <SwitchRow
                        key={item.key}
                        compact
                        icon={item.icon}
                        label={item.label}
                        checked={Boolean(controlItems[item.key])}
                        onChange={(v) =>
                          updateSettings({
                            controlBarItems: { ...controlItems, [item.key]: v },
                          })
                        }
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Right-Docked Continuous Atsu Settings Drawer */}
          <aside
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
            className="flex h-[100svh] w-[348px] sm:w-[360px] max-w-[94vw] flex-col overflow-y-auto overscroll-contain border-l border-[var(--border)] bg-[var(--surface-1)] text-foreground shadow-2xl animate-in slide-in-from-right-4 duration-150"
            role="dialog"
            aria-modal="true"
            aria-label="Reader Settings"
          >
            {/* Sticky Atsu Top Header: Series Title Link + Reset + Close */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-1)]/96 px-3.5 py-2.5 backdrop-blur-md">
              <Link
                href={`/title/${seriesSlug}`}
                title="Back to series page"
                className="group flex min-w-0 flex-1 items-center gap-2 rounded-lg py-0.5 text-left transition-colors"
              >
                <ArrowLeft className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-foreground group-hover:text-primary transition-colors">
                    {seriesTitle || "Back to Series"}
                  </div>
                  <div className="truncate text-[11px] font-mono text-muted-foreground tabular-nums">
                    {sequenceSummary} · {computedPct}%
                  </div>
                </div>
              </Link>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onReloadPages}
                  title="Reload chapter pages"
                  aria-label="Reload chapter pages"
                  className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetAll}
                  title="Reset reader settings"
                  aria-label="Reset reader settings"
                  className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label="Close settings drawer"
                  className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Single Cohesive Scrollable Control Stack */}
            <div className="flex-1 space-y-3.5 px-3.5 py-3.5">
              {/* GROUP 1: Chapter Stepper, Release/Like Row, Page Jump & Comments/Moment */}
              <section className="space-y-2">
                {/* [<] [Chapter X v] [>] */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!hasPrev}
                    onClick={onPrevChapter}
                    aria-label="Previous chapter"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  {allChapters.length > 0 && onSelectChapter ? (
                    <div className="relative flex-1 min-w-0">
                      <select
                        aria-label="Select chapter"
                        value={currentChapterSlug || ""}
                        onChange={(e) => {
                          onSelectChapter(e.target.value);
                          onOpenChange(false);
                        }}
                        className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3 text-[13px] font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer tabular-nums"
                      >
                        {allChapters.map((ch) => {
                          const val = ch.slug || `chapter-${ch.chapter_number}`;
                          const cleanSubtitle =
                            ch.title && !/^chapter\s+\d+(?:\.\d+)?$/i.test(ch.title.trim())
                              ? ` — ${ch.title.trim()}`
                              : "";
                          return (
                            <option
                              key={ch.id}
                              value={val}
                              className="bg-[var(--surface-1)] text-foreground"
                            >
                              Chapter {ch.chapter_number}
                              {cleanSubtitle}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        onOpenChapters();
                      }}
                      className="flex h-10 flex-1 items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3 text-[13px] font-medium text-foreground cursor-pointer tabular-nums"
                    >
                      <span>Chapter {chapterNumber}</span>
                      <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!hasNext}
                    onClick={onNextChapter}
                    aria-label="Next chapter"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Release / Scanlator + Quick Chapter Like Row */}
                <div className="flex h-10 items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 px-3 text-[13px]">
                  <span className="truncate font-medium text-foreground">
                    {scanlationGroup || "MommyScans Official"}
                  </span>
                  {onToggleLike && (
                    <button
                      type="button"
                      onClick={onToggleLike}
                      aria-pressed={isLiked}
                      title={isLiked ? "Unlike chapter" : "Like chapter"}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                        isLiked
                          ? "border-pink-500/45 bg-pink-500/15 text-pink-300"
                          : "border-[var(--border)] bg-[var(--surface-1)]/75 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${isLiked ? "fill-current text-pink-400" : ""}`} />
                      <span>{likeCount}</span>
                    </button>
                  )}
                </div>

                {/* Page Jump Row (Works in both Vertical & Paged!) */}
                {pages.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={clampedPage <= 0}
                      onClick={() => onSelectPage(Math.max(0, clampedPage - 1))}
                      aria-label="Previous page"
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <select
                      aria-label="Jump to page"
                      value={clampedPage}
                      onChange={(e) => onSelectPage(Number(e.target.value))}
                      className="h-10 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3 text-[13px] font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer tabular-nums"
                    >
                      {pages.map((_, idx) => (
                        <option
                          key={idx}
                          value={idx}
                          className="bg-[var(--surface-1)] text-foreground"
                        >
                          Page {idx + 1} / {pages.length}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={clampedPage >= pages.length - 1}
                      onClick={() => onSelectPage(Math.min(pages.length - 1, clampedPage + 1))}
                      aria-label="Next page"
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Comments Jump + Capture Moment Row */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onJumpToComments?.();
                    }}
                    className="flex h-10 items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3 text-[13px] font-medium text-foreground cursor-pointer transition-colors"
                  >
                    <span className="truncate tabular-nums">
                      Comments{typeof commentsCount === "number" ? ` (${commentsCount})` : ""}
                    </span>
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onCaptureCurrentPage?.();
                    }}
                    disabled={!onCaptureCurrentPage}
                    className="flex h-10 items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3 text-[13px] font-medium text-foreground disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    <span className="truncate">Clip panel</span>
                    <Camera className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </button>
                </div>

                {canManage && (onLiveEdit || onLiveCreate) && (
                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    {onLiveEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenChange(false);
                          onLiveEdit();
                        }}
                        className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-950/25 px-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/35 cursor-pointer transition-colors"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit chapter</span>
                      </button>
                    )}
                    {onLiveCreate && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenChange(false);
                          onLiveCreate();
                        }}
                        className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 text-xs font-semibold text-foreground hover:opacity-90 cursor-pointer transition-colors"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Add chapter</span>
                      </button>
                    )}
                  </div>
                )}
              </section>

              <hr className="border-[var(--border)]" />

              {/* GROUP 2: Reading Mode + Width / Sizing / Gap / Continuous Scroll (or Paged Spread / Fit / Zoom) */}
              <section className="space-y-3">
                {/* Multi-Mode Upgrade Over atsu.moe: Vertical | RTL Paged | LTR Paged */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-muted-foreground">
                    Reading mode
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "vertical", label: "Vertical" },
                        { id: "rtl", label: "RTL Paged" },
                        { id: "ltr", label: "LTR Paged" },
                      ] as const
                    ).map((m) => {
                      const active = activeModeKey === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setReadingModePreset(m.id)}
                          className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            active
                              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                              : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {isVertical ? (
                  <>
                    {/* Atsu 10-200 In-Box Width Slider + Live Pixel/% Readout + 1-Tap Presets */}
                    <div className="space-y-1.5">
                      <InBoxSlider
                        label="Width"
                        readout={
                          settings.sizingMode === "natural"
                            ? "Natural"
                            : `${readerLayout.readableLabel} · ${readerLayout.scaleValue}`
                        }
                        min={10}
                        max={200}
                        step={2}
                        value={readerLayout.scaleValue}
                        minLabel="10"
                        maxLabel="200"
                        onChange={(v) =>
                          updateSettings({
                            sizingMode: "clamp",
                            sizePreset: "custom",
                            readerWidthScale: v,
                          })
                        }
                        onReadoutClick={() =>
                          updateSettings({
                            sizingMode: "clamp",
                            sizePreset: "auto",
                            readerWidthScale: 100,
                          })
                        }
                      />

                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { id: "compact", label: "Compact", scale: 82 },
                            { id: "auto", label: "Default", scale: 100 },
                            { id: "wide", label: "Wide", scale: 132 },
                            { id: "full", label: "Full", scale: 200 },
                          ] as Array<{ id: ReaderSizePreset; label: string; scale: number }>
                        ).map((p) => {
                          const active =
                            settings.sizingMode === "clamp" && settings.sizePreset === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() =>
                                updateSettings({
                                  sizingMode: "clamp",
                                  sizePreset: p.id,
                                  readerWidthScale: p.scale,
                                })
                              }
                              className={`h-7 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                                active
                                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                                  : "border-[var(--border)] bg-[var(--surface-2)]/65 text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Sizing: [ Clamp ] [ Natural ] */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-muted-foreground">
                        Sizing
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: "clamp", label: "Clamp", natural: false },
                            { id: "natural", label: "Natural", natural: true },
                          ] as const
                        ).map((sz) => {
                          const active = settings.sizingMode === sz.id;
                          return (
                            <button
                              key={sz.id}
                              type="button"
                              onClick={() => updateSettings({ sizingMode: sz.id })}
                              className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border text-[13px] font-semibold cursor-pointer transition-colors ${
                                active
                                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                                  : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <ClampSizingIcon natural={sz.natural} />
                              <span>{sz.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Gap: [ 0px ●─────── 100px ] */}
                    <InBoxSlider
                      label="Gap"
                      readout={`${settings.pageGap || 0}px`}
                      min={0}
                      max={100}
                      step={2}
                      value={settings.pageGap || 0}
                      minLabel="0px"
                      maxLabel="100px"
                      onChange={(v) => updateSettings({ pageGap: v })}
                      onReadoutClick={() => updateSettings({ pageGap: 0 })}
                    />

                    {/* Continuous Scroll + Conditional Chapter Transition */}
                    <div className="space-y-1.5 pt-0.5">
                      <SwitchRow
                        icon={<SeamIcon />}
                        label="Continuous scroll"
                        checked={settings.continuousScroll}
                        onChange={(v) => updateSettings({ continuousScroll: v })}
                      />
                      {settings.continuousScroll && (
                        <SwitchRow
                          label="Chapter transition"
                          checked={settings.chapterTransition}
                          onChange={(v) => updateSettings({ chapterTransition: v })}
                        />
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {/* Paged Mode Controls: Single vs Double Spread + Offset Cover Page */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-muted-foreground">
                        Page layout
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: "single", label: "Single page" },
                            { id: "spread", label: "Double spread" },
                          ] as const
                        ).map((ly) => {
                          const active = settings.pageLayout === ly.id;
                          return (
                            <button
                              key={ly.id}
                              type="button"
                              onClick={() => updateSettings({ pageLayout: ly.id })}
                              className={`h-10 rounded-lg border text-[13px] font-semibold cursor-pointer transition-colors ${
                                active
                                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                                  : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {ly.label}
                            </button>
                          );
                        })}
                      </div>
                      {settings.pageLayout === "spread" && (
                        <SwitchRow
                          compact
                          label="Offset cover page (solo page 1)"
                          checked={settings.spreadOffsetCover !== false}
                          onChange={(v) => updateSettings({ spreadOffsetCover: v })}
                        />
                      )}
                    </div>

                    {/* Page Fit */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-muted-foreground">
                        Page fit
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(["width", "height", "original"] as const).map((fit) => {
                          const active = settings.pageFit === fit;
                          return (
                            <button
                              key={fit}
                              type="button"
                              onClick={() => updateSettings({ pageFit: fit })}
                              className={`h-9 rounded-lg border text-xs font-semibold capitalize cursor-pointer transition-colors ${
                                active
                                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                                  : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {fit}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Paged Zoom In-Box Slider */}
                    <InBoxSlider
                      label="Zoom"
                      readout={`${Number(settings.pagedZoom || 1).toFixed(1)}x`}
                      min={1}
                      max={2.5}
                      step={0.1}
                      value={settings.pagedZoom || 1}
                      minLabel="1.0x"
                      maxLabel="2.5x"
                      onChange={(v) => updateSettings({ pagedZoom: v })}
                      onReadoutClick={() => updateSettings({ pagedZoom: 1 })}
                    />

                    {/* Thumbnail Filmstrip */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-muted-foreground">
                        Page strip
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(["attached", "hover", "off"] as const).map((mode) => {
                          const active = settings.previewStripMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => updateSettings({ previewStripMode: mode })}
                              className={`h-9 rounded-lg border text-xs font-semibold capitalize cursor-pointer transition-colors ${
                                active
                                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                                  : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {mode}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </section>

              <hr className="border-[var(--border)]" />

              {/* GROUP 3: Click Behavior ••••, Auto Scroll, Keyboard Shortcuts & Visibility */}
              <section className="space-y-2.5">
                {/* Click Behavior •••• (atsu.moe signature 4-dot cycling control) */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                    <span>Click behavior</span>
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      {CLICK_BEHAVIORS.map((b, i) => (
                        <span
                          key={b.id}
                          className={`h-1.5 w-1.5 rounded-full transition-colors ${
                            i === clickIdx ? "bg-primary" : "bg-muted-foreground/35"
                          }`}
                        />
                      ))}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={cycleClickBehavior}
                    title={currentClickMeta.hint}
                    className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3.5 text-left cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-foreground truncate">
                        {currentClickMeta.label}
                      </div>
                    </div>
                    <span className="text-[11px] text-muted-foreground truncate max-w-[170px]">
                      {currentClickMeta.id === "hybrid"
                        ? "Double-tap settings"
                        : currentClickMeta.id === "scroll"
                          ? "1-tap scroll"
                          : currentClickMeta.id === "settings"
                            ? "1-tap settings"
                            : "Double-tap only"}
                    </span>
                  </button>
                </div>

                {/* Auto Scroll: [ Off ] [ Creep ] [ Jump ] + Inline Speed Slider */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-muted-foreground">
                    Auto scroll
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "off", label: "Off" },
                        { id: "creep", label: "Creep" },
                        { id: "jump", label: "Jump" },
                      ] as const
                    ).map((mode) => {
                      const active = settings.autoScrollMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            if (mode.id !== "off" && !isVertical) {
                              updateSettings({
                                readingMode: "webtoon",
                                readingDirection: "vertical",
                                autoScrollMode: mode.id,
                              });
                            } else {
                              updateSettings({ autoScrollMode: mode.id });
                            }
                          }}
                          className={`h-10 rounded-lg border text-[13px] font-semibold cursor-pointer transition-colors ${
                            active
                              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                              : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>

                  {settings.autoScrollMode !== "off" && (
                    <div className="pt-1">
                      <InBoxSlider
                        label="Scroll speed"
                        readout={`${settings.autoScrollSpeed}`}
                        min={10}
                        max={100}
                        step={5}
                        value={settings.autoScrollSpeed}
                        minLabel="Slow"
                        maxLabel="Fast"
                        onChange={(v) => updateSettings({ autoScrollSpeed: v })}
                      />
                    </div>
                  )}
                </div>

                {/* Keyboard Shortcuts Modal Trigger */}
                <button
                  type="button"
                  onClick={() =>
                    setSubModal((prev) => (prev === "shortcuts" ? null : "shortcuts"))
                  }
                  className={`flex h-10 w-full items-center justify-between rounded-lg border px-3.5 text-[13px] font-medium cursor-pointer transition-colors ${
                    subModal === "shortcuts"
                      ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                      : "border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] text-foreground"
                  }`}
                >
                  <span>Keyboard shortcuts</span>
                  <Keyboard className="h-4 w-4 text-muted-foreground" />
                </button>

                <div className="space-y-1.5">
                  <SwitchRow
                    label="Focus mode (hide reactions)"
                    checked={settings.focusMode}
                    onChange={(v) => updateSettings({ focusMode: v })}
                  />
                  <SwitchRow
                    label="Hide controls"
                    checked={settings.hideControls}
                    onChange={(v) => updateSettings({ hideControls: v })}
                  />
                  <SwitchRow
                    label="Hide cursor while reading"
                    checked={settings.hideCursorWhileReading}
                    onChange={(v) => updateSettings({ hideCursorWhileReading: v })}
                  />
                </div>
              </section>

              <hr className="border-[var(--border)]" />

              {/* GROUP 4: Progress Indicator (3x2 Screen Grid + 4-Edge Bar), Comments •••, Fullscreen, Control Bar & Background */}
              <section className="space-y-2.5">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-muted-foreground">
                    Progress indicator
                  </div>

                  {/* [ Page (●) ] [ Chapter (●) ] */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.showPageProgress}
                      onClick={() =>
                        updateSettings({ showPageProgress: !settings.showPageProgress })
                      }
                      className="flex h-10 items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3 text-[13px] font-medium text-foreground cursor-pointer transition-colors"
                    >
                      <span>Page</span>
                      <PillSwitch checked={settings.showPageProgress} />
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.showChapterProgress}
                      onClick={() =>
                        updateSettings({
                          showChapterProgress: !settings.showChapterProgress,
                        })
                      }
                      className="flex h-10 items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3 text-[13px] font-medium text-foreground cursor-pointer transition-colors"
                    >
                      <span>Chapter</span>
                      <PillSwitch checked={settings.showChapterProgress} />
                    </button>
                  </div>

                  {/* 3x2 Visual Screen-Position Grid (atsu.moe 1:1) */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {CORNER_POSITIONS.map((pos) => {
                      const active = settings.progressPosition === pos.id;
                      return (
                        <button
                          key={pos.id}
                          type="button"
                          title={pos.label}
                          aria-label={`Progress indicator ${pos.label}`}
                          aria-pressed={active}
                          onClick={() => updateSettings({ progressPosition: pos.id })}
                          className={`grid h-9 place-items-center rounded-lg border cursor-pointer transition-colors ${
                            active
                              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-primary"
                              : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <ScreenPositionIcon dotX={pos.dotPos.x} dotY={pos.dotPos.y} />
                        </button>
                      );
                    })}
                  </div>

                  {/* Show Progress Bar + 4-Edge Visual Orientation Picker */}
                  <SwitchRow
                    label="Show progress bar"
                    checked={settings.showProgressBar}
                    onChange={(v) => updateSettings({ showProgressBar: v })}
                  />

                  <div className="grid grid-cols-4 gap-1.5">
                    {PROGRESS_EDGES.map((edge) => {
                      const active = (settings.progressBarEdge || "bottom") === edge.id;
                      return (
                        <button
                          key={edge.id}
                          type="button"
                          title={edge.label}
                          aria-label={`Progress bar ${edge.label}`}
                          aria-pressed={active}
                          disabled={!settings.showProgressBar}
                          onClick={() => updateSettings({ progressBarEdge: edge.id })}
                          className={`grid h-9 place-items-center rounded-lg border cursor-pointer disabled:opacity-35 transition-colors ${
                            active
                              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-primary"
                              : "border-[var(--border)] bg-[var(--surface-2)]/85 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <ScreenEdgeIcon edge={edge.id} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Comments ••• (3-dot cycling mode) */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                    <span>Comments</span>
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      {COMMENTS_MODES.map((m, i) => (
                        <span
                          key={m.id}
                          className={`h-1.5 w-1.5 rounded-full transition-colors ${
                            i === commentsIdx ? "bg-primary" : "bg-muted-foreground/35"
                          }`}
                        />
                      ))}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={cycleCommentsMode}
                    className="flex h-10 w-full items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3.5 text-[13px] font-medium text-foreground cursor-pointer transition-colors"
                  >
                    <span>{currentCommentsMeta.label}</span>
                    <MessageSquare className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </div>

                {/* Fullscreen, Offline Download, Show Toasts, Control Bar & Background Color */}
                <div className="space-y-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={onToggleFullscreen}
                    className="flex h-10 w-full items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3.5 text-[13px] font-medium text-foreground cursor-pointer transition-colors"
                  >
                    <span>{isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}</span>
                    {isFullscreen ? (
                      <Minimize className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : (
                      <Maximize className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                  </button>

                  {onDownload && (
                    <button
                      type="button"
                      onClick={onDownload}
                      disabled={isDownloading || isDownloaded}
                      className="flex h-10 w-full items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] px-3.5 text-[13px] font-medium text-foreground disabled:opacity-70 cursor-pointer transition-colors"
                    >
                      <span>
                        {isDownloaded
                          ? "Saved offline"
                          : isDownloading
                            ? `Saving offline (${downloadProgress}%)`
                            : "Save chapter offline"}
                      </span>
                      {isDownloading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      ) : isDownloaded ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Download className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                    </button>
                  )}

                  <SwitchRow
                    label="Show toasts"
                    checked={settings.showReaderToasts !== false}
                    onChange={(v) => updateSettings({ showReaderToasts: v })}
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setSubModal((prev) =>
                        prev === "control-bar" ? null : "control-bar"
                      )
                    }
                    className={`flex h-10 w-full items-center justify-between rounded-lg border px-3.5 text-[13px] font-medium cursor-pointer transition-colors ${
                      subModal === "control-bar"
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                        : "border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] text-foreground"
                    }`}
                  >
                    <span>Control bar</span>
                    <PanelBottom className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>

                  {/* Background Color Row + Expandable Swatches */}
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/85 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setBgPickerOpen((v) => !v)}
                      className="flex h-10 w-full items-center justify-between px-3.5 text-[13px] font-medium text-foreground hover:bg-[var(--surface-2)] cursor-pointer transition-colors"
                    >
                      <span>Background color</span>
                      <span
                        className="h-5 w-8 rounded-md border border-white/20 shadow-inner"
                        style={{
                          background: settings.readerBgColor || "var(--bg-canvas)",
                        }}
                      />
                    </button>

                    {bgPickerOpen && (
                      <div className="border-t border-[var(--border)] bg-[var(--surface-1)]/60 p-2.5 space-y-2">
                        <div className="grid grid-cols-3 gap-1.5">
                          {BG_SWATCHES.map((sw) => {
                            const active =
                              (settings.readerBgColor || "").toLowerCase() ===
                              sw.hex.toLowerCase();
                            return (
                              <button
                                key={sw.label}
                                type="button"
                                onClick={() =>
                                  updateSettings({
                                    readerBgMode: "theme",
                                    readerBgColor: sw.hex,
                                  })
                                }
                                className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                                  active
                                    ? "border-primary bg-[var(--accent-soft)] text-foreground"
                                    : "border-[var(--border)] bg-[var(--surface-2)] text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                <span
                                  className="h-3 w-3 shrink-0 rounded-full border border-white/20"
                                  style={{ background: sw.preview }}
                                />
                                <span className="truncate">{sw.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        <label className="flex h-8 w-full items-center justify-between rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-mono text-muted-foreground cursor-pointer">
                          <span>Custom hex</span>
                          <span className="inline-flex items-center gap-1.5 text-foreground">
                            <input
                              type="color"
                              value={settings.readerBgColor || "#000000"}
                              onChange={(e) =>
                                updateSettings({
                                  readerBgMode: "theme",
                                  readerBgColor: e.target.value,
                                })
                              }
                              className="h-4 w-5 rounded border-0 bg-transparent p-0 cursor-pointer"
                            />
                            {settings.readerBgColor || "Theme"}
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                </div>

                <hr className="border-[var(--border)]" />

                {/* Bottom Atsu Advanced Settings Button */}
                <button
                  type="button"
                  onClick={() =>
                    setSubModal((prev) => (prev === "advanced" ? null : "advanced"))
                  }
                  className={`flex h-10 w-full items-center justify-between rounded-lg border px-3.5 text-[13px] font-medium cursor-pointer transition-colors ${
                    subModal === "advanced"
                      ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                      : "border-[var(--border)] bg-[var(--surface-2)]/85 hover:bg-[var(--surface-2)] text-foreground"
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <span>Advanced settings</span>
                    {hasActiveFilter && (
                      <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                    )}
                  </span>
                  <Wrench className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </section>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
