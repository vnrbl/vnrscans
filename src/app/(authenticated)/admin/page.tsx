"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ChevronRight,
  Library,
  Shield,
  SlidersHorizontal,
  UploadCloud,
  UserCog,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  STUDIO_STAGE_META,
  STUDIO_STAGE_ORDER,
  advanceChapterStage,
  useStudioState,
  type StudioStage,
} from "@/lib/studio-store";
import { loadLocalRoles } from "@/lib/roles-store";
import { appendAdminActivity } from "@/lib/admin-profile-store";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import { advanceDbChapterStage, fetchAdminDashboardKpis } from "@/lib/admin-db";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export default function AdminDashboardPage() {
  const studio = useStudioState();
  const liveSettings = useLiveSiteSettings();
  const [stageFilter, setStageFilter] = useState<"all" | StudioStage>("all");
  const [liveData, setLiveData] = useState<Awaited<ReturnType<typeof fetchAdminDashboardKpis>>>(null);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    void fetchAdminDashboardKpis().then((res) => {
      if (!cancelled && res) setLiveData(res);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeSeries = liveData?.series ?? studio.series;
  const activeChapters = liveData?.chapters ?? studio.chapters;

  const stats = useMemo(() => {
    const published = activeChapters.filter((c) => c.stage === "published").length;
    const scheduled = activeChapters.filter((c) => c.stage === "scheduled").length;
    const pipeline = activeChapters.filter(
      (c) => c.stage !== "published" && c.stage !== "scheduled"
    ).length;
    const openReports = studio.modQueue.filter((m) => m.status === "open").length;
    const rolesCount = typeof window !== "undefined" ? loadLocalRoles().length : 6;
    return {
      series: activeSeries.length,
      published: liveData?.totalChapters ?? published,
      pipeline,
      scheduled,
      openReports,
      rolesCount,
    };
  }, [activeSeries, activeChapters, liveData, studio.modQueue]);

  const filteredChapters = useMemo(() => {
    const base =
      stageFilter === "all"
        ? activeChapters.filter((c) => c.stage !== "published").concat(
            activeChapters.filter((c) => c.stage === "published").slice(0, 8)
          )
        : activeChapters.filter((c) => c.stage === stageFilter);
    return base.slice(0, 20);
  }, [activeChapters, stageFilter]);

  const handleAdvance = (id: string, label: string) => {
    advanceChapterStage(id);
    if (isSupabaseConfigured()) {
      const current = activeChapters.find((c) => c.id === id);
      const idx = current ? STUDIO_STAGE_ORDER.indexOf(current.stage) : -1;
      const nextStage: StudioStage =
        idx >= 0 && idx < STUDIO_STAGE_ORDER.length - 1
          ? STUDIO_STAGE_ORDER[idx + 1]
          : "published";
      void advanceDbChapterStage(id, nextStage).then(() =>
        fetchAdminDashboardKpis().then((res) => res && setLiveData(res))
      );
    }
    appendAdminActivity(`Advanced pipeline stage for ${label}`);
    toast.success(`Moved ${label} to the next stage`);
  };

  return (
    <div className="space-y-6">
      {/* Studio Hero Header */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[var(--surface-1)]">
        <img
          src={liveSettings.heroBannerUrl || "/brand/mommyscans-hero.jpg?v=2k"}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-top opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--background)] via-[var(--background)]/88 to-[var(--background)]/45" />
        <div className="relative p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="editorial-eyebrow text-purple-300">
              {liveSettings.siteName} • Release Studio
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Scanlation Command Center
            </h1>
            <p className="text-sm text-neutral-300 max-w-xl">
              Manage your entire translation pipeline, batch CBZ/ZIP uploads with smart Webtoon auto-splitting, Discord roles, and live site controls in one clean workspace.
            </p>
          </div>
          <Link
            href="/admin/upload"
            className="inline-flex items-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02]"
          >
            <UploadCloud className="h-4 w-4" />
            New Chapter Upload
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: "Active Series", value: stats.series, icon: Library, sub: "In catalog" },
          { label: "Published", value: stats.published, icon: BookOpen, sub: "Live chapters" },
          { label: "In Pipeline", value: stats.pipeline, icon: ChevronRight, sub: "Raw → QC" },
          { label: "Scheduled", value: stats.scheduled, icon: CalendarClock, sub: "Queued releases" },
          { label: "Staff Roles", value: stats.rolesCount, icon: Shield, sub: `${stats.openReports} open reports` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-4 space-y-1.5"
          >
            <div className="flex items-center justify-between text-neutral-400">
              <span className="text-[11px] font-mono uppercase tracking-wider">
                {kpi.label}
              </span>
              <kpi.icon className="h-3.5 w-3.5 text-purple-400" />
            </div>
            <div className="text-2xl font-bold text-white tabular-nums">
              {kpi.value}
            </div>
            <div className="text-[11px] text-neutral-500">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Interactive Scanlation Pipeline Queue */}
      <div className="rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Scanlation Pipeline Queue</h2>
            <p className="text-xs text-neutral-400">
              Track chapters across Raw → Translating → Proofreading → Typesetting → QC → Scheduled → Published.
            </p>
          </div>
          <Link
            href="/admin/upload"
            className="text-xs font-medium text-purple-300 hover:text-purple-200 inline-flex items-center gap-1"
          >
            Open Upload Studio
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStageFilter("all")}
            className={`rounded-full border px-3 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
              stageFilter === "all"
                ? "border-purple-500 bg-purple-500/20 text-white"
                : "border-white/10 bg-black/30 text-neutral-400 hover:text-white"
            }`}
          >
            All ({studio.chapters.length})
          </button>
          {STUDIO_STAGE_ORDER.map((stage) => {
            const count = studio.chapters.filter((c) => c.stage === stage).length;
            const meta = STUDIO_STAGE_META[stage];
            const active = stageFilter === stage;
            return (
              <button
                key={stage}
                type="button"
                onClick={() => setStageFilter(stage)}
                className={`rounded-full border px-3 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                  active
                    ? "border-white/35 bg-white/10 text-white"
                    : "border-white/10 bg-black/30 text-neutral-400 hover:text-white"
                }`}
              >
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full mr-1.5"
                  style={{ backgroundColor: meta.color }}
                />
                {meta.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          {filteredChapters.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 py-10 text-center text-xs text-neutral-500">
              No chapters currently in this stage.
            </div>
          ) : (
            filteredChapters.map((ch) => {
              const meta = STUDIO_STAGE_META[ch.stage];
              const isPublished = ch.stage === "published";
              return (
                <div
                  key={ch.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-black/35 px-4 py-3 hover:border-white/20 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {ch.seriesTitle}
                      </span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-neutral-200">
                        Ch. {ch.chapterNumber}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold"
                        style={{ color: meta.color, backgroundColor: meta.bg }}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <div className="text-xs text-neutral-400 truncate">
                      {ch.title} • {ch.pageCount} pages • TL: {ch.credits.tl} • TS: {ch.credits.ts} • QC: {ch.credits.qc}
                    </div>
                  </div>

                  {!isPublished ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        handleAdvance(ch.id, `${ch.seriesTitle} Ch. ${ch.chapterNumber}`)
                      }
                      className="border-purple-500/40 bg-purple-500/10 hover:bg-purple-500/20 text-purple-100 text-xs shrink-0"
                    >
                      Advance Stage
                      <ArrowRight className="ml-1.5 h-3 w-3" />
                    </Button>
                  ) : (
                    <Link
                      href={`/title/${ch.seriesSlug}`}
                      className="text-xs font-mono text-neutral-400 hover:text-white transition-colors"
                    >
                      Live ↗
                    </Link>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Quick Studio Launchpad */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { href: "/admin/upload", title: "Upload Studio", desc: "ZIP/CBZ, batch & auto-splitter", icon: UploadCloud },
          { href: "/admin/catalog", title: "Catalog", desc: "Series, covers & chapter lists", icon: Library },
          { href: "/admin/team", title: "Team & Roles", desc: "Discord roles, users & mod", icon: Users },
          { href: "/admin/settings", title: "Site Settings", desc: "Live brand, layout & policy", icon: SlidersHorizontal },
          { href: "/admin/profile", title: "Admin Profile", desc: "Staff alias & credit card", icon: UserCog },
        ].map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="group rounded-2xl border border-white/10 bg-[var(--surface-1)]/90 hover:border-purple-500/45 p-4 space-y-2 transition-all"
          >
            <div className="flex items-center justify-between">
              <card.icon className="h-5 w-5 text-purple-400" />
              <ArrowRight className="h-3.5 w-3.5 text-neutral-500 group-hover:text-white transition-colors" />
            </div>
            <div className="text-sm font-bold text-white">{card.title}</div>
            <div className="text-xs text-neutral-400">{card.desc}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
