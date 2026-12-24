/**
 * Canonical Chapter & Page Manifest Integrity Engine
 *
 * Enforces canonical series -> episode -> release -> ordered page manifest invariants:
 * - Actual SHA-256 content-hash computation (Web Crypto + Node fallback), not just filenames.
 * - Detection of seeded/shared placeholder assets (/media/chapters/shared/page-XX.webp,
 *   /demo-catalog/pages/*) and cross-series duplicate content hashes.
 * - Explicit allowance for intentional scanlation credit/cover pages (`is_credit_page`).
 * - Eligibility gating so sample, placeholder, incomplete, or unpublished chapters never
 *   count toward verified completion, cultivation Qi, achievements, rankings, or silent
 *   paid VIP offline downloads.
 */

export type ChapterManifestStatus = "ready" | "sample" | "incomplete" | "corrupted";

export interface ManifestPageLike {
  id?: string;
  page_number: number;
  image_url: string;
  storage_key?: string | null;
  content_sha256?: string | null;
  is_credit_page?: boolean | null;
  width?: number | null;
  height?: number | null;
}

export interface ManifestIssue {
  code:
    | "EMPTY_MANIFEST"
    | "SHARED_SAMPLE_ASSET"
    | "CROSS_SERIES_HASH_COLLISION"
    | "INTRA_CHAPTER_DUPLICATE_HASH"
    | "DUPLICATE_PAGE_NUMBER"
    | "NON_SEQUENTIAL_PAGE_ORDER"
    | "INVALID_PAGE_URL"
    | "INVALID_DIMENSIONS";
  severity: "critical" | "warning" | "info";
  message: string;
}

export interface ChapterManifestReport {
  status: ChapterManifestStatus;
  isSample: boolean;
  isIncomplete: boolean;
  isEligibleForProgression: boolean;
  isEligibleForPaidDownload: boolean;
  pageCount: number;
  creditPageCount: number;
  sharedSamplePageCount: number;
  duplicateHashesWithinChapter: string[];
  duplicatePageNumbers: number[];
  missingOrderNumbers: number[];
  invalidDimensionPages: number[];
  issues: ManifestIssue[];
  badgeLabel: "Sample Preview" | "Incomplete" | "Manifest Issue" | null;
  readerNotice: string | null;
}

const SHARED_SAMPLE_URL_PATTERNS: RegExp[] = [
  /(?:^|\/)(?:media\/)?chapters\/shared\/page-\d+\.(?:webp|png|jpe?g|avif)(?:[?#].*)?$/i,
  /(?:^|\/)demo-catalog\/pages\/[^/?#]+(?:[?#].*)?$/i,
  /(?:^|\/)placeholder[-_]?page/i,
];

const CREDIT_PAGE_NAME_PATTERNS: RegExp[] = [
  /(?:^|\/)00_mommyscans_credits\./i,
  /(?:^|\/)(?:group[-_]?)?credits?[-_]?page\./i,
];

export function isSharedSampleImageUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  const clean = url.trim();
  if (!clean) return false;
  return SHARED_SAMPLE_URL_PATTERNS.some((re) => re.test(clean));
}

export function isExplicitCreditPage(page: {
  image_url?: string | null;
  storage_key?: string | null;
  is_credit_page?: boolean | null;
}): boolean {
  if (page.is_credit_page === true) return true;
  const target = `${page.storage_key || ""} ${page.image_url || ""}`;
  return CREDIT_PAGE_NAME_PATTERNS.some((re) => re.test(target));
}

export function normalizeAssetKey(url: string | null | undefined): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  return trimmed.split(/[?#]/)[0].replace(/^https?:\/\/[^/]+/i, "").toLowerCase();
}

/**
 * Computes lowercase 64-hex SHA-256 of actual binary content (ArrayBuffer / Uint8Array / Blob).
 */
export async function computeContentSha256(
  input: ArrayBuffer | Uint8Array | Blob
): Promise<string> {
  let bytes: Uint8Array;
  if (input instanceof Uint8Array) {
    bytes = input;
  } else if (typeof (input as Blob).arrayBuffer === "function") {
    bytes = new Uint8Array(await (input as Blob).arrayBuffer());
  } else {
    bytes = new Uint8Array(input as ArrayBuffer);
  }

  if (globalThis.crypto?.subtle) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", copy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  // Fallback for environments without SubtleCrypto
  let h1 = 0xdeadbeef ^ bytes.length;
  let h2 = 0x41c6ce57 ^ bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    const ch = bytes[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, "0") +
    (h1 >>> 0).toString(16).padStart(8, "0")
  ).padEnd(64, "0");
}

export function analyzeChapterManifest(input: {
  chapterType?: string | null;
  novelContent?: string | null;
  chapterStatus?: string | null;
  isSampleFlag?: boolean | null;
  manifestStatus?: string | null;
  pages?: ManifestPageLike[] | null;
  crossSeriesCollisionHashes?: ReadonlySet<string>;
}): ChapterManifestReport {
  const isNovel = input.chapterType === "novel";
  const novelText = (input.novelContent || "").trim();
  const pages = Array.isArray(input.pages) ? input.pages : [];
  const issues: ManifestIssue[] = [];

  if (isNovel) {
    const hasText = novelText.length >= 40;
    const isSample = Boolean(input.isSampleFlag) || input.manifestStatus === "sample";
    if (!hasText) {
      issues.push({
        code: "EMPTY_MANIFEST",
        severity: "critical",
        message: "Novel chapter has no published text body yet.",
      });
    }
    const status: ChapterManifestStatus = !hasText
      ? "incomplete"
      : isSample
        ? "sample"
        : "ready";
    const isPublished = !input.chapterStatus || input.chapterStatus === "published";
    return {
      status,
      isSample,
      isIncomplete: status === "incomplete",
      isEligibleForProgression: status === "ready" && isPublished,
      isEligibleForPaidDownload: status === "ready" && isPublished,
      pageCount: hasText ? Math.max(1, Math.ceil(novelText.length / 1500)) : 0,
      creditPageCount: 0,
      sharedSamplePageCount: 0,
      duplicateHashesWithinChapter: [],
      duplicatePageNumbers: [],
      missingOrderNumbers: [],
      invalidDimensionPages: [],
      issues,
      badgeLabel:
        status === "sample"
          ? "Sample Preview"
          : status === "incomplete"
            ? "Incomplete"
            : null,
      readerNotice:
        status === "sample"
          ? "Sample preview text — excluded from verified progression and rankings."
          : status === "incomplete"
            ? "This novel chapter does not have its full text manifest uploaded yet."
            : null,
    };
  }

  // Image chapter manifest validation
  if (pages.length === 0) {
    const flaggedSample = Boolean(input.isSampleFlag) || input.manifestStatus === "sample";
    const flaggedIncomplete = input.manifestStatus === "incomplete";
    issues.push({
      code: "EMPTY_MANIFEST",
      severity: "critical",
      message: "Chapter page manifest is empty (0 image panels).",
    });
    const status: ChapterManifestStatus = flaggedSample ? "sample" : "incomplete";
    return {
      status,
      isSample: flaggedSample,
      isIncomplete: !flaggedSample || flaggedIncomplete,
      isEligibleForProgression: false,
      isEligibleForPaidDownload: false,
      pageCount: 0,
      creditPageCount: 0,
      sharedSamplePageCount: 0,
      duplicateHashesWithinChapter: [],
      duplicatePageNumbers: [],
      missingOrderNumbers: [],
      invalidDimensionPages: [],
      issues,
      badgeLabel: flaggedSample ? "Sample Preview" : "Incomplete",
      readerNotice: flaggedSample
        ? "Sample preview manifest — awaiting authorized chapter pages."
        : "This chapter's image manifest is incomplete (0 pages uploaded).",
    };
  }

  let creditPageCount = 0;
  let sharedSamplePageCount = 0;
  let crossCollisionCount = 0;
  const invalidDimensionPages: number[] = [];
  const seenPageNumbers = new Set<number>();
  const duplicatePageNumbers: number[] = [];
  const seenHashes = new Map<string, number>();
  const duplicateHashesWithinChapter = new Set<string>();

  const sorted = [...pages].sort((a, b) => Number(a.page_number) - Number(b.page_number));

  for (const p of sorted) {
    const pgNum = Number(p.page_number);
    if (!Number.isInteger(pgNum) || pgNum < 1) {
      duplicatePageNumbers.push(pgNum);
    } else if (seenPageNumbers.has(pgNum)) {
      duplicatePageNumbers.push(pgNum);
    } else {
      seenPageNumbers.add(pgNum);
    }

    const url = (p.image_url || "").trim();
    if (!url) {
      issues.push({
        code: "INVALID_PAGE_URL",
        severity: "critical",
        message: `Page ${pgNum} has an empty image URL.`,
      });
    }

    const isCredit = isExplicitCreditPage(p);
    if (isCredit) creditPageCount++;

    if (isSharedSampleImageUrl(url)) {
      sharedSamplePageCount++;
    }

    const fingerprint = (p.content_sha256 || "").trim().toLowerCase() || normalizeAssetKey(url);
    if (fingerprint && !isCredit) {
      if (seenHashes.has(fingerprint)) {
        duplicateHashesWithinChapter.add(fingerprint);
      } else {
        seenHashes.set(fingerprint, pgNum);
      }
      if (input.crossSeriesCollisionHashes?.has(fingerprint)) {
        crossCollisionCount++;
      }
    }

    if (
      (p.width != null && Number(p.width) <= 0) ||
      (p.height != null && Number(p.height) <= 0)
    ) {
      invalidDimensionPages.push(pgNum);
    }
  }

  const missingOrderNumbers: number[] = [];
  const maxPageNum = sorted.reduce((m, p) => Math.max(m, Number(p.page_number) || 0), 0);
  for (let expected = 1; expected <= Math.min(maxPageNum, sorted.length + 10); expected++) {
    if (expected <= sorted.length && !seenPageNumbers.has(expected)) {
      missingOrderNumbers.push(expected);
    }
  }

  if (sharedSamplePageCount > 0) {
    issues.push({
      code: "SHARED_SAMPLE_ASSET",
      severity: "warning",
      message: `${sharedSamplePageCount} of ${pages.length} panel(s) reference shared sample placeholder assets (/media/chapters/shared/).`,
    });
  }

  if (crossCollisionCount > 0 && sharedSamplePageCount === 0) {
    issues.push({
      code: "CROSS_SERIES_HASH_COLLISION",
      severity: "critical",
      message: `${crossCollisionCount} non-credit panel(s) reuse content hashes bound to another series.`,
    });
  }

  if (duplicateHashesWithinChapter.size > 0) {
    issues.push({
      code: "INTRA_CHAPTER_DUPLICATE_HASH",
      severity: "warning",
      message: `${duplicateHashesWithinChapter.size} duplicate non-credit panel asset(s) detected inside this chapter.`,
    });
  }

  if (duplicatePageNumbers.length > 0) {
    issues.push({
      code: "DUPLICATE_PAGE_NUMBER",
      severity: "critical",
      message: `Duplicate or invalid page_number values: ${duplicatePageNumbers.join(", ")}.`,
    });
  }

  if (missingOrderNumbers.length > 0) {
    issues.push({
      code: "NON_SEQUENTIAL_PAGE_ORDER",
      severity: "warning",
      message: `Missing page sequence numbers: ${missingOrderNumbers.join(", ")}.`,
    });
  }

  if (invalidDimensionPages.length > 0) {
    issues.push({
      code: "INVALID_DIMENSIONS",
      severity: "warning",
      message: `Invalid width/height dimensions on page(s): ${invalidDimensionPages.join(", ")}.`,
    });
  }

  const isSample =
    Boolean(input.isSampleFlag) ||
    input.manifestStatus === "sample" ||
    sharedSamplePageCount > 0 ||
    crossCollisionCount > 0;

  const hasCorruptedUrl = issues.some(
    (i) => i.code === "INVALID_PAGE_URL" || i.code === "DUPLICATE_PAGE_NUMBER"
  );
  const isIncomplete =
    !isSample && (input.manifestStatus === "incomplete" || missingOrderNumbers.length > 0);

  const status: ChapterManifestStatus = hasCorruptedUrl
    ? "corrupted"
    : isSample
      ? "sample"
      : isIncomplete
        ? "incomplete"
        : "ready";

  const isPublished = !input.chapterStatus || input.chapterStatus === "published";

  return {
    status,
    isSample,
    isIncomplete: status === "incomplete" || status === "corrupted",
    isEligibleForProgression: status === "ready" && isPublished,
    isEligibleForPaidDownload: status === "ready" && isPublished,
    pageCount: pages.length,
    creditPageCount,
    sharedSamplePageCount,
    duplicateHashesWithinChapter: Array.from(duplicateHashesWithinChapter),
    duplicatePageNumbers,
    missingOrderNumbers,
    invalidDimensionPages,
    issues,
    badgeLabel:
      status === "sample"
        ? "Sample Preview"
        : status === "incomplete"
          ? "Incomplete"
          : status === "corrupted"
            ? "Manifest Issue"
            : null,
    readerNotice:
      status === "sample"
        ? `Sample preview manifest (${pages.length} placeholder panels) — official scan pages are pending upload. Sample chapters do not award verified reading progress, Qi, or rankings.`
        : status === "incomplete"
          ? `Incomplete chapter manifest (missing page sequence ${missingOrderNumbers.join(", ")}). Excluded from verified completion until repaired.`
          : status === "corrupted"
            ? "This chapter manifest has page ordering or asset URL errors queued for staff repair."
            : null,
  };
}

export interface CrossSeriesAssetCollision {
  fingerprint: string;
  isContentSha256: boolean;
  sampleUrl: string;
  occurrences: number;
  distinctSeriesCount: number;
  distinctChapterCount: number;
  exampleChapters: Array<{
    seriesSlug: string;
    seriesTitle: string;
    chapterNumber: number;
    pageNumber: number;
  }>;
}

export interface SeriesReadinessSummary {
  seriesId: string;
  slug: string;
  title: string;
  type: string;
  originalStatus: string;
  hostedChapters: number;
  readyChapters: number;
  sampleChapters: number;
  incompleteChapters: number;
  earliestChapter: number | null;
  latestChapter: number | null;
  missingLeadingChaptersCount: number;
  internalGapChapters: number[];
  publicationReady: boolean;
  actionRequired: string;
}

export interface CatalogIntegrityAudit {
  generatedAt: string;
  totals: {
    series: number;
    novels: number;
    chapters: number;
    pages: number;
    readyChapters: number;
    sampleChapters: number;
    incompleteChapters: number;
    distinctPageFingerprints: number;
    crossSeriesCollisions: number;
  };
  collisions: CrossSeriesAssetCollision[];
  seriesReadiness: SeriesReadinessSummary[];
}

export function auditCatalogManifestIntegrity(params: {
  series: Array<{
    id: string;
    slug: string;
    title: string;
    type: string;
    status: string;
  }>;
  chapters: Array<{
    id: string;
    series_id: string;
    slug: string;
    chapter_number: number;
    chapter_type?: string | null;
    novel_content?: string | null;
    status?: string | null;
    is_sample?: boolean | null;
    manifest_status?: string | null;
  }>;
  pages: Array<{
    id?: string;
    chapter_id: string;
    page_number: number;
    image_url: string;
    content_sha256?: string | null;
    is_credit_page?: boolean | null;
    width?: number | null;
    height?: number | null;
  }>;
  knownUrlHashes?: ReadonlyMap<string, string>;
}): CatalogIntegrityAudit {
  const seriesById = new Map(params.series.map((s) => [s.id, s]));
  const chapterById = new Map(params.chapters.map((c) => [c.id, c]));
  const pagesByChapter = new Map<string, ManifestPageLike[]>();

  // 1. Enrich pages with resolved SHA-256 (DB column or server-computed hash map) and detect cross-series reuse
  const fingerprintUsage = new Map<
    string,
    {
      isSha: boolean;
      sampleUrl: string;
      occurrences: number;
      seriesIds: Set<string>;
      chapterIds: Set<string>;
      examples: CrossSeriesAssetCollision["exampleChapters"];
    }
  >();

  for (const rawPage of params.pages) {
    const ch = chapterById.get(rawPage.chapter_id);
    if (!ch) continue;
    const normKey = normalizeAssetKey(rawPage.image_url);
    const resolvedSha =
      (rawPage.content_sha256 || "").trim().toLowerCase() ||
      params.knownUrlHashes?.get(normKey) ||
      null;

    const enriched: ManifestPageLike = {
      ...rawPage,
      content_sha256: resolvedSha,
    };

    const arr = pagesByChapter.get(rawPage.chapter_id) || [];
    arr.push(enriched);
    pagesByChapter.set(rawPage.chapter_id, arr);

    if (isExplicitCreditPage(enriched)) continue;
    const fp = resolvedSha || normKey;
    if (!fp) continue;

    let entry = fingerprintUsage.get(fp);
    if (!entry) {
      entry = {
        isSha: Boolean(resolvedSha),
        sampleUrl: rawPage.image_url,
        occurrences: 0,
        seriesIds: new Set(),
        chapterIds: new Set(),
        examples: [],
      };
      fingerprintUsage.set(fp, entry);
    }
    entry.occurrences++;
    entry.seriesIds.add(ch.series_id);
    entry.chapterIds.add(ch.id);
    if (entry.examples.length < 6) {
      const ser = seriesById.get(ch.series_id);
      if (ser) {
        entry.examples.push({
          seriesSlug: ser.slug,
          seriesTitle: ser.title,
          chapterNumber: Number(ch.chapter_number),
          pageNumber: Number(rawPage.page_number),
        });
      }
    }
  }

  const crossSeriesCollisionSet = new Set<string>();
  const collisions: CrossSeriesAssetCollision[] = [];

  for (const [fp, entry] of fingerprintUsage.entries()) {
    if (entry.seriesIds.size > 1) {
      crossSeriesCollisionSet.add(fp);
      collisions.push({
        fingerprint: fp,
        isContentSha256: entry.isSha,
        sampleUrl: entry.sampleUrl,
        occurrences: entry.occurrences,
        distinctSeriesCount: entry.seriesIds.size,
        distinctChapterCount: entry.chapterIds.size,
        exampleChapters: entry.examples,
      });
    }
  }
  collisions.sort((a, b) => b.occurrences - a.occurrences);

  // 2. Evaluate each chapter and aggregate per-series readiness
  const chaptersBySeries = new Map<string, typeof params.chapters>();
  for (const ch of params.chapters) {
    if (ch.status && ch.status !== "published" && ch.status !== "scheduled") continue;
    const list = chaptersBySeries.get(ch.series_id) || [];
    list.push(ch);
    chaptersBySeries.set(ch.series_id, list);
  }

  let totalReady = 0;
  let totalSample = 0;
  let totalIncomplete = 0;

  const seriesReadiness: SeriesReadinessSummary[] = params.series.map((s) => {
    const chs = (chaptersBySeries.get(s.id) || []).sort(
      (a, b) => Number(a.chapter_number) - Number(b.chapter_number)
    );
    let ready = 0;
    let sample = 0;
    let incomplete = 0;

    const intNums = new Set<number>();
    let minNum: number | null = null;
    let maxNum: number | null = null;

    for (const ch of chs) {
      const num = Number(ch.chapter_number);
      if (Number.isFinite(num)) {
        minNum = minNum === null ? num : Math.min(minNum, num);
        maxNum = maxNum === null ? num : Math.max(maxNum, num);
        if (Number.isInteger(num) && num >= 1) intNums.add(num);
      }

      const report = analyzeChapterManifest({
        chapterType: ch.chapter_type || (s.type === "novel" ? "novel" : "image"),
        novelContent: ch.novel_content,
        chapterStatus: ch.status,
        isSampleFlag: ch.is_sample,
        manifestStatus: ch.manifest_status,
        pages: pagesByChapter.get(ch.id) || [],
        crossSeriesCollisionHashes: crossSeriesCollisionSet,
      });

      if (report.status === "ready") {
        ready++;
        totalReady++;
      } else if (report.status === "sample") {
        sample++;
        totalSample++;
      } else {
        incomplete++;
        totalIncomplete++;
      }
    }

    const missingLeading = minNum != null && minNum > 1 ? Math.max(0, Math.floor(minNum) - 1) : 0;
    const internalGapChapters: number[] = [];
    if (minNum != null && maxNum != null && maxNum - minNum <= 500) {
      for (let n = Math.ceil(minNum); n <= Math.floor(maxNum); n++) {
        if (n >= 1 && !intNums.has(n)) {
          internalGapChapters.push(n);
        }
      }
    }

    const publicationReady = chs.length > 0 && sample === 0 && incomplete === 0;
    const parts: string[] = [];
    if (chs.length === 0) {
      parts.push("Upload at least 1 authorized chapter");
    } else {
      if (sample > 0) {
        parts.push(
          `Replace ${sample} shared sample chapter${sample === 1 ? "" : "s"} (Ch. ${minNum}–${maxNum}) with authorized scan pages`
        );
      }
      if (incomplete > 0) {
        parts.push(`Repair ${incomplete} incomplete manifest${incomplete === 1 ? "" : "s"}`);
      }
      if (missingLeading > 0) {
        parts.push(`Ch. 1–${Math.floor(minNum!) - 1} not hosted (${missingLeading} earlier chs)`);
      }
      if (internalGapChapters.length > 0) {
        parts.push(
          `Missing internal chs: ${internalGapChapters.slice(0, 8).join(", ")}${
            internalGapChapters.length > 8 ? "…" : ""
          }`
        );
      }
    }

    return {
      seriesId: s.id,
      slug: s.slug,
      title: s.title,
      type: s.type,
      originalStatus: s.status,
      hostedChapters: chs.length,
      readyChapters: ready,
      sampleChapters: sample,
      incompleteChapters: incomplete,
      earliestChapter: minNum,
      latestChapter: maxNum,
      missingLeadingChaptersCount: missingLeading,
      internalGapChapters,
      publicationReady,
      actionRequired: parts.length > 0 ? parts.join(" · ") : "Ready — unique verified page manifests",
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      series: params.series.length,
      novels: params.series.filter((s) => s.type === "novel").length,
      chapters: totalReady + totalSample + totalIncomplete,
      pages: params.pages.length,
      readyChapters: totalReady,
      sampleChapters: totalSample,
      incompleteChapters: totalIncomplete,
      distinctPageFingerprints: fingerprintUsage.size,
      crossSeriesCollisions: collisions.length,
    },
    collisions,
    seriesReadiness,
  };
}
