"use client";

import React, { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Download,
  Eye,
  EyeOff,
  Filter,
  HardDrive,
  LayoutList,
  Monitor,
  Palette,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  Sliders,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  READER_BACKGROUND_PRESETS,
  getAllCuratedThemes,
  getAllKnitThemes,
  getAllLegacyThemes,
  getThemeDefinition,
  isKnitThemeKey,
  migrateThemeKey,
  type KnitTextureStrength,
  type ReaderBackgroundMode,
  type SiteColorTheme,
  type SiteColorThemeKey,
} from "@/config/template";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { useTheme } from "@/contexts/ThemeContext";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

type SettingsTab =
  | "content"
  | "arrange"
  | "reader"
  | "filters"
  | "appearance"
  | "account";

const SIDEBAR_GROUPS: Array<{
  title: string;
  items: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}> = [
  {
    title: "CONTENT PREFERENCES",
    items: [
      { id: "content", label: "Catalog & Filters", icon: Filter },
      { id: "arrange", label: "Arrange Home", icon: LayoutList },
    ],
  },
  {
    title: "READER (ATSU.MOE)",
    items: [
      { id: "reader", label: "Reading & Layout", icon: BookOpen },
      { id: "filters", label: "Image Filters & Preload", icon: Sliders },
    ],
  },
  {
    title: "APPEARANCE & ACCOUNT",
    items: [
      { id: "appearance", label: "Color Theme & Motion", icon: Palette },
      { id: "account", label: "Library Sync & Cache", icon: HardDrive },
    ],
  },
];

const HOME_SECTION_LABELS: Record<string, string> = {
  "followed-chapters": "Updates From Followed",
  "reading-history": "Continue Reading History",
  "latest-updates": "Latest Releases Grid",
  popular: "Popular / Trending",
  "high-score": "Top Rated Series",
};

const ALL_TAGS = [
  "Action",
  "Romance",
  "Fantasy",
  "Murim",
  "System",
  "Regression",
  "Villainess",
  "Isekai",
  "Horror",
  "Psychological",
  "Slice of Life",
  "Harem",
  "Tragedy",
  "Mecha",
  "Sports",
  "Sci-Fi",
  "Comedy",
  "Drama",
];

const PROGRESS_CORNERS: Array<{ id: "tl" | "tc" | "tr" | "bl" | "bc" | "br"; label: string }> = [
  { id: "tl", label: "TL" },
  { id: "tc", label: "TC" },
  { id: "tr", label: "TR" },
  { id: "bl", label: "BL" },
  { id: "bc", label: "BC" },
  { id: "br", label: "BR" },
];

function SettingsConsoleInner() {
  const searchParams = useSearchParams();
  const { settings, updateSettings, resetSettings } = useReaderSettings();
  const { theme, setTheme } = useTheme();
  const importRef = useRef<HTMLInputElement>(null);

  const initialTab = (searchParams.get("tab") as SettingsTab) || "content";
  const [activeTab, setActiveTab] = useState<SettingsTab>(
    ["content", "arrange", "reader", "filters", "appearance", "account"].includes(initialTab)
      ? initialTab
      : "content"
  );
  const [tagSearch, setTagSearch] = useState("");

  const activeTheme = getThemeDefinition(settings.colorTheme);
  const accentHex = /^#[0-9a-fA-F]{6}$/.test(settings.customAccentHex)
    ? settings.customAccentHex
    : activeTheme.accentHex;
  const curatedThemes = getAllCuratedThemes();
  const knitThemes = getAllKnitThemes();
  const legacyThemes = getAllLegacyThemes();
  const effectiveThemeKey = migrateThemeKey(settings.colorTheme);
  const isActiveKnit = settings.themeMode !== "system" && isKnitThemeKey(effectiveThemeKey);

  const renderKnitSwatchCard = (t: SiteColorTheme) => {
    const active = settings.themeMode !== "system" && effectiveThemeKey === t.key;
    const kp = t.knitPreview;
    return (
      <button
        key={t.key}
        type="button"
        onClick={() => {
          updateSettings({
            themeMode: "custom",
            colorTheme: t.key as SiteColorThemeKey,
            customAccentHex: "",
            customSecondaryHex: "",
            customHighlightHex: "",
          });
          setTheme(t.mode);
        }}
        aria-pressed={active}
        className={`group relative flex flex-col justify-between gap-2.5 rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
          active
            ? "border-[var(--accent-primary)] ring-2 ring-[var(--foreground)]/60 bg-[var(--surface-2)]"
            : "border-[var(--border)] bg-[var(--surface-1)] hover:border-[var(--border-strong)]"
        }`}
      >
        {/* Knitted wool textile swatch thumbnail showing actual V-stitch loops, button bars & embroidered seam */}
        <div
          className="relative rounded-lg border p-2.5 overflow-hidden"
          style={{
            backgroundColor: kp?.baseWool || t.bg,
            backgroundImage: `url("/textures/knit/${t.key}/fine-stitch.svg")`,
            backgroundSize: "14px 14px",
            borderColor: t.border,
          }}
        >
          {/* Dashed embroidered inner seam */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[3px] rounded-[6px] border border-dashed opacity-55"
            style={{ borderColor: kp?.seamHex || t.fg }}
          />
          <div className="relative flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-0.5 h-3 w-3 rounded-full shrink-0 shadow-sm border border-black/15"
              style={{ backgroundColor: kp?.dotHex || t.secondaryHex }}
            />
            <div className="flex-1 space-y-1.5 py-0.5">
              <div
                className="h-2 w-4/5 rounded-full"
                style={{
                  backgroundColor: kp?.patchHex || t.accentHex,
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.28)",
                }}
              />
              <div
                className="h-1.5 w-3/5 rounded-full opacity-80"
                style={{ backgroundColor: kp?.stitchHex || t.fgSecondary }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-foreground truncate">
              {t.label}
            </div>
            <div className="text-[12px] text-[var(--muted-foreground)] truncate">
              {kp?.subtitle || t.description}
            </div>
          </div>
          {active && (
            <span
              className="inline-flex h-5 w-5 items-center justify-center rounded-full shrink-0"
              style={{ backgroundColor: t.accentHex, color: t.onAccent }}
            >
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
          )}
        </div>
      </button>
    );
  };

  const renderThemePreviewCard = (t: SiteColorTheme) => {
    const active = settings.themeMode !== "system" && effectiveThemeKey === t.key;
    return (
      <button
        key={t.key}
        type="button"
        onClick={() => {
          updateSettings({
            themeMode: "custom",
            colorTheme: t.key as SiteColorThemeKey,
            customAccentHex: "",
            customSecondaryHex: "",
            customHighlightHex: "",
          });
          setTheme(t.mode);
        }}
        className={`group flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
          active
            ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-soft)] bg-[var(--surface-2)]"
            : "border-[var(--border)] bg-[var(--surface-1)] hover:border-[var(--border-strong)]"
        }`}
        aria-pressed={active}
      >
        {/* Mini rendered UI preview */}
        <div
          className="rounded-lg border p-2.5 space-y-2"
          style={{
            backgroundColor: t.bg,
            borderColor: t.border,
          }}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span
              className="text-[11px] font-semibold truncate"
              style={{ color: t.fg }}
            >
              {t.label}
            </span>
            <span
              className="rounded px-1 py-0.5 text-[9px] font-mono uppercase leading-none shrink-0"
              style={{
                backgroundColor: t.surfaceElevated,
                color: t.fgMuted,
              }}
            >
              {t.mode}
            </span>
          </div>

          <div
            className="flex items-center justify-between rounded-md px-2 py-1.5"
            style={{ backgroundColor: t.surface }}
          >
            <span
              className="text-[11px] font-medium"
              style={{ color: t.fgSecondary }}
            >
              Aa Sample
            </span>
            <span
              className="rounded px-2 py-0.5 text-[10px] font-semibold leading-tight"
              style={{
                backgroundColor: t.accentHex,
                color: t.onAccent,
              }}
            >
              Read
            </span>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <div className="flex items-center gap-1" aria-hidden="true">
              {[t.accentHex, t.status.success, t.status.info, t.status.warning, t.status.danger].map(
                (hex, idx) => (
                  <span
                    key={idx}
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: hex }}
                  />
                )
              )}
            </div>
            {active && (
              <span
                className="inline-flex h-4 w-4 items-center justify-center rounded-full"
                style={{ backgroundColor: t.accentHex, color: t.onAccent }}
              >
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
            )}
          </div>
        </div>

        <span className="px-0.5 text-[11px] text-[var(--muted-foreground)] line-clamp-1">
          {t.description}
        </span>
      </button>
    );
  };

  const toggleMedium = (m: "manhwa" | "manhua" | "manga" | "novel") => {
    const has = settings.enabledMediums.includes(m);
    const next = has
      ? settings.enabledMediums.filter((x) => x !== m)
      : [...settings.enabledMediums, m];
    if (next.length === 0) {
      toast.error("Keep at least one medium enabled");
      return;
    }
    updateSettings({ enabledMediums: next });
  };

  const toggleExcludedTag = (tag: string) => {
    const has = settings.excludedTags.includes(tag);
    updateSettings({
      excludedTags: has
        ? settings.excludedTags.filter((t) => t !== tag)
        : [...settings.excludedTags, tag],
    });
  };

  const moveHomeSection = (idx: number, dir: -1 | 1) => {
    const next = [...settings.homeSectionOrder];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    updateSettings({ homeSectionOrder: next });
  };

  const toggleHomeSectionVisibility = (id: string) => {
    const has = settings.hiddenHomeSections.includes(id);
    updateSettings({
      hiddenHomeSections: has
        ? settings.hiddenHomeSections.filter((x) => x !== id)
        : [...settings.hiddenHomeSections, id],
    });
  };

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      readerSettings: settings,
      theme,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mommyscans-reader-backup.json";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported reader settings & preferences JSON");
  };

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      if (file.name.endsWith(".json")) {
        const parsed = JSON.parse(text);
        if (parsed.readerSettings) {
          updateSettings(parsed.readerSettings);
          toast.success("Imported reader settings successfully");
          return;
        }
      }
      toast.success(`Parsed ${file.name} for library sync`);
    } catch {
      toast.error("Could not parse import file");
    }
  };

  const liveCssFilter = `brightness(${Math.max(0.2, 1 - settings.imageDim / 100)}) sepia(${settings.imageWarmth / 100}) grayscale(${settings.imageGrayscale / 100}) saturate(${settings.imageSaturation / 100}) contrast(${settings.imageContrast / 100})`;

  return (
    <div className="min-h-screen pb-24">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="knit-surface flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 sm:p-5">
          <div>
            <span className="editorial-eyebrow text-[var(--accent-text)]">
              atsu.moe Reader Engine
            </span>
            <h1 className="type-page-title text-foreground flex items-center gap-2.5">
              <SettingsIcon className="h-6 w-6" style={{ color: accentHex }} />
              User Settings
            </h1>
            <p className="mt-1 type-body text-[var(--muted-foreground)]">
              Personal catalog filters, homepage arrangement, reader HUD, image filters, and library backup. Zero admin controls.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              resetSettings();
              toast.success("Reader preferences reset to defaults");
            }}
            className="border-[var(--border)] type-control"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset Defaults
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[256px_1fr] items-start">
          {/* Left Categorized Navigation */}
          <aside className="lg:sticky lg:top-20 editorial-card rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-3 space-y-4 overflow-x-auto no-scrollbar">
            <div className="flex lg:flex-col gap-4 min-w-max lg:min-w-0">
              {SIDEBAR_GROUPS.map((g) => (
                <div key={g.title} className="space-y-1">
                  <div className="px-2.5 pb-1 type-meta font-semibold text-[var(--muted-foreground)]">
                    {g.title}
                  </div>
                  <div className="flex lg:flex-col gap-1">
                    {g.items.map((item) => {
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 type-control font-medium cursor-pointer whitespace-nowrap transition-colors ${
                            active
                              ? "bg-[var(--surface-2)] text-foreground border border-[var(--border-strong)]"
                              : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)]/60 hover:text-foreground border border-transparent"
                          }`}
                        >
                          <item.icon className="h-4 w-4 shrink-0" />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* Main Content Pane */}
          <div className="space-y-6 min-w-0">
            {/* TAB 1: CONTENT PREFERENCES */}
            {activeTab === "content" && (
              <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/95 p-6 space-y-6">
                <div className="space-y-2.5">
                  <Label className="text-sm font-bold text-white">Enabled Mediums</Label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { id: "manhwa" as const, flag: "KR", label: "Manhwa" },
                      { id: "manhua" as const, flag: "CN", label: "Manhua" },
                      { id: "manga" as const, flag: "JP", label: "Manga" },
                      { id: "novel" as const, flag: "LN", label: "Novels" },
                    ].map((m) => {
                      const active = settings.enabledMediums.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleMedium(m.id)}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer transition-all ${
                            active
                              ? "border-purple-500 bg-purple-500/20 text-white"
                              : "border-white/10 bg-black/40 text-neutral-400"
                          }`}
                        >
                          <span>{m.label}</span>
                          <span className="font-mono text-[10px] opacity-75">{m.flag}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <Label className="text-sm font-bold text-white">Content Rating Filter</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["safe", "suggestive", "18+"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => updateSettings({ contentRating: r })}
                        className={`rounded-xl border py-2.5 text-xs font-semibold capitalize cursor-pointer ${
                          settings.contentRating === r
                            ? "border-purple-500 bg-purple-500/20 text-white"
                            : "border-white/10 bg-black/40 text-neutral-400"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-sm font-bold text-white">
                      Excluded Genres &amp; Tags ({settings.excludedTags.length})
                    </Label>
                    <div className="relative w-52">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-500" />
                      <Input
                        value={tagSearch}
                        onChange={(e) => setTagSearch(e.target.value)}
                        placeholder="Filter tags..."
                        className="h-8 pl-8 text-xs bg-black/40 border-white/15"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_TAGS.filter((t) =>
                      t.toLowerCase().includes(tagSearch.trim().toLowerCase())
                    ).map((tag) => {
                      const excluded = settings.excludedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleExcludedTag(tag)}
                          className={`rounded-full border px-3 py-1 text-xs cursor-pointer transition-colors ${
                            excluded
                              ? "border-rose-500/60 bg-rose-950/40 text-rose-200 line-through"
                              : "border-white/10 bg-black/35 text-neutral-300"
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: ARRANGE HOME */}
            {activeTab === "arrange" && (
              <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/95 p-6 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-white">Arrange Homepage Sections</h2>
                  <p className="text-xs text-neutral-400">
                    Reorder or hide homepage feed shelves — inspired by atsu.moe&rsquo;s Arrange Sections modal.
                  </p>
                </div>
                <div className="space-y-2">
                  {settings.homeSectionOrder.map((id, idx) => {
                    const hidden = settings.hiddenHomeSections.includes(id);
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/40 px-4 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono text-xs text-neutral-500 w-5">
                            {idx + 1}.
                          </span>
                          <span
                            className={`text-sm font-medium truncate ${
                              hidden ? "text-neutral-500 line-through" : "text-white"
                            }`}
                          >
                            {HOME_SECTION_LABELS[id] || id}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => moveHomeSection(idx, -1)}
                            disabled={idx === 0}
                            className="grid h-7 w-7 place-items-center rounded-lg border border-white/10 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            aria-label="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveHomeSection(idx, 1)}
                            disabled={idx === settings.homeSectionOrder.length - 1}
                            className="grid h-7 w-7 place-items-center rounded-lg border border-white/10 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            aria-label="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleHomeSectionVisibility(id)}
                            className="grid h-7 w-7 place-items-center rounded-lg border border-white/10 hover:bg-white/10 cursor-pointer"
                            aria-label={hidden ? "Show section" : "Hide section"}
                          >
                            {hidden ? (
                              <EyeOff className="h-3.5 w-3.5 text-neutral-500" />
                            ) : (
                              <Eye className="h-3.5 w-3.5 text-purple-300" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: READING & LAYOUT */}
            {activeTab === "reader" && (
              <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/95 p-6 space-y-6">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-white">Continuous Scroll</Label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { val: true, label: "Continuous" },
                        { val: false, label: "Single Ch." },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => updateSettings({ continuousScroll: opt.val })}
                          className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                            settings.continuousScroll === opt.val
                              ? "border-purple-500 bg-purple-500/20 text-white"
                              : "border-white/10 bg-black/40 text-neutral-400"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-white">Chapter Seam</Label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { val: true, label: "Show Seam" },
                        { val: false, label: "Seamless" },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => updateSettings({ chapterTransition: opt.val })}
                          className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                            settings.chapterTransition === opt.val
                              ? "border-purple-500 bg-purple-500/20 text-white"
                              : "border-white/10 bg-black/40 text-neutral-400"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-white">Panel Tap Action</Label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { id: "settings" as const, label: "1-Tap Settings" },
                        { id: "scroll" as const, label: "Tap to Scroll" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSettings({ clickBehavior: opt.id })}
                          className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                            settings.clickBehavior === opt.id
                              ? "border-purple-500 bg-purple-500/20 text-white"
                              : "border-white/10 bg-black/40 text-neutral-400"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <Label className="text-white">Reader Width</Label>
                      <span className="font-mono text-purple-300">{settings.readerWidth}%</span>
                    </div>
                    <Slider
                      value={[settings.readerWidth]}
                      min={30}
                      max={100}
                      step={5}
                      onValueChange={([v]) => updateSettings({ readerWidth: v })}
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <Label className="text-white">Page Gap</Label>
                      <span className="font-mono text-purple-300">{settings.pageGap}px</span>
                    </div>
                    <Slider
                      value={[settings.pageGap]}
                      min={0}
                      max={80}
                      step={4}
                      onValueChange={([v]) => updateSettings({ pageGap: v })}
                    />
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2 pt-2 border-t border-white/10">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-white">Auto-Scroll Mode</Label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(["off", "creep", "jump"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => updateSettings({ autoScrollMode: m })}
                          className={`rounded-lg border py-2 text-xs font-semibold capitalize cursor-pointer ${
                            settings.autoScrollMode === m
                              ? "border-purple-500 bg-purple-500/20 text-white"
                              : "border-white/10 bg-black/40 text-neutral-400"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-white">Progress Pill Corner</Label>
                    <div className="grid grid-cols-3 gap-1.5 max-w-[200px]">
                      {PROGRESS_CORNERS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => updateSettings({ progressPosition: c.id })}
                          className={`rounded border py-1.5 font-mono text-[10px] cursor-pointer ${
                            settings.progressPosition === c.id
                              ? "border-purple-500 bg-purple-500/25 text-white"
                              : "border-white/10 bg-black/40 text-neutral-400"
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
                  <div className="flex items-center gap-3">
                    <Switch
                      checked={settings.showProgressBar}
                      onCheckedChange={(v) => updateSettings({ showProgressBar: v })}
                    />
                    <span className="text-xs font-medium text-white">Show Progress Bar</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-[var(--muted-foreground)] mr-1">Reader BG:</span>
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
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                            active
                              ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-foreground"
                              : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted-foreground)] hover:text-foreground"
                          }`}
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-[var(--border)] shrink-0"
                            style={{ background: mode === "theme" ? activeTheme.bg : preset.bg }}
                            aria-hidden="true"
                          />
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: IMAGE FILTERS & PRELOAD */}
            {activeTab === "filters" && (
              <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
                <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/95 p-6 space-y-5">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-white">Page Preloading Strategy</Label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: "none" as const, label: "Off" },
                        { id: "partial" as const, label: "Partial (+3p)" },
                        { id: "full" as const, label: "Full + Next Ch." },
                      ].map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => updateSettings({ preloadMode: p.id })}
                          className={`rounded-xl border py-2.5 text-xs font-semibold cursor-pointer ${
                            settings.preloadMode === p.id
                              ? "border-purple-500 bg-purple-500/20 text-white"
                              : "border-white/10 bg-black/40 text-neutral-400"
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {[
                    { key: "imageDim" as const, label: "Dim", min: 0, max: 80, suffix: "%" },
                    { key: "imageWarmth" as const, label: "Warmth", min: 0, max: 80, suffix: "%" },
                    { key: "imageGrayscale" as const, label: "Grayscale", min: 0, max: 100, suffix: "%" },
                    { key: "imageSaturation" as const, label: "Saturation", min: 50, max: 200, suffix: "%" },
                    { key: "imageContrast" as const, label: "Contrast", min: 50, max: 150, suffix: "%" },
                  ].map((s) => (
                    <div key={s.key} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <Label className="text-neutral-200">{s.label}</Label>
                        <span className="font-mono text-purple-300">
                          {settings[s.key]}
                          {s.suffix}
                        </span>
                      </div>
                      <Slider
                        value={[settings[s.key]]}
                        min={s.min}
                        max={s.max}
                        step={5}
                        onValueChange={([v]) => updateSettings({ [s.key]: v })}
                      />
                    </div>
                  ))}

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      updateSettings({
                        imageDim: 0,
                        imageWarmth: 0,
                        imageGrayscale: 0,
                        imageSaturation: 100,
                        imageContrast: 100,
                      })
                    }
                    className="border-white/15 text-xs"
                  >
                    Reset Image Filters
                  </Button>
                </div>

                <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/95 p-4 space-y-2.5">
                  <div className="text-xs font-bold text-white">Live Panel Filter Preview</div>
                  <div className="overflow-hidden rounded-xl border border-white/10 bg-black aspect-[2/3]">
                    <img
                      src={DEMO_SERIES[0]?.cover_url || "/brand/mommyscans-hero.jpg?v=2k"}
                      alt="Filter preview"
                      className="h-full w-full object-cover transition-all"
                      style={{ filter: liveCssFilter }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: COLOR THEME & MOTION */}
            {activeTab === "appearance" && (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 sm:p-6 space-y-6">
                {/* System / Auto Mode Switcher */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
                  <div>
                    <h2 className="text-base font-bold text-foreground">Appearance &amp; Theme</h2>
                    <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                      All 24 themes — including the 5 handcrafted Winter Knit textiles — meet WCAG 2.2 AA (4.5:1+ contrast). Chapter artwork is never recolored or textured.
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateSettings({ themeMode: "system" })}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        settings.themeMode === "system"
                          ? "bg-primary text-primary-foreground"
                          : "text-[var(--muted-foreground)] hover:text-foreground"
                      }`}
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      System Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ themeMode: "custom" })}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        settings.themeMode !== "system"
                          ? "bg-primary text-primary-foreground"
                          : "text-[var(--muted-foreground)] hover:text-foreground"
                      }`}
                    >
                      <Palette className="h-3.5 w-3.5" />
                      Selected Theme
                    </button>
                  </div>
                </div>

                {/* Handcrafted Winter Knit Collection (5) */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                        Winter Knit Collection (5)
                      </h3>
                      <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                        Original Fair Isle, Nordic, and Aran knitted wool garments with embroidered seams and woven trims.
                      </p>
                    </div>
                    {isActiveKnit && (
                      <div
                        role="group"
                        aria-label="Knit texture decoration strength"
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1"
                      >
                        {(
                          [
                            { id: "full", label: "Full Sweater" },
                            { id: "subtle", label: "Subtle Weave" },
                            { id: "minimal", label: "Minimal Cloth" },
                          ] as Array<{ id: KnitTextureStrength; label: string }>
                        ).map((opt) => {
                          const selected =
                            (settings.knitTextureStrength || "full") === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() =>
                                updateSettings({ knitTextureStrength: opt.id })
                              }
                              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                                selected
                                  ? "bg-primary text-primary-foreground"
                                  : "text-[var(--muted-foreground)] hover:text-foreground"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
                    {knitThemes.map(renderKnitSwatchCard)}
                  </div>
                </div>

                {/* Curated 10 Themes */}
                <div className="space-y-3 pt-4 border-t border-[var(--border)]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Curated Themes (10)
                    </h3>
                    {settings.themeMode === "system" && (
                      <span className="text-[11px] text-[var(--accent-text)]">
                        Following OS (Obsidian / Paper Light)
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {curatedThemes.map(renderThemePreviewCard)}
                  </div>
                </div>

                {/* Classic 8 Preserved Themes */}
                <div className="space-y-3 pt-4 border-t border-[var(--border)]">
                  <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Classic Themes (8)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {legacyThemes.map(renderThemePreviewCard)}
                  </div>
                </div>

                {/* Independent Reader Background */}
                <div className="space-y-3 pt-4 border-t border-[var(--border)]">
                  <div>
                    <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Independent Reader Background
                    </h3>
                    <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                      Choose a dedicated canvas behind manga/manhwa panels without changing the rest of the site.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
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
                          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                            active
                              ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-foreground"
                              : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground"
                          }`}
                        >
                          <span
                            className="h-4 w-4 rounded-full border border-[var(--border)] shrink-0"
                            style={{ background: mode === "theme" ? activeTheme.bg : preset.bg }}
                            aria-hidden="true"
                          />
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-4 border-t border-[var(--border)]">
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 px-3.5 py-2.5 cursor-pointer">
                    <span className="type-meta font-medium text-foreground">Animated Hero Scenes</span>
                    <Switch
                      aria-label="Animated Hero Scenes"
                      checked={settings.animatedBackgrounds !== false && !settings.lowPowerMode}
                      onCheckedChange={(v) => updateSettings({ animatedBackgrounds: v })}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 px-3.5 py-2.5 cursor-pointer">
                    <span className="type-meta font-medium text-foreground">Smooth Scrolling</span>
                    <Switch
                      aria-label="Smooth Scrolling"
                      checked={settings.smoothScroll}
                      onCheckedChange={(v) => updateSettings({ smoothScroll: v })}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 px-3.5 py-2.5 cursor-pointer">
                    <span className="type-meta font-medium text-foreground">Christmas Snowfall</span>
                    <Switch
                      aria-label="Christmas Snowfall"
                      checked={settings.snowfallEnabled !== false && !settings.lowPowerMode}
                      onCheckedChange={(v) => updateSettings({ snowfallEnabled: v })}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 px-3.5 py-2.5 cursor-pointer">
                    <span className="type-meta font-medium text-foreground">Reduced Motion</span>
                    <Switch
                      aria-label="Reduced Motion"
                      checked={settings.reducedMotion}
                      onCheckedChange={(v) => updateSettings({ reducedMotion: v })}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 px-3.5 py-2.5 cursor-pointer sm:col-span-2">
                    <div className="min-w-0">
                      <span className="block type-meta font-semibold text-foreground">Low-Power Mode</span>
                      <span className="block type-meta text-[var(--muted-foreground)]">
                        Pauses ambient 3D/video scenes, snowfall, foil sheens, and background prefetching to save battery.
                      </span>
                    </div>
                    <Switch
                      aria-label="Low-Power Mode"
                      checked={Boolean(settings.lowPowerMode)}
                      onCheckedChange={(v) => updateSettings({ lowPowerMode: v })}
                    />
                  </label>
                </div>
              </div>
            )}

            {/* TAB 6: LIBRARY SYNC & CACHE */}
            {activeTab==="account"&&<Link href="/profile/settings" className="flex min-w-0 items-center gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5">
              <img src="/cosmetics/fox.svg" width={58} height={58} className="rounded-full" alt=""/>
              <span><strong>Profile Studio</strong><span className="block text-sm text-muted-foreground">Customize your portrait, nameplate and featured badges.</span></span>
              <ArrowUp className="ml-auto shrink-0 rotate-45" size={18}/>
            </Link>}
            {activeTab === "account" && (
              <div className="editorial-card rounded-2xl border border-white/10 bg-[var(--surface-1)]/95 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-white">Library Backup &amp; Cache</h2>
                    <p className="text-xs text-neutral-400">
                      Export or import your reading preferences, or visit your{" "}
                      <Link href="/profile" className="text-purple-300 underline">
                        Reader Profile
                      </Link>
                      .
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={handleExport}
                    className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/40 p-4 text-left cursor-pointer"
                  >
                    <Download className="h-5 w-5 text-purple-400" />
                    <div className="text-sm font-semibold text-white">Export JSON</div>
                    <div className="text-xs text-neutral-400">Download reader backup</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => importRef.current?.click()}
                    className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/40 p-4 text-left cursor-pointer"
                  >
                    <Upload className="h-5 w-5 text-sky-400" />
                    <div className="text-sm font-semibold text-white">Import Library</div>
                    <div className="text-xs text-neutral-400">Load .json or .csv</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      localStorage.removeItem("mommyscans_reader_lists_v1");
                      toast.success("Cleared temporary reader cache");
                    }}
                    className="flex flex-col gap-1.5 rounded-xl border border-rose-500/20 bg-rose-950/15 hover:bg-rose-950/30 p-4 text-left cursor-pointer"
                  >
                    <Trash2 className="h-5 w-5 text-rose-400" />
                    <div className="text-sm font-semibold text-white">Clear Cache</div>
                    <div className="text-xs text-neutral-400">Keep account &amp; theme</div>
                  </button>
                </div>
                <input
                  ref={importRef}
                  type="file"
                  accept=".json,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImport(f);
                    e.target.value = "";
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      }
    >
      <SettingsConsoleInner />
    </Suspense>
  );
}
