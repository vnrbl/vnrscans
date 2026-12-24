"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Edit3,
  ImagePlus,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  STUDIO_STAGE_META,
  advanceChapterStage,
  deleteStudioChapter,
  deleteStudioSeries,
  upsertStudioSeries,
  useStudioState,
  type StudioSeries,
} from "@/lib/studio-store";
import { appendAdminActivity } from "@/lib/admin-profile-store";
import {
  MAX_SPOTLIGHT_SLIDES,
  addDbCarouselItem,
  deleteDbCarouselItem,
  deleteDbSeries,
  fetchAdminCarouselItems,
  fetchAdminDashboardKpis,
  fillAllSeriesToCarousel,
  reorderDbCarouselItems,
  setBannerForAllCarouselItems,
  updateDbCarouselItem,
  uploadAdminMedia,
  upsertDbSeries,
  type AdminCarouselItem,
} from "@/lib/admin-db";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { ContentIntegrityPanel } from "@/components/admin/ContentIntegrityPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";

const FORMATS: Array<StudioSeries["type"]> = ["manhwa", "manhua", "manga", "novel"];

export default function AdminCatalogPage() {
  const studio = useStudioState();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | StudioSeries["type"]>("all");
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [editing, setEditing] = useState<StudioSeries | null>(null);
  const [liveSeries, setLiveSeries] = useState<StudioSeries[] | null>(null);
  const [deckItems, setDeckItems] = useState<AdminCarouselItem[]>([]);
  const [deckLoading, setDeckLoading] = useState(false);
  const [deckOpen, setDeckOpen] = useState(true);
  const [selectedAddSeriesId, setSelectedAddSeriesId] = useState("");
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [slideDraft, setSlideDraft] = useState<{
    headline_top: string;
    headline_bottom: string;
    accent_tagline: string;
    banner_url: string;
  }>({ headline_top: "", headline_bottom: "", accent_tagline: "", banner_url: "" });
  const [deckBgInput, setDeckBgInput] = useState("");
  const [uploadingSlideId, setUploadingSlideId] = useState<string | null>(null);
  const [uploadingAllBg, setUploadingAllBg] = useState(false);

  const handleUploadSlideBanner = async (slideId: string, file: File) => {
    setUploadingSlideId(slideId);
    try {
      const uploaded = await uploadAdminMedia(file, "banners");
      setSlideDraft((p) => ({ ...p, banner_url: uploaded.url }));
      await updateDbCarouselItem(slideId, { banner_url: uploaded.url });
      await refreshDeck();
      revalidateHome();
      toast.success("Uploaded & applied slide background image");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload slide background");
    } finally {
      setUploadingSlideId(null);
    }
  };

  const handleResetSlideBanner = async (slideId: string) => {
    setSlideDraft((p) => ({ ...p, banner_url: "" }));
    try {
      await updateDbCarouselItem(slideId, { banner_url: null });
      await refreshDeck();
      revalidateHome();
      toast.success("Reset slide background to series cover");
    } catch (err: any) {
      toast.error(err?.message || "Failed to reset slide background");
    }
  };

  const handleUploadDeckWideBanner = async (file: File) => {
    setUploadingAllBg(true);
    try {
      const uploaded = await uploadAdminMedia(file, "banners");
      setDeckBgInput(uploaded.url);
      await setBannerForAllCarouselItems(uploaded.url);
      await refreshDeck();
      revalidateHome();
      toast.success("Applied uploaded background to all deck slides");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload deck background");
    } finally {
      setUploadingAllBg(false);
    }
  };

  const isPinterestPageLink = (rawUrl: string) =>
    /^https?:\/\/([a-z0-9-]+\.)?(pinterest\.[a-z.]+|pin\.it)\//i.test(rawUrl.trim()) &&
    !rawUrl.toLowerCase().includes("pinimg.com");

  const handleApplyDeckWideBannerUrl = async () => {
    const trimmed = deckBgInput.trim();
    if (!trimmed) {
      toast.error("Enter a background image URL or upload a file");
      return;
    }
    if (isPinterestPageLink(trimmed)) {
      toast.error(
        'That is a Pinterest webpage link. Right-click the image → "Copy image address" (i.pinimg.com/...) or click "Upload Image" for the downloaded file.'
      );
      return;
    }
    setUploadingAllBg(true);
    try {
      await setBannerForAllCarouselItems(trimmed);
      await refreshDeck();
      revalidateHome();
      toast.success("Applied background URL to all deck slides");
    } catch (err: any) {
      toast.error(err?.message || "Failed to apply background URL");
    } finally {
      setUploadingAllBg(false);
    }
  };

  const handleResetAllBanners = async () => {
    setUploadingAllBg(true);
    try {
      await setBannerForAllCarouselItems(null);
      setDeckBgInput("");
      await refreshDeck();
      revalidateHome();
      toast.success("Reset all deck slides back to their series covers");
    } catch (err: any) {
      toast.error(err?.message || "Failed to reset deck backgrounds");
    } finally {
      setUploadingAllBg(false);
    }
  };

  const revalidateHome = () => {
    void fetch("/api/revalidate", { method: "POST" }).catch(() => {});
  };

  const refreshDeck = async () => {
    if (!isSupabaseConfigured()) return;
    setDeckLoading(true);
    try {
      const items = await fetchAdminCarouselItems();
      setDeckItems(items);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load Spotlight Deck");
    } finally {
      setDeckLoading(false);
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    void fetchAdminDashboardKpis().then((res) => {
      if (!cancelled && res && res.series.length > 0) setLiveSeries(res.series);
    });
    void fetchAdminCarouselItems()
      .then((items) => {
        if (!cancelled) setDeckItems(items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const catalogSeries = liveSeries ?? studio.series;

  const availableForDeck = useMemo(() => {
    const usedIds = new Set(deckItems.map((d) => d.series_id));
    return catalogSeries.filter((s) => s.id && !usedIds.has(s.id));
  }, [catalogSeries, deckItems]);

  const handleAddSlide = async () => {
    if (!selectedAddSeriesId) {
      toast.error("Select a series to add");
      return;
    }
    const target = catalogSeries.find((s) => s.id === selectedAddSeriesId);
    const words = (target?.title || "").trim().split(/\s+/);
    const mid = Math.ceil(words.length / 2);
    try {
      await addDbCarouselItem(selectedAddSeriesId, {
        headline_top: words.slice(0, mid).join(" ").toUpperCase(),
        headline_bottom: (words.slice(mid).join(" ") || "READ NOW").toUpperCase(),
        accent_tagline: "PREMIUM SCANLATION EDITION",
      });
      setSelectedAddSeriesId("");
      await refreshDeck();
      revalidateHome();
      toast.success(`Added ${target?.title || "series"} to Spotlight Deck`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to add slide");
    }
  };

  const handleFillDeck = async () => {
    try {
      const added = await fillAllSeriesToCarousel(
        catalogSeries.map((s) => ({ id: s.id, slug: s.slug, title: s.title }))
      );
      await refreshDeck();
      revalidateHome();
      toast.success(
        added > 0
          ? `Added ${added} series to Spotlight Deck`
          : "Spotlight Deck already has all available series"
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to fill Spotlight Deck");
    }
  };

  const handleMoveSlide = async (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= deckItems.length) return;
    const next = [...deckItems];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setDeckItems(next.map((item, i) => ({ ...item, position: i + 1 })));
    try {
      await reorderDbCarouselItems(next.map((item) => item.id));
      revalidateHome();
      toast.success("Reordered Spotlight Deck");
    } catch (err: any) {
      toast.error(err?.message || "Failed to reorder slides");
      await refreshDeck();
    }
  };

  const handleToggleSlideActive = async (item: AdminCarouselItem, active: boolean) => {
    setDeckItems((prev) => prev.map((d) => (d.id === item.id ? { ...d, is_active: active } : d)));
    try {
      await updateDbCarouselItem(item.id, { is_active: active });
      revalidateHome();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update slide visibility");
      await refreshDeck();
    }
  };

  const openSlideCopyEditor = (item: AdminCarouselItem) => {
    if (editingSlideId === item.id) {
      setEditingSlideId(null);
      return;
    }
    setEditingSlideId(item.id);
    setSlideDraft({
      headline_top: item.headline_top || "",
      headline_bottom: item.headline_bottom || "",
      accent_tagline: item.accent_tagline || "",
      banner_url: item.banner_url || "",
    });
  };

  const handleSaveSlideCopy = async (id: string) => {
    const trimmedBanner = slideDraft.banner_url.trim();
    if (trimmedBanner && isPinterestPageLink(trimmedBanner)) {
      toast.error(
        'That is a Pinterest webpage link. Right-click the image → "Copy image address" (i.pinimg.com/...) or click "Upload Background" for the downloaded file.'
      );
      return;
    }
    try {
      await updateDbCarouselItem(id, {
        headline_top: slideDraft.headline_top.trim() || null,
        headline_bottom: slideDraft.headline_bottom.trim() || null,
        accent_tagline: slideDraft.accent_tagline.trim() || null,
        banner_url: trimmedBanner || null,
      });
      await refreshDeck();
      revalidateHome();
      setEditingSlideId(null);
      toast.success("Saved Spotlight slide copy");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save slide copy");
    }
  };

  const handleDeleteSlide = async (item: AdminCarouselItem) => {
    try {
      await deleteDbCarouselItem(item.id);
      const remaining = deckItems.filter((d) => d.id !== item.id);
      await reorderDbCarouselItems(remaining.map((r) => r.id));
      await refreshDeck();
      revalidateHome();
      toast.success(`Removed ${item.series?.title || "slide"} from deck`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove slide");
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogSeries.filter((s) => {
      if (typeFilter !== "all" && s.type !== typeFilter) return false;
      if (q && !s.title.toLowerCase().includes(q) && !s.slug.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalogSeries, search, typeFilter]);

  const openNewModal = () => {
    setEditing({
      id: `series-${Date.now()}`,
      slug: "",
      title: "",
      type: "manhwa",
      status: "Ongoing",
      genres: ["Action", "Fantasy"],
      cover_url: "/brand/mommyscans-hero.jpg?v=2k",
      banner_url: "/brand/mommyscans-hero.jpg?v=2k",
      description: "",
      featured: false,
      rating: 4.8,
      views: 0,
    });
  };

  const handleSaveSeries = async () => {
    if (!editing || !editing.title.trim()) {
      toast.error("Series title is required");
      return;
    }
    const slug =
      editing.slug.trim() ||
      editing.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    const savedItem = { ...editing, slug, title: editing.title.trim() };
    upsertStudioSeries(savedItem);
    if (isSupabaseConfigured()) {
      try {
        await upsertDbSeries(savedItem);
      } catch (err: any) {
        toast.error(err?.message || "Failed to save series to database");
        return;
      }
    }
    appendAdminActivity(`Saved series "${savedItem.title}"`);
    toast.success(`Saved ${savedItem.title}`);
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="editorial-eyebrow text-purple-300">Library Manager</span>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Catalog &amp; Chapters
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            {studio.series.length} series • {studio.chapters.length} total chapters across your studio.
          </p>
        </div>
        <Button onClick={openNewModal} size="sm" className="bg-purple-600 hover:bg-purple-500 text-xs">
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Add Series
        </Button>
      </div>

      {/* Content Integrity, SHA-256 Asset Audit & Publication Readiness */}
      <ContentIntegrityPanel defaultExpanded={true} />

      {/* Big Card Deck / Hero Spotlight Manager (Up to 20 Slides) */}
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 overflow-hidden">
        <div className="p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h2 className="text-base font-bold text-white">
                Big Card Deck / Hero Spotlight Manager
              </h2>
              <Badge variant="outline" className="font-mono text-[10px] border-white/15">
                {deckItems.length} / {MAX_SPOTLIGHT_SLIDES} slides
              </Badge>
            </div>
            <p className="text-xs text-neutral-400">
              Control order, visibility, headlines, typing tagline, and banner image for up to 20 homepage hero cards.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleFillDeck}
              disabled={deckLoading || !isSupabaseConfigured() || deckItems.length >= MAX_SPOTLIGHT_SLIDES}
              className="h-8 text-xs border-white/15"
            >
              Fill Up to 20
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDeckOpen((v) => !v)}
              className="h-8 text-xs border-white/15"
            >
              {deckOpen ? "Collapse" : "Expand"}
              {deckOpen ? <ChevronUp className="ml-1 h-3.5 w-3.5" /> : <ChevronDown className="ml-1 h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>

        {deckOpen && (
          <div className="border-t border-white/[0.08] p-4 sm:p-5 space-y-4">
            {/* Add series control */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedAddSeriesId}
                onChange={(e) => setSelectedAddSeriesId(e.target.value)}
                disabled={deckItems.length >= MAX_SPOTLIGHT_SLIDES || availableForDeck.length === 0}
                className="h-9 flex-1 min-w-[220px] rounded-lg border border-white/15 bg-black/40 px-3 text-xs text-white"
              >
                <option value="" className="bg-[var(--surface-2)]">
                  {availableForDeck.length === 0
                    ? "All catalog series are already in the deck"
                    : "Select a series to add to Spotlight Deck..."}
                </option>
                {availableForDeck.map((s) => (
                  <option key={s.id} value={s.id} className="bg-[var(--surface-2)]">
                    {s.title} ({s.type})
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                onClick={handleAddSlide}
                disabled={!selectedAddSeriesId || deckItems.length >= MAX_SPOTLIGHT_SLIDES}
                className="h-9 text-xs bg-primary text-primary-foreground"
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Add Slide
              </Button>
            </div>

            {/* Deck-wide Background Image Quick Bar */}
            <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3 space-y-2">
              <div className="text-[11px] font-semibold text-white">
                Deck Background Image (Apply to All Slides or Upload to R2)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={deckBgInput}
                  onChange={(e) => setDeckBgInput(e.target.value)}
                  placeholder="Paste background image URL or upload file..."
                  className="h-9 flex-1 min-w-[220px] bg-black/50 border-white/15 text-xs font-mono"
                />
                <label className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-white cursor-pointer hover:bg-white/[0.09] transition-colors">
                  <ImagePlus className="h-3.5 w-3.5" />
                  {uploadingAllBg ? "Uploading..." : "Upload Image"}
                  <input
                    type="file"
                    accept="image/*,.jfif,.jpg,.jpeg,.png,.webp,.avif"
                    disabled={uploadingAllBg || !isSupabaseConfigured()}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void handleUploadDeckWideBanner(f);
                    }}
                  />
                </label>
                <Button
                  size="sm"
                  onClick={() => void handleApplyDeckWideBannerUrl()}
                  disabled={uploadingAllBg || !deckBgInput.trim() || !isSupabaseConfigured()}
                  className="h-9 text-xs bg-primary text-primary-foreground"
                >
                  Apply to All
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleResetAllBanners()}
                  disabled={uploadingAllBg || !isSupabaseConfigured()}
                  className="h-9 text-xs border-white/15"
                >
                  <RotateCcw className="mr-1 h-3.5 w-3.5" />
                  Reset All to Covers
                </Button>
              </div>
            </div>

            {deckItems.length === 0 ? (
              <div className="rounded-xl bg-black/25 px-4 py-6 text-center text-xs text-neutral-400">
                No slides in the Spotlight Deck yet. Select a series above or click &ldquo;Fill Up to 20&rdquo;.
              </div>
            ) : (
              <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1" data-lenis-prevent>
                {deckItems.map((item, idx) => {
                  const isEditing = editingSlideId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-white/[0.08] bg-black/30 p-3 space-y-3"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-xs font-bold text-neutral-400 w-7 shrink-0">
                          #{String(idx + 1).padStart(2, "0")}
                        </span>
                        <img
                          src={item.series?.cover_url || "/brand/mommyscans-hero.jpg?v=manhwa2k"}
                          alt={item.series?.title || "Slide"}
                          referrerPolicy="no-referrer"
                          className="h-14 w-10 rounded-md object-cover bg-black shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-white truncate">
                              {item.series?.title || "Unknown Series"}
                            </span>
                            {!item.is_active && (
                              <Badge variant="outline" className="text-[10px] border-white/15 text-neutral-400">
                                Hidden
                              </Badge>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-neutral-400 truncate">
                            {item.headline_top || "—"} / {item.headline_bottom || "—"} •{" "}
                            <span className="text-primary">{item.accent_tagline || "No custom tagline"}</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <div className="flex items-center gap-1.5 pr-1 text-[11px] text-neutral-400">
                            <Switch
                              checked={item.is_active}
                              onCheckedChange={(v) => void handleToggleSlideActive(item, v)}
                            />
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleMoveSlide(idx, -1)}
                            disabled={idx === 0}
                            className="h-8 w-8 p-0 border-white/15"
                            aria-label="Move slide up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleMoveSlide(idx, 1)}
                            disabled={idx === deckItems.length - 1}
                            className="h-8 w-8 p-0 border-white/15"
                            aria-label="Move slide down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openSlideCopyEditor(item)}
                            className="h-8 text-xs border-white/15"
                          >
                            <Edit3 className="h-3 w-3 mr-1" />
                            Copy
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleDeleteSlide(item)}
                            className="h-8 w-8 p-0 border-rose-500/25 text-rose-300"
                            aria-label="Remove slide"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-white/[0.08]">
                          <div className="space-y-1">
                            <Label className="text-[11px]">Headline Top</Label>
                            <Input
                              value={slideDraft.headline_top}
                              onChange={(e) => setSlideDraft((p) => ({ ...p, headline_top: e.target.value }))}
                              placeholder="MOUNT HUA"
                              className="h-9 bg-black/50 border-white/15 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px]">Headline Bottom</Label>
                            <Input
                              value={slideDraft.headline_bottom}
                              onChange={(e) => setSlideDraft((p) => ({ ...p, headline_bottom: e.target.value }))}
                              placeholder="REBORN"
                              className="h-9 bg-black/50 border-white/15 text-xs"
                            />
                          </div>
                          <div className="space-y-1 sm:col-span-2">
                            <Label className="text-[11px]">Typing Tagline (Animated Accent Line)</Label>
                            <Input
                              value={slideDraft.accent_tagline}
                              onChange={(e) => setSlideDraft((p) => ({ ...p, accent_tagline: e.target.value }))}
                              placeholder="PETALS STRIKE LIKE STEEL"
                              className="h-9 bg-black/50 border-white/15 text-xs"
                            />
                          </div>
                          <div className="space-y-2 sm:col-span-2">
                            <Label className="text-[11px]">Slide Background Image (optional — defaults to series cover)</Label>
                            <div className="flex flex-wrap items-center gap-3">
                              <img
                                src={
                                  slideDraft.banner_url.trim() ||
                                  item.series?.cover_url ||
                                  "/brand/mommyscans-hero.jpg?v=manhwa2k"
                                }
                                alt="Slide background preview"
                                referrerPolicy="no-referrer"
                                className="h-14 w-24 rounded-lg object-cover bg-black shrink-0"
                              />
                              <div className="flex-1 min-w-[200px] space-y-2">
                                <Input
                                  value={slideDraft.banner_url}
                                  onChange={(e) => setSlideDraft((p) => ({ ...p, banner_url: e.target.value }))}
                                  placeholder="https://... or upload an image"
                                  className="h-9 bg-black/50 border-white/15 text-xs font-mono"
                                />
                                <div className="flex flex-wrap items-center gap-2">
                                  <label className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-3 text-[11px] font-medium text-white cursor-pointer hover:bg-white/[0.09] transition-colors">
                                    <ImagePlus className="h-3.5 w-3.5" />
                                    {uploadingSlideId === item.id ? "Uploading..." : "Upload Background"}
                                    <input
                                      type="file"
                                      accept="image/*,.jfif,.jpg,.jpeg,.png,.webp,.avif"
                                      disabled={uploadingSlideId === item.id || !isSupabaseConfigured()}
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        e.target.value = "";
                                        if (f) void handleUploadSlideBanner(item.id, f);
                                      }}
                                    />
                                  </label>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => void handleResetSlideBanner(item.id)}
                                    disabled={!item.banner_url && !slideDraft.banner_url}
                                    className="h-8 text-[11px] border-white/15"
                                  >
                                    <RotateCcw className="mr-1 h-3 w-3" />
                                    Reset to Cover
                                  </Button>
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="sm:col-span-2 flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setEditingSlideId(null)}
                              className="h-8 text-xs border-white/15"
                            >
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => void handleSaveSlideCopy(item.id)}
                              className="h-8 text-xs bg-primary text-primary-foreground"
                            >
                              Save Slide Copy
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-500" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search series title or slug..."
            className="pl-9 bg-[var(--surface-1)]/90 border-white/10"
          />
        </div>
        <div className="flex gap-1.5">
          {(["all", ...FORMATS] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setTypeFilter(fmt)}
              className={`rounded-lg border px-3 py-2 text-xs font-medium capitalize cursor-pointer transition-colors ${
                typeFilter === fmt
                  ? "border-purple-500 bg-purple-500/20 text-white"
                  : "border-white/10 bg-[var(--surface-1)] text-neutral-400 hover:text-white"
              }`}
            >
              {fmt}
            </button>
          ))}
        </div>
      </div>

      {/* Series List */}
      <div className="space-y-3">
        {filtered.map((s) => {
          const chs = studio.chapters
            .filter((c) => c.seriesSlug === s.slug)
            .sort((a, b) => b.chapterNumber - a.chapterNumber);
          const isOpen = expandedSlug === s.slug;
          return (
            <div
              key={s.slug}
              className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 overflow-hidden"
            >
              <div className="p-4 flex flex-wrap items-center gap-4">
                <img
                  src={s.cover_url}
                  alt={s.title}
                  className="h-24 w-16 rounded-lg object-cover border border-white/10 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-white truncate">{s.title}</h2>
                    <Badge variant="outline" className="text-[10px] uppercase font-mono border-white/15">
                      {s.type}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-300">
                      {s.status}
                    </Badge>
                    {s.featured && (
                      <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px]">
                        <Star className="h-2.5 w-2.5 mr-1 fill-amber-300" />
                        Spotlight
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-neutral-400 line-clamp-1">{s.description}</p>
                  <div className="text-[11px] font-mono text-neutral-500">
                    /{s.slug} • {chs.length} chapter{chs.length === 1 ? "" : "s"}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/admin/upload?series=${s.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600/90 hover:bg-purple-500 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    + Ch.
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditing(s)}
                    className="h-8 border-white/15 text-xs"
                  >
                    <Edit3 className="h-3 w-3 mr-1" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setExpandedSlug(isOpen ? null : s.slug)}
                    className="h-8 border-white/15 text-xs"
                  >
                    Chapters
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 ml-1" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 ml-1" />
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      deleteStudioSeries(s.slug);
                      if (isSupabaseConfigured()) void deleteDbSeries(s.slug);
                      appendAdminActivity(`Deleted series "${s.title}"`);
                      toast.success(`Removed ${s.title}`);
                    }}
                    className="h-8 border-rose-500/25 text-rose-300 hover:bg-rose-950/30"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>

              {isOpen && (
                <div className="border-t border-white/[0.08] bg-black/35 p-4 space-y-2">
                  {chs.length === 0 ? (
                    <div className="text-xs text-neutral-500 py-3 text-center">
                      No chapters yet. Click + Ch. to upload the first chapter.
                    </div>
                  ) : (
                    chs.map((ch) => {
                      const meta = STUDIO_STAGE_META[ch.stage];
                      return (
                        <div
                          key={ch.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[var(--surface-1)] px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-white">
                              Ch. {ch.chapterNumber}
                            </span>
                            <span className="text-neutral-300 truncate">{ch.title}</span>
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-mono"
                              style={{ color: meta.color, backgroundColor: meta.bg }}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] text-neutral-500">
                              {ch.pageCount}p
                            </span>
                            {ch.stage !== "published" && (
                              <button
                                type="button"
                                onClick={() => advanceChapterStage(ch.id)}
                                className="text-[11px] text-purple-300 hover:text-purple-200 cursor-pointer"
                              >
                                Advance →
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                deleteStudioChapter(ch.id);
                                toast.success(`Deleted Ch. ${ch.chapterNumber}`);
                              }}
                              className="text-neutral-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add / Edit Series Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            data-lenis-prevent
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[var(--surface-2)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                {editing.slug ? `Edit ${editing.title}` : "Add New Series"}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Title</Label>
                <Input
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="bg-black/50 border-white/15"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Format</Label>
                <select
                  value={editing.type}
                  onChange={(e) =>
                    setEditing({ ...editing, type: e.target.value as StudioSeries["type"] })
                  }
                  className="h-10 w-full rounded-md border border-white/15 bg-black/50 px-3 text-sm text-white"
                >
                  {FORMATS.map((f) => (
                    <option key={f} value={f} className="bg-[var(--surface-2)]">
                      {f.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Status</Label>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing({ ...editing, status: e.target.value as StudioSeries["status"] })
                  }
                  className="h-10 w-full rounded-md border border-white/15 bg-black/50 px-3 text-sm text-white"
                >
                  {["Ongoing", "Completed", "Hiatus"].map((st) => (
                    <option key={st} value={st} className="bg-[var(--surface-2)]">
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Cover URL</Label>
                <Input
                  value={editing.cover_url}
                  onChange={(e) => setEditing({ ...editing, cover_url: e.target.value })}
                  className="bg-black/50 border-white/15 text-xs font-mono"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Synopsis</Label>
                <Textarea
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  rows={3}
                  className="bg-black/50 border-white/15 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2 text-xs text-neutral-300">
                <Switch
                  checked={editing.featured}
                  onCheckedChange={(v) => setEditing({ ...editing, featured: v })}
                />
                Feature in Spotlight Hero
              </div>
              <Button onClick={handleSaveSeries} size="sm" className="bg-purple-600 hover:bg-purple-500">
                Save Series
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
