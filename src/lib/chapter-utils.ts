export function slugifyChapterPart(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Unique slug per series; includes scanlation group when set (does NOT include chapter title). */
export function buildChapterSlug(
  chapterNumber: number,
  options?: { title?: string | null; scanlationGroup?: string | null }
): string {
  const num = String(chapterNumber);
  let slug = `chapter-${num}`;
  const group = options?.scanlationGroup?.trim();
  if (group) {
    slug += `-${slugifyChapterPart(group)}`;
  }
  return slug;
}

/**
 * Normalizes any chapter slug, chapter record, or chapter number into the clean format:
 * `chapter-${chapterNumber}` (preserving explicit multi-group suffixes only when stored in `chapter.slug`).
 * Strips out arbitrary chapter title names from URL slugs without inventing phantom group suffixes.
 */
export function getCleanChapterSlug(
  chapter:
    | {
        chapter_number?: number | string | null;
        chapterNumber?: number | string | null;
        slug?: string | null;
        scanlation_group?: string | null;
        scanlationGroup?: string | null;
      }
    | string
    | number
): string {
  if (typeof chapter === "number") {
    return `chapter-${chapter}`;
  }
  if (typeof chapter === "string") {
    const trimmed = chapter.trim();
    const match = trimmed.match(/^(chapter-[0-9]+(?:\.[0-9]+)?)(?:-.*)?$/i);
    if (match) {
      return match[1].toLowerCase();
    }
    const numMatch = trimmed.match(/^([0-9]+(?:\.[0-9]+)?)$/);
    if (numMatch) {
      return `chapter-${numMatch[1]}`;
    }
    return trimmed;
  }

  const num = chapter.chapter_number ?? chapter.chapterNumber;
  const rawSlug = typeof chapter.slug === "string" ? chapter.slug.trim().toLowerCase() : "";
  const group = (chapter.scanlation_group ?? chapter.scanlationGroup ?? "").trim();

  if (rawSlug) {
    // 1. Exact clean canonical slug in DB (e.g. "chapter-181", "chapter-12.5", "chapter-12-5")
    if (/^chapter-[0-9]+(?:[.-][0-9]+)?$/i.test(rawSlug)) {
      return rawSlug;
    }
    // 2. Explicit multi-group slug stored in DB (e.g. "chapter-181-asura-scans")
    if (num != null && !isNaN(Number(num)) && group) {
      const groupSlug = buildChapterSlug(Number(num), { scanlationGroup: group }).toLowerCase();
      if (rawSlug === groupSlug) {
        return rawSlug;
      }
    }
    // 3. Strip trailing title words (e.g. "chapter-181-arise-from-shadows" -> "chapter-181")
    const match = rawSlug.match(/^(chapter-[0-9]+(?:\.[0-9]+)?)(?:-.*)?$/i);
    if (match) {
      return match[1].toLowerCase();
    }
    return rawSlug;
  }

  if (num != null && !isNaN(Number(num))) {
    return `chapter-${Number(num)}`;
  }

  return "chapter-1";
}

export const SCANLATION_GROUP_NONE = "__none__";
export const SCANLATION_GROUP_NEW = "__new__";

export function resolveScanlationGroup(
  selectValue: string,
  newGroupName: string
): string | null {
  if (selectValue === SCANLATION_GROUP_NONE) return null;
  if (selectValue === SCANLATION_GROUP_NEW) {
    const trimmed = newGroupName.trim();
    return trimmed || null;
  }
  return selectValue.trim() || null;
}

export function scanlationGroupToSelectValue(
  group: string | null | undefined,
  knownGroups: string[]
): { selectValue: string; newGroupName: string } {
  if (!group?.trim()) {
    return { selectValue: SCANLATION_GROUP_NONE, newGroupName: "" };
  }
  if (knownGroups.includes(group)) {
    return { selectValue: group, newGroupName: "" };
  }
  return { selectValue: SCANLATION_GROUP_NEW, newGroupName: group };
}

/**
 * Resolves chapter image URLs, routing hotlink-protected sources (e.g. wowpic1.store / comix.to)
 * through our safe server-side image proxy with appropriate Referer headers.
 */
export function resolveChapterImageUrl(url: string | null | undefined): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";

  // If already proxied, return as-is
  if (trimmed.startsWith("/api/proxy/image")) {
    return trimmed;
  }

  // Detect hotlink-protected CDNs that block foreign referrers or require comix.to referer
  if (
    trimmed.includes("wowpic1.store") ||
    trimmed.includes("wowpic") ||
    (trimmed.includes("comix.to") && !trimmed.includes("static.comix.to"))
  ) {
    return `/api/proxy/image?url=${encodeURIComponent(trimmed)}`;
  }

  return trimmed;
}
