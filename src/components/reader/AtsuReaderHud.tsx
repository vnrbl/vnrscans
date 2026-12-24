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
  List,
  Maximize,
  Minimize,
  MousePointerClick,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  X,
  Crown,
} from "lucide-react";
import { toast } from "sonner";
import { useVipAccess } from "@/hooks/useVipAccess";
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
import { Monitor, Smartphone, Tablet } from "lucide-react";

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
  label: string;
  className: string;
}> = [
  { id: "tl", label: "Top Left", className: "top-16 left-3" },
  { id: "tc", label: "Top Center", className: "top-16 left-1/2 -translate-x-1/2" },
  { id: "tr", label: "Top Right", className: "top-16 right-3" },
  { id: "bl", label: "Bottom Left", className: "bottom-16 md:bottom-4 left-3" },
  { id: "bc", label: "Bottom Center", className: "bottom-16 md:bottom-4 left-1/2 -translate-x-1/2" },
  { id: "br", label: "Bottom Right", className: "bottom-16 md:bottom-4 right-3" },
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
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.05] px-3 py-2.5 text-left cursor-pointer transition-colors"
    >
      <div className="min-w-0">
        <div className="type-control font-medium text-neutral-100">{label}</div>
        {description && (
          <div className="type-meta text-neutral-400 mt-0.5 leading-snug">{description}</div>
        )}
      </div>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-purple-600" : "bg-white/15"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-4.5" : "translate-x-0.5"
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
  const { isVip } = useVipAccess();

  const promptVipUnlock = (featureName: string) => {
    toast.error(`${featureName} requires VIP`, {
      description: "Upgrade from $1/mo to unlock Auto Scroll & Double-Page Spread.",
      action: {
        label: "Unlock VIP",
        onClick: () => {
          window.location.href = "/vip";
        },
      },
    });
  };
  const [advancedOpen, setAdvancedOpen] = useState(false);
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
      ? "Mobile"
      : readerLayout.device === "tablet"
        ? "Tablet"
        : "PC";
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
        if (advancedOpen) setAdvancedOpen(false);
        else if (open) onOpenChange(false);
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
            ? "Focus Mode On — reactions, comments & clutter hidden"
            : "Focus Mode Off",
          { duration: 1400 }
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, advancedOpen, onOpenChange, onToggleFullscreen, settings.focusMode, updateSettings]);

  const cornerMeta =
    CORNER_POSITIONS.find((c) => c.id === settings.progressPosition) || CORNER_POSITIONS[5];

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
      ? `Chapter ${chapterNumber} · ${sequencePosition} of ${safeTotalChapters} available`
      : `Chapter ${chapterNumber}`;

  const handleResetFilters = () => {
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
      readerBgColor: "#000000",
    });
  };

  return (
    <>
      {/* Thin Edge Progress Bar */}
      {settings.showProgressBar && (
        <div
          data-reader-overlay
          className="fixed top-0 left-0 right-0 h-[2px] z-[60] pointer-events-none bg-white/[0.04]"
        >
          <div
            className="h-full bg-primary transition-[width] duration-150 ease-out"
            style={{ width: `${computedPct}%` }}
          />
        </div>
      )}

      {/* Top-Right Vertical Floating Control Dock (atsu.moe style) */}
      <div
        data-reader-overlay
        className={`fixed right-2.5 sm:right-3.5 top-16 z-40 hidden md:flex flex-col items-center gap-1 rounded-2xl border border-white/12 bg-[var(--surface-1)] p-1.5 shadow-2xl transition-opacity duration-200 ${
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
          className={`grid h-9 w-9 place-items-center rounded-xl cursor-pointer transition-colors ${
            open
              ? "bg-purple-600 text-white"
              : "text-neutral-300 hover:bg-white/10 hover:text-white"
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
                ? "Focus Mode On — reactions, comments & clutter hidden"
                : "Focus Mode Off",
              { duration: 1400 }
            );
          }}
          title={settings.focusMode ? "Exit Focus Mode (Z)" : "Focus Mode (Z)"}
          aria-label={settings.focusMode ? "Exit Focus Mode" : "Enable Focus Mode"}
          aria-pressed={settings.focusMode}
          className={`grid h-9 w-9 place-items-center rounded-xl cursor-pointer transition-colors ${
            settings.focusMode
              ? "bg-emerald-600 text-white"
              : "text-neutral-300 hover:bg-white/10 hover:text-white"
          }`}
        >
          {settings.focusMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenChapters}
          title="Chapters List"
          aria-label="Open chapters list"
          className="grid h-9 w-9 place-items-center rounded-xl text-neutral-300 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
        >
          <List className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
          aria-label="Toggle fullscreen"
          className="grid h-9 w-9 place-items-center rounded-xl text-neutral-300 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
        >
          {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </button>

        <Link
          href={`/title/${seriesSlug}`}
          title="Series Info"
          aria-label="Back to series info"
          className="grid h-9 w-9 place-items-center rounded-xl text-neutral-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          <BookOpen className="h-4 w-4" />
        </Link>

        <Link
          href="/home"
          title="Home"
          aria-label="Go home"
          className="grid h-9 w-9 place-items-center rounded-xl text-neutral-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          <Home className="h-4 w-4" />
        </Link>

        <button
          type="button"
          onClick={onReloadPages}
          title="Reload Pages"
          aria-label="Reload chapter pages"
          className="grid h-9 w-9 place-items-center rounded-xl text-neutral-300 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>

        <div className="my-0.5 h-px w-5 bg-white/10" />

        <button
          type="button"
          onClick={onPrevChapter}
          disabled={!hasPrev}
          title="Previous Chapter"
          aria-label="Previous chapter"
          className="grid h-8 w-9 place-items-center rounded-xl text-neutral-300 hover:bg-white/10 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onNextChapter}
          disabled={!hasNext}
          title="Next Chapter"
          aria-label="Next chapter"
          className="grid h-8 w-9 place-items-center rounded-xl text-neutral-300 hover:bg-white/10 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Floating 6-Corner Translucent Progress Pill */}
      {!settings.focusMode && (settings.showPageProgress || settings.showChapterProgress) && (
        <button
          type="button"
          data-reader-overlay
          onClick={() => onOpenChange(true)}
          title={`${sequenceSummary} — Open Reader Settings`}
          aria-label={`Reading progress ${computedPct} percent, ${sequenceSummary}. Open Reader Settings`}
          className={`fixed z-40 inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/80 hover:bg-black/90 px-3.5 py-1.5 text-xs font-mono text-neutral-200 shadow-lg cursor-pointer transition-opacity ${cornerMeta.className} ${
            settings.hideControls && !open ? "opacity-35 hover:opacity-100 focus-visible:opacity-100" : "opacity-90 hover:opacity-100"
          }`}
        >
          <span className="font-bold text-purple-300 tabular-nums">{computedPct}%</span>
          {settings.showPageProgress && (
            <>
              <span className="text-neutral-600">•</span>
              <span className="tabular-nums">
                p. {clampedPage + 1}/{totalPages}
              </span>
            </>
          )}
          {settings.showChapterProgress && (
            <>
              <span className="text-neutral-600">•</span>
              <span className="tabular-nums">
                Ch. {chapterNumber}
                {sequencePosition != null ? ` · ${sequencePosition}/${safeTotalChapters}` : ""}
              </span>
            </>
          )}
        </button>
      )}

      {/* Paged Mode Bottom Thumbnail Preview Strip */}
      {!isVertical && settings.previewStripMode !== "off" && pages.length > 1 && (
        <div
          data-reader-overlay
          className={`fixed bottom-14 md:bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[92vw] sm:max-w-[720px] rounded-2xl border border-white/12 bg-[var(--surface-1)] px-2.5 py-2 shadow-2xl transition-opacity duration-200 ${
            settings.previewStripMode === "hover"
              ? "opacity-15 hover:opacity-100 focus-within:opacity-100"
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
                      ? "border-purple-400 scale-105 shadow-[0_0_10px_var(--accent-glow)]"
                      : "border-white/10 opacity-55 hover:opacity-100"
                  }`}
                  title={`Page ${idx + 1}`}
                >
                  <img
                    src={p.image_url}
                    alt={`Page ${idx + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[8px] font-mono text-white text-center leading-tight">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Right-Docked atsu.moe Settings Drawer */}
      {open && (
        <div
          data-reader-overlay
          className="fixed inset-0 z-[70] bg-black/45 flex justify-end"
          onClick={() => onOpenChange(false)}
        >
          <aside
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
            className="h-full w-[340px] sm:w-[360px] max-w-[92vw] overflow-y-auto border-l border-white/12 bg-[var(--surface-1)] text-neutral-100 shadow-2xl flex flex-col"
            role="dialog"
            aria-label="Reader Settings"
          >
            {/* Drawer Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-[var(--surface-1)] px-4 py-3.5">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white tracking-tight">Reader Settings</h2>
                <p className="type-meta text-neutral-400 truncate tabular-nums">
                  {seriesTitle} • {sequenceSummary}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen(true)}
                  className="rounded-lg border border-purple-500/35 bg-purple-500/15 hover:bg-purple-500/25 px-3 py-1.5 text-xs font-semibold text-purple-200 cursor-pointer transition-colors"
                >
                  Advanced
                </button>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label="Close settings drawer"
                  className="grid h-8 w-8 place-items-center rounded-lg text-neutral-400 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-5 flex-1">
              {/* 3-Way Reading Mode Toggle */}
              <section className="space-y-2">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                  Reading Mode
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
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
                      className={`rounded-lg py-2 text-xs sm:text-[13px] font-semibold cursor-pointer transition-colors ${
                        activeModeKey === m.id
                          ? "bg-purple-600 text-white shadow"
                          : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* Chapter & Page Quick Stepper */}
              <section className="space-y-2">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                  Navigation
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 p-1.5">
                  <button
                    type="button"
                    disabled={!hasPrev}
                    onClick={onPrevChapter}
                    className="grid h-8 w-8 place-items-center rounded-lg bg-white/5 hover:bg-white/12 text-neutral-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    aria-label="Previous chapter"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="text-xs font-semibold text-white">
                    Chapter {chapterNumber}
                  </span>
                  <button
                    type="button"
                    disabled={!hasNext}
                    onClick={onNextChapter}
                    className="grid h-8 w-8 place-items-center rounded-lg bg-white/5 hover:bg-white/12 text-neutral-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    aria-label="Next chapter"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {!isVertical && pages.length > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 p-1.5">
                    <button
                      type="button"
                      disabled={clampedPage <= 0}
                      onClick={() => onSelectPage(Math.max(0, clampedPage - 1))}
                      className="grid h-8 w-8 place-items-center rounded-lg bg-white/5 hover:bg-white/12 text-neutral-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <select
                      value={clampedPage}
                      onChange={(e) => onSelectPage(Number(e.target.value))}
                      className="flex-1 bg-transparent text-center text-xs font-mono font-semibold text-white focus:outline-none cursor-pointer"
                    >
                      {pages.map((_, idx) => (
                        <option key={idx} value={idx} className="bg-[var(--surface-1)] text-white">
                          Page {idx + 1} / {pages.length}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={clampedPage >= pages.length - 1}
                      onClick={() => onSelectPage(Math.min(pages.length - 1, clampedPage + 1))}
                      className="grid h-8 w-8 place-items-center rounded-lg bg-white/5 hover:bg-white/12 text-neutral-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      aria-label="Next page"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </section>

              {/* Mode-Specific Controls */}
              {isVertical ? (
                <section className="space-y-3">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                    Vertical / Webtoon
                  </div>

                  {/* Device-Aware Smart Width & Readable Auto-Sizing */}
                  <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-100">
                        <DeviceIcon className="h-3.5 w-3.5 text-purple-400" />
                        <span>{activeDeviceLabel} Size</span>
                      </span>
                      <span className="rounded-md border border-purple-500/35 bg-purple-500/15 px-2 py-0.5 text-[10px] font-mono font-semibold text-purple-200">
                        {readerLayout.readableLabel}
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-1 rounded-lg bg-black/45 p-1">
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
                                ? "bg-purple-600 text-white shadow"
                                : "text-neutral-400 hover:text-white"
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Fine-tune slider tailored specifically to the active device */}
                    {readerLayout.device === "desktop" && (
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
                          <span>Custom PC Width ({viewportWidth}px screen)</span>
                          <span className="text-purple-300">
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
                                ...(settings.deviceWidths || { mobile: 100, tablet: 84, desktop: 780 }),
                                desktop: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-purple-500 cursor-pointer"
                        />
                      </div>
                    )}

                    {readerLayout.device === "tablet" && (
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
                          <span>Custom Tablet Width ({viewportWidth}px screen)</span>
                          <span className="text-purple-300">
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
                                ...(settings.deviceWidths || { mobile: 100, tablet: 84, desktop: 780 }),
                                tablet: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-purple-500 cursor-pointer"
                        />
                      </div>
                    )}

                    {readerLayout.device === "mobile" && (
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
                          <span>Custom Phone Width ({viewportWidth}px screen)</span>
                          <span className="text-purple-300">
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
                                ...(settings.deviceWidths || { mobile: 100, tablet: 84, desktop: 780 }),
                                mobile: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-purple-500 cursor-pointer"
                        />
                      </div>
                    )}

                    {settings.sizePreset !== "auto" && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({ sizePreset: "auto", sizingMode: "clamp" })
                        }
                        className="text-[10px] font-semibold text-purple-300 hover:text-purple-200 cursor-pointer"
                      >
                        ↺ Reset to Auto-Fit for {activeDeviceLabel}
                      </button>
                    )}
                  </div>

                  {/* Sizing */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-neutral-300">Sizing</div>
                    <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
                      {(["clamp", "natural"] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => updateSettings({ sizingMode: sz })}
                          className={`rounded-lg py-1.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                            settings.sizingMode === sz
                              ? "bg-white/14 text-white"
                              : "text-neutral-400 hover:text-white"
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Gap */}
                  <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-neutral-200">Page Gap</span>
                      <span className="font-mono text-purple-300">{settings.pageGap}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      step={2}
                      value={settings.pageGap}
                      onChange={(e) => updateSettings({ pageGap: Number(e.target.value) })}
                      className="w-full accent-purple-500 cursor-pointer"
                    />
                  </div>

                  {/* Auto Scroll */}
                  <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between text-xs font-medium text-neutral-200">
                      <span>Auto Scroll</span>
                      {!isVip && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase"
                          style={{
                            backgroundColor: "color-mix(in srgb, var(--accent-highlight) 18%, transparent)",
                            color: "var(--accent-highlight)",
                          }}
                        >
                          <Crown className="h-2.5 w-2.5" />
                          VIP
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/40 p-1">
                      {(["off", "creep", "jump"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            if (mode !== "off" && !isVip) {
                              promptVipUnlock("Auto Scroll");
                              return;
                            }
                            updateSettings({ autoScrollMode: mode });
                          }}
                          className={`rounded-md py-1 text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
                            settings.autoScrollMode === mode
                              ? "bg-purple-600 text-white"
                              : "text-neutral-400 hover:text-white"
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                    {settings.autoScrollMode !== "off" && (
                      <div className="pt-1 space-y-1">
                        <div className="flex justify-between text-[10px] font-mono text-neutral-400">
                          <span>Speed</span>
                          <span>{settings.autoScrollSpeed}</span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={5}
                          value={settings.autoScrollSpeed}
                          onChange={(e) => updateSettings({ autoScrollSpeed: Number(e.target.value) })}
                          className="w-full accent-purple-500 cursor-pointer"
                        />
                      </div>
                    )}
                  </div>

                  <ToggleRow
                    label="Continuous scroll"
                    checked={settings.continuousScroll}
                    onChange={(v) => updateSettings({ continuousScroll: v })}
                  />
                  <ToggleRow
                    label="Chapter transition"
                    checked={settings.chapterTransition}
                    onChange={(v) => updateSettings({ chapterTransition: v })}
                  />
                </section>
              ) : (
                <section className="space-y-3">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                    Paged Controls
                  </div>

                  {/* Single | Spread */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-neutral-300">
                      <span>Page Layout</span>
                      {!isVip && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase"
                          style={{
                            backgroundColor: "color-mix(in srgb, var(--accent-highlight) 18%, transparent)",
                            color: "var(--accent-highlight)",
                          }}
                        >
                          <Crown className="h-2.5 w-2.5" />
                          VIP Spread
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
                      {(["single", "spread"] as const).map((layout) => (
                        <button
                          key={layout}
                          type="button"
                          onClick={() => {
                            if (layout === "spread" && !isVip) {
                              promptVipUnlock("Double-Page Spread Mode");
                              return;
                            }
                            updateSettings({ pageLayout: layout });
                          }}
                          className={`rounded-lg py-1.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                            settings.pageLayout === layout
                              ? "bg-white/14 text-white"
                              : "text-neutral-400 hover:text-white"
                          }`}
                        >
                          {layout}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Page Fit */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-neutral-300">Page Fit</div>
                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
                      {(["width", "height", "original"] as const).map((fit) => (
                        <button
                          key={fit}
                          type="button"
                          onClick={() => updateSettings({ pageFit: fit })}
                          className={`rounded-lg py-1.5 text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
                            settings.pageFit === fit
                              ? "bg-white/14 text-white"
                              : "text-neutral-400 hover:text-white"
                          }`}
                        >
                          {fit}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Zoom */}
                  <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-neutral-200">Zoom</span>
                      <span className="font-mono text-purple-300">
                        {Number(settings.pagedZoom || 1).toFixed(1)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={2.5}
                      step={0.1}
                      value={settings.pagedZoom || 1}
                      onChange={(e) => updateSettings({ pagedZoom: Number(e.target.value) })}
                      className="w-full accent-purple-500 cursor-pointer"
                    />
                  </div>

                  {/* Preview Strip */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-neutral-300">Preview Strip</div>
                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
                      {(["attached", "hover", "off"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => updateSettings({ previewStripMode: mode })}
                          className={`rounded-lg py-1.5 text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
                            settings.previewStripMode === mode
                              ? "bg-white/14 text-white"
                              : "text-neutral-400 hover:text-white"
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-start gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-[11px] text-neutral-400">
                    <MousePointerClick className="h-4 w-4 text-purple-400 shrink-0 mt-0.5" />
                    <span>
                      Tap left/right sides of the page or press Arrow keys to turn pages ({activeModeKey.toUpperCase()}).
                    </span>
                  </div>
                </section>
              )}

              {/* Shared HUD Controls */}
              <section className="space-y-2.5">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">
                  Interface & Progress
                </div>

                <ToggleRow
                  label="Focus mode"
                  description="Hide reactions, comments, badges & nonessential chrome (Z)"
                  checked={settings.focusMode}
                  onChange={(v) => updateSettings({ focusMode: v })}
                />
                <ToggleRow
                  label="Hide controls"
                  description="Fade floating dock & pill until hovered"
                  checked={settings.hideControls}
                  onChange={(v) => updateSettings({ hideControls: v })}
                />
                <ToggleRow
                  label="Hide cursor while reading"
                  checked={settings.hideCursorWhileReading}
                  onChange={(v) => updateSettings({ hideCursorWhileReading: v })}
                />

                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 space-y-3">
                  <div className="flex items-center justify-between text-xs font-medium text-neutral-200">
                    <span>Progress Indicator</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateSettings({ showPageProgress: !settings.showPageProgress })}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                          settings.showPageProgress
                            ? "bg-purple-600/30 text-purple-200 border border-purple-500/50"
                            : "bg-white/5 text-neutral-500 border border-transparent"
                        }`}
                      >
                        Page
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({ showChapterProgress: !settings.showChapterProgress })
                        }
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                          settings.showChapterProgress
                            ? "bg-purple-600/30 text-purple-200 border border-purple-500/50"
                            : "bg-white/5 text-neutral-500 border border-transparent"
                        }`}
                      >
                        Chapter
                      </button>
                    </div>
                  </div>

                  {/* Interactive 3x2 6-Corner Position Grid */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {CORNER_POSITIONS.map((pos) => {
                      const active = settings.progressPosition === pos.id;
                      return (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => updateSettings({ progressPosition: pos.id })}
                          className={`rounded-lg border py-1.5 text-[10px] font-mono uppercase cursor-pointer transition-colors ${
                            active
                              ? "border-purple-400 bg-purple-600/30 text-white"
                              : "border-white/10 bg-black/40 text-neutral-500 hover:text-neutral-200"
                          }`}
                        >
                          {pos.id}
                        </button>
                      );
                    })}
                  </div>

                  <ToggleRow
                    label="Edge progress bar"
                    checked={settings.showProgressBar}
                    onChange={(v) => updateSettings({ showProgressBar: v })}
                  />
                </div>
              </section>

              {/* Independent Reader Background Presets */}
              <section className="space-y-2">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Reader Background
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(READER_BACKGROUND_PRESETS) as ReaderBackgroundMode[]).map((mode) => {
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
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-foreground"
                            : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted-foreground)] hover:text-foreground"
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
                  })}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  {BG_SWATCHES.map((sw) => {
                    const active =
                      settings.readerBgMode === "theme" &&
                      (settings.readerBgColor || "#000000").toLowerCase() === sw.hex;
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
                            ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-soft)] scale-105"
                            : "border-[var(--border)]"
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                  <label className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-mono text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="color"
                      value={settings.readerBgColor || "#000000"}
                      onChange={(e) =>
                        updateSettings({ readerBgMode: "theme", readerBgColor: e.target.value })
                      }
                      className="h-4 w-4 rounded bg-transparent cursor-pointer border-0 p-0"
                    />
                    {settings.readerBgColor || "theme"}
                  </label>
                </div>
              </section>

              {/* Fullscreen & Advanced CTA */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] hover:bg-white/10 py-2.5 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  {isFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
                  {isFullscreen ? "Exit Full" : "Fullscreen"}
                </button>
                <button
                  type="button"
                  onClick={() => setAdvancedOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 py-2.5 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  {settings.imageDim > 0 || settings.imageWarmth > 0 ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                  Image Filters
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Advanced Settings & 5 Live Image Filters Modal */}
      {advancedOpen && (
        <div
          data-reader-overlay
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => setAdvancedOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Advanced Reader Settings"
        >
          <div
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-3xl border border-white/15 bg-[var(--surface-2)] p-5 sm:p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Advanced &amp; Image Filters</h3>
                <p className="text-xs text-neutral-400">
                  Live CSS filters apply immediately to chapter pages.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdvancedOpen(false)}
                aria-label="Close advanced settings"
                className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/5 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Preloading */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                Preloading
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
                {(["none", "partial", "full"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateSettings({ preloadMode: mode })}
                    className={`rounded-lg py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                      settings.preloadMode === mode
                        ? "bg-purple-600 text-white"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Loading Strategy */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                Loading Strategy
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
                {(["eager", "lazy"] as const).map((strat) => (
                  <button
                    key={strat}
                    type="button"
                    onClick={() => updateSettings({ loadingStrategy: strat })}
                    className={`rounded-lg py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                      settings.loadingStrategy === strat
                        ? "bg-white/15 text-white"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    {strat}
                  </button>
                ))}
              </div>
            </div>

            {/* 5 Live Image Filter Sliders + Quick Eye-Comfort Presets */}
            <div className="space-y-3 rounded-2xl border border-white/10 bg-black/30 p-4">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                  Live Image Filters
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-black/45 p-1">
                {(
                  [
                    { label: "Normal", vals: { imageDim: 0, imageWarmth: 0, imageGrayscale: 0, imageSaturation: 100, imageContrast: 100 } },
                    { label: "OLED", vals: { imageDim: 25, imageWarmth: 0, imageGrayscale: 0, imageSaturation: 95, imageContrast: 105 } },
                    { label: "Warm", vals: { imageDim: 10, imageWarmth: 30, imageGrayscale: 0, imageSaturation: 95, imageContrast: 100 } },
                    { label: "Dim", vals: { imageDim: 35, imageWarmth: 10, imageGrayscale: 0, imageSaturation: 90, imageContrast: 95 } },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => updateSettings(preset.vals)}
                    className="rounded-lg py-1.5 text-[10px] font-semibold text-neutral-300 hover:bg-white/12 hover:text-white cursor-pointer transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {(
                [
                  { key: "imageDim", label: "Dim", min: 0, max: 70, val: settings.imageDim, unit: "%" },
                  { key: "imageWarmth", label: "Warmth", min: 0, max: 60, val: settings.imageWarmth, unit: "%" },
                  { key: "imageGrayscale", label: "Grayscale", min: 0, max: 100, val: settings.imageGrayscale, unit: "%" },
                  { key: "imageSaturation", label: "Saturation", min: 0, max: 200, val: settings.imageSaturation, unit: "%" },
                  { key: "imageContrast", label: "Contrast", min: 50, max: 150, val: settings.imageContrast, unit: "%" },
                ] as const
              ).map((sl) => (
                <div key={sl.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-200 font-medium">{sl.label}</span>
                    <span className="font-mono text-purple-300">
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
                    onChange={(e) => updateSettings({ [sl.key]: Number(e.target.value) })}
                    className="w-full accent-purple-500 cursor-pointer"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/10 px-3.5 py-2 text-xs font-medium text-neutral-300 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to defaults
              </button>
              <button
                type="button"
                onClick={() => setAdvancedOpen(false)}
                className="rounded-xl bg-purple-600 hover:bg-purple-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Done
              </button>
            </div>
            <div className="text-center text-[10px] font-mono text-neutral-500">
              Shortcuts: <span className="text-neutral-300">S</span> Settings •{" "}
              <span className="text-neutral-300">Z</span> Focus Mode •{" "}
              <span className="text-neutral-300">F</span> Fullscreen •{" "}
              <span className="text-neutral-300">Esc</span> Close
            </div>
          </div>
        </div>
      )}
    </>
  );
}
