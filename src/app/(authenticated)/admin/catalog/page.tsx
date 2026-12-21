"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Plus,
  Search,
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
import { deleteDbSeries, fetchAdminDashboardKpis, upsertDbSeries } from "@/lib/admin-db";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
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

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    void fetchAdminDashboardKpis().then((res) => {
      if (!cancelled && res && res.series.length > 0) setLiveSeries(res.series);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const catalogSeries = liveSeries ?? studio.series;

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
