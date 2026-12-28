import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { isDemoFallbackEnabled } from "@/config/template";
import { getDemoBrowseInitialData } from "@/data/demo-catalog";
import {
  ATSU_CANONICAL_GENRES,
  EXPLORE_MAX_YEAR,
  EXPLORE_MIN_YEAR,
  expandTaxonomyToken,
  normalizeExploreSort,
  parseDotOrCommaParam,
  type AtsuSortKey,
} from "@/lib/atsu-explore-taxonomy";
import { getCleanChapterSlug } from "@/lib/chapter-utils";
import {
  buildSeriesSearchOrFilter,
  isGenuineSeriesMatch,
  prepareSearchInput,
  rankSeriesResults,
} from "@/lib/search-utils";

/* -------------------------------------------------------------------------- */
/*  1. Canonical Discovery URL State & Sanitization                           */
/* -------------------------------------------------------------------------- */

export type DiscoveryFormatType = "manhwa" | "manga" | "manhua" | "novel";
export type DiscoveryPublicationStatus = "ongoing" | "completed" | "hiatus" | "canceled";

export interface DiscoveryQueryState {
  q: string;
  genres: string[];
  excludeGenres: string[];
  tags: string[];
  excludeTags: string[];
  types: DiscoveryFormatType[];
  statuses: DiscoveryPublicationStatus[];
  verifiedOnly: boolean;
  hideBookmarked: boolean;
  showAdult: boolean;
  minChapters: number | null;
  maxChapters: number | null;
  minYear: number;
  maxYear: number;
  sortBy: AtsuSortKey;
  page: number;
  limit: number;
}

const VALID_TYPES = new Set<DiscoveryFormatType>(["manhwa", "manga", "manhua", "novel"]);
const VALID_STATUSES = new Set<DiscoveryPublicationStatus>([
  "ongoing",
  "completed",
  "hiatus",
  "canceled",
]);

export const DEFAULT_DISCOVERY_PAGE_SIZE = 24;
export const MAX_DISCOVERY_PAGE_SIZE = 48;

function cleanQueryText(raw: string | null | undefined): string {
  if (!raw) return "";
  // Strip null bytes, unpaired UTF-16 surrogates, and excessive control chars
  return String(raw)
    // eslint-disable-next-line no-control-regex
    .replace(/\u0000/g, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x1F\x7F]+/g, " ")
    .trim()
    .slice(0, 160);
}

function cleanSlugList(raw: string | null | undefined, maxItems = 24): string[] {
  const parsed = parseDotOrCommaParam(raw);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    const clean = item
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function clampOptionalInt(
  raw: string | null | undefined,
  minVal: number,
  maxVal: number
): number | null {
  if (raw == null || raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.max(minVal, Math.min(maxVal, Math.floor(n)));
}

export function parseDiscoveryUrlParams(
  input: URLSearchParams | Record<string, string | string[] | undefined> | string
): DiscoveryQueryState {
  const sp =
    typeof input === "string"
      ? new URLSearchParams(input.startsWith("?") ? input.slice(1) : input)
      : input instanceof URLSearchParams
        ? input
        : (() => {
            const p = new URLSearchParams();
            for (const [k, v] of Object.entries(input || {})) {
              if (Array.isArray(v)) {
                if (v[0] != null) p.set(k, String(v[0]));
              } else if (v != null) {
                p.set(k, String(v));
              }
            }
            return p;
          })();

  const q = cleanQueryText(sp.get("q") ?? sp.get("search"));
  const genres = cleanSlugList(sp.get("genres") ?? sp.get("genre"));
  const excludeGenres = cleanSlugList(sp.get("excludeGenres")).filter(
    (g) => !genres.includes(g)
  );
  const tags = cleanSlugList(sp.get("tags") ?? sp.get("tag"));
  const excludeTags = cleanSlugList(sp.get("excludeTags")).filter((t) => !tags.includes(t));

  const types = cleanSlugList(sp.get("types") ?? sp.get("type"), 4).filter(
    (t): t is DiscoveryFormatType => VALID_TYPES.has(t as DiscoveryFormatType)
  );
  const statuses = cleanSlugList(sp.get("status") ?? sp.get("statuses"), 4)
    .map((s) => (s === "cancelled" ? "canceled" : s))
    .filter((s): s is DiscoveryPublicationStatus =>
      VALID_STATUSES.has(s as DiscoveryPublicationStatus)
    );

  const verifiedOnly =
    sp.get("verifiedOnly") === "1" || sp.get("verifiedOnly") === "true";
  const hideBookmarked =
    sp.get("hideBookmarked") === "1" || sp.get("hideBookmarked") === "true";
  const showAdult = sp.get("showAdult") === "1" || sp.get("showAdult") === "true";

  const minChapters = clampOptionalInt(sp.get("minChapters"), 0, 50_000);
  const rawMaxCh = clampOptionalInt(sp.get("maxChapters"), 0, 50_000);
  const maxChapters =
    rawMaxCh != null && minChapters != null && rawMaxCh < minChapters
      ? minChapters
      : rawMaxCh;

  const minYear =
    clampOptionalInt(sp.get("minYear"), EXPLORE_MIN_YEAR, EXPLORE_MAX_YEAR) ??
    EXPLORE_MIN_YEAR;
  const rawMaxYear =
    clampOptionalInt(sp.get("maxYear"), EXPLORE_MIN_YEAR, EXPLORE_MAX_YEAR) ??
    EXPLORE_MAX_YEAR;
  const maxYear = Math.max(minYear, rawMaxYear);

  const sortBy = normalizeExploreSort(sp.get("sortBy") ?? sp.get("sort"));
  const page = clampOptionalInt(sp.get("page"), 1, 10_000) ?? 1;
  const limit =
    clampOptionalInt(sp.get("limit"), 1, MAX_DISCOVERY_PAGE_SIZE) ??
    DEFAULT_DISCOVERY_PAGE_SIZE;

  return {
    q,
    genres,
    excludeGenres,
    tags,
    excludeTags,
    types,
    statuses,
    verifiedOnly,
    hideBookmarked,
    showAdult,
    minChapters,
    maxChapters,
    minYear,
    maxYear,
    sortBy,
    page,
    limit,
  };
}

export function serializeDiscoveryUrlParams(
  state: Partial<DiscoveryQueryState>,
  options?: { queryKeyName?: "q" | "search"; includeLimit?: boolean }
): string {
  const qKey = options?.queryKeyName ?? "q";
  const p = new URLSearchParams();
  const q = cleanQueryText(state.q);
  if (q) p.set(qKey, q);
  if (state.genres && state.genres.length > 0) p.set("genres", state.genres.join("."));
  if (state.excludeGenres && state.excludeGenres.length > 0) {
    p.set("excludeGenres", state.excludeGenres.join("."));
  }
  if (state.tags && state.tags.length > 0) p.set("tags", state.tags.join("."));
  if (state.excludeTags && state.excludeTags.length > 0) {
    p.set("excludeTags", state.excludeTags.join("."));
  }
  if (state.types && state.types.length > 0) p.set("types", state.types.join("."));
  if (state.statuses && state.statuses.length > 0) p.set("status", state.statuses.join("."));
  if (state.verifiedOnly) p.set("verifiedOnly", "true");
  if (state.hideBookmarked) p.set("hideBookmarked", "true");
  if (state.showAdult) p.set("showAdult", "true");
  if (state.minChapters != null && state.minChapters > 0) {
    p.set("minChapters", String(state.minChapters));
  }
  if (state.maxChapters != null) {
    p.set("maxChapters", String(state.maxChapters));
  }
  if (state.minYear != null && state.minYear > EXPLORE_MIN_YEAR) {
    p.set("minYear", String(state.minYear));
  }
  if (state.maxYear != null && state.maxYear < EXPLORE_MAX_YEAR) {
    p.set("maxYear", String(state.maxYear));
  }
  if (state.sortBy && state.sortBy !== "popularity") {
    p.set("sortBy", state.sortBy);
  }
  if (state.page != null && state.page > 1) {
    p.set("page", String(state.page));
  }
  if (options?.includeLimit && state.limit && state.limit !== DEFAULT_DISCOVERY_PAGE_SIZE) {
    p.set("limit", String(state.limit));
  }
  return p.toString();
}

export function countActiveDiscoveryFilters(state: DiscoveryQueryState): number {
  let count = 0;
  if (state.q.trim()) count += 1;
  count += state.genres.length;
  count += state.excludeGenres.length;
  count += state.tags.length;
  count += state.excludeTags.length;
  count += state.types.length;
  count += state.statuses.length;
  if (state.verifiedOnly) count += 1;
  if (state.hideBookmarked) count += 1;
  if (state.showAdult) count += 1;
  if (state.minChapters != null && state.minChapters > 0) count += 1;
  if (state.maxChapters != null) count += 1;
  if (state.minYear > EXPLORE_MIN_YEAR || state.maxYear < EXPLORE_MAX_YEAR) count += 1;
  return count;
}

/* -------------------------------------------------------------------------- */
/*  2. Chapter Content Integrity (Verified vs. Incomplete/Demo Chapters)      */
/* -------------------------------------------------------------------------- */

export interface ChapterIntegrityRollup {
  verifiedChapterCount: number;
  sampleChapterCount: number;
  hostedChapterCount: number;
  isPreviewOnly: boolean;
  firstVerifiedChapterSlug: string | null;
  firstVerifiedChapterNumber: number | null;
  latestVerifiedChapterSlug: string | null;
  latestVerifiedChapterNumber: number | null;
}

export interface RawChapterIntegrityRow {
  id?: string;
  series_id?: string;
  slug?: string | null;
  chapter_number?: number | string | null;
  status?: string | null;
  scheduled_at?: string | null;
  is_sample?: boolean | null;
  manifest_status?: string | null;
}

export function isChapterVerifiedReadable(
  ch: RawChapterIntegrityRow,
  nowMs: number = Date.now()
): boolean {
  if (!ch || ch.chapter_number == null || Number.isNaN(Number(ch.chapter_number))) {
    return false;
  }
  if (ch.status && ch.status !== "published") return false;
  if (ch.scheduled_at && Date.parse(ch.scheduled_at) > nowMs) return false;
  if (ch.is_sample === true) return false;
  const manifest = String(ch.manifest_status || "").trim().toLowerCase();
  if (
    manifest === "sample" ||
    manifest === "sample_preview" ||
    manifest === "demo" ||
    manifest === "incomplete" ||
    manifest === "empty" ||
    manifest === "missing_pages"
  ) {
    return false;
  }
  return true;
}

export function classifySeriesChapterIntegrity(
  chapters: RawChapterIntegrityRow[],
  nowMs: number = Date.now()
): ChapterIntegrityRollup {
  const verifiedNums = new Set<number>();
  const sampleNums = new Set<number>();
  const hostedNums = new Set<number>();

  let firstVer: { num: number; slug: string } | null = null;
  let latestVer: { num: number; slug: string } | null = null;

  for (const ch of chapters || []) {
    if (!ch || ch.chapter_number == null) continue;
    const num = Number(ch.chapter_number);
    if (!Number.isFinite(num)) continue;
    if (ch.status && ch.status !== "published") continue;
    if (ch.scheduled_at && Date.parse(ch.scheduled_at) > nowMs) continue;

    const canonicalNum = Math.floor(num);
    hostedNums.add(canonicalNum);

    if (isChapterVerifiedReadable(ch, nowMs)) {
      verifiedNums.add(canonicalNum);
      const cleanSlug = getCleanChapterSlug(ch as any);
      if (cleanSlug) {
        if (!firstVer || num < firstVer.num) firstVer = { num, slug: cleanSlug };
        if (!latestVer || num > latestVer.num) latestVer = { num, slug: cleanSlug };
      }
    } else {
      sampleNums.add(canonicalNum);
    }
  }

  const verifiedChapterCount = verifiedNums.size;
  const sampleChapterCount = sampleNums.size;
  const hostedChapterCount = hostedNums.size;

  return {
    verifiedChapterCount,
    sampleChapterCount,
    hostedChapterCount,
    isPreviewOnly: verifiedChapterCount === 0 && sampleChapterCount > 0,
    firstVerifiedChapterSlug: firstVer?.slug ?? null,
    firstVerifiedChapterNumber: firstVer?.num ?? null,
    latestVerifiedChapterSlug: latestVer?.slug ?? null,
    latestVerifiedChapterNumber: latestVer?.num ?? null,
  };
}

/* -------------------------------------------------------------------------- */
/*  3. Explainable Title-Page Related Series Engine (Zero Fabrication)        */
/* -------------------------------------------------------------------------- */

export interface RelatedReasonChip {
  kind: "universe" | "creator" | "genre" | "tag" | "format";
  label: string;
}

export interface DiscoverySeriesItem {
  id: string;
  slug: string;
  title: string;
  alternative_titles: string | null;
  cover_url: string | null;
  type: string;
  status: string;
  rating_average: number | null;
  view_count: number;
  release_year: number | null;
  author: string | null;
  artist: string | null;
  universe?: string | null;
  universe_role?: string | null;
  content_rating?: string | null;
  updated_at?: string | null;
  verified_chapter_count: number;
  sample_chapter_count: number;
  hosted_chapter_count: number;
  is_preview_only: boolean;
  first_verified_chapter_slug: string | null;
  latest_verified_chapter_slug: string | null;
  genres: Array<{ name: string; slug: string }>;
  tags: Array<{ name: string; slug: string }>;
}

export interface RelatedSeriesRecommendation extends DiscoverySeriesItem {
  overlapScore: number;
  sharedGenres: Array<{ name: string; slug: string }>;
  sharedTags: Array<{ name: string; slug: string }>;
  sharedCreators: string[];
  sameUniverse: string | null;
  reasonChips: RelatedReasonChip[];
  explanation: string;
}

function splitCreatorNames(val: string | null | undefined): string[] {
  if (!val) return [];
  return String(val)
    .split(/[,;/|]+/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 2 && x.toLowerCase() !== "studio staff");
}

function extractTaxonomyPairs(
  rawList: any[] | null | undefined,
  nestedKey: "genre" | "tag"
): Array<{ name: string; slug: string }> {
  const out: Array<{ name: string; slug: string }> = [];
  const seen = new Set<string>();
  for (const entry of rawList || []) {
    const obj = entry?.[nestedKey] ?? entry;
    const slug = String(obj?.slug || "").toLowerCase().trim();
    const name = String(obj?.name || "").trim();
    if (!slug || !name || seen.has(slug)) continue;
    seen.add(slug);
    out.push({ name, slug });
  }
  return out;
}

export function normalizeSeriesToDiscoveryItem(
  raw: any,
  integrity?: ChapterIntegrityRollup
): DiscoverySeriesItem {
  const genres = Array.isArray(raw.genres)
    ? raw.genres
    : extractTaxonomyPairs(raw.series_genres, "genre");
  const tags = Array.isArray(raw.tags)
    ? raw.tags
    : extractTaxonomyPairs(raw.series_tags, "tag");

  const verifiedCount =
    integrity?.verifiedChapterCount ??
    (typeof raw.verified_chapter_count === "number" ? raw.verified_chapter_count : 0);
  const sampleCount =
    integrity?.sampleChapterCount ??
    (typeof raw.sample_chapter_count === "number" ? raw.sample_chapter_count : 0);
  const hostedCount =
    integrity?.hostedChapterCount ??
    (typeof raw.hosted_chapter_count === "number"
      ? raw.hosted_chapter_count
      : verifiedCount + sampleCount);

  const rawRating = Number(raw.rating_average ?? 0);
  const normalizedRating =
    Number.isFinite(rawRating) && rawRating > 0
      ? rawRating <= 5
        ? Number((rawRating * 2).toFixed(2))
        : Number(rawRating.toFixed(2))
      : null;

  const rawStatus = String(raw.status || "ongoing").toLowerCase();
  const normalizedStatus = rawStatus === "cancelled" ? "canceled" : rawStatus;

  return {
    id: String(raw.id),
    slug: String(raw.slug || ""),
    title: String(raw.title || "Untitled Series"),
    alternative_titles: raw.alternative_titles ? String(raw.alternative_titles) : null,
    cover_url: raw.cover_url ? String(raw.cover_url) : null,
    type: String(raw.type || "manhwa").toLowerCase(),
    status: normalizedStatus,
    rating_average: normalizedRating,
    view_count: Math.max(0, Number(raw.view_count ?? 0) || 0),
    release_year:
      raw.release_year != null && Number.isFinite(Number(raw.release_year))
        ? Number(raw.release_year)
        : null,
    author: raw.author ? String(raw.author) : null,
    artist: raw.artist ? String(raw.artist) : null,
    universe: raw.universe ? String(raw.universe) : null,
    universe_role: raw.universe_role ? String(raw.universe_role) : null,
    content_rating: raw.content_rating ? String(raw.content_rating) : "safe",
    updated_at: raw.updated_at ? String(raw.updated_at) : null,
    verified_chapter_count: verifiedCount,
    sample_chapter_count: sampleCount,
    hosted_chapter_count: hostedCount,
    is_preview_only: verifiedCount === 0 && sampleCount > 0,
    first_verified_chapter_slug:
      integrity?.firstVerifiedChapterSlug ?? raw.first_verified_chapter_slug ?? null,
    latest_verified_chapter_slug:
      integrity?.latestVerifiedChapterSlug ?? raw.latest_verified_chapter_slug ?? null,
    genres,
    tags,
  };
}

/**
 * Computes deterministic, transparent related-series recommendations from real
 * genre/tag/creator/universe overlap. Never includes the current title, never
 * returns 0-overlap padding, and never fabricates popularity or ratings.
 */
export function computeRelatedSeries(
  currentRaw: any,
  candidatesRaw: any[],
  integrityBySeriesId?: Map<string, ChapterIntegrityRollup>,
  limit: number = 6
): RelatedSeriesRecommendation[] {
  if (!currentRaw?.id && !currentRaw?.slug) return [];

  const current = normalizeSeriesToDiscoveryItem(
    currentRaw,
    integrityBySeriesId?.get(String(currentRaw.id))
  );

  const curIsAdult = ["nsfw", "pornographic", "erotica", "adult", "18+"].includes(
    (current.content_rating || "safe").toLowerCase()
  );

  // Build synonym-aware maps for current series genres & tags
  const curGenreByCanon = new Map<string, { name: string; slug: string }>();
  for (const g of current.genres) {
    for (const syn of expandTaxonomyToken(g.slug)) {
      if (!curGenreByCanon.has(syn)) curGenreByCanon.set(syn, g);
    }
  }
  const curTagByCanon = new Map<string, { name: string; slug: string }>();
  for (const t of current.tags) {
    for (const syn of expandTaxonomyToken(t.slug)) {
      if (!curTagByCanon.has(syn)) curTagByCanon.set(syn, t);
    }
  }

  const curCreators = new Map<string, string>();
  for (const name of [
    ...splitCreatorNames(current.author),
    ...splitCreatorNames(current.artist),
  ]) {
    curCreators.set(name.toLowerCase(), name);
  }
  const curUniverse = current.universe?.trim() || "";

  // Inverse document frequency weighting so specific shared genres/tags (e.g. "Psychological", "System")
  // rank higher than ubiquitous ones ("Action")
  const poolSize = Math.max(1, candidatesRaw.length);
  const tokenDocFreq = new Map<string, number>();
  for (const raw of candidatesRaw) {
    const item = normalizeSeriesToDiscoveryItem(raw);
    const seen = new Set<string>();
    for (const g of item.genres) seen.add(`g:${g.slug}`);
    for (const t of item.tags) seen.add(`t:${t.slug}`);
    for (const k of seen) tokenDocFreq.set(k, (tokenDocFreq.get(k) || 0) + 1);
  }

  const idfWeight = (key: string, base: number) => {
    const df = tokenDocFreq.get(key) || 1;
    return base * (1 + Math.log((poolSize + 1) / (df + 1)) * 0.45);
  };

  const seenIds = new Set<string>([current.id]);
  const seenSlugs = new Set<string>(current.slug ? [current.slug.toLowerCase()] : []);
  const scored: RelatedSeriesRecommendation[] = [];

  for (const raw of candidatesRaw || []) {
    if (!raw?.id || !raw?.slug) continue;
    const sid = String(raw.id);
    const sSlug = String(raw.slug).toLowerCase();
    if (seenIds.has(sid) || seenSlugs.has(sSlug)) continue;
    if (raw.is_hidden === true) continue;

    const cand = normalizeSeriesToDiscoveryItem(raw, integrityBySeriesId?.get(sid));
    const candIsAdult = ["nsfw", "pornographic", "erotica", "adult", "18+"].includes(
      (cand.content_rating || "safe").toLowerCase()
    );
    // Never surface adult content on a safe title page
    if (candIsAdult && !curIsAdult) continue;

    seenIds.add(sid);
    seenSlugs.add(sSlug);

    const sharedGenres: Array<{ name: string; slug: string }> = [];
    const matchedGenreSlugs = new Set<string>();
    for (const g of cand.genres) {
      if (matchedGenreSlugs.has(g.slug)) continue;
      if (curGenreByCanon.has(g.slug)) {
        matchedGenreSlugs.add(g.slug);
        sharedGenres.push(g);
      }
    }

    const sharedTags: Array<{ name: string; slug: string }> = [];
    const matchedTagSlugs = new Set<string>();
    for (const t of cand.tags) {
      if (matchedTagSlugs.has(t.slug) || matchedGenreSlugs.has(t.slug)) continue;
      const hit = expandTaxonomyToken(t.slug).some((syn) => curTagByCanon.has(syn));
      if (hit) {
        matchedTagSlugs.add(t.slug);
        sharedTags.push(t);
      }
    }

    const sharedCreators: string[] = [];
    const seenCreatorLower = new Set<string>();
    for (const name of [
      ...splitCreatorNames(cand.author),
      ...splitCreatorNames(cand.artist),
    ]) {
      const lower = name.toLowerCase();
      if (!seenCreatorLower.has(lower) && curCreators.has(lower)) {
        seenCreatorLower.add(lower);
        sharedCreators.push(name);
      }
    }

    const sameUniverse =
      curUniverse &&
      cand.universe &&
      cand.universe.trim().toLowerCase() === curUniverse.toLowerCase()
        ? curUniverse
        : null;

    // Require genuine verified metadata overlap — never recommend unrelated titles!
    const hasRealOverlap =
      Boolean(sameUniverse) ||
      sharedCreators.length > 0 ||
      sharedGenres.length > 0 ||
      sharedTags.length > 0;
    if (!hasRealOverlap) continue;

    let score = 0;
    if (sameUniverse) score += 24;
    if (sharedCreators.length > 0) score += 16 * sharedCreators.length;
    for (const g of sharedGenres) score += idfWeight(`g:${g.slug}`, 4.2);
    for (const t of sharedTags) score += idfWeight(`t:${t.slug}`, 3.4);
    if (cand.type === current.type) score += 1.5;
    if (cand.verified_chapter_count > 0) score += 1.25;

    const reasonChips: RelatedReasonChip[] = [];
    const explanationParts: string[] = [];

    if (sameUniverse) {
      reasonChips.push({ kind: "universe", label: sameUniverse });
      explanationParts.push(`Set in ${sameUniverse}`);
    }
    if (sharedCreators.length > 0) {
      reasonChips.push({ kind: "creator", label: `By ${sharedCreators[0]}` });
      explanationParts.push(`Created by ${sharedCreators.join(" & ")}`);
    }
    if (sharedGenres.length > 0) {
      const topG = sharedGenres.slice(0, 3).map((g) => g.name);
      for (const g of sharedGenres.slice(0, 2)) {
        reasonChips.push({ kind: "genre", label: g.name });
      }
      explanationParts.push(
        `Shares ${topG.join(", ")}${sharedGenres.length > 3 ? ` +${sharedGenres.length - 3}` : ""}`
      );
    }
    if (sharedTags.length > 0) {
      const topT = sharedTags.slice(0, 3).map((t) => t.name);
      for (const t of sharedTags.slice(0, 2)) {
        if (reasonChips.length < 4) {
          reasonChips.push({ kind: "tag", label: t.name });
        }
      }
      explanationParts.push(
        `Matching tags: ${topT.join(", ")}${sharedTags.length > 3 ? ` +${sharedTags.length - 3}` : ""}`
      );
    }
    if (cand.type === current.type && reasonChips.length < 4) {
      const fmt = cand.type.charAt(0).toUpperCase() + cand.type.slice(1);
      reasonChips.push({ kind: "format", label: fmt });
    }

    scored.push({
      ...cand,
      overlapScore: Number(score.toFixed(2)),
      sharedGenres,
      sharedTags,
      sharedCreators,
      sameUniverse,
      reasonChips,
      explanation: explanationParts.join(" · "),
    });
  }

  scored.sort((a, b) => {
    if (b.overlapScore !== a.overlapScore) return b.overlapScore - a.overlapScore;
    if (b.verified_chapter_count !== a.verified_chapter_count) {
      return b.verified_chapter_count - a.verified_chapter_count;
    }
    const br = a.rating_average ?? 0;
    const ar = b.rating_average ?? 0;
    if (ar !== br) return ar - br;
    if (b.view_count !== a.view_count) return b.view_count - a.view_count;
    return a.title.localeCompare(b.title);
  });

  return scored.slice(0, Math.max(1, limit));
}

/* -------------------------------------------------------------------------- */
/*  4. Indexed Paginated Server Discovery & Search Executor                   */
/* -------------------------------------------------------------------------- */

export interface PaginatedDiscoveryResponse {
  items: DiscoverySeriesItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasMore: boolean;
  availableGenres: Array<{ slug: string; name: string; count: number }>;
  meta: {
    queryCount: number;
    tookMs: number;
    usedRpc: boolean;
  };
}

const CARD_SERIES_PROJECTION =
  "id,slug,title,alternative_titles,cover_url,type,status,rating_average,view_count,release_year,author,artist,content_rating,updated_at,chapter_count,series_genres(genre:genres(name,slug)),series_tags(tag:tags(name,slug))";

let searchDiscoverRpcUnavailableUntilMs = 0;

const genreCountsCache = new Map<
  string,
  { expiresAt: number; counts: Record<string, number> }
>();
const GENRE_COUNTS_TTL_MS = 120_000;

/**
 * Computes real visible-catalog genre facet counts (120s in-memory TTL, isomorphic-safe)
 * so `/search` and `/browse` always agree on exact genre counts without adding per-query latency.
 */
async function getCachedVisibleGenreCounts(
  showAdult: boolean
): Promise<Array<{ slug: string; name: string; count: number }>> {
  const buildFromCounts = (counts: Record<string, number>) =>
    ATSU_CANONICAL_GENRES.filter((g) => showAdult || g.adult === 0).map((g) => ({
      slug: g.slug,
      name: g.name,
      count: counts[g.slug] ?? 0,
    }));

  if (!isSupabaseConfigured()) {
    return buildFromCounts({});
  }

  const cacheKey = showAdult ? "adult" : "safe";
  const cached = genreCountsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return buildFromCounts(cached.counts);
  }

  try {
    const { data } = await supabase
      .from("series")
      .select("id,content_rating,series_genres(genre:genres(slug))")
      .eq("is_hidden", false)
      .limit(2000);
    const map: Record<string, number> = {};
    for (const row of data || []) {
      const rating = String((row as any).content_rating || "safe").toLowerCase();
      const isAdult = ["nsfw", "pornographic", "erotica", "adult", "18+"].includes(rating);
      if (isAdult && !showAdult) continue;
      const seen = new Set<string>();
      for (const sg of (row as any).series_genres || []) {
        const sl = String(sg?.genre?.slug || "").toLowerCase().trim();
        if (!sl || seen.has(sl)) continue;
        seen.add(sl);
        map[sl] = (map[sl] || 0) + 1;
      }
    }
    genreCountsCache.set(cacheKey, {
      expiresAt: Date.now() + GENRE_COUNTS_TTL_MS,
      counts: map,
    });
    return buildFromCounts(map);
  } catch {
    return buildFromCounts({});
  }
}

export async function executeServerSeriesDiscovery(
  state: DiscoveryQueryState,
  options?: {
    excludeSeriesIds?: string[];
    signal?: AbortSignal;
    syntheticCatalog?: {
      series: any[];
      chapters?: RawChapterIntegrityRow[];
    };
  }
): Promise<PaginatedDiscoveryResponse> {
  const t0 = performance.now();
  let queryCount = 0;

  const excludeIdSet = new Set(
    (options?.excludeSeriesIds || []).map((x) => String(x).trim()).filter(Boolean)
  );

  // ── A. Synthetic / Offline / Demo Catalog Path (Deterministic & Fast) ──
  if (options?.syntheticCatalog || !isSupabaseConfigured()) {
    const rawSeries = options?.syntheticCatalog
      ? options.syntheticCatalog.series
      : isDemoFallbackEnabled()
        ? getDemoBrowseInitialData().defaultManhwa
        : [];
    const rawChapters = options?.syntheticCatalog?.chapters ?? [];
    const chaptersBySeries = new Map<string, RawChapterIntegrityRow[]>();
    for (const c of rawChapters) {
      const sid = String(c.series_id || "");
      if (!sid) continue;
      const arr = chaptersBySeries.get(sid) ?? [];
      arr.push(c);
      chaptersBySeries.set(sid, arr);
    }

    return filterRankAndPaginatePool(
      rawSeries,
      chaptersBySeries,
      state,
      excludeIdSet,
      queryCount,
      t0,
      false
    );
  }

  // ── B. Try Indexed Postgres RPC (`public.search_discover_series`) First ──
  const preparedForRpc = prepareSearchInput(state.q);
  if (Date.now() >= searchDiscoverRpcUnavailableUntilMs) {
    try {
      queryCount += 1;
      const offset = (state.page - 1) * state.limit;
      const uuidExcludes = Array.from(excludeIdSet).filter((id) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
      );
      const baseRpcArgs = {
        p_query: state.q || null,
        p_include_genres: state.genres.length > 0 ? state.genres : null,
        p_exclude_genres: state.excludeGenres.length > 0 ? state.excludeGenres : null,
        p_include_tags: state.tags.length > 0 ? state.tags : null,
        p_exclude_tags: state.excludeTags.length > 0 ? state.excludeTags : null,
        p_types: state.types.length > 0 ? state.types : null,
        p_statuses: state.statuses.length > 0 ? state.statuses : null,
        p_verified_only: state.verifiedOnly,
        p_min_chapters: state.minChapters,
        p_max_chapters: state.maxChapters,
        p_min_year: state.minYear > EXPLORE_MIN_YEAR ? state.minYear : null,
        p_max_year: state.maxYear < EXPLORE_MAX_YEAR ? state.maxYear : null,
        p_show_adult: state.showAdult,
        p_exclude_ids: uuidExcludes.length > 0 ? uuidExcludes : null,
        p_sort: state.sortBy,
      };
      const rpcCall = (supabase.rpc as any)("search_discover_series", {
        ...baseRpcArgs,
        p_limit: state.limit,
        p_offset: offset,
      });
      const [{ data: rpcRowsInitial, error: rpcErr }, availableGenres] = await Promise.all([
        options?.signal ? rpcCall.abortSignal(options.signal) : rpcCall,
        getCachedVisibleGenreCounts(state.showAdult),
      ]);

      if (!rpcErr && Array.isArray(rpcRowsInitial)) {
        let rpcRows = rpcRowsInitial;
        let resolvedPage = state.page;

        // DEF-02: If an out-of-range `?page=99` deep link returned 0 rows, probe page 1
        // to see whether matching series exist and clamp cleanly to the real last page!
        if (rpcRows.length === 0 && state.page > 1) {
          queryCount += 1;
          const probeCall = (supabase.rpc as any)("search_discover_series", {
            ...baseRpcArgs,
            p_limit: 1,
            p_offset: 0,
          });
          const { data: probeRows } = options?.signal
            ? await probeCall.abortSignal(options.signal)
            : await probeCall;
          const realTotal =
            Array.isArray(probeRows) && probeRows.length > 0
              ? Number(probeRows[0].total_count ?? 0)
              : 0;
          if (realTotal > 0) {
            resolvedPage = Math.max(1, Math.ceil(realTotal / state.limit));
            queryCount += 1;
            const clampedCall = (supabase.rpc as any)("search_discover_series", {
              ...baseRpcArgs,
              p_limit: state.limit,
              p_offset: (resolvedPage - 1) * state.limit,
            });
            const { data: clampedRows } = options?.signal
              ? await clampedCall.abortSignal(options.signal)
              : await clampedCall;
            if (Array.isArray(clampedRows)) {
              rpcRows = clampedRows;
            }
          }
        }

        // DEF-01: When strict SQL RPC returns 0 rows for a >=4-char text query (e.g. 1-typo "levleing" / "omniscnet")
        // or synonym taxonomy filter, fall through to the fuzzy Levenshtein & synonym rescue path below!
        const shouldAttemptFuzzyOrSynonymRescue =
          rpcRows.length === 0 &&
          resolvedPage === 1 &&
          !state.verifiedOnly &&
          (preparedForRpc.primaryTerm.length >= 4 ||
            state.genres.some((g) => expandTaxonomyToken(g).length > 1) ||
            state.tags.some((t) => expandTaxonomyToken(t).length > 1));

        if (!shouldAttemptFuzzyOrSynonymRescue) {
          const totalCount = rpcRows.length > 0 ? Number(rpcRows[0].total_count ?? 0) : 0;
          const items: DiscoverySeriesItem[] = rpcRows.map((r: any) =>
            normalizeSeriesToDiscoveryItem({
              ...r,
              genres: (r.genre_slugs || []).map((sl: string, idx: number) => ({
                slug: sl,
                name: r.genre_names?.[idx] || sl,
              })),
              tags: (r.tag_slugs || []).map((sl: string, idx: number) => ({
                slug: sl,
                name: r.tag_names?.[idx] || sl,
              })),
            })
          );
          const totalPages = Math.max(1, Math.ceil(totalCount / state.limit));
          return {
            items,
            totalCount,
            page: Math.min(resolvedPage, totalPages),
            pageSize: state.limit,
            totalPages,
            hasMore: resolvedPage < totalPages,
            availableGenres,
            meta: {
              queryCount,
              tookMs: Number((performance.now() - t0).toFixed(2)),
              usedRpc: true,
            },
          };
        }
      }
      // Remember missing-function status (`PGRST202` / `42883`) for 5 minutes so un-migrated hosts pay 0 probe overhead
      if (rpcErr && (rpcErr.code === "PGRST202" || rpcErr.code === "42883")) {
        searchDiscoverRpcUnavailableUntilMs = Date.now() + 5 * 60_000;
        queryCount = 0;
      }
    } catch {
      queryCount = 0;
    }
  }

  // ── C. Indexed Bounded PostgREST Execution (Zero Full-Catalog Description Dump!) ──
  // 1) Resolve narrow candidate IDs from indexed taxonomy tables when genre/tag filters or taxonomy search terms apply
  const prepared = prepareSearchInput(state.q);
  let requiredCandidateIds: Set<string> | null = null;

  const intersectIds = (ids: string[]) => {
    const next = new Set(ids);
    if (requiredCandidateIds === null) {
      requiredCandidateIds = next;
    } else {
      for (const existing of Array.from(requiredCandidateIds)) {
        if (!next.has(existing)) requiredCandidateIds.delete(existing);
      }
    }
  };

  if (state.genres.length > 0 || state.tags.length > 0) {
    const expandedGenres =
      state.genres.length > 0
        ? Array.from(new Set(state.genres.flatMap((g) => expandTaxonomyToken(g))))
        : [];
    const expandedTags =
      state.tags.length > 0
        ? Array.from(new Set(state.tags.flatMap((t) => expandTaxonomyToken(t))))
        : [];

    if (expandedGenres.length > 0) queryCount += 1;
    if (expandedTags.length > 0) queryCount += 1;

    const [gRes, tRes] = await Promise.all([
      expandedGenres.length > 0
        ? supabase
            .from("genres")
            .select("id,slug,series_genres(series_id)")
            .in("slug", expandedGenres)
        : Promise.resolve({ data: null }),
      expandedTags.length > 0
        ? supabase
            .from("tags")
            .select("id,slug,series_tags(series_id)")
            .in("slug", expandedTags)
        : Promise.resolve({ data: null }),
    ]);

    for (const reqGenre of state.genres) {
      const syns = new Set(expandTaxonomyToken(reqGenre));
      const matchingSids: string[] = [];
      for (const gr of gRes.data || []) {
        if (syns.has(String(gr.slug || "").toLowerCase())) {
          for (const sg of (gr as any).series_genres || []) {
            if (sg?.series_id) matchingSids.push(String(sg.series_id));
          }
        }
      }
      intersectIds(matchingSids);
    }

    for (const reqTag of state.tags) {
      const syns = new Set(expandTaxonomyToken(reqTag));
      const matchingSids: string[] = [];
      for (const tr of tRes.data || []) {
        if (syns.has(String(tr.slug || "").toLowerCase())) {
          for (const st of (tr as any).series_tags || []) {
            if (st?.series_id) matchingSids.push(String(st.series_id));
          }
        }
      }
      intersectIds(matchingSids);
    }
  }

  if (requiredCandidateIds !== null && (requiredCandidateIds as Set<string>).size === 0) {
    return {
      items: [],
      totalCount: 0,
      page: state.page,
      pageSize: state.limit,
      totalPages: 1,
      hasMore: false,
      availableGenres: [],
      meta: {
        queryCount,
        tookMs: Number((performance.now() - t0).toFixed(2)),
        usedRpc: false,
      },
    };
  }

  // 2) Run bounded, indexed series query AND optional taxonomy term lookup IN PARALLEL (eliminating serial round-trip!)
  const safeTerm =
    prepared.primaryTerm.length >= 2
      ? prepared.primaryTerm.replace(/[%_,()"'\\]/g, "").trim()
      : "";

  queryCount += 1;
  let seriesQb = supabase
    .from("series")
    .select(CARD_SERIES_PROJECTION)
    .eq("is_hidden", false);

  if (requiredCandidateIds !== null) {
    seriesQb = seriesQb.in("id", Array.from(requiredCandidateIds));
  }
  if (state.types.length > 0) {
    seriesQb = seriesQb.in("type", state.types);
  }
  if (state.statuses.length > 0) {
    const dbStatuses = state.statuses.map((s) =>
      s === "canceled" ? "cancelled" : s
    ) as Array<"ongoing" | "completed" | "hiatus" | "cancelled">;
    seriesQb = seriesQb.in("status", dbStatuses);
  }
  if (state.minYear > EXPLORE_MIN_YEAR) {
    seriesQb = seriesQb.gte("release_year", state.minYear);
  }
  if (state.maxYear < EXPLORE_MAX_YEAR) {
    seriesQb = seriesQb.lte("release_year", state.maxYear);
  }

  if (prepared.primaryTerm.length >= 2) {
    const textClauses = buildSeriesSearchOrFilter(prepared.terms)
      .split(",")
      .filter((c) => !c.startsWith("description."));
    if (textClauses.length > 0) {
      seriesQb = seriesQb.or(textClauses.join(","));
    }
  }

  const maxCandidateWindow = Math.min(240, Math.max(72, state.page * state.limit * 2));
  if (state.sortBy === "topRated") {
    seriesQb = seriesQb.order("rating_average", { ascending: false });
  } else if (state.sortBy === "recentlyUpdated" || state.sortBy === "hotUpdates") {
    seriesQb = seriesQb.order("updated_at", { ascending: false });
  } else if (state.sortBy === "title") {
    seriesQb = seriesQb.order("title", { ascending: true });
  } else {
    seriesQb = seriesQb.order("view_count", { ascending: false });
  }
  seriesQb = seriesQb.limit(maxCandidateWindow);

  const taxonomyTermPromise =
    safeTerm.length >= 2 && requiredCandidateIds === null
      ? Promise.all([
          supabase
            .from("genres")
            .select("series_genres(series_id)")
            .ilike("name", `%${safeTerm}%`)
            .limit(12),
          supabase
            .from("tags")
            .select("series_tags(series_id)")
            .ilike("name", `%${safeTerm}%`)
            .limit(20),
        ])
      : Promise.resolve(null);

  const [{ data: rawCandidates, error: sErr }, taxonomyTermRes] = await Promise.all([
    options?.signal ? seriesQb.abortSignal(options.signal) : seriesQb,
    taxonomyTermPromise,
  ]);

  let candidateSeries = !sErr && rawCandidates ? [...rawCandidates] : [];

  if (taxonomyTermRes) {
    const existingIds = new Set(candidateSeries.map((s: any) => String(s.id)));
    const extraTaxIds: string[] = [];
    for (const g of taxonomyTermRes[0].data || []) {
      for (const sg of (g as any).series_genres || []) {
        const sid = String(sg?.series_id || "");
        if (sid && !existingIds.has(sid)) {
          existingIds.add(sid);
          extraTaxIds.push(sid);
        }
      }
    }
    for (const t of taxonomyTermRes[1].data || []) {
      for (const st of (t as any).series_tags || []) {
        const sid = String(st?.series_id || "");
        if (sid && !existingIds.has(sid)) {
          existingIds.add(sid);
          extraTaxIds.push(sid);
        }
      }
    }
    if (extraTaxIds.length > 0) {
      queryCount += 1;
      const { data: extraRows } = await supabase
        .from("series")
        .select(CARD_SERIES_PROJECTION)
        .eq("is_hidden", false)
        .in("id", extraTaxIds.slice(0, 48));
      if (extraRows?.length) candidateSeries.push(...extraRows);
    }
  }

  // Fuzzy 1-typo rescue fallback (e.g., "levleing" / "omniscnet") when strict SQL ILIKE returns 0 rows
  if (
    candidateSeries.length === 0 &&
    prepared.primaryTerm.length >= 4 &&
    requiredCandidateIds === null
  ) {
    const prefix = prepared.primaryTerm.slice(0, 3).replace(/[%_,()"'\\]/g, "");
    if (prefix.length >= 2) {
      queryCount += 1;
      let fuzzyQb = supabase
        .from("series")
        .select(CARD_SERIES_PROJECTION)
        .eq("is_hidden", false)
        .or(`title.ilike.%${prefix}%,alternative_titles.ilike.%${prefix}%`)
        .limit(60);
      if (state.types.length > 0) fuzzyQb = fuzzyQb.in("type", state.types);
      const { data: fuzzyRows } = options?.signal
        ? await fuzzyQb.abortSignal(options.signal)
        : await fuzzyQb;
      candidateSeries = (fuzzyRows || []).filter((row) =>
        isGenuineSeriesMatch(row as any, prepared.terms, prepared.tokens)
      );
    }
  }

  // 3) Fetch verified chapter integrity ONLY for matched candidate IDs (push `is_sample = false` to DB so sample rows are skipped!)
  const chaptersBySeries = new Map<string, RawChapterIntegrityRow[]>();
  let filteredNonSampleAtDb = false;
  if (candidateSeries.length > 0) {
    queryCount += 1;
    const candidateIds = candidateSeries.map((s: any) => s.id);
    let chRes = await (supabase.from("chapters") as any)
      .select("series_id,slug,chapter_number,status,scheduled_at,is_sample,manifest_status")
      .in("series_id", candidateIds)
      .eq("status", "published")
      .eq("is_sample", false)
      .eq("manifest_status", "ready");

    if (!chRes.error) {
      filteredNonSampleAtDb = true;
    } else {
      chRes = await supabase
        .from("chapters")
        .select("series_id,slug,chapter_number,status,scheduled_at")
        .in("series_id", candidateIds)
        .eq("status", "published");
    }
    for (const ch of chRes.data || []) {
      const sid = String(ch.series_id);
      const arr = chaptersBySeries.get(sid) ?? [];
      arr.push(ch);
      chaptersBySeries.set(sid, arr);
    }
  }

  // Reconcile sample counts from `series.chapter_count` when sample rows were excluded at the SQL layer
  const hydratedCandidates = filteredNonSampleAtDb
    ? candidateSeries.map((s: any) => {
        const sid = String(s.id);
        const rollup = classifySeriesChapterIntegrity(chaptersBySeries.get(sid) ?? []);
        const totalHosted = Math.max(
          rollup.hostedChapterCount,
          Math.max(0, Number(s.chapter_count ?? 0) || 0)
        );
        const sampleCount = Math.max(
          rollup.sampleChapterCount,
          Math.max(0, totalHosted - rollup.verifiedChapterCount)
        );
        return {
          ...s,
          verified_chapter_count: rollup.verifiedChapterCount,
          sample_chapter_count: sampleCount,
          hosted_chapter_count: rollup.verifiedChapterCount + sampleCount,
          first_verified_chapter_slug: rollup.firstVerifiedChapterSlug,
          latest_verified_chapter_slug: rollup.latestVerifiedChapterSlug,
        };
      })
    : candidateSeries;

  return filterRankAndPaginatePool(
    hydratedCandidates,
    filteredNonSampleAtDb ? null : chaptersBySeries,
    state,
    excludeIdSet,
    queryCount,
    t0,
    false
  );
}

function filterRankAndPaginatePool(
  rawSeries: any[],
  chaptersBySeries: Map<string, RawChapterIntegrityRow[]> | null,
  state: DiscoveryQueryState,
  excludeIdSet: Set<string>,
  queryCount: number,
  t0: number,
  usedRpc: boolean
): PaginatedDiscoveryResponse {
  const genreFacetCounts = new Map<string, { slug: string; name: string; count: number }>();
  const seenSeriesIds = new Set<string>();
  const normalizedPool: Array<{ raw: any; item: DiscoverySeriesItem }> = [];

  for (const raw of rawSeries || []) {
    if (!raw?.id || raw.is_hidden === true) continue;
    const sid = String(raw.id);
    if (seenSeriesIds.has(sid) || excludeIdSet.has(sid)) continue;
    seenSeriesIds.add(sid);

    const integrity = chaptersBySeries
      ? classifySeriesChapterIntegrity(chaptersBySeries.get(sid) ?? [])
      : undefined;
    const item = normalizeSeriesToDiscoveryItem(raw, integrity);

    const isAdult = ["nsfw", "pornographic", "erotica", "adult", "18+"].includes(
      (item.content_rating || "safe").toLowerCase()
    );
    if (isAdult && !state.showAdult) continue;

    if (state.types.length > 0 && !state.types.includes(item.type as DiscoveryFormatType)) {
      continue;
    }
    if (
      state.statuses.length > 0 &&
      !state.statuses.includes(item.status as DiscoveryPublicationStatus)
    ) {
      continue;
    }
    if (state.verifiedOnly && item.verified_chapter_count <= 0) {
      continue;
    }

    const effectiveChCount = state.verifiedOnly
      ? item.verified_chapter_count
      : item.hosted_chapter_count;
    if (state.minChapters != null && effectiveChCount < state.minChapters) continue;
    if (state.maxChapters != null && effectiveChCount > state.maxChapters) continue;

    if (item.release_year != null) {
      if (state.minYear > EXPLORE_MIN_YEAR && item.release_year < state.minYear) continue;
      if (state.maxYear < EXPLORE_MAX_YEAR && item.release_year > state.maxYear) continue;
    }

    const itemTokens = new Set<string>();
    for (const g of item.genres) {
      for (const syn of expandTaxonomyToken(g.slug)) itemTokens.add(syn);
    }
    for (const t of item.tags) {
      for (const syn of expandTaxonomyToken(t.slug)) itemTokens.add(syn);
    }

    if (state.genres.some((g) => !expandTaxonomyToken(g).some((s) => itemTokens.has(s)))) {
      continue;
    }
    if (
      state.excludeGenres.some((g) => expandTaxonomyToken(g).some((s) => itemTokens.has(s)))
    ) {
      continue;
    }
    if (state.tags.some((t) => !expandTaxonomyToken(t).some((s) => itemTokens.has(s)))) {
      continue;
    }
    if (state.excludeTags.some((t) => expandTaxonomyToken(t).some((s) => itemTokens.has(s)))) {
      continue;
    }

    normalizedPool.push({ raw, item });
  }

  let orderedItems: DiscoverySeriesItem[];
  const prepared = prepareSearchInput(state.q);
  if (prepared.primaryTerm.length >= 2) {
    const byId = new Map(normalizedPool.map((x) => [x.item.id, x.item]));
    const rankedRaws = rankSeriesResults(
      normalizedPool.map((x) => x.raw),
      prepared
    );
    orderedItems = rankedRaws
      .map((r) => byId.get(String(r.id)))
      .filter((x): x is DiscoverySeriesItem => Boolean(x));
  } else {
    orderedItems = normalizedPool.map((x) => x.item);
    orderedItems.sort((a, b) => {
      if (state.sortBy === "topRated") {
        return (
          (b.rating_average ?? 0) - (a.rating_average ?? 0) ||
          b.view_count - a.view_count
        );
      }
      if (state.sortBy === "recentlyUpdated" || state.sortBy === "hotUpdates") {
        return (
          Date.parse(b.updated_at || "1970-01-01") -
          Date.parse(a.updated_at || "1970-01-01")
        );
      }
      if (state.sortBy === "bingeWorthy") {
        return (
          b.verified_chapter_count - a.verified_chapter_count ||
          b.hosted_chapter_count - a.hosted_chapter_count
        );
      }
      if (state.sortBy === "title") {
        return a.title.localeCompare(b.title);
      }
      return b.view_count - a.view_count || (b.rating_average ?? 0) - (a.rating_average ?? 0);
    });
  }

  for (const item of orderedItems) {
    for (const g of item.genres) {
      const prev = genreFacetCounts.get(g.slug);
      if (prev) prev.count += 1;
      else genreFacetCounts.set(g.slug, { slug: g.slug, name: g.name, count: 1 });
    }
  }

  const totalCount = orderedItems.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / state.limit));
  const safePage = Math.min(Math.max(1, state.page), totalPages);
  const start = (safePage - 1) * state.limit;
  const pageSlice = orderedItems.slice(start, start + state.limit);

  return {
    items: pageSlice,
    totalCount,
    page: safePage,
    pageSize: state.limit,
    totalPages,
    hasMore: safePage < totalPages,
    availableGenres: Array.from(genreFacetCounts.values()).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name)
    ),
    meta: {
      queryCount,
      tookMs: Number((performance.now() - t0).toFixed(2)),
      usedRpc,
    },
  };
}

/**
 * Server loader for Title Detail Related Series (used by RSC prefetch & API route).
 */
export async function loadRelatedSeriesForTitle(
  currentSeries: any,
  limit: number = 6
): Promise<RelatedSeriesRecommendation[]> {
  if (!currentSeries?.id) return [];

  if (!isSupabaseConfigured()) {
    const demo = isDemoFallbackEnabled() ? getDemoBrowseInitialData().defaultManhwa : [];
    return computeRelatedSeries(currentSeries, demo, undefined, limit);
  }

  // Pull only candidate series sharing at least 1 genre, tag, author, or universe via indexed joins!
  const genreIds = (currentSeries.series_genres || [])
    .map((sg: any) => sg?.genre?.id ?? sg?.genre_id)
    .filter(Boolean);
  const tagIds = (currentSeries.series_tags || [])
    .map((st: any) => st?.tag?.id ?? st?.tag_id)
    .filter(Boolean);

  const candidateIdSet = new Set<string>();
  const [gLinks, tLinks] = await Promise.all([
    genreIds.length > 0
      ? supabase
          .from("series_genres")
          .select("series_id")
          .in("genre_id", genreIds)
          .neq("series_id", currentSeries.id)
          .limit(120)
      : Promise.resolve({ data: [] as any[] }),
    tagIds.length > 0
      ? supabase
          .from("series_tags")
          .select("series_id")
          .in("tag_id", tagIds)
          .neq("series_id", currentSeries.id)
          .limit(160)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  for (const r of gLinks.data || []) if (r?.series_id) candidateIdSet.add(String(r.series_id));
  for (const r of tLinks.data || []) if (r?.series_id) candidateIdSet.add(String(r.series_id));

  const candidateQuery = supabase
    .from("series")
    .select(
      `${CARD_SERIES_PROJECTION},universe,universe_role`
    )
    .eq("is_hidden", false)
    .neq("id", currentSeries.id);

  const orClauses: string[] = [];
  if (candidateIdSet.size > 0) {
    orClauses.push(`id.in.(${Array.from(candidateIdSet).slice(0, 80).join(",")})`);
  }
  const primaryAuthor = splitCreatorNames(currentSeries.author)[0]?.replace(
    /[%_,()"'\\]/g,
    ""
  );
  if (primaryAuthor && primaryAuthor.length >= 2) {
    orClauses.push(`author.ilike.%${primaryAuthor}%`);
  }
  const cleanUniverse = String(currentSeries.universe || "")
    .replace(/[%_,()"'\\]/g, "")
    .trim();
  if (cleanUniverse) {
    orClauses.push(`universe.ilike.${cleanUniverse}`);
  }

  if (orClauses.length === 0) {
    return [];
  }

  const { data: candidates } = await candidateQuery
    .or(orClauses.join(","))
    .order("view_count", { ascending: false })
    .limit(48);

  if (!candidates || candidates.length === 0) return [];

  const candIds = candidates.map((c: any) => c.id);
  let filteredNonSample = false;
  let chRes = await (supabase.from("chapters") as any)
    .select("series_id,slug,chapter_number,status,scheduled_at,is_sample,manifest_status")
    .in("series_id", candIds)
    .eq("status", "published")
    .eq("is_sample", false)
    .eq("manifest_status", "ready");

  if (!chRes.error) {
    filteredNonSample = true;
  } else {
    chRes = await supabase
      .from("chapters")
      .select("series_id,slug,chapter_number,status,scheduled_at")
      .in("series_id", candIds)
      .eq("status", "published");
  }

  const bySeries = new Map<string, RawChapterIntegrityRow[]>();
  for (const ch of chRes.data || []) {
    const sid = String(ch.series_id);
    const arr = bySeries.get(sid) ?? [];
    arr.push(ch);
    bySeries.set(sid, arr);
  }
  const integrityMap = new Map<string, ChapterIntegrityRollup>();
  for (const c of candidates as any[]) {
    const sid = String(c.id);
    const rollup = classifySeriesChapterIntegrity(bySeries.get(sid) ?? []);
    if (filteredNonSample) {
      const totalHosted = Math.max(
        rollup.hostedChapterCount,
        Math.max(0, Number(c.chapter_count ?? 0) || 0)
      );
      const sampleCount = Math.max(
        rollup.sampleChapterCount,
        Math.max(0, totalHosted - rollup.verifiedChapterCount)
      );
      integrityMap.set(sid, {
        ...rollup,
        sampleChapterCount: sampleCount,
        hostedChapterCount: rollup.verifiedChapterCount + sampleCount,
        isPreviewOnly: rollup.verifiedChapterCount === 0 && sampleCount > 0,
      });
    } else {
      integrityMap.set(sid, rollup);
    }
  }

  return computeRelatedSeries(currentSeries, candidates, integrityMap, limit);
}
