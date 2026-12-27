"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { useAuth } from "@/hooks/useAuth";
import { getCleanChapterSlug } from "./chapter-utils";
import {
  READING_POSITION_SYNC_EVENT,
  clearLocalSeriesReadingPosition,
  listAllLocalLastRead,
  saveChapterReadingPosition,
  type LastReadSeriesRecord,
} from "./reading-position";

export const LIBRARY_SHELVES = [
  "reading",
  "on_hold",
  "plan_to_read",
  "completed",
  "dropped",
] as const;

export type LibraryShelfStatus = (typeof LIBRARY_SHELVES)[number];

export const LIBRARY_SHELF_LABELS: Record<LibraryShelfStatus, string> = {
  reading: "Reading",
  on_hold: "On Hold",
  plan_to_read: "Plan to Read",
  completed: "Completed",
  dropped: "Dropped",
};

export const LIBRARY_NOTIFY_MODES = ["all", "unread_only", "none"] as const;
export type LibraryNotifyMode = (typeof LIBRARY_NOTIFY_MODES)[number];

export const LIBRARY_NOTIFY_LABELS: Record<LibraryNotifyMode, string> = {
  all: "All chapter releases",
  unread_only: "Smart (when caught up)",
  none: "Muted",
};

export const LIBRARY_FORMATS = ["all", "manhwa", "manga", "manhua", "novel"] as const;
export type LibraryFormatFilter = (typeof LIBRARY_FORMATS)[number];

export type ResumeTargetMode =
  | "continue_chapter"
  | "next_chapter"
  | "caught_up"
  | "fallback_available"
  | "start_first";

export interface UnifiedResumeTarget {
  mode: ResumeTargetMode;
  chapterId: string | null;
  chapterSlug: string;
  chapterNumber: number;
  fallbackFromChapter?: number | null;
  pageIndex: number;
  pageCount: number | null;
  scrollRatio: number;
  progress: number;
}

export interface UnifiedLastRead {
  chapterId: string | null;
  chapterSlug: string | null;
  chapterNumber: number | null;
  chapterTitle: string | null;
  pageIndex: number;
  pageCount: number | null;
  scrollRatio: number;
  progress: number;
  updatedAt: string;
  isChapterAvailable: boolean;
}

export interface UnifiedLibraryItem {
  seriesId: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  type: "manga" | "manhwa" | "manhua" | "novel" | string;
  seriesStatus: string;
  ratingAverage: number | null;
  shelfStatus: LibraryShelfStatus | null;
  shelfUpdatedAt: string | null;
  isFavorite: boolean;
  favoritedAt: string | null;
  notifyMode: LibraryNotifyMode;
  lastSeenChapterNumber: number | null;
  totalPublishedChapters: number;
  verifiedChaptersCount: number;
  unreadChaptersCount: number;
  earliestChapter: {
    id: string;
    slug: string;
    number: number;
    title: string | null;
  } | null;
  latestPublishedChapter: {
    id: string;
    slug: string;
    number: number;
    title: string | null;
    createdAt: string | null;
  } | null;
  lastRead: UnifiedLastRead | null;
  resumeTarget: UnifiedResumeTarget | null;
}

export interface GuestShelfRecord {
  seriesId: string;
  slug: string;
  shelfStatus: LibraryShelfStatus | null;
  notifyMode: LibraryNotifyMode;
  lastSeenChapterNumber?: number | null;
  updatedAt: string;
}

const GUEST_SHELVES_KEY = "vnr-guest-shelves-v1";
const GUEST_FAVORITES_KEY = "vnr_favorites";
export const LIBRARY_LOCAL_EVENT = "vnr-personal-library-change";

export function normalizeShelfStatus(input?: string | null): LibraryShelfStatus | null {
  if (!input || input === "none") return null;
  if (input === "reading" || input === "rereading") return "reading";
  if (input === "on_hold" || input === "paused") return "on_hold";
  if (input === "plan_to_read" || input === "planned") return "plan_to_read";
  if (input === "completed") return "completed";
  if (input === "dropped") return "dropped";
  return null;
}

export function normalizeNotifyMode(input?: string | null): LibraryNotifyMode {
  if (input === "none" || input === "mute" || input === "off") return "none";
  if (input === "unread_only" || input === "personalized" || input === "smart") {
    return "unread_only";
  }
  return "all";
}

export function buildOneClickResumeHref(
  seriesSlug: string,
  resumeTarget: UnifiedResumeTarget | null | undefined
): string {
  if (!resumeTarget?.chapterSlug) {
    return `/title/${seriesSlug}`;
  }
  const cleanCh = getCleanChapterSlug(resumeTarget.chapterSlug) || resumeTarget.chapterSlug;
  const base = `/title/${seriesSlug}/${cleanCh}`;
  if (resumeTarget.mode === "continue_chapter") {
    if (resumeTarget.pageIndex > 0) {
      return `${base}?p=${resumeTarget.pageIndex + 1}`;
    }
    if (resumeTarget.scrollRatio >= 0.04) {
      return `${base}?r=${resumeTarget.scrollRatio.toFixed(3)}`;
    }
  }
  return base;
}

export function formatResumePositionLabel(
  lastRead: UnifiedLastRead | null | undefined,
  resumeTarget: UnifiedResumeTarget | null | undefined
): string {
  if (!resumeTarget) return "No published chapters";
  if (resumeTarget.mode === "fallback_available") {
    return resumeTarget.fallbackFromChapter != null
      ? `Ch. ${resumeTarget.fallbackFromChapter} unavailable · Resume Ch. ${resumeTarget.chapterNumber}`
      : `Resume Ch. ${resumeTarget.chapterNumber}`;
  }
  if (resumeTarget.mode === "next_chapter") {
    return `Next: Ch. ${resumeTarget.chapterNumber}`;
  }
  if (resumeTarget.mode === "caught_up") {
    return `Caught up · Ch. ${resumeTarget.chapterNumber}`;
  }
  if (resumeTarget.mode === "start_first") {
    return `Start Ch. ${resumeTarget.chapterNumber}`;
  }
  const pageNum = Math.max(1, (resumeTarget.pageIndex || 0) + 1);
  if (resumeTarget.pageCount && resumeTarget.pageCount > 1) {
    return `Ch. ${resumeTarget.chapterNumber} · Pg ${Math.min(pageNum, resumeTarget.pageCount)}/${resumeTarget.pageCount}`;
  }
  if (pageNum > 1) {
    return `Ch. ${resumeTarget.chapterNumber} · Pg ${pageNum}`;
  }
  const pct = Math.round(Number(lastRead?.progress ?? resumeTarget.progress ?? 0));
  if (pct > 0 && pct < 100) {
    return `Ch. ${resumeTarget.chapterNumber} · ${pct}%`;
  }
  return `Resume Ch. ${resumeTarget.chapterNumber}`;
}

export function formatOneClickButtonLabel(
  resumeTarget: UnifiedResumeTarget | null | undefined
): string {
  if (!resumeTarget) return "View Series";
  if (resumeTarget.mode === "start_first") {
    return `Start Ch. ${resumeTarget.chapterNumber}`;
  }
  if (resumeTarget.mode === "next_chapter") {
    return `Continue Ch. ${resumeTarget.chapterNumber}`;
  }
  if (resumeTarget.mode === "caught_up") {
    return `Reread Ch. ${resumeTarget.chapterNumber}`;
  }
  if (resumeTarget.mode === "continue_chapter" && resumeTarget.pageIndex > 0) {
    return `Resume Ch. ${resumeTarget.chapterNumber} · Pg ${resumeTarget.pageIndex + 1}`;
  }
  if (resumeTarget.mode === "continue_chapter" && resumeTarget.progress > 0 && resumeTarget.progress < 98) {
    return `Resume Ch. ${resumeTarget.chapterNumber} · ${Math.round(resumeTarget.progress)}%`;
  }
  return `Resume Ch. ${resumeTarget.chapterNumber}`;
}

// ---------------------------------------------------------------------------
// Guest local storage helpers (zero duplicate records, keyed by seriesId/slug)
// ---------------------------------------------------------------------------
export function readGuestShelvesMap(): Record<string, GuestShelfRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(GUEST_SHELVES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeGuestShelvesMap(map: Record<string, GuestShelfRecord>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GUEST_SHELVES_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event(LIBRARY_LOCAL_EVENT));
  } catch {}
}

export function upsertGuestShelfEntry(entry: {
  seriesId: string;
  slug: string;
  shelfStatus?: LibraryShelfStatus | null;
  notifyMode?: LibraryNotifyMode;
  lastSeenChapterNumber?: number | null;
}) {
  if (typeof window === "undefined" || !entry.seriesId) return;
  const map = readGuestShelvesMap();
  const prev = map[entry.seriesId];
  const nextStatus =
    entry.shelfStatus !== undefined ? entry.shelfStatus : (prev?.shelfStatus ?? "plan_to_read");
  const nextNotify = entry.notifyMode ?? prev?.notifyMode ?? "all";
  const nextSeen =
    entry.lastSeenChapterNumber !== undefined
      ? entry.lastSeenChapterNumber
      : (prev?.lastSeenChapterNumber ?? null);

  if (nextStatus === null && nextNotify === "all") {
    delete map[entry.seriesId];
  } else {
    map[entry.seriesId] = {
      seriesId: entry.seriesId,
      slug: entry.slug || prev?.slug || "",
      shelfStatus: nextStatus,
      notifyMode: nextNotify,
      lastSeenChapterNumber: nextSeen,
      updatedAt: new Date().toISOString(),
    };
  }
  try {
    if (entry.slug) {
      if (nextStatus) localStorage.setItem(`mommyscans_bookmark_${entry.slug}`, nextStatus);
      else localStorage.removeItem(`mommyscans_bookmark_${entry.slug}`);
    }
  } catch {}
  writeGuestShelvesMap(map);
}

export function readGuestFavoriteIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(GUEST_FAVORITES_KEY) || "[]");
    return Array.isArray(raw) ? Array.from(new Set(raw.filter(Boolean))) : [];
  } catch {
    return [];
  }
}

export function writeGuestFavoriteIds(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    const dedup = Array.from(new Set(ids.filter(Boolean)));
    localStorage.setItem(GUEST_FAVORITES_KEY, JSON.stringify(dedup));
    window.dispatchEvent(new Event(LIBRARY_LOCAL_EVENT));
  } catch {}
}

// ---------------------------------------------------------------------------
// Cloud Reading Position Sync (Debounced, strictly separate from Qi/Proof)
// ---------------------------------------------------------------------------
export async function syncCloudReadingPosition(params: {
  chapterId: string;
  seriesId: string;
  pageIndex: number;
  pageCount: number | null;
  scrollRatio: number;
  progress: number;
  userId?: string | null;
}): Promise<boolean> {
  if (!isSupabaseConfigured() || !params.userId || !params.chapterId) return false;
  const safePage = Math.max(0, Math.floor(params.pageIndex || 0));
  const safeCount =
    params.pageCount != null && params.pageCount > 0 ? Math.floor(params.pageCount) : null;
  const safeRatio = Number(Math.max(0, Math.min(1, params.scrollRatio || 0)).toFixed(4));
  const safeProgress = Math.max(0, Math.min(100, Math.round(params.progress || 0)));

  const rpcRes = await (supabase.rpc as any)("upsert_reading_position", {
    _chapter_id: params.chapterId,
    _page_index: safePage,
    _page_count: safeCount,
    _scroll_ratio: safeRatio,
    _progress: safeProgress,
  });

  if (!rpcRes.error) {
    return Boolean(rpcRes.data?.saved ?? true);
  }

  // Fallback if migration hasn't been pushed to remote yet: upsert reading_history directly
  const extendedUpsert = await (supabase.from("reading_history") as any).upsert(
    {
      user_id: params.userId,
      series_id: params.seriesId,
      chapter_id: params.chapterId,
      page_index: safePage,
      page_count: safeCount,
      scroll_ratio: safeRatio,
      progress: safeProgress,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,chapter_id" }
  );
  if (!extendedUpsert.error) return true;

  const legacyUpsert = await supabase.from("reading_history").upsert(
    {
      user_id: params.userId,
      series_id: params.seriesId,
      chapter_id: params.chapterId,
      progress: safeProgress,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,chapter_id" } as any
  );
  return !legacyUpsert.error;
}

// ---------------------------------------------------------------------------
// Assemble Unified Library Items (Server RPC -> Direct PostgREST Fallback -> Guest)
// ---------------------------------------------------------------------------
function computeResumeAndUnreadFromChapters(
  chapters: Array<{
    id: string;
    slug: string;
    chapter_number: number;
    title: string | null;
    created_at?: string | null;
    status?: string | null;
    scheduled_at?: string | null;
  }>,
  lastReadRaw: {
    chapterId?: string | null;
    chapterSlug?: string | null;
    chapterNumber?: number | null;
    chapterTitle?: string | null;
    pageIndex?: number | null;
    pageCount?: number | null;
    scrollRatio?: number | null;
    progress?: number | null;
    updatedAt?: string | null;
  } | null,
  shelfStatus: LibraryShelfStatus | null,
  lastSeenChapterNumber: number | null
): {
  totalPublishedChapters: number;
  earliestChapter: UnifiedLibraryItem["earliestChapter"];
  latestPublishedChapter: UnifiedLibraryItem["latestPublishedChapter"];
  lastRead: UnifiedLastRead | null;
  resumeTarget: UnifiedResumeTarget | null;
  unreadChaptersCount: number;
} {
  const nowMs = Date.now();
  const liveChapters = chapters
    .filter((ch) => {
      if (ch.status && ch.status !== "published") return false;
      if (ch.scheduled_at && Date.parse(ch.scheduled_at) > nowMs) return false;
      return Number.isFinite(Number(ch.chapter_number));
    })
    .sort((a, b) => Number(a.chapter_number) - Number(b.chapter_number));

  const uniqueNums = new Set(liveChapters.map((c) => Number(c.chapter_number)));
  const first = liveChapters[0] ?? null;
  const latest = liveChapters[liveChapters.length - 1] ?? null;

  const earliestChapter = first
    ? {
        id: first.id,
        slug: first.slug,
        number: Number(first.chapter_number),
        title: first.title ?? null,
      }
    : null;

  const latestPublishedChapter = latest
    ? {
        id: latest.id,
        slug: latest.slug,
        number: Number(latest.chapter_number),
        title: latest.title ?? null,
        createdAt: latest.created_at ?? null,
      }
    : null;

  let lastRead: UnifiedLastRead | null = null;
  let matchedLive: (typeof liveChapters)[0] | null = null;

  if (lastReadRaw?.updatedAt) {
    matchedLive =
      liveChapters.find(
        (c) =>
          (lastReadRaw.chapterId && c.id === lastReadRaw.chapterId) ||
          (lastReadRaw.chapterSlug &&
            getCleanChapterSlug(c.slug) === getCleanChapterSlug(lastReadRaw.chapterSlug)) ||
          (lastReadRaw.chapterNumber != null &&
            Number(c.chapter_number) === Number(lastReadRaw.chapterNumber))
      ) ?? null;

    lastRead = {
      chapterId: matchedLive?.id ?? lastReadRaw.chapterId ?? null,
      chapterSlug: matchedLive?.slug ?? lastReadRaw.chapterSlug ?? null,
      chapterNumber:
        matchedLive != null
          ? Number(matchedLive.chapter_number)
          : lastReadRaw.chapterNumber != null
            ? Number(lastReadRaw.chapterNumber)
            : null,
      chapterTitle: matchedLive?.title ?? lastReadRaw.chapterTitle ?? null,
      pageIndex: Math.max(0, Number(lastReadRaw.pageIndex ?? 0)),
      pageCount:
        lastReadRaw.pageCount != null && Number(lastReadRaw.pageCount) > 0
          ? Number(lastReadRaw.pageCount)
          : null,
      scrollRatio: Math.max(0, Math.min(1, Number(lastReadRaw.scrollRatio ?? 0))),
      progress: Math.max(0, Math.min(100, Number(lastReadRaw.progress ?? 0))),
      updatedAt: lastReadRaw.updatedAt,
      isChapterAvailable: Boolean(matchedLive),
    };
  }

  let resumeTarget: UnifiedResumeTarget | null = null;
  if (lastRead && lastRead.isChapterAvailable && matchedLive) {
    const chNum = Number(matchedLive.chapter_number);
    const nextCh = liveChapters.find((c) => Number(c.chapter_number) > chNum) ?? null;
    if (lastRead.progress < 98) {
      resumeTarget = {
        mode: "continue_chapter",
        chapterId: matchedLive.id,
        chapterSlug: matchedLive.slug,
        chapterNumber: chNum,
        pageIndex: lastRead.pageIndex,
        pageCount: lastRead.pageCount,
        scrollRatio: lastRead.scrollRatio,
        progress: lastRead.progress,
      };
    } else if (nextCh) {
      resumeTarget = {
        mode: "next_chapter",
        chapterId: nextCh.id,
        chapterSlug: nextCh.slug,
        chapterNumber: Number(nextCh.chapter_number),
        pageIndex: 0,
        pageCount: null,
        scrollRatio: 0,
        progress: 0,
      };
    } else {
      resumeTarget = {
        mode: "caught_up",
        chapterId: matchedLive.id,
        chapterSlug: matchedLive.slug,
        chapterNumber: chNum,
        pageIndex: 0,
        pageCount: lastRead.pageCount,
        scrollRatio: 0,
        progress: 100,
      };
    }
  } else if (lastRead && !lastRead.isChapterAvailable && liveChapters.length > 0) {
    const targetNum = lastRead.chapterNumber ?? 0;
    const nearest = [...liveChapters].sort(
      (a, b) =>
        Math.abs(Number(a.chapter_number) - targetNum) -
        Math.abs(Number(b.chapter_number) - targetNum)
    )[0];
    resumeTarget = {
      mode: "fallback_available",
      chapterId: nearest.id,
      chapterSlug: nearest.slug,
      chapterNumber: Number(nearest.chapter_number),
      fallbackFromChapter: lastRead.chapterNumber,
      pageIndex: 0,
      pageCount: null,
      scrollRatio: 0,
      progress: 0,
    };
  } else if (first) {
    resumeTarget = {
      mode: "start_first",
      chapterId: first.id,
      chapterSlug: first.slug,
      chapterNumber: Number(first.chapter_number),
      pageIndex: 0,
      pageCount: null,
      scrollRatio: 0,
      progress: 0,
    };
  }

  let unreadChaptersCount = 0;
  const watermark = Math.max(
    lastRead?.chapterNumber != null ? lastRead.chapterNumber : -1,
    lastSeenChapterNumber != null ? lastSeenChapterNumber : -1
  );
  if (watermark >= 0) {
    const unreadNums = new Set(
      liveChapters
        .filter((c) => Number(c.chapter_number) > watermark)
        .map((c) => Number(c.chapter_number))
    );
    unreadChaptersCount = unreadNums.size;
  } else if (
    latest?.created_at &&
    nowMs - Date.parse(latest.created_at) <= 7 * 86400_000 &&
    shelfStatus !== "dropped"
  ) {
    unreadChaptersCount = 1;
  }

  return {
    totalPublishedChapters: uniqueNums.size,
    earliestChapter,
    latestPublishedChapter,
    lastRead,
    resumeTarget,
    unreadChaptersCount,
  };
}

function overlayFreshestLocalPosition(
  items: UnifiedLibraryItem[],
  readerKey: string
): UnifiedLibraryItem[] {
  const localRecords = listAllLocalLastRead(readerKey);
  if (localRecords.length === 0) return items;
  const localBySlug = new Map<string, LastReadSeriesRecord>();
  for (const rec of localRecords) {
    if (rec.series_slug) localBySlug.set(rec.series_slug, rec);
  }

  return items.map((item) => {
    const local = localBySlug.get(item.slug);
    if (!local) return item;
    const cloudTs = item.lastRead?.updatedAt ? Date.parse(item.lastRead.updatedAt) : 0;
    if (cloudTs >= (local.timestamp || 0)) return item;

    // Local device has a newer position (e.g. read offline or tab not yet flushed)
    const pIdx = Math.max(0, Number(local.page_index ?? 0));
    const pCount = local.page_count != null && Number(local.page_count) > 0 ? Number(local.page_count) : null;
    const ratio = Math.max(0, Math.min(1, Number(local.scroll_ratio ?? 0)));
    const prog = Math.max(0, Math.min(100, Number(local.progress ?? Math.round(ratio * 100))));

    // Only override if the local chapter isn't flagged unavailable by server when same chapter
    const sameAsUnavailable =
      item.lastRead &&
      !item.lastRead.isChapterAvailable &&
      Number(item.lastRead.chapterNumber) === Number(local.chapter_number);
    if (sameAsUnavailable) return item;

    const updatedLastRead: UnifiedLastRead = {
      chapterId: local.chapter_id ?? item.lastRead?.chapterId ?? null,
      chapterSlug: local.slug,
      chapterNumber: Number(local.chapter_number),
      chapterTitle: local.chapter_title ?? item.lastRead?.chapterTitle ?? null,
      pageIndex: pIdx,
      pageCount: pCount,
      scrollRatio: ratio,
      progress: prog,
      updatedAt: new Date(local.timestamp).toISOString(),
      isChapterAvailable: true,
    };

    const updatedResume: UnifiedResumeTarget =
      prog < 98
        ? {
            mode: "continue_chapter",
            chapterId: updatedLastRead.chapterId,
            chapterSlug: local.slug,
            chapterNumber: Number(local.chapter_number),
            pageIndex: pIdx,
            pageCount: pCount,
            scrollRatio: ratio,
            progress: prog,
          }
        : item.resumeTarget ?? {
            mode: "caught_up",
            chapterId: updatedLastRead.chapterId,
            chapterSlug: local.slug,
            chapterNumber: Number(local.chapter_number),
            pageIndex: 0,
            pageCount: pCount,
            scrollRatio: 0,
            progress: 100,
          };

    return {
      ...item,
      lastRead: updatedLastRead,
      resumeTarget: updatedResume,
    };
  });
}

async function fetchGuestUnifiedLibrary(): Promise<UnifiedLibraryItem[]> {
  const shelfMap = readGuestShelvesMap();
  const favIds = new Set(readGuestFavoriteIds());
  const localReads = listAllLocalLastRead("guest");

  // Also check legacy `mommyscans_bookmark_<slug>` keys
  const legacySlugStatuses = new Map<string, LibraryShelfStatus>();
  if (typeof window !== "undefined") {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith("mommyscans_bookmark_")) continue;
        const slug = k.slice("mommyscans_bookmark_".length);
        const st = normalizeShelfStatus(localStorage.getItem(k));
        if (slug && st) legacySlugStatuses.set(slug, st);
      }
    } catch {}
  }

  const wantedIds = new Set<string>([...Object.keys(shelfMap), ...Array.from(favIds)]);
  const wantedSlugs = new Set<string>([
    ...Object.values(shelfMap).map((s) => s.slug).filter(Boolean),
    ...localReads.map((r) => r.series_slug || "").filter(Boolean),
    ...Array.from(legacySlugStatuses.keys()),
  ]);

  if (wantedIds.size === 0 && wantedSlugs.size === 0) return [];

  let seriesRows: any[] = [];
  let chaptersBySeries = new Map<string, any[]>();

  if (!isSupabaseConfigured()) {
    seriesRows = DEMO_SERIES.filter(
      (s) => wantedIds.has(s.id) || wantedSlugs.has(s.slug)
    );
    for (const s of seriesRows) {
      chaptersBySeries.set(s.id, s.chapters || []);
    }
  } else {
    const queries: Promise<any>[] = [];
    if (wantedIds.size > 0) {
      queries.push(
        Promise.resolve(
          supabase
            .from("series")
            .select("id,slug,title,cover_url,type,status,rating_average,is_hidden")
            .in("id", Array.from(wantedIds))
        )
      );
    }
    if (wantedSlugs.size > 0) {
      queries.push(
        Promise.resolve(
          supabase
            .from("series")
            .select("id,slug,title,cover_url,type,status,rating_average,is_hidden")
            .in("slug", Array.from(wantedSlugs))
        )
      );
    }
    const settled = await Promise.all(queries);
    const byId = new Map<string, any>();
    for (const res of settled) {
      for (const row of res?.data ?? []) {
        if (row && !row.is_hidden) byId.set(row.id, row);
      }
    }
    seriesRows = Array.from(byId.values());

    if (seriesRows.length > 0) {
      const { data: chData } = await supabase
        .from("chapters")
        .select("id,series_id,slug,chapter_number,title,created_at,status,scheduled_at")
        .in(
          "series_id",
          seriesRows.map((s) => s.id)
        )
        .eq("status", "published")
        .order("chapter_number", { ascending: true });
      for (const ch of chData ?? []) {
        const list = chaptersBySeries.get(ch.series_id) ?? [];
        list.push(ch);
        chaptersBySeries.set(ch.series_id, list);
      }
    }
  }

  const readBySlug = new Map<string, LastReadSeriesRecord>();
  for (const r of localReads) {
    if (r.series_slug && !readBySlug.has(r.series_slug)) {
      readBySlug.set(r.series_slug, r);
    }
  }

  const items: UnifiedLibraryItem[] = seriesRows.map((s) => {
    const guestEntry = shelfMap[s.id];
    const shelfStatus =
      guestEntry?.shelfStatus ?? legacySlugStatuses.get(s.slug) ?? null;
    const notifyMode = guestEntry?.notifyMode ?? "all";
    const lastSeen = guestEntry?.lastSeenChapterNumber ?? null;
    const localRead = readBySlug.get(s.slug) ?? null;

    const computed = computeResumeAndUnreadFromChapters(
      chaptersBySeries.get(s.id) ?? [],
      localRead
        ? {
            chapterId: localRead.chapter_id ?? null,
            chapterSlug: localRead.slug,
            chapterNumber: localRead.chapter_number,
            chapterTitle: localRead.chapter_title ?? null,
            pageIndex: localRead.page_index ?? 0,
            pageCount: localRead.page_count ?? null,
            scrollRatio: localRead.scroll_ratio ?? 0,
            progress: localRead.progress ?? 0,
            updatedAt: new Date(localRead.timestamp || Date.now()).toISOString(),
          }
        : null,
      shelfStatus,
      lastSeen
    );

    return {
      seriesId: s.id,
      slug: s.slug,
      title: s.title,
      coverUrl: s.cover_url ?? null,
      type: s.type || "manhwa",
      seriesStatus: s.status || "ongoing",
      ratingAverage: s.rating_average != null ? Number(s.rating_average) : null,
      shelfStatus,
      shelfUpdatedAt: guestEntry?.updatedAt ?? null,
      isFavorite: favIds.has(s.id),
      favoritedAt: null,
      notifyMode,
      lastSeenChapterNumber: lastSeen,
      verifiedChaptersCount: 0,
      ...computed,
    };
  });

  return items.sort((a, b) => {
    const tA = Date.parse(a.lastRead?.updatedAt || a.shelfUpdatedAt || "") || 0;
    const tB = Date.parse(b.lastRead?.updatedAt || b.shelfUpdatedAt || "") || 0;
    return tB - tA;
  });
}

async function fetchAuthedUnifiedLibrary(userId: string): Promise<UnifiedLibraryItem[]> {
  if (!isSupabaseConfigured()) {
    return fetchGuestUnifiedLibrary();
  }

  // 1. Primary path: single indexed server RPC `get_unified_personal_library`
  const rpcRes = await (supabase.rpc as any)("get_unified_personal_library");
  if (!rpcRes.error && rpcRes.data && Array.isArray(rpcRes.data.items)) {
    return overlayFreshestLocalPosition(rpcRes.data.items as UnifiedLibraryItem[], userId);
  }

  // 2. Resilient fallback before SQL migration is pushed to remote Supabase
  const [libRes, bmRes, rhRes] = await Promise.all([
    (supabase.from("user_library") as any)
      .select("series_id,reading_status,notify_mode,last_seen_chapter_number,updated_at")
      .eq("user_id", userId),
    supabase.from("bookmarks").select("series_id,created_at").eq("user_id", userId),
    (supabase.from("reading_history") as any)
      .select("series_id,chapter_id,progress,page_index,page_count,scroll_ratio,updated_at,chapters:chapter_id(id,slug,chapter_number,title,status,scheduled_at)")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(1000),
  ]);

  let libRows: any[] = libRes.data ?? [];
  if (libRes.error) {
    const fbLib = await supabase
      .from("user_library")
      .select("series_id,reading_status,updated_at")
      .eq("user_id", userId);
    libRows = fbLib.data ?? [];
  }

  let rhRows: any[] = rhRes.data ?? [];
  if (rhRes.error) {
    const fbRh = await supabase
      .from("reading_history")
      .select("series_id,chapter_id,progress,updated_at,chapters:chapter_id(id,slug,chapter_number,title,status,scheduled_at)")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(1000);
    rhRows = fbRh.data ?? [];
  }

  const bmRows = bmRes.data ?? [];
  const allSeriesIds = Array.from(
    new Set<string>([
      ...libRows.map((r) => r.series_id),
      ...bmRows.map((r) => r.series_id),
      ...rhRows.map((r) => r.series_id),
    ].filter(Boolean))
  );

  if (allSeriesIds.length === 0) return [];

  const [seriesRes, chaptersRes] = await Promise.all([
    supabase
      .from("series")
      .select("id,slug,title,cover_url,type,status,rating_average,is_hidden")
      .in("id", allSeriesIds),
    supabase
      .from("chapters")
      .select("id,series_id,slug,chapter_number,title,created_at,status,scheduled_at")
      .in("series_id", allSeriesIds)
      .eq("status", "published")
      .order("chapter_number", { ascending: true }),
  ]);

  const libBySeries = new Map(libRows.map((r) => [r.series_id, r]));
  const bmBySeries = new Map(bmRows.map((r) => [r.series_id, r]));
  const latestRhBySeries = new Map<string, any>();
  for (const r of rhRows) {
    if (r.series_id && !latestRhBySeries.has(r.series_id)) {
      latestRhBySeries.set(r.series_id, r);
    }
  }
  const chBySeries = new Map<string, any[]>();
  for (const c of chaptersRes.data ?? []) {
    const arr = chBySeries.get(c.series_id) ?? [];
    arr.push(c);
    chBySeries.set(c.series_id, arr);
  }

  const items: UnifiedLibraryItem[] = (seriesRes.data ?? [])
    .filter((s: any) => !s.is_hidden)
    .map((s: any) => {
      const lib = libBySeries.get(s.id);
      const bm = bmBySeries.get(s.id);
      const rh = latestRhBySeries.get(s.id);
      const shelfStatus = normalizeShelfStatus(lib?.reading_status);
      const notifyMode = normalizeNotifyMode(lib?.notify_mode);
      const lastSeen =
        lib?.last_seen_chapter_number != null ? Number(lib.last_seen_chapter_number) : null;

      const computed = computeResumeAndUnreadFromChapters(
        chBySeries.get(s.id) ?? [],
        rh
          ? {
              chapterId: rh.chapter_id,
              chapterSlug: rh.chapters?.slug ?? null,
              chapterNumber: rh.chapters?.chapter_number ?? null,
              chapterTitle: rh.chapters?.title ?? null,
              pageIndex: rh.page_index ?? 0,
              pageCount: rh.page_count ?? null,
              scrollRatio: rh.scroll_ratio ?? 0,
              progress: rh.progress ?? 0,
              updatedAt: rh.updated_at,
            }
          : null,
        shelfStatus,
        lastSeen
      );

      return {
        seriesId: s.id,
        slug: s.slug,
        title: s.title,
        coverUrl: s.cover_url ?? null,
        type: s.type || "manhwa",
        seriesStatus: s.status || "ongoing",
        ratingAverage: s.rating_average != null ? Number(s.rating_average) : null,
        shelfStatus,
        shelfUpdatedAt: lib?.updated_at ?? null,
        isFavorite: Boolean(bm),
        favoritedAt: bm?.created_at ?? null,
        notifyMode,
        lastSeenChapterNumber: lastSeen,
        verifiedChaptersCount: 0,
        ...computed,
      };
    });

  const merged = overlayFreshestLocalPosition(items, userId);
  return merged.sort((a, b) => {
    const tA = Date.parse(a.lastRead?.updatedAt || a.shelfUpdatedAt || a.favoritedAt || "") || 0;
    const tB = Date.parse(b.lastRead?.updatedAt || b.shelfUpdatedAt || b.favoritedAt || "") || 0;
    return tB - tA;
  });
}

// ---------------------------------------------------------------------------
// Seamless Guest -> Signed-In Library Merge (Zero Duplicate Shelf Records)
// ---------------------------------------------------------------------------
async function mergeGuestDataIntoAccount(userId: string, qc: ReturnType<typeof useQueryClient>) {
  if (!isSupabaseConfigured() || typeof window === "undefined") return;
  const favIds = readGuestFavoriteIds();
  const guestShelves = Object.values(readGuestShelvesMap());
  const guestReads = listAllLocalLastRead("guest");

  if (favIds.length === 0 && guestShelves.length === 0 && guestReads.length === 0) return;

  let changed = false;

  if (favIds.length > 0) {
    const rows = favIds.map((sid) => ({ user_id: userId, series_id: sid }));
    const { error } = await supabase
      .from("bookmarks")
      .upsert(rows, { onConflict: "user_id,series_id" } as any);
    if (!error) {
      localStorage.removeItem(GUEST_FAVORITES_KEY);
      changed = true;
    }
  }

  if (guestShelves.length > 0) {
    const remaining: Record<string, GuestShelfRecord> = {};
    for (const entry of guestShelves) {
      if (!entry.seriesId) continue;
      const rpcRes = await (supabase.rpc as any)("upsert_library_entry", {
        _series_id: entry.seriesId,
        _reading_status: entry.shelfStatus ?? "plan_to_read",
        _notify_mode: entry.notifyMode ?? "all",
        _mark_seen_chapter: entry.lastSeenChapterNumber ?? null,
      });
      if (rpcRes.error) {
        // Fallback for pre-migration DB (map on_hold -> plan_to_read only if DB rejects enum)
        const safeFallbackStatus =
          entry.shelfStatus === "on_hold" ? "plan_to_read" : (entry.shelfStatus ?? "plan_to_read");
        const { error } = await supabase.from("user_library").upsert(
          {
            user_id: userId,
            series_id: entry.seriesId,
            reading_status: safeFallbackStatus as any,
            updated_at: entry.updatedAt || new Date().toISOString(),
          },
          { onConflict: "user_id,series_id" } as any
        );
        if (error) {
          remaining[entry.seriesId] = entry;
          continue;
        }
      }
      changed = true;
    }
    if (Object.keys(remaining).length === 0) {
      localStorage.removeItem(GUEST_SHELVES_KEY);
    } else {
      writeGuestShelvesMap(remaining);
    }
  }

  if (guestReads.length > 0) {
    for (const gr of guestReads) {
      if (gr.series_slug) {
        saveChapterReadingPosition(
          {
            chapterId: gr.chapter_id || `${gr.series_slug}-${gr.slug}`,
            chapterSlug: gr.slug,
            chapterNumber: gr.chapter_number,
            chapterTitle: gr.chapter_title ?? null,
            seriesSlug: gr.series_slug,
            seriesId: gr.series_id,
            seriesTitle: gr.series_title,
            seriesCoverUrl: gr.series_cover_url ?? null,
            seriesType: gr.series_type ?? null,
            pageIndex: gr.page_index ?? 0,
            pageCount: gr.page_count ?? null,
            scrollRatio: gr.scroll_ratio ?? 0,
            scrollTop: 0,
            progress: gr.progress ?? 0,
            timestamp: gr.timestamp,
          },
          userId
        );
      }
      if (gr.chapter_id && gr.series_id) {
        await syncCloudReadingPosition({
          chapterId: gr.chapter_id,
          seriesId: gr.series_id,
          pageIndex: gr.page_index ?? 0,
          pageCount: gr.page_count ?? null,
          scrollRatio: gr.scroll_ratio ?? 0,
          progress: gr.progress ?? 0,
          userId,
        });
        changed = true;
      }
      if (gr.series_slug) {
        clearLocalSeriesReadingPosition(gr.series_slug, "guest");
      }
    }
  }

  if (changed) {
    await qc.invalidateQueries({ queryKey: ["unified-personal-library"] });
  }
}

// ---------------------------------------------------------------------------
// Primary React Hook: Unified Library + Optimistic Mutations with Rollback
// ---------------------------------------------------------------------------
export interface LibraryMutationError {
  message: string;
  actionLabel: string;
  retry: () => void;
}

export function useUnifiedLibrary() {
  const { user, loading: authLoading } = useAuth();
  const qc = useQueryClient();
  const [mutationError, setMutationError] = useState<LibraryMutationError | null>(null);

  const queryKey = useMemo(
    () => ["unified-personal-library", user?.id ?? "guest"] as const,
    [user?.id]
  );

  // Re-evaluate when local guest storage or reading position updates, or across browser tabs
  useEffect(() => {
    const bump = () => {
      void qc.invalidateQueries({ queryKey: ["unified-personal-library"] });
    };
    const onStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key.startsWith("vnr:") ||
        e.key.startsWith("vnr-") ||
        e.key.startsWith("mommyscans_") ||
        e.key === GUEST_FAVORITES_KEY
      ) {
        bump();
      }
    };
    window.addEventListener(LIBRARY_LOCAL_EVENT, bump);
    window.addEventListener(READING_POSITION_SYNC_EVENT, bump);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(LIBRARY_LOCAL_EVENT, bump);
      window.removeEventListener(READING_POSITION_SYNC_EVENT, bump);
      window.removeEventListener("storage", onStorage);
    };
  }, [qc]);

  // Merge guest shelves/favorites/reading positions once when signing in
  useEffect(() => {
    if (!user?.id) return;
    void mergeGuestDataIntoAccount(user.id, qc);
  }, [user?.id, qc]);

  // Realtime cross-device synchronization when signed in
  useEffect(() => {
    if (!user?.id || !isSupabaseConfigured()) return;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase
        .channel(`unified-lib-${user.id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "user_library", filter: `user_id=eq.${user.id}` },
          () => void qc.invalidateQueries({ queryKey: ["unified-personal-library", user.id] })
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "bookmarks", filter: `user_id=eq.${user.id}` },
          () => void qc.invalidateQueries({ queryKey: ["unified-personal-library", user.id] })
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "reading_history", filter: `user_id=eq.${user.id}` },
          () => void qc.invalidateQueries({ queryKey: ["unified-personal-library", user.id] })
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "chapters" },
          () => void qc.invalidateQueries({ queryKey: ["unified-personal-library", user.id] })
        )
        .subscribe();
    } catch {}
    return () => {
      try {
        if (channel) supabase.removeChannel(channel);
      } catch {}
    };
  }, [user?.id, qc]);

  const libraryQ = useQuery({
    queryKey,
    enabled: !authLoading,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      if (!user?.id) return fetchGuestUnifiedLibrary();
      return fetchAuthedUnifiedLibrary(user.id);
    },
  });

  const items = libraryQ.data ?? [];

  const continueReading = useMemo(
    () =>
      items
        .filter(
          (item) =>
            item.lastRead != null &&
            item.shelfStatus !== "dropped" &&
            item.resumeTarget != null
        )
        .sort((a, b) => {
          const tA = Date.parse(a.lastRead?.updatedAt || "") || 0;
          const tB = Date.parse(b.lastRead?.updatedAt || "") || 0;
          return tB - tA;
        }),
    [items]
  );

  const counts = useMemo(() => {
    const res = {
      all: 0,
      continueReading: continueReading.length,
      reading: 0,
      on_hold: 0,
      plan_to_read: 0,
      completed: 0,
      dropped: 0,
      favorites: 0,
      withNewChapters: 0,
    };
    for (const item of items) {
      if (item.shelfStatus || item.isFavorite || item.lastRead) {
        res.all += 1;
      }
      if (item.shelfStatus && item.shelfStatus in res) {
        res[item.shelfStatus] += 1;
      }
      if (item.isFavorite) res.favorites += 1;
      if (item.unreadChaptersCount > 0 && item.shelfStatus !== "dropped") {
        res.withNewChapters += 1;
      }
    }
    return res;
  }, [items, continueReading.length]);

  const invalidateRelated = useCallback(
    (slug?: string, seriesId?: string) => {
      void qc.invalidateQueries({ queryKey: ["unified-personal-library"] });
      void qc.invalidateQueries({ queryKey: ["library"] });
      void qc.invalidateQueries({ queryKey: ["home-reading-history"] });
      void qc.invalidateQueries({ queryKey: ["home-followed-chapters"] });
      if (slug) {
        void qc.invalidateQueries({ queryKey: ["following", slug] });
        void qc.invalidateQueries({ queryKey: ["library-status", slug] });
      }
      if (seriesId) {
        void qc.invalidateQueries({ queryKey: ["is-favorited", seriesId] });
      }
    },
    [qc]
  );

  // 1. Optimistic Shelf Update (Reading / On Hold / Plan to Read / Completed / Dropped / Remove)
  const updateShelfMutation = useMutation({
    mutationFn: async (vars: {
      seriesId: string;
      slug: string;
      title?: string;
      coverUrl?: string | null;
      type?: string;
      shelfStatus: LibraryShelfStatus | null;
    }) => {
      if (!user?.id || !isSupabaseConfigured()) {
        upsertGuestShelfEntry({
          seriesId: vars.seriesId,
          slug: vars.slug,
          shelfStatus: vars.shelfStatus,
        });
        return vars;
      }

      if (vars.shelfStatus === null) {
        const { error } = await supabase
          .from("user_library")
          .delete()
          .eq("user_id", user.id)
          .eq("series_id", vars.seriesId);
        if (error) throw error;
        return vars;
      }

      const rpcRes = await (supabase.rpc as any)("upsert_library_entry", {
        _series_id: vars.seriesId,
        _reading_status: vars.shelfStatus,
        _notify_mode: null,
        _mark_seen_chapter: null,
      });

      if (rpcRes.error) {
        const { error } = await (supabase.from("user_library") as any).upsert(
          {
            user_id: user.id,
            series_id: vars.seriesId,
            reading_status: vars.shelfStatus,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,series_id" }
        );
        if (error) throw error;
      }
      return vars;
    },
    onMutate: async (vars) => {
      setMutationError(null);
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData<UnifiedLibraryItem[]>(queryKey);
      const nowIso = new Date().toISOString();

      qc.setQueryData<UnifiedLibraryItem[]>(queryKey, (old = []) => {
        const exists = old.some((i) => i.seriesId === vars.seriesId);
        if (!exists && vars.shelfStatus !== null) {
          return [
            {
              seriesId: vars.seriesId,
              slug: vars.slug,
              title: vars.title || vars.slug,
              coverUrl: vars.coverUrl ?? null,
              type: vars.type || "manhwa",
              seriesStatus: "ongoing",
              ratingAverage: null,
              shelfStatus: vars.shelfStatus,
              shelfUpdatedAt: nowIso,
              isFavorite: false,
              favoritedAt: null,
              notifyMode: "all",
              lastSeenChapterNumber: null,
              totalPublishedChapters: 0,
              verifiedChaptersCount: 0,
              unreadChaptersCount: 0,
              earliestChapter: null,
              latestPublishedChapter: null,
              lastRead: null,
              resumeTarget: null,
            },
            ...old,
          ];
        }
        return old
          .map((item) =>
            item.seriesId === vars.seriesId
              ? { ...item, shelfStatus: vars.shelfStatus, shelfUpdatedAt: nowIso }
              : item
          )
          .filter((item) => Boolean(item.shelfStatus || item.isFavorite || item.lastRead));
      });

      return { previous };
    },
    onError: (err: any, vars, ctx) => {
      if (ctx?.previous !== undefined) {
        qc.setQueryData(queryKey, ctx.previous);
      }
      setMutationError({
        message: `Could not update shelf for "${vars.title || vars.slug}" (${err?.message || "network interrupted"}). Changes were rolled back.`,
        actionLabel: "Retry shelf update",
        retry: () => updateShelfMutation.mutate(vars),
      });
    },
    onSettled: (_data, _err, vars) => {
      invalidateRelated(vars.slug, vars.seriesId);
    },
  });

  // 2. Optimistic Favorite Toggle
  const toggleFavoriteMutation = useMutation({
    mutationFn: async (vars: {
      seriesId: string;
      slug: string;
      title?: string;
      nextFavorite: boolean;
    }) => {
      if (!user?.id || !isSupabaseConfigured()) {
        const cur = readGuestFavoriteIds();
        const next = vars.nextFavorite
          ? [...cur, vars.seriesId]
          : cur.filter((id) => id !== vars.seriesId);
        writeGuestFavoriteIds(next);
        return vars;
      }

      if (vars.nextFavorite) {
        const { error } = await supabase
          .from("bookmarks")
          .upsert(
            { user_id: user.id, series_id: vars.seriesId },
            { onConflict: "user_id,series_id" } as any
          );
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("bookmarks")
          .delete()
          .eq("user_id", user.id)
          .eq("series_id", vars.seriesId);
        if (error) throw error;
      }
      return vars;
    },
    onMutate: async (vars) => {
      setMutationError(null);
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData<UnifiedLibraryItem[]>(queryKey);
      const nowIso = new Date().toISOString();

      qc.setQueryData<UnifiedLibraryItem[]>(queryKey, (old = []) =>
        old
          .map((item) =>
            item.seriesId === vars.seriesId
              ? {
                  ...item,
                  isFavorite: vars.nextFavorite,
                  favoritedAt: vars.nextFavorite ? nowIso : null,
                }
              : item
          )
          .filter((item) => Boolean(item.shelfStatus || item.isFavorite || item.lastRead))
      );

      return { previous };
    },
    onError: (err: any, vars, ctx) => {
      if (ctx?.previous !== undefined) {
        qc.setQueryData(queryKey, ctx.previous);
      }
      setMutationError({
        message: `Could not update favorite status for "${vars.title || vars.slug}" (${err?.message || "network interrupted"}). Changes were rolled back.`,
        actionLabel: "Retry favorite",
        retry: () => toggleFavoriteMutation.mutate(vars),
      });
    },
    onSettled: (_data, _err, vars) => {
      invalidateRelated(vars.slug, vars.seriesId);
    },
  });

  // 3. Optimistic Release Notification Preference Update
  const updateNotifyMutation = useMutation({
    mutationFn: async (vars: {
      seriesId: string;
      slug: string;
      title?: string;
      notifyMode: LibraryNotifyMode;
    }) => {
      if (!user?.id || !isSupabaseConfigured()) {
        upsertGuestShelfEntry({
          seriesId: vars.seriesId,
          slug: vars.slug,
          notifyMode: vars.notifyMode,
        });
        return vars;
      }

      const rpcRes = await (supabase.rpc as any)("upsert_library_entry", {
        _series_id: vars.seriesId,
        _reading_status: null,
        _notify_mode: vars.notifyMode,
        _mark_seen_chapter: null,
      });

      if (rpcRes.error) {
        const { error } = await (supabase.from("user_library") as any).upsert(
          {
            user_id: user.id,
            series_id: vars.seriesId,
            notify_mode: vars.notifyMode,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,series_id" }
        );
        if (error) throw error;
      }
      return vars;
    },
    onMutate: async (vars) => {
      setMutationError(null);
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData<UnifiedLibraryItem[]>(queryKey);

      qc.setQueryData<UnifiedLibraryItem[]>(queryKey, (old = []) =>
        old.map((item) =>
          item.seriesId === vars.seriesId
            ? {
                ...item,
                notifyMode: vars.notifyMode,
                shelfStatus: item.shelfStatus ?? "plan_to_read",
              }
            : item
        )
      );

      return { previous };
    },
    onError: (err: any, vars, ctx) => {
      if (ctx?.previous !== undefined) {
        qc.setQueryData(queryKey, ctx.previous);
      }
      setMutationError({
        message: `Could not save release alert preference for "${vars.title || vars.slug}" (${err?.message || "network interrupted"}). Changes were rolled back.`,
        actionLabel: "Retry alert setting",
        retry: () => updateNotifyMutation.mutate(vars),
      });
    },
    onSettled: (_data, _err, vars) => {
      invalidateRelated(vars.slug, vars.seriesId);
    },
  });

  // 4. Optimistic Clear Series Reading Position (preserves verified progression & Qi!)
  const clearProgressMutation = useMutation({
    mutationFn: async (vars: { seriesId: string; slug: string; title?: string }) => {
      clearLocalSeriesReadingPosition(vars.slug, user?.id ?? "guest");
      if (user?.id && isSupabaseConfigured()) {
        const { error } = await supabase
          .from("reading_history")
          .delete()
          .eq("user_id", user.id)
          .eq("series_id", vars.seriesId);
        if (error) throw error;
      }
      return vars;
    },
    onMutate: async (vars) => {
      setMutationError(null);
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData<UnifiedLibraryItem[]>(queryKey);

      qc.setQueryData<UnifiedLibraryItem[]>(queryKey, (old = []) =>
        old
          .map((item) =>
            item.seriesId === vars.seriesId
              ? {
                  ...item,
                  lastRead: null,
                  resumeTarget: item.earliestChapter
                    ? {
                        mode: "start_first" as const,
                        chapterId: item.earliestChapter.id,
                        chapterSlug: item.earliestChapter.slug,
                        chapterNumber: item.earliestChapter.number,
                        pageIndex: 0,
                        pageCount: null,
                        scrollRatio: 0,
                        progress: 0,
                      }
                    : null,
                }
              : item
          )
          .filter((item) => Boolean(item.shelfStatus || item.isFavorite || item.lastRead))
      );

      return { previous };
    },
    onError: (err: any, vars, ctx) => {
      if (ctx?.previous !== undefined) {
        qc.setQueryData(queryKey, ctx.previous);
      }
      setMutationError({
        message: `Could not clear resume history for "${vars.title || vars.slug}" (${err?.message || "network interrupted"}).`,
        actionLabel: "Retry",
        retry: () => clearProgressMutation.mutate(vars),
      });
    },
    onSettled: (_data, _err, vars) => {
      invalidateRelated(vars.slug, vars.seriesId);
    },
  });

  return {
    items,
    continueReading,
    counts,
    isGuest: !user,
    userId: user?.id ?? null,
    isLoading: authLoading || libraryQ.isLoading,
    queryError: libraryQ.error instanceof Error ? libraryQ.error.message : null,
    mutationError,
    clearMutationError: () => setMutationError(null),
    refetch: libraryQ.refetch,
    updateShelf: updateShelfMutation.mutate,
    updateShelfAsync: updateShelfMutation.mutateAsync,
    isUpdatingShelf: updateShelfMutation.isPending,
    toggleFavorite: toggleFavoriteMutation.mutate,
    updateNotifyMode: updateNotifyMutation.mutate,
    clearSeriesProgress: clearProgressMutation.mutate,
  };
}
