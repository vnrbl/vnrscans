"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Home,
  LayoutGrid,
  List,
  Maximize,
  Minimize,
  Monitor,
  MousePointerClick,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  SunMoon,
  Tablet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  READER_BACKGROUND_PRESETS,
  type ReaderBackgroundMode,
} from "@/config/template";
import {
  useReaderSettings,
  resolveReaderContainerLayout,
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
  { hex: "#000000", label: "OLED Black" },
  { hex: "#0a0a0f", label: "Obsidian" },
  { hex: "#141419", label: "Slate" },
  { hex: "#1c1917", label: "Warm Dark" },
];

const CORNER_POSITIONS: Array<{
  id: ReaderSettings["progressPosition"];
  shortLabel: string;
  label: string;
  className: string;
}> = [
  { id: "tl", shortLabel: "Top L", label: "Top Left", className: "top-16 left-3" },
  { id: "tc", shortLabel: "Top C", label: "Top Center", className: "top-16 left-1/2 -translate-x-1/2" },
  { id: "tr", shortLabel: "Top R", label: "Top Right", className: "top-16 right-16" },
  { id: "bl", shortLabel: "Bot L", label: "Bottom Left", className: "bottom-4 left-3" },
  { id: "bc", shortLabel: "Bot C", label: "Bottom Center", className: "bottom-4 left-1/2 -translate-x-1/2" },
  { id: "br", shortLabel: "Bot R", label: "Bottom Right", className: "bottom-4 right-3" },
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
}

type DrawerTab = "layout" | "display" | "filters";

function ToggleRow({
  label,
  checked,
  onChange,
  description,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 hover:bg-[var(--surface-2)] px-3 py-2.5 text-left cursor-pointer transition-colors"
    >
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-foreground leading-snug">{label}</div>
        {description && (
          <div className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{description}</div>
        )}
      </div>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? "border-primary bg-primary"
            : "border-[var(--border)] bg-black/30"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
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
}: AtsuReaderHudProps) {
  const { settings, updateSettings } = useReaderSettings();
  const [activeTab, setActiveTab] = useState<DrawerTab>("layout");
  const [viewportWidth, setViewportWidth] = useState(1280);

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

  const readerLayout = resolveReaderContainerLayout(settings, viewportWidth);
  const activeDeviceLabel =
    readerLayout.device === "mobile"
      ? "Phone"
      : readerLayout.device === "tablet"
        ? "Tablet"
        : "Desktop";
  const DeviceIcon =
    readerLayout.device === "mobile"
      ? Smartphone
      : readerLayout.device === "tablet"
        ? Tablet
        : Monitor;

  const isVertical = settings.readingMode === "webtoon";
  const activeModeKey: "rtl" | "vertical" | "ltr" = isVertical
    ? "vertical"
    : settings.readingDirection === "rtl"
      ? "rtl"
      : "ltr";

  const setReadingModePreset = (preset: "rtl" | "vertical" | "ltr") => {
    if (preset === "vertical") {
      updateSettings({ readingMode: "webtoon", readingDirection: "vertical" });
    } else if (preset === "rtl") {
      updateSettings({ readingMode: "page", readingDirection: "rtl" });
    } else {
      updateSettings({ readingMode: "page", readingDirection: "ltr" });
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);

      if (e.key === "Escape") {
        if (open) onOpenChange(false);
        return;
      }
      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        onToggleFullscreen();
      } else if (e.key.toLowerCase() === "z") {
        e.preventDefault();
        updateSettings({ focusMode: !settings.focusMode });
        toast.info(
          !settings.focusMode
            ? "Focus Mode On — reactions, comments & chrome hidden"
            : "Focus Mode Off",
          { duration: 1400 }
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange, onToggleFullscreen, settings.focusMode, updateSettings]);

  const showDesktopThumbStrip =
    !isVertical && settings.previewStripMode !== "off" && pages.length > 1;

  const cornerMeta =
    CORNER_POSITIONS.find((c) => c.id === settings.progressPosition) || CORNER_POSITIONS[5];
  const resolvedCornerClass =
    showDesktopThumbStrip && cornerMeta.id === "bc"
      ? "bottom-20 left-1/2 -translate-x-1/2"
      : cornerMeta.className;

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
      imageDim: 0,
      imageWarmth: 0,
      imageGrayscale: 0,
      imageSaturation: 100,
      imageContrast: 100,
      readerWidth: 75,
      sizePreset: "auto",
      deviceWidths: { mobile: 100, tablet: 84, desktop: 780 },
      pageGap: 0,
      sizingMode: "clamp",
      pagedZoom: 1,
      autoScrollMode: "off",
      readerBgMode: "theme",
      readerBgColor: "",
    });
    toast.success("Reader settings reset to defaults", { duration: 1300 });
  };

  return (
    <>
      {/* Thin Top Edge Progress Bar */}
      {settings.showProgressBar && (
        <div
          data-reader-overlay
          className="fixed top-0 left-0 right-0 h-[2px] z-[60] pointer-events-none bg-black/20"
        >
          <div
            className="h-full bg-primary transition-[width] duration-150 ease-out"
            style={{ width: `${computedPct}%` }}
          />
        </div>
      )}

      {/* Desktop Top-Right Compact Floating Dock */}
      <div
        data-reader-overlay
        data-no-snow
        className={`fixed right-3 top-16 z-40 hidden md:flex flex-col items-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]/95 backdrop-blur-md p-1.5 shadow-xl transition-opacity duration-200 ${
          (settings.hideControls || settings.focusMode) && !open
            ? "opacity-20 hover:opacity-100 focus-within:opacity-100"
            : "opacity-100"
        }`}
      >
        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          title="Reader Settings (S)"
          aria-label="Toggle reader settings"
          className={`grid h-8 w-8 place-items-center rounded-xl cursor-pointer transition-colors ${
            open
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground"
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            const nextFocus = !settings.focusMode;
            updateSettings({ focusMode: nextFocus });
            toast.info(
              nextFocus
                ? "Focus Mode On — reactions, comments & chrome hidden"
                : "Focus Mode Off",
              { duration: 1400 }
            );
          }}
          title={settings.focusMode ? "Exit Focus Mode (Z)" : "Focus Mode (Z)"}
          aria-label={settings.focusMode ? "Exit Focus Mode" : "Enable Focus Mode"}
          aria-pressed={settings.focusMode}
          className={`grid h-8 w-8 place-items-center rounded-xl cursor-pointer transition-colors ${
            settings.focusMode
              ? "bg-emerald-600 text-white"
              : "text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground"
          }`}
        >
          {settings.focusMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenChapters}
          title="Chapters List"
          aria-label="Open chapters list"
          className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
        >
          <List className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? "Exit Fullscreen (F)" : "Fullscreen (F)"}
          aria-label="Toggle fullscreen"
          className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
        >
          {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </button>

        <Link
          href={`/title/${seriesSlug}`}
          title="Series Details"
          aria-label="Back to series details"
          className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground transition-colors"
        >
          <BookOpen className="h-4 w-4" />
        </Link>

        <Link
          href="/home"
          title="Reader Home"
          aria-label="Go home"
          className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground transition-colors"
        >
          <Home className="h-4 w-4" />
        </Link>

        <button
          type="button"
          onClick={onReloadPages}
          title="Reload Pages"
          aria-label="Reload chapter pages"
          className="grid h-8 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>

        <div className="my-0.5 h-px w-5 bg-[var(--border)]" />

        <button
          type="button"
          onClick={onPrevChapter}
          disabled={!hasPrev}
          title="Previous Chapter"
          aria-label="Previous chapter"
          className="grid h-7 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onNextChapter}
          disabled={!hasNext}
          title="Next Chapter"
          aria-label="Next chapter"
          className="grid h-7 w-8 place-items-center rounded-xl text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Desktop Floating Corner Progress Pill (Hidden on mobile where bottom bar carries live progress) */}
      {!settings.focusMode && (settings.showPageProgress || settings.showChapterProgress) && (
        <button
          type="button"
          data-reader-overlay
          data-no-snow
          onClick={() => onOpenChange(true)}
          title={`${sequenceSummary} — Open Reader Settings`}
          aria-label={`Reading progress ${computedPct} percent, ${sequenceSummary}. Open Reader Settings`}
          className={`fixed z-30 hidden md:inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-1)]/92 backdrop-blur-md hover:bg-[var(--surface-2)] px-3 py-1.5 text-xs font-mono text-foreground shadow-lg cursor-pointer transition-opacity ${resolvedCornerClass} ${
            settings.hideControls && !open
              ? "opacity-35 hover:opacity-100 focus-visible:opacity-100"
              : "opacity-92 hover:opacity-100"
          }`}
        >
          <span className="font-bold text-primary tabular-nums">{computedPct}%</span>
          {settings.showPageProgress && (
            <>
              <span className="text-muted-foreground/60">·</span>
              <span className="tabular-nums text-muted-foreground">
                p. {clampedPage + 1}/{totalPages}
              </span>
            </>
          )}
          {settings.showChapterProgress && (
            <>
              <span className="text-muted-foreground/60">·</span>
              <span className="tabular-nums text-muted-foreground">{sequenceSummary}</span>
            </>
          )}
        </button>
      )}

      {/* Desktop Paged Mode Bottom Thumbnail Strip (Hidden on mobile to prevent 3-bar collision) */}
      {showDesktopThumbStrip && (
        <div
          data-reader-overlay
          data-no-snow
          className={`fixed bottom-3 left-1/2 -translate-x-1/2 z-30 hidden md:block max-w-[720px] rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]/95 backdrop-blur-md px-2.5 py-2 shadow-xl transition-opacity duration-200 ${
            settings.previewStripMode === "hover"
              ? "opacity-20 hover:opacity-100 focus-within:opacity-100"
              : "opacity-100"
          }`}
        >
          <div
            data-lenis-prevent
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {pages.map((p, idx) => {
              const active = idx === clampedPage;
              return (
                <button
                  key={p.id || idx}
                  type="button"
                  onClick={() => onSelectPage(idx)}
                  className={`relative h-12 w-9 shrink-0 overflow-hidden rounded-md border-2 cursor-pointer transition-all ${
                    active
                      ? "border-primary scale-105 shadow-sm"
                      : "border-[var(--border)] opacity-60 hover:opacity-100"
                  }`}
                  title={`Page ${idx + 1}`}
                >
                  <img
                    src={p.image_url}
                    alt={`Page ${idx + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[9px] font-mono text-white text-center leading-tight tabular-nums">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Right-Docked Cohesive 3-Tab Reader Settings Drawer */}
      {open && (
        <div
          data-reader-overlay
          data-no-snow
          className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] flex justify-end"
          onClick={() => onOpenChange(false)}
        >
          <aside
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
            className="h-full w-[340px] sm:w-[368px] max-w-[94vw] overflow-y-auto border-l border-[var(--border)] bg-[var(--surface-1)] text-foreground shadow-2xl flex flex-col"
            role="dialog"
            aria-modal="true"
            aria-label="Reader Settings"
          >
            {/* Sticky Header */}
            <div className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--surface-1)]/98 backdrop-blur-md px-4 pt-3.5 pb-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-foreground tracking-tight">
                    Reader Settings
                  </h2>
                  <p className="text-xs text-muted-foreground truncate tabular-nums">
                    {seriesTitle} · {sequenceSummary}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleResetAll}
                    title="Reset reader settings"
                    aria-label="Reset reader settings"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--accent-soft)] px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset</span>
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

              {/* Pinned Reading Mode Switcher */}
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/80 p-1">
                {(
                  [
                    { id: "rtl", label: "RTL Paged" },
                    { id: "vertical", label: "Vertical" },
                    { id: "ltr", label: "LTR Paged" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setReadingModePreset(m.id)}
                    className={`rounded-lg py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                      activeModeKey === m.id
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* 3-Tab Navigation: Layout | Display | Filters */}
              <div
                role="tablist"
                aria-label="Reader setting categories"
                className="grid grid-cols-3 gap-1 border-t border-[var(--border)]/70 pt-2.5"
              >
                {(
                  [
                    { id: "layout", label: "Layout", icon: LayoutGrid },
                    { id: "display", label: "Display", icon: Eye },
                    { id: "filters", label: "Filters", icon: SunMoon, dot: hasActiveFilter },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? "bg-[var(--accent-soft)] text-foreground border border-[var(--accent-border)]"
                          : "text-muted-foreground hover:text-foreground border border-transparent"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tab.label}</span>
                      {"dot" in tab && tab.dot && (
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tab Panels */}
            <div className="p-4 space-y-4 flex-1">
              {activeTab === "layout" && (
                <>
                  {/* Chapter & Page Quick Stepper */}
                  <section className="space-y-2">
                    <div className="text-xs font-semibold text-muted-foreground">
                      Quick Jump
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-1.5">
                      <button
                        type="button"
                        disabled={!hasPrev}
                        onClick={onPrevChapter}
                        className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--surface-1)] hover:bg-[var(--accent-soft)] text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                        aria-label="Previous chapter"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenChange(false);
                          onOpenChapters();
                        }}
                        className="text-xs font-semibold text-foreground hover:text-primary cursor-pointer tabular-nums"
                      >
                        Chapter {chapterNumber}
                      </button>
                      <button
                        type="button"
                        disabled={!hasNext}
                        onClick={onNextChapter}
                        className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--surface-1)] hover:bg-[var(--accent-soft)] text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                        aria-label="Next chapter"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    {!isVertical && pages.length > 0 && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-1.5">
                        <button
                          type="button"
                          disabled={clampedPage <= 0}
                          onClick={() => onSelectPage(Math.max(0, clampedPage - 1))}
                          className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--surface-1)] hover:bg-[var(--accent-soft)] text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                          aria-label="Previous page"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <select
                          value={clampedPage}
                          onChange={(e) => onSelectPage(Number(e.target.value))}
                          className="flex-1 bg-transparent text-center text-xs font-mono font-semibold text-foreground focus:outline-none cursor-pointer tabular-nums"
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
                          className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--surface-1)] hover:bg-[var(--accent-soft)] text-foreground disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                          aria-label="Next page"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </section>

                  {isVertical ? (
                    <section className="space-y-3">
                      {/* Device-Aware Width Presets */}
                      <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                            <DeviceIcon className="h-3.5 w-3.5 text-primary" />
                            <span>{activeDeviceLabel} Width</span>
                          </span>
                          <span className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-mono font-semibold text-foreground tabular-nums">
                            {readerLayout.readableLabel}
                          </span>
                        </div>

                        <div className="grid grid-cols-5 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-1">
                          {(
                            [
                              { id: "auto", label: "Auto" },
                              { id: "compact", label: "Tight" },
                              { id: "comfortable", label: "Comfy" },
                              { id: "wide", label: "Wide" },
                              { id: "full", label: "Full" },
                            ] as Array<{ id: ReaderSizePreset; label: string }>
                          ).map((p) => {
                            const active =
                              settings.sizingMode === "clamp" && settings.sizePreset === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() =>
                                  updateSettings({ sizePreset: p.id, sizingMode: "clamp" })
                                }
                                className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                                  active
                                    ? "bg-primary text-primary-foreground shadow-sm"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                        </div>

                        {readerLayout.device === "desktop" && (
                          <div className="space-y-1 pt-0.5">
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                              <span>Custom width</span>
                              <span className="font-mono font-semibold text-foreground">
                                {settings.deviceWidths?.desktop || 780}px
                              </span>
                            </div>
                            <input
                              type="range"
                              min={480}
                              max={1400}
                              step={20}
                              value={settings.deviceWidths?.desktop || 780}
                              onChange={(e) =>
                                updateSettings({
                                  sizingMode: "clamp",
                                  sizePreset: "custom",
                                  deviceWidths: {
                                    ...(settings.deviceWidths || {
                                      mobile: 100,
                                      tablet: 84,
                                      desktop: 780,
                                    }),
                                    desktop: Number(e.target.value),
                                  },
                                })
                              }
                              className="w-full accent-[var(--primary)] cursor-pointer"
                            />
                          </div>
                        )}

                        {readerLayout.device === "tablet" && (
                          <div className="space-y-1 pt-0.5">
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                              <span>Custom width</span>
                              <span className="font-mono font-semibold text-foreground">
                                {settings.deviceWidths?.tablet || 84}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={60}
                              max={100}
                              step={2}
                              value={settings.deviceWidths?.tablet || 84}
                              onChange={(e) =>
                                updateSettings({
                                  sizingMode: "clamp",
                                  sizePreset: "custom",
                                  deviceWidths: {
                                    ...(settings.deviceWidths || {
                                      mobile: 100,
                                      tablet: 84,
                                      desktop: 780,
                                    }),
                                    tablet: Number(e.target.value),
                                  },
                                })
                              }
                              className="w-full accent-[var(--primary)] cursor-pointer"
                            />
                          </div>
                        )}

                        {readerLayout.device === "mobile" && (
                          <div className="space-y-1 pt-0.5">
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                              <span>Custom width</span>
                              <span className="font-mono font-semibold text-foreground">
                                {settings.deviceWidths?.mobile || 100}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={75}
                              max={100}
                              step={1}
                              value={settings.deviceWidths?.mobile || 100}
                              onChange={(e) =>
                                updateSettings({
                                  sizingMode: "clamp",
                                  sizePreset: "custom",
                                  deviceWidths: {
                                    ...(settings.deviceWidths || {
                                      mobile: 100,
                                      tablet: 84,
                                      desktop: 780,
                                    }),
                                    mobile: Number(e.target.value),
                                  },
                                })
                              }
                              className="w-full accent-[var(--primary)] cursor-pointer"
                            />
                          </div>
                        )}
                      </div>

                      {/* Image Scaling & Panel Gap */}
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-foreground">Panel Scaling</span>
                          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-0.5">
                            {(
                              [
                                { id: "clamp", label: "Fit Width" },
                                { id: "natural", label: "Original" },
                              ] as const
                            ).map((sz) => (
                              <button
                                key={sz.id}
                                type="button"
                                onClick={() => updateSettings({ sizingMode: sz.id })}
                                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                                  settings.sizingMode === sz.id
                                    ? "bg-primary text-primary-foreground"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {sz.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-foreground">Panel Spacing</span>
                            <span className="font-mono text-muted-foreground tabular-nums">
                              {settings.pageGap}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={48}
                            step={2}
                            value={settings.pageGap}
                            onChange={(e) => updateSettings({ pageGap: Number(e.target.value) })}
                            className="w-full accent-[var(--primary)] cursor-pointer"
                          />
                        </div>
                      </div>

                      {/* Auto Scroll (Free for all readers — zero VIP gate) */}
                      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3">
                        <div className="flex items-center justify-between text-xs font-medium text-foreground">
                          <span>Auto Scroll</span>
                          <span className="text-[11px] text-muted-foreground capitalize">
                            {settings.autoScrollMode}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-1">
                          {(["off", "creep", "jump"] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => updateSettings({ autoScrollMode: mode })}
                              className={`rounded-md py-1.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                                settings.autoScrollMode === mode
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {mode}
                            </button>
                          ))}
                        </div>
                        {settings.autoScrollMode !== "off" && (
                          <div className="pt-1 space-y-1">
                            <div className="flex justify-between text-[11px] font-mono text-muted-foreground tabular-nums">
                              <span>Speed</span>
                              <span className="text-foreground">{settings.autoScrollSpeed}</span>
                            </div>
                            <input
                              type="range"
                              min={10}
                              max={100}
                              step={5}
                              value={settings.autoScrollSpeed}
                              onChange={(e) =>
                                updateSettings({ autoScrollSpeed: Number(e.target.value) })
                              }
                              className="w-full accent-[var(--primary)] cursor-pointer"
                            />
                          </div>
                        )}
                      </div>

                      <ToggleRow
                        label="Continuous chapter scroll"
                        description="Advance seamlessly at the end of a chapter"
                        checked={settings.continuousScroll}
                        onChange={(v) => updateSettings({ continuousScroll: v })}
                      />
                      <ToggleRow
                        label="Chapter transition card"
                        checked={settings.chapterTransition}
                        onChange={(v) => updateSettings({ chapterTransition: v })}
                      />
                    </section>
                  ) : (
                    <section className="space-y-3">
                      {/* Page Layout: Single | Double Spread (Free — zero VIP badge/gate) */}
                      <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3">
                        <div className="text-xs font-medium text-foreground">Page Layout</div>
                        <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-1">
                          {(
                            [
                              { id: "single", label: "Single Page" },
                              { id: "spread", label: "Double Spread" },
                            ] as const
                          ).map((layout) => (
                            <button
                              key={layout.id}
                              type="button"
                              onClick={() => updateSettings({ pageLayout: layout.id })}
                              className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                                settings.pageLayout === layout.id
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {layout.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Page Fit & Zoom */}
                      <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3">
                        <div className="space-y-1.5">
                          <div className="text-xs font-medium text-foreground">Page Fit</div>
                          <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-1">
                            {(["width", "height", "original"] as const).map((fit) => (
                              <button
                                key={fit}
                                type="button"
                                onClick={() => updateSettings({ pageFit: fit })}
                                className={`rounded-md py-1.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                                  settings.pageFit === fit
                                    ? "bg-primary text-primary-foreground"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {fit}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-foreground">Zoom</span>
                            <span className="font-mono text-muted-foreground tabular-nums">
                              {Number(settings.pagedZoom || 1).toFixed(1)}x
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={2.5}
                            step={0.1}
                            value={settings.pagedZoom || 1}
                            onChange={(e) =>
                              updateSettings({ pagedZoom: Number(e.target.value) })
                            }
                            className="w-full accent-[var(--primary)] cursor-pointer"
                          />
                        </div>
                      </div>

                      {/* Desktop Thumbnail Strip Mode */}
                      <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3">
                        <div className="text-xs font-medium text-foreground">
                          Desktop Page Strip
                        </div>
                        <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-1">
                          {(["attached", "hover", "off"] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => updateSettings({ previewStripMode: mode })}
                              className={`rounded-md py-1.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                                settings.previewStripMode === mode
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {mode}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3 text-xs text-muted-foreground">
                        <MousePointerClick className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                        <span>
                          Tap the left or right edge of a page or use Arrow keys to turn pages (
                          {activeModeKey.toUpperCase()}).
                        </span>
                      </div>
                    </section>
                  )}
                </>
              )}

              {activeTab === "display" && (
                <div className="space-y-3.5">
                  <ToggleRow
                    label="Focus mode (Z)"
                    description="Hide reactions, comments & nonessential chrome"
                    checked={settings.focusMode}
                    onChange={(v) => updateSettings({ focusMode: v })}
                  />
                  <ToggleRow
                    label="Auto-fade floating controls"
                    description="Dim desktop dock & progress pill until hovered"
                    checked={settings.hideControls}
                    onChange={(v) => updateSettings({ hideControls: v })}
                  />
                  <ToggleRow
                    label="Hide cursor while reading"
                    checked={settings.hideCursorWhileReading}
                    onChange={(v) => updateSettings({ hideCursorWhileReading: v })}
                  />
                  <ToggleRow
                    label="Top edge progress bar"
                    checked={settings.showProgressBar}
                    onChange={(v) => updateSettings({ showProgressBar: v })}
                  />

                  {/* Desktop Floating Progress Pill Options */}
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-medium text-foreground">
                      <span>Desktop Progress Pill</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({ showPageProgress: !settings.showPageProgress })
                          }
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer border transition-colors ${
                            settings.showPageProgress
                              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                              : "border-[var(--border)] bg-[var(--surface-1)] text-muted-foreground"
                          }`}
                        >
                          Page
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSettings({ showChapterProgress: !settings.showChapterProgress })
                          }
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer border transition-colors ${
                            settings.showChapterProgress
                              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-foreground"
                              : "border-[var(--border)] bg-[var(--surface-1)] text-muted-foreground"
                          }`}
                        >
                          Chapter
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {CORNER_POSITIONS.map((pos) => {
                        const active = settings.progressPosition === pos.id;
                        return (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => updateSettings({ progressPosition: pos.id })}
                            className={`rounded-lg border py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-[var(--border)] bg-[var(--surface-1)] text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {pos.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Reader Canvas Background */}
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3 space-y-2.5">
                    <div className="text-xs font-medium text-foreground">Canvas Background</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(READER_BACKGROUND_PRESETS) as ReaderBackgroundMode[]).map(
                        (mode) => {
                          const preset = READER_BACKGROUND_PRESETS[mode];
                          const active = (settings.readerBgMode || "theme") === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() =>
                                updateSettings({
                                  readerBgMode: mode,
                                  readerBgColor: mode === "theme" ? "" : preset.bg,
                                })
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                                active
                                  ? "border-primary bg-[var(--accent-soft)] text-foreground"
                                  : "border-[var(--border)] bg-[var(--surface-1)] text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <span
                                className="h-3 w-3 rounded-full border border-[var(--border)] shrink-0"
                                style={{ background: preset.bg }}
                                aria-hidden="true"
                              />
                              {preset.label}
                            </button>
                          );
                        }
                      )}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      {BG_SWATCHES.map((sw) => {
                        const active =
                          settings.readerBgMode === "theme" &&
                          (settings.readerBgColor || "").toLowerCase() === sw.hex;
                        return (
                          <button
                            key={sw.hex}
                            type="button"
                            onClick={() =>
                              updateSettings({ readerBgMode: "theme", readerBgColor: sw.hex })
                            }
                            title={sw.label}
                            className={`h-7 w-7 rounded-md border cursor-pointer transition-transform ${
                              active
                                ? "border-primary ring-2 ring-[var(--accent-soft)] scale-105"
                                : "border-[var(--border)]"
                            }`}
                            style={{ backgroundColor: sw.hex }}
                          />
                        );
                      })}
                      <label className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1 text-xs font-mono text-muted-foreground cursor-pointer">
                        <input
                          type="color"
                          value={settings.readerBgColor || "#000000"}
                          onChange={(e) =>
                            updateSettings({
                              readerBgMode: "theme",
                              readerBgColor: e.target.value,
                            })
                          }
                          className="h-4 w-4 rounded bg-transparent cursor-pointer border-0 p-0"
                        />
                        {settings.readerBgColor || "Theme"}
                      </label>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onToggleFullscreen}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--accent-soft)] py-2.5 text-xs font-semibold text-foreground cursor-pointer transition-colors"
                  >
                    {isFullscreen ? (
                      <Minimize className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize className="h-3.5 w-3.5" />
                    )}
                    {isFullscreen ? "Exit Fullscreen (F)" : "Enter Fullscreen (F)"}
                  </button>
                </div>
              )}

              {activeTab === "filters" && (
                <div className="space-y-3.5">
                  {/* Eye Comfort Presets & Live Sliders */}
                  <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-foreground">
                        Eye Comfort Presets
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
                          className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                        >
                          Clear filters
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-1">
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
                            label: "Night",
                            vals: {
                              imageDim: 35,
                              imageWarmth: 15,
                              imageGrayscale: 0,
                              imageSaturation: 90,
                              imageContrast: 95,
                            },
                          },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => updateSettings(preset.vals)}
                          className="rounded-md py-1.5 text-xs font-semibold text-muted-foreground hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    {(
                      [
                        {
                          key: "imageDim",
                          label: "Dimming",
                          min: 0,
                          max: 70,
                          val: settings.imageDim,
                          unit: "%",
                        },
                        {
                          key: "imageWarmth",
                          label: "Warmth",
                          min: 0,
                          max: 60,
                          val: settings.imageWarmth,
                          unit: "%",
                        },
                        {
                          key: "imageGrayscale",
                          label: "Grayscale",
                          min: 0,
                          max: 100,
                          val: settings.imageGrayscale,
                          unit: "%",
                        },
                        {
                          key: "imageSaturation",
                          label: "Saturation",
                          min: 0,
                          max: 200,
                          val: settings.imageSaturation,
                          unit: "%",
                        },
                        {
                          key: "imageContrast",
                          label: "Contrast",
                          min: 50,
                          max: 150,
                          val: settings.imageContrast,
                          unit: "%",
                        },
                      ] as const
                    ).map((sl) => (
                      <div key={sl.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-foreground font-medium">{sl.label}</span>
                          <span className="font-mono text-muted-foreground tabular-nums">
                            {sl.val}
                            {sl.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={sl.min}
                          max={sl.max}
                          step={5}
                          value={sl.val}
                          onChange={(e) =>
                            updateSettings({ [sl.key]: Number(e.target.value) })
                          }
                          className="w-full accent-[var(--primary)] cursor-pointer"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Network & Image Preloading */}
                  <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3">
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-foreground">Lookahead Preload</div>
                      <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-1">
                        {(["none", "partial", "full"] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => updateSettings({ preloadMode: mode })}
                            className={`rounded-md py-1.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                              settings.preloadMode === mode
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-foreground">Image Fetch Mode</div>
                      <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-1">
                        {(["lazy", "eager"] as const).map((strat) => (
                          <button
                            key={strat}
                            type="button"
                            onClick={() => updateSettings({ loadingStrategy: strat })}
                            className={`rounded-md py-1.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                              settings.loadingStrategy === strat
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {strat}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Compact Keyboard Shortcut Footer */}
            <div className="border-t border-[var(--border)] bg-[var(--surface-2)]/50 px-3 py-2 text-center text-[11px] font-mono text-muted-foreground whitespace-nowrap">
              <span className="text-foreground font-semibold">S</span> Settings ·{" "}
              <span className="text-foreground font-semibold">Z</span> Focus ·{" "}
              <span className="text-foreground font-semibold">F</span> Full ·{" "}
              <span className="text-foreground font-semibold">Esc</span> Close
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
