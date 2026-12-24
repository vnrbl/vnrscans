"use client";

import { useEffect, useState } from "react";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { isSupabaseConfigured } from "@/integrations/supabase/client";

export type StudioStage =
  | "raw"
  | "translating"
  | "proofreading"
  | "typesetting"
  | "qc"
  | "scheduled"
  | "published";

export const STUDIO_STAGE_ORDER: StudioStage[] = [
  "raw",
  "translating",
  "proofreading",
  "typesetting",
  "qc",
  "scheduled",
  "published",
];

export const STUDIO_STAGE_META: Record<
  StudioStage,
  { label: string; color: string; bg: string }
> = {
  raw: { label: "Raw", color: "#cbd5e1", bg: "rgba(148,163,184,0.16)" },
  translating: { label: "Translating", color: "#34d399", bg: "rgba(16,185,129,0.16)" },
  proofreading: { label: "Proofreading", color: "#38bdf8", bg: "rgba(14,165,233,0.16)" },
  typesetting: { label: "Typesetting", color: "#fbbf24", bg: "rgba(245,158,11,0.16)" },
  qc: { label: "QC", color: "#f472b6", bg: "rgba(236,72,153,0.16)" },
  scheduled: { label: "Scheduled", color: "#c084fc", bg: "rgba(168,85,247,0.18)" },
  published: { label: "Published", color: "#a855f7", bg: "rgba(168,85,247,0.22)" },
};

export interface StudioSeries {
  id: string;
  slug: string;
  title: string;
  type: "manhwa" | "manhua" | "manga" | "novel";
  status: "Ongoing" | "Completed" | "Hiatus";
  genres: string[];
  cover_url: string;
  banner_url: string;
  description: string;
  featured: boolean;
  rating: number;
  views: number;
}

export interface StudioChapter {
  id: string;
  seriesSlug: string;
  seriesTitle: string;
  volume?: string;
  chapterNumber: number;
  title: string;
  language: string;
  stage: StudioStage;
  scheduledAt?: string;
  publishedAt: string;
  pageCount: number;
  isNovel?: boolean;
  novelContent?: string;
  credits: { tl: string; pr: string; cl: string; ts: string; qc: string };
  discordPosted: boolean;
  pages?: Array<{ url: string; width: number; height: number }>;
}

export interface StudioAnnouncement {
  id: string;
  title: string;
  message: string;
  type: "info" | "release" | "maintenance";
  active: boolean;
  createdAt: string;
}

export interface StudioModItem {
  id: string;
  user: string;
  content: string;
  seriesTitle: string;
  reason: string;
  status: "open" | "resolved" | "dismissed";
  createdAt: string;
}

export interface StudioState {
  series: StudioSeries[];
  chapters: StudioChapter[];
  announcements: StudioAnnouncement[];
  modQueue: StudioModItem[];
}

export const STUDIO_STORAGE_KEY = "mommyscans_studio_data_v1";
export const STUDIO_SYNC_EVENT = "mommyscans-studio-change";

function buildSeedState(): StudioState {
  const series: StudioSeries[] = DEMO_SERIES.map((s, idx) => ({
    id: s.id,
    slug: s.slug,
    title: s.title,
    type: (s.type as StudioSeries["type"]) || "manhwa",
    status:
      s.status === "completed"
        ? "Completed"
        : s.status === "hiatus"
          ? "Hiatus"
          : "Ongoing",
    genres: s.genreSlugs?.length ? s.genreSlugs : ["Action", "Fantasy"],
    cover_url: s.cover_url,
    banner_url: s.banner_url || s.cover_url,
    description: s.description || "",
    featured: idx < 3,
    rating: Number(s.rating_average || 4.8),
    views: Number(s.view_count || 12000),
  }));

  const chapters: StudioChapter[] = [];
  DEMO_SERIES.forEach((s) => {
    s.chapters.forEach((ch) => {
      chapters.push({
        id: `${s.slug}-ch-${ch.chapter_number}`,
        seriesSlug: s.slug,
        seriesTitle: s.title,
        volume: "1",
        chapterNumber: Number(ch.chapter_number),
        title: ch.title || `Chapter ${ch.chapter_number}`,
        language: "EN",
        stage: "published",
        publishedAt: ch.created_at || new Date().toISOString(),
        pageCount: ch.pages?.length || 12,
        credits: {
          tl: "@luna_tl",
          pr: "@iris_pr",
          cl: "@kai_cl",
          ts: "@sora_ts",
          qc: "@mommyscans_lead",
        },
        discordPosted: true,
      });
    });
  });

  // Add realistic active pipeline chapters so the Dashboard looks alive right away
  if (DEMO_SERIES[0]) {
    chapters.unshift(
      {
        id: "pipe-sl-6",
        seriesSlug: DEMO_SERIES[0].slug,
        seriesTitle: DEMO_SERIES[0].title,
        volume: "1",
        chapterNumber: 6,
        title: "Arise — Director's Cut",
        language: "EN",
        stage: "qc",
        publishedAt: new Date().toISOString(),
        pageCount: 48,
        credits: { tl: "@luna_tl", pr: "@iris_pr", cl: "@kai_cl", ts: "@sora_ts", qc: "@mommyscans_lead" },
        discordPosted: false,
      },
      {
        id: "pipe-orv-6",
        seriesSlug: DEMO_SERIES[1]?.slug || DEMO_SERIES[0].slug,
        seriesTitle: DEMO_SERIES[1]?.title || DEMO_SERIES[0].title,
        volume: "1",
        chapterNumber: 6,
        title: "The Protagonist's Scenario",
        language: "EN",
        stage: "typesetting",
        publishedAt: new Date().toISOString(),
        pageCount: 52,
        credits: { tl: "@luna_tl", pr: "@iris_pr", cl: "@kai_cl", ts: "@sora_ts", qc: "Pending" },
        discordPosted: false,
      },
      {
        id: "pipe-tog-6",
        seriesSlug: DEMO_SERIES[2]?.slug || DEMO_SERIES[0].slug,
        seriesTitle: DEMO_SERIES[2]?.title || DEMO_SERIES[0].title,
        volume: "1",
        chapterNumber: 6,
        title: "Crown Game Begins",
        language: "EN",
        stage: "translating",
        publishedAt: new Date().toISOString(),
        pageCount: 39,
        credits: { tl: "@luna_tl", pr: "Pending", cl: "@kai_cl", ts: "Pending", qc: "Pending" },
        discordPosted: false,
      }
    );
  }

  return {
    series,
    chapters,
    announcements: [
      {
        id: "ann-1",
        title: "Welcome to MommyScans Studio",
        message: "Batch CBZ/ZIP upload, Webtoon auto-splitting, and live Discord embeds are now active.",
        type: "release",
        active: true,
        createdAt: new Date().toISOString(),
      },
    ],
    modQueue: [
      {
        id: "mod-1",
        user: "shadow_reader99",
        content: "Check out this spoiler from chapter 120!!",
        seriesTitle: DEMO_SERIES[0]?.title || "Solo Leveling",
        reason: "Unmarked Spoiler",
        status: "open",
        createdAt: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
      },
      {
        id: "mod-2",
        user: "nightowl_fan",
        content: "When does the next chapter drop?",
        seriesTitle: DEMO_SERIES[1]?.title || "Omniscient Reader",
        reason: "Spam Report (False Positive)",
        status: "open",
        createdAt: new Date(Date.now() - 1000 * 60 * 190).toISOString(),
      },
    ],
  };
}

function buildEmptyState(): StudioState {
  return {
    series: [],
    chapters: [],
    announcements: [],
    modQueue: [],
  };
}

export function loadStudioState(): StudioState {
  // Never fabricate demo series, chapters (1–6), or fake pipeline items when Supabase is configured.
  if (isSupabaseConfigured()) return buildEmptyState();
  if (typeof window === "undefined") return buildSeedState();
  try {
    const raw = window.localStorage.getItem(STUDIO_STORAGE_KEY);
    if (!raw) return buildSeedState();
    const parsed = JSON.parse(raw) as Partial<StudioState>;
    if (!parsed.series || !Array.isArray(parsed.series)) return buildSeedState();
    return {
      series: parsed.series,
      chapters: Array.isArray(parsed.chapters) ? parsed.chapters : [],
      announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
      modQueue: Array.isArray(parsed.modQueue) ? parsed.modQueue : [],
    };
  } catch {
    return buildSeedState();
  }
}

export function saveStudioState(state: StudioState): StudioState {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(state));
      window.dispatchEvent(new Event(STUDIO_SYNC_EVENT));
    } catch {}
  }
  return state;
}

export function upsertStudioSeries(item: StudioSeries): StudioState {
  const s = loadStudioState();
  const idx = s.series.findIndex((x) => x.id === item.id || x.slug === item.slug);
  const series =
    idx >= 0
      ? s.series.map((x, i) => (i === idx ? item : x))
      : [item, ...s.series];
  return saveStudioState({ ...s, series });
}

export function deleteStudioSeries(slug: string): StudioState {
  const s = loadStudioState();
  return saveStudioState({
    ...s,
    series: s.series.filter((x) => x.slug !== slug),
    chapters: s.chapters.filter((c) => c.seriesSlug !== slug),
  });
}

export function upsertStudioChapter(chapter: StudioChapter): StudioState {
  const s = loadStudioState();
  const idx = s.chapters.findIndex((c) => c.id === chapter.id);
  const chapters =
    idx >= 0
      ? s.chapters.map((c, i) => (i === idx ? chapter : c))
      : [chapter, ...s.chapters];
  return saveStudioState({ ...s, chapters });
}

export function advanceChapterStage(chapterId: string): StudioState {
  const s = loadStudioState();
  const chapters = s.chapters.map((c) => {
    if (c.id !== chapterId) return c;
    const i = STUDIO_STAGE_ORDER.indexOf(c.stage);
    const nextStage =
      i >= 0 && i < STUDIO_STAGE_ORDER.length - 1
        ? STUDIO_STAGE_ORDER[i + 1]
        : "published";
    return {
      ...c,
      stage: nextStage,
      publishedAt: nextStage === "published" ? new Date().toISOString() : c.publishedAt,
    };
  });
  return saveStudioState({ ...s, chapters });
}

export function deleteStudioChapter(chapterId: string): StudioState {
  const s = loadStudioState();
  return saveStudioState({
    ...s,
    chapters: s.chapters.filter((c) => c.id !== chapterId),
  });
}

export function upsertAnnouncement(item: StudioAnnouncement): StudioState {
  const s = loadStudioState();
  const idx = s.announcements.findIndex((a) => a.id === item.id);
  const announcements =
    idx >= 0
      ? s.announcements.map((a, i) => (i === idx ? item : a))
      : [item, ...s.announcements];
  return saveStudioState({ ...s, announcements });
}

export function deleteAnnouncement(id: string): StudioState {
  const s = loadStudioState();
  return saveStudioState({
    ...s,
    announcements: s.announcements.filter((a) => a.id !== id),
  });
}

export function resolveModItem(
  id: string,
  status: "resolved" | "dismissed"
): StudioState {
  const s = loadStudioState();
  return saveStudioState({
    ...s,
    modQueue: s.modQueue.map((m) => (m.id === id ? { ...m, status } : m)),
  });
}

export function useStudioState(): StudioState {
  const [state, setState] = useState<StudioState>(() =>
    isSupabaseConfigured() ? buildEmptyState() : buildSeedState()
  );

  useEffect(() => {
    if (isSupabaseConfigured()) {
      setState(buildEmptyState());
      return;
    }
    const sync = () => setState(loadStudioState());
    sync();
    window.addEventListener(STUDIO_SYNC_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(STUDIO_SYNC_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return state;
}
