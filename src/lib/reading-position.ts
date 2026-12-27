import { getCleanChapterSlug } from "./chapter-utils";

export interface ReadingPosition {
  chapterId: string;
  chapterSlug: string;
  chapterNumber: number;
  chapterTitle?: string | null;
  seriesSlug: string;
  seriesId?: string;
  seriesTitle?: string;
  seriesCoverUrl?: string | null;
  seriesType?: string | null;
  pageIndex: number;
  pageCount?: number | null;
  scrollRatio: number;
  scrollTop: number;
  progress?: number;
  timestamp: number;
}

export interface LastReadSeriesRecord {
  slug: string;
  chapter_number: number;
  chapter_title?: string | null;
  chapter_id?: string;
  series_id?: string;
  series_slug?: string;
  series_title?: string;
  series_cover_url?: string | null;
  series_type?: string | null;
  page_index?: number;
  page_count?: number | null;
  scroll_ratio?: number;
  progress?: number;
  timestamp: number;
}

const POSITION_PREFIX = "vnr-reading-pos-";
const LAST_READ_PREFIX = "vnr-last-read-";
export const READING_POSITION_SYNC_EVENT = "mommyscans-read-sync";

export function saveChapterReadingPosition(
  pos: Omit<ReadingPosition, "timestamp"> & { timestamp?: number },
  reader = "guest"
) {
  if (typeof window === "undefined" || !pos.chapterId) return;
  try {
    const cleanSlug = getCleanChapterSlug(pos.chapterSlug) || pos.chapterSlug;
    const now = typeof pos.timestamp === "number" && pos.timestamp > 0 ? pos.timestamp : Date.now();
    const safePageIdx = Math.max(0, Math.floor(Number(pos.pageIndex || 0)));
    const safePageCount =
      pos.pageCount != null && Number(pos.pageCount) > 0
        ? Math.floor(Number(pos.pageCount))
        : null;
    const safeRatio = Math.max(0, Math.min(1, Number(pos.scrollRatio || 0)));
    const computedProgress =
      pos.progress != null && Number.isFinite(Number(pos.progress))
        ? Math.max(0, Math.min(100, Math.round(Number(pos.progress))))
        : safePageCount && safePageCount > 1
          ? Math.max(
              Math.round(safeRatio * 100),
              Math.min(100, Math.round(((safePageIdx + 1) / safePageCount) * 100))
            )
          : Math.round(safeRatio * 100);

    const payload: ReadingPosition = {
      ...pos,
      chapterSlug: cleanSlug,
      pageIndex: safePageIdx,
      pageCount: safePageCount,
      scrollRatio: safeRatio,
      progress: computedProgress,
      timestamp: now,
    };

    localStorage.setItem(`${POSITION_PREFIX}${reader}:${pos.chapterId}`, JSON.stringify(payload));

    if (pos.seriesSlug) {
      const seriesPayload: LastReadSeriesRecord = {
        slug: cleanSlug,
        chapter_number: Number(pos.chapterNumber),
        chapter_title: pos.chapterTitle ?? null,
        chapter_id: pos.chapterId,
        series_id: pos.seriesId,
        series_slug: pos.seriesSlug,
        series_title: pos.seriesTitle,
        series_cover_url: pos.seriesCoverUrl ?? null,
        series_type: pos.seriesType ?? null,
        page_index: safePageIdx,
        page_count: safePageCount,
        scroll_ratio: safeRatio,
        progress: computedProgress,
        timestamp: now,
      };
      localStorage.setItem(
        `${LAST_READ_PREFIX}${reader}:${pos.seriesSlug}`,
        JSON.stringify(seriesPayload)
      );
    }

    window.dispatchEvent(new Event(READING_POSITION_SYNC_EVENT));
  } catch (err) {
    console.warn("Failed to save reading position to localStorage:", err);
  }
}

export function getChapterReadingPosition(
  chapterId: string,
  reader = "guest"
): ReadingPosition | null {
  if (typeof window === "undefined" || !chapterId) return null;
  try {
    const raw = localStorage.getItem(`${POSITION_PREFIX}${reader}:${chapterId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ReadingPosition;
  } catch {
    return null;
  }
}

export function getLastReadChapter(
  seriesSlug: string,
  reader = "guest"
): LastReadSeriesRecord | null {
  if (typeof window === "undefined" || !seriesSlug) return null;
  try {
    const modern = localStorage.getItem(`${LAST_READ_PREFIX}${reader}:${seriesSlug}`);
    if (modern) return JSON.parse(modern) as LastReadSeriesRecord;
    return null;
  } catch {
    return null;
  }
}

export function listAllLocalLastRead(reader = "guest"): LastReadSeriesRecord[] {
  if (typeof window === "undefined") return [];
  const prefix = `${LAST_READ_PREFIX}${reader}:`;
  const results: LastReadSeriesRecord[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const seriesSlug = key.slice(prefix.length);
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as LastReadSeriesRecord;
      if (parsed && parsed.slug) {
        results.push({
          ...parsed,
          series_slug: parsed.series_slug || seriesSlug,
          timestamp: Number(parsed.timestamp || 0),
        });
      }
    }
  } catch {}
  return results.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export function clearLocalSeriesReadingPosition(seriesSlug: string, reader = "guest") {
  if (typeof window === "undefined" || !seriesSlug) return;
  try {
    const existing = getLastReadChapter(seriesSlug, reader);
    localStorage.removeItem(`${LAST_READ_PREFIX}${reader}:${seriesSlug}`);
    if (existing?.chapter_id) {
      localStorage.removeItem(`${POSITION_PREFIX}${reader}:${existing.chapter_id}`);
    }
    const posPrefix = `${POSITION_PREFIX}${reader}:`;
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(posPrefix)) continue;
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || "{}") as ReadingPosition;
        if (parsed.seriesSlug === seriesSlug) toRemove.push(key);
      } catch {}
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
    window.dispatchEvent(new Event(READING_POSITION_SYNC_EVENT));
  } catch {}
}

/**
 * Deterministically picks the freshest reading position across local device storage
 * and canonical cloud reading_history so multi-device handoffs never lose page position.
 */
export function resolveFreshestReadingPosition(
  localPos: ReadingPosition | null,
  cloudPos: {
    chapterId: string;
    chapterSlug: string;
    chapterNumber: number;
    seriesSlug: string;
    pageIndex?: number | null;
    pageCount?: number | null;
    scrollRatio?: number | null;
    progress?: number | null;
    updatedAt?: string | null;
  } | null
): {
  source: "local" | "cloud";
  pageIndex: number;
  pageCount: number | null;
  scrollRatio: number;
  scrollTop: number;
  progress: number;
  timestamp: number;
} | null {
  const localTs = localPos?.timestamp ? Number(localPos.timestamp) : 0;
  const cloudTs = cloudPos?.updatedAt ? Date.parse(cloudPos.updatedAt) : 0;

  if (!localPos && !cloudPos) return null;

  if (cloudPos && (!localPos || (Number.isFinite(cloudTs) && cloudTs > localTs + 1500))) {
    const pIdx = Math.max(0, Number(cloudPos.pageIndex ?? 0));
    const pCount = cloudPos.pageCount != null && Number(cloudPos.pageCount) > 0 ? Number(cloudPos.pageCount) : null;
    const ratio =
      cloudPos.scrollRatio != null && Number(cloudPos.scrollRatio) > 0
        ? Math.max(0, Math.min(1, Number(cloudPos.scrollRatio)))
        : cloudPos.progress != null && Number(cloudPos.progress) > 0
          ? Math.max(0, Math.min(1, Number(cloudPos.progress) / 100))
          : 0;
    const prog =
      cloudPos.progress != null
        ? Math.max(0, Math.min(100, Math.round(Number(cloudPos.progress))))
        : Math.round(ratio * 100);
    return {
      source: "cloud",
      pageIndex: pIdx,
      pageCount: pCount,
      scrollRatio: ratio,
      scrollTop: 0,
      progress: prog,
      timestamp: Number.isFinite(cloudTs) ? cloudTs : Date.now(),
    };
  }

  const ratio = Math.max(0, Math.min(1, Number(localPos!.scrollRatio || 0)));
  const pCount =
    localPos!.pageCount != null && Number(localPos!.pageCount) > 0
      ? Number(localPos!.pageCount)
      : null;
  const pIdx = Math.max(0, Number(localPos!.pageIndex || 0));
  const prog =
    localPos!.progress != null
      ? Math.max(0, Math.min(100, Math.round(Number(localPos!.progress))))
      : pCount && pCount > 1
        ? Math.max(Math.round(ratio * 100), Math.min(100, Math.round(((pIdx + 1) / pCount) * 100)))
        : Math.round(ratio * 100);

  return {
    source: "local",
    pageIndex: pIdx,
    pageCount: pCount,
    scrollRatio: ratio,
    scrollTop: Math.max(0, Number(localPos!.scrollTop || 0)),
    progress: prog,
    timestamp: localTs,
  };
}
