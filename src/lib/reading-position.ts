import { getCleanChapterSlug } from "./chapter-utils";

export interface ReadingPosition {
  chapterId: string;
  chapterSlug: string;
  chapterNumber: number;
  seriesSlug: string;
  seriesId?: string;
  pageIndex: number;
  scrollRatio: number;
  scrollTop: number;
  timestamp: number;
}

const POSITION_PREFIX = "vnr-reading-pos-";
const LAST_READ_PREFIX = "vnr-last-read-";

export function saveChapterReadingPosition(
  pos: Omit<ReadingPosition, "timestamp">,
  reader = "guest",
) {
  if (typeof window === "undefined") return;
  try {
    const cleanSlug = getCleanChapterSlug(pos.chapterSlug) || pos.chapterSlug;
    const payload: ReadingPosition = {
      ...pos,
      chapterSlug: cleanSlug,
      timestamp: Date.now(),
    };

    // Save per chapter position
    localStorage.setItem(`${POSITION_PREFIX}${reader}:${pos.chapterId}`, JSON.stringify(payload));

    // Save per series last read chapter
    if (pos.seriesSlug) {
      localStorage.setItem(
        `${LAST_READ_PREFIX}${reader}:${pos.seriesSlug}`,
        JSON.stringify({
          slug: cleanSlug,
          chapter_number: pos.chapterNumber,
          chapter_id: pos.chapterId,
          page_index: pos.pageIndex,
          scroll_ratio: pos.scrollRatio,
          timestamp: Date.now(),
        }),
      );
    }
  } catch (err) {
    console.warn("Failed to save reading position to localStorage:", err);
  }
}

export function getChapterReadingPosition(
  chapterId: string,
  reader = "guest",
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
  reader = "guest",
): {
  slug: string;
  chapter_number: number;
  chapter_id?: string;
  page_index?: number;
  scroll_ratio?: number;
} | null {
  if (typeof window === "undefined" || !seriesSlug) return null;
  try {
    const modern = localStorage.getItem(`${LAST_READ_PREFIX}${reader}:${seriesSlug}`);
    if (modern) return JSON.parse(modern);

    return null;
  } catch {
    return null;
  }
}
