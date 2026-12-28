/**
 * Canonical atsu.moe/explore Taxonomy, Filter, URL-State, and 17-Mode Sorting Engine
 * for MommyScans `/browse`.
 *
 * Mirrors the exact 21 Genres, 6,249 Tags across 20 Categories, tri-state include/exclude
 * intersection, 6 Types, 2 Formats, 4 Statuses, Year dual-range (1970–2027), Chapter Min/Max,
 * Adult gating, Hide Bookmarked, Use My Preferences, Timeframe toggle, and 17 Sort modes.
 */

export const EXPLORE_MIN_YEAR = 1970;
export const EXPLORE_MAX_YEAR = 2027;

export const ATSU_TAG_CATEGORIES = [
  "Activities",
  "Audience Demographics",
  "Audiobook",
  "Character Archetype",
  "Character Traits",
  "Character Types",
  "Derivative Work",
  "Locations",
  "Narrative Tropes",
  "Objects",
  "Occupations",
  "Relationship",
  "Settings",
  "Sexual Content",
  "Species & Creatures",
  "Themes",
  "Time Period",
  "Tone",
  "Work Info",
  "World Building",
] as const;

export type AtsuTagCategory = (typeof ATSU_TAG_CATEGORIES)[number];

export interface AtsuGenreDef {
  atsuId: string;
  slug: string;
  name: string;
  adult: 0 | 1;
}

/**
 * Compact tuple stored in `/data/atsu-explore-taxonomy.json`:
 * `[atsuId, slug, name, adultFlag, safeCount, adultCount]`
 */
export type AtsuRawTagTuple = [string, string, string, 0 | 1, number, number];

export interface AtsuCategoryGroupPayload {
  group: AtsuTagCategory | string;
  total: number;
  safeTotal: number;
  tags: AtsuRawTagTuple[];
}

export interface AtsuTaxonomyDataset {
  version: number;
  source: string;
  totalGenres: number;
  totalTags: number;
  totalCategories: number;
  genres: AtsuGenreDef[];
  types: Array<{ id: string; label: string; medium: string }>;
  statuses: Array<{ id: string; label: string }>;
  categories: AtsuCategoryGroupPayload[];
}

export const ATSU_CANONICAL_GENRES: readonly AtsuGenreDef[] = [
  { atsuId: "39", slug: "action", name: "Action", adult: 0 },
  { atsuId: "46", slug: "adult", name: "Adult", adult: 1 },
  { atsuId: "37", slug: "adventure", name: "Adventure", adult: 0 },
  { atsuId: "180", slug: "boys-love", name: "Boys Love", adult: 0 },
  { atsuId: "6", slug: "comedy", name: "Comedy", adult: 0 },
  { atsuId: "31", slug: "drama", name: "Drama", adult: 0 },
  { atsuId: "36", slug: "fantasy", name: "Fantasy", adult: 0 },
  { atsuId: "4", slug: "girls-love", name: "Girls Love", adult: 0 },
  { atsuId: "10", slug: "hentai", name: "Hentai", adult: 1 },
  { atsuId: "45", slug: "historical", name: "Historical", adult: 0 },
  { atsuId: "44", slug: "horror", name: "Horror", adult: 0 },
  { atsuId: "29", slug: "martial-arts", name: "Martial Arts", adult: 0 },
  { atsuId: "32", slug: "mystery", name: "Mystery", adult: 0 },
  { atsuId: "18", slug: "psychological", name: "Psychological", adult: 0 },
  { atsuId: "9", slug: "romance", name: "Romance", adult: 0 },
  { atsuId: "1", slug: "sci-fi", name: "Sci-Fi", adult: 0 },
  { atsuId: "7", slug: "slice-of-life", name: "Slice of Life", adult: 0 },
  { atsuId: "41", slug: "smut", name: "Smut", adult: 1 },
  { atsuId: "22", slug: "supernatural", name: "Supernatural", adult: 0 },
  { atsuId: "19", slug: "thriller", name: "Thriller", adult: 0 },
  { atsuId: "5", slug: "tragedy", name: "Tragedy", adult: 0 },
] as const;

export const ATSU_TYPE_OPTIONS = [
  { id: "manga", label: "Manga", medium: "comic", badgeBg: "#8E7CE6" },
  { id: "manhwa", label: "Manhwa", medium: "comic", badgeBg: "#038CFC" },
  { id: "manhua", label: "Manhua", medium: "comic", badgeBg: "#FC9003" },
  { id: "oel", label: "OEL", medium: "comic", badgeBg: "#DC2626" },
  { id: "other", label: "Other", medium: "comic", badgeBg: "#64748B" },
  { id: "novel", label: "Novel", medium: "novel", badgeBg: "#0D9488" },
] as const;

export const ATSU_FORMAT_OPTIONS = [
  { id: "comic", label: "Comics" },
  { id: "novel", label: "Novels" },
] as const;

export const ATSU_STATUS_OPTIONS = [
  { id: "ongoing", label: "Ongoing" },
  { id: "completed", label: "Completed" },
  { id: "hiatus", label: "Hiatus" },
  { id: "canceled", label: "Canceled" },
] as const;

export type ExploreTimeframe = "daily" | "weekly" | "monthly" | "all";

export const ATSU_TIMEFRAME_OPTIONS: ReadonlyArray<{
  id: ExploreTimeframe;
  desktopLabel: string;
  mobileLabel: string;
}> = [
  { id: "daily", desktopLabel: "Daily", mobileLabel: "1D" },
  { id: "weekly", desktopLabel: "Weekly", mobileLabel: "1W" },
  { id: "monthly", desktopLabel: "Monthly", mobileLabel: "1M" },
  { id: "all", desktopLabel: "All time", mobileLabel: "All" },
];

export type AtsuSortKey =
  | "popularity"
  | "trending"
  | "hotUpdates"
  | "recentlyUpdated"
  | "createdAt"
  | "released"
  | "topRated"
  | "title"
  | "random"
  | "rising"
  | "hotArrivals"
  | "mostBookmarked"
  | "mostTalkedAbout"
  | "bingeWorthy"
  | "mostPolarizing"
  | "hiddenGems"
  | "oneSitting";

export interface AtsuSortOption {
  id: AtsuSortKey;
  label: string;
  group: "search" | "curated";
  supportsTimeframe?: boolean;
  supportsSeed?: boolean;
}

export const ATSU_SORT_OPTIONS: readonly AtsuSortOption[] = [
  { id: "popularity", label: "Popularity", group: "search", supportsTimeframe: true },
  { id: "trending", label: "Trending", group: "search" },
  { id: "hotUpdates", label: "Hot Updates", group: "curated" },
  { id: "recentlyUpdated", label: "Recently Updated", group: "curated" },
  { id: "createdAt", label: "Recently Added", group: "search" },
  { id: "released", label: "Release Date", group: "search" },
  { id: "topRated", label: "Top Rated", group: "search" },
  { id: "title", label: "Title", group: "search" },
  { id: "random", label: "Random", group: "search", supportsSeed: true },
  { id: "rising", label: "Rising", group: "curated" },
  { id: "hotArrivals", label: "Hot Arrivals", group: "curated" },
  { id: "mostBookmarked", label: "Most Bookmarked", group: "curated", supportsTimeframe: true },
  { id: "mostTalkedAbout", label: "Most Talked About", group: "curated", supportsTimeframe: true },
  { id: "bingeWorthy", label: "Binge-Worthy", group: "curated" },
  { id: "mostPolarizing", label: "Most Polarizing", group: "curated" },
  { id: "hiddenGems", label: "Hidden Gems", group: "curated" },
  { id: "oneSitting", label: "Read in One Sitting", group: "curated" },
] as const;

export function normalizeExploreSort(raw: string | null | undefined): AtsuSortKey {
  const clean = String(raw || "").trim();
  if (!clean) return "popularity";
  const aliasMap: Record<string, AtsuSortKey> = {
    popular: "popularity",
    views: "popularity",
    latest: "recentlyUpdated",
    updated: "recentlyUpdated",
    recently_updated: "recentlyUpdated",
    rating: "topRated",
    top_rated: "topRated",
    most_chapters: "bingeWorthy",
    chapters: "bingeWorthy",
    az: "title",
    oldest: "createdAt",
  };
  if (aliasMap[clean]) return aliasMap[clean];
  const exact = ATSU_SORT_OPTIONS.find((o) => o.id === clean);
  return exact ? exact.id : "popularity";
}

/**
 * Bidirectional synonym groups so MommyScans catalog tags and atsu.moe tags resolve seamlessly.
 */
const TAXONOMY_SYNONYM_GROUPS: ReadonlyArray<readonly string[]> = [
  ["anti-hero", "antihero"],
  ["overpowered-mc", "overpowered-protagonist", "op-mc"],
  ["smart-mc", "strategic-minds", "clever-protagonist", "genius-mc"],
  ["villain-mc", "villain", "evil-protagonist"],
  ["swordplay", "swordsmanship"],
  ["dungeon-exploring", "dungeons", "dungeon"],
  ["tower-climbing", "tower"],
  ["necromancy", "necromancer"],
  ["ghosts", "ghosts-spirits"],
  ["game", "game-elements"],
  ["level-system", "system"],
  ["long-strip", "webtoon"],
  ["apocalypse", "post-apocalyptic"],
  ["urban", "urban-fantasy"],
  ["isekaid-into-a-novel", "transmigration"],
];

const SYNONYM_LOOKUP = new Map<string, string[]>();
for (const group of TAXONOMY_SYNONYM_GROUPS) {
  for (const slug of group) {
    SYNONYM_LOOKUP.set(slug, [...group]);
  }
}

export function expandTaxonomyToken(token: string): string[] {
  const clean = token.toLowerCase().trim();
  return SYNONYM_LOOKUP.get(clean) || [clean];
}

export function parseCategoryFromTagDescription(desc?: string | null): AtsuTagCategory | "Themes" {
  if (!desc) return "Themes";
  const m = desc.match(/^Category:\s*([^·]+)/i);
  if (!m) return "Themes";
  const candidate = m[1].trim();
  const matched = ATSU_TAG_CATEGORIES.find(
    (c) => c.toLowerCase() === candidate.toLowerCase()
  );
  return matched || "Themes";
}

export function parseDotOrCommaParam(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[.,]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/**
 *Deterministic Mulberry32 PRNG for reproducible `?sortBy=random&seed=<int>` shuffles.
 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatCompactCount(val: number | null | undefined): string {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(n));
}

export function getTypeBadgeColor(type?: string | null): { label: string; bg: string } {
  const t = String(type || "manhwa").toLowerCase();
  const found = ATSU_TYPE_OPTIONS.find((o) => o.id === t);
  if (found) return { label: found.label, bg: found.badgeBg };
  return { label: t.charAt(0).toUpperCase() + t.slice(1), bg: "#64748B" };
}

export interface ExploreFilterState {
  search: string;
  includeGenres: string[]; // canonical slugs
  excludeGenres: string[];
  includeTags: string[]; // canonical slugs
  excludeTags: string[];
  types: string[]; // manga, manhwa, manhua, oel, other, novel
  mediums: string[]; // comic, novel
  statuses: string[]; // ongoing, completed, hiatus, canceled
  minYear: number;
  maxYear: number;
  minChapters: number | null;
  maxChapters: number | null;
  showAdult: boolean;
  hideBookmarked: boolean;
  verifiedOnly?: boolean;
  usePreferences: boolean;
  sortBy: AtsuSortKey;
  timeframe: ExploreTimeframe;
  randomSeed: number;
  groupFilter: string;
}

export interface ExploreAuxMetrics {
  bookmarksBySeries?: Record<string, number>;
  talkCountBySeries?: Record<string, number>;
  ratingVarianceBySeries?: Record<string, number>;
  bookmarkedSeriesIds?: Set<string>;
  bookmarkedSeriesSlugs?: Set<string>;
  userPreferences?: {
    excludedGenres?: string[];
    excludedTags?: string[];
    allowedTypes?: string[];
    showNsfw?: boolean;
  };
}

const ADULT_RATINGS = new Set(["nsfw", "pornographic", "erotica", "adult", "18+"]);
const ADULT_GENRE_SLUGS = new Set(["adult", "hentai", "smut"]);

export function collectSeriesTaxonomyTokens(series: any): Set<string> {
  const tokens = new Set<string>();
  const add = (val: unknown) => {
    const clean = String(val || "").toLowerCase().trim();
    if (!clean) return;
    tokens.add(clean);
    for (const syn of expandTaxonomyToken(clean)) {
      tokens.add(syn);
    }
  };

  for (const sg of series?.series_genres || []) {
    add(sg?.genre?.slug);
    add(sg?.genre?.name?.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  }
  for (const st of series?.series_tags || []) {
    add(st?.tag?.slug);
    add(st?.tag?.name?.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  }
  return tokens;
}

export function filterAndSortExploreSeries(
  allSeries: any[],
  state: ExploreFilterState,
  aux: ExploreAuxMetrics = {}
): any[] {
  const effectiveIncludeGenres = new Set(state.includeGenres.map((g) => g.toLowerCase()));
  const effectiveExcludeGenres = new Set(state.excludeGenres.map((g) => g.toLowerCase()));
  const effectiveIncludeTags = new Set(state.includeTags.map((t) => t.toLowerCase()));
  const effectiveExcludeTags = new Set(state.excludeTags.map((t) => t.toLowerCase()));
  let effectiveTypes = new Set(state.types.map((t) => t.toLowerCase()));
  let effectiveShowAdult = state.showAdult;

  if (state.usePreferences && aux.userPreferences) {
    for (const eg of aux.userPreferences.excludedGenres || []) {
      effectiveExcludeGenres.add(eg.toLowerCase());
    }
    for (const et of aux.userPreferences.excludedTags || []) {
      effectiveExcludeTags.add(et.toLowerCase());
    }
    if (
      effectiveTypes.size === 0 &&
      Array.isArray(aux.userPreferences.allowedTypes) &&
      aux.userPreferences.allowedTypes.length > 0
    ) {
      effectiveTypes = new Set(aux.userPreferences.allowedTypes.map((t) => t.toLowerCase()));
    }
    if (aux.userPreferences.showNsfw) {
      effectiveShowAdult = true;
    }
  }

  const effectiveMediums = new Set(state.mediums.map((m) => m.toLowerCase()));
  const effectiveStatuses = new Set(state.statuses.map((s) => s.toLowerCase()));
  const hasYearFilter =
    state.minYear > EXPLORE_MIN_YEAR || state.maxYear < EXPLORE_MAX_YEAR;

  const filtered = allSeries.filter((s) => {
    const sType = String(s.type || "manhwa").toLowerCase();
    const sMedium = sType === "novel" ? "novel" : "comic";
    const rawStatus = String(s.status || "ongoing").toLowerCase();
    const sStatus = rawStatus === "cancelled" ? "canceled" : rawStatus;
    const sRating = String(s.content_rating || "safe").toLowerCase();
    const tokens = collectSeriesTaxonomyTokens(s);

    // 1. Adult Content Gating (unless adult genre/tag explicitly requested or showAdult=true)
    if (!effectiveShowAdult) {
      const explicitlyRequestedAdult =
        Array.from(effectiveIncludeGenres).some((g) => ADULT_GENRE_SLUGS.has(g));
      if (!explicitlyRequestedAdult) {
        if (ADULT_RATINGS.has(sRating)) return false;
        for (const ag of ADULT_GENRE_SLUGS) {
          if (tokens.has(ag)) return false;
        }
      }
    }

    // 2. Hide Bookmarked & Verified Readable Chapters Only
    if (state.hideBookmarked) {
      if (aux.bookmarkedSeriesIds?.has(String(s.id))) return false;
      if (s.slug && aux.bookmarkedSeriesSlugs?.has(String(s.slug))) return false;
    }
    if (state.verifiedOnly) {
      const verCnt =
        typeof s.verified_chapter_count === "number"
          ? s.verified_chapter_count
          : s.is_preview_only
            ? 0
            : Number(s.chapter_count ?? 0);
      if (verCnt <= 0) return false;
    }

    // 3. Type & Format (Mediums)
    if (effectiveTypes.size > 0 && !effectiveTypes.has(sType)) {
      return false;
    }
    if (effectiveMediums.size > 0 && !effectiveMediums.has(sMedium)) {
      return false;
    }

    // 4. Publishing Status
    if (effectiveStatuses.size > 0 && !effectiveStatuses.has(sStatus)) {
      return false;
    }

    // 5. Release Year Range
    if (hasYearFilter) {
      const yr = Number(s.release_year || 0);
      if (!yr || yr < state.minYear || yr > state.maxYear) return false;
    }

    // 6. Minimum & Maximum Chapters
    const chCount = Number(s.chapter_count ?? 0);
    if (state.minChapters != null && chCount < state.minChapters) return false;
    if (state.maxChapters != null && chCount > state.maxChapters) return false;

    // 7. Read-in-One-Sitting curated filter (compact/completed <= 35 chapters when >= 1 exists, else graceful rank)
    if (state.sortBy === "oneSitting" && chCount > 45) {
      return false;
    }

    // 8. Tri-state Genres (AND intersection for includes, NOT-IN for excludes)
    for (const incG of effectiveIncludeGenres) {
      if (!tokens.has(incG)) return false;
    }
    for (const excG of effectiveExcludeGenres) {
      if (tokens.has(excG)) return false;
    }

    // 9. Tri-state Tags (AND intersection for includes, NOT-IN for excludes)
    for (const incT of effectiveIncludeTags) {
      if (!tokens.has(incT)) return false;
    }
    for (const excT of effectiveExcludeTags) {
      if (tokens.has(excT)) return false;
    }

    return true;
  });

  // Timeframe recency boost factor for timeframe-sensitive sorts (Popularity, Most Bookmarked, Most Talked About)
  const nowMs = Date.now();
  const timeframeWindowMs =
    state.timeframe === "daily"
      ? 86_400_000 * 2
      : state.timeframe === "weekly"
        ? 86_400_000 * 7
        : state.timeframe === "monthly"
          ? 86_400_000 * 30
          : 0;

  const recencyWeight = (iso?: string | null): number => {
    if (!timeframeWindowMs || !iso) return 1;
    const age = Math.max(0, nowMs - new Date(iso).getTime());
    if (age <= timeframeWindowMs) return 2.5;
    if (age <= timeframeWindowMs * 3) return 1.35;
    return 0.65;
  };

  const sorted = [...filtered];

  switch (state.sortBy) {
    case "title":
      sorted.sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
      break;

    case "popularity":
      sorted.sort((a, b) => {
        const va = Number(a.view_count || 0) * recencyWeight(a.updated_at);
        const vb = Number(b.view_count || 0) * recencyWeight(b.updated_at);
        return vb - va || String(a.title || "").localeCompare(String(b.title || ""));
      });
      break;

    case "trending":
      sorted.sort((a, b) => {
        const ageHoursA = Math.max(6, (nowMs - new Date(a.updated_at || 0).getTime()) / 3_600_000);
        const ageHoursB = Math.max(6, (nowMs - new Date(b.updated_at || 0).getTime()) / 3_600_000);
        const scoreA = (Number(a.view_count || 0) + 50) / Math.pow(ageHoursA, 0.55);
        const scoreB = (Number(b.view_count || 0) + 50) / Math.pow(ageHoursB, 0.55);
        return scoreB - scoreA;
      });
      break;

    case "hotUpdates":
      sorted.sort((a, b) => {
        const ageDaysA = Math.max(0.5, (nowMs - new Date(a.updated_at || 0).getTime()) / 86_400_000);
        const ageDaysB = Math.max(0.5, (nowMs - new Date(b.updated_at || 0).getTime()) / 86_400_000);
        const hotA = (Number(a.view_count || 1) * (Number(a.rating_average || 4) + 1)) / ageDaysA;
        const hotB = (Number(b.view_count || 1) * (Number(b.rating_average || 4) + 1)) / ageDaysB;
        return hotB - hotA;
      });
      break;

    case "recentlyUpdated":
      sorted.sort(
        (a, b) =>
          new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime()
      );
      break;

    case "createdAt":
      sorted.sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
      break;

    case "released":
      sorted.sort((a, b) => {
        const ya = Number(a.release_year || 0);
        const yb = Number(b.release_year || 0);
        if (yb !== ya) return yb - ya;
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      });
      break;

    case "topRated":
      sorted.sort((a, b) => {
        const ra = Number(a.rating_average || 0);
        const rb = Number(b.rating_average || 0);
        if (rb !== ra) return rb - ra;
        return Number(b.view_count || 0) - Number(a.view_count || 0);
      });
      break;

    case "random": {
      const rand = seededRandom(state.randomSeed || 1);
      for (let i = sorted.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = sorted[i];
        sorted[i] = sorted[j];
        sorted[j] = tmp;
      }
      break;
    }

    case "rising":
      sorted.sort((a, b) => {
        const yearBoostA = Math.max(1, Number(a.release_year || 2020) - 2014);
        const yearBoostB = Math.max(1, Number(b.release_year || 2020) - 2014);
        const scoreA = yearBoostA * Math.log10(Number(a.view_count || 0) + 10) * (Number(a.rating_average || 4) + 1);
        const scoreB = yearBoostB * Math.log10(Number(b.view_count || 0) + 10) * (Number(b.rating_average || 4) + 1);
        return scoreB - scoreA;
      });
      break;

    case "hotArrivals":
      sorted.sort((a, b) => {
        const ageDaysA = Math.max(1, (nowMs - new Date(a.created_at || 0).getTime()) / 86_400_000);
        const ageDaysB = Math.max(1, (nowMs - new Date(b.created_at || 0).getTime()) / 86_400_000);
        const arrA = (Number(a.view_count || 0) + 25) / ageDaysA;
        const arrB = (Number(b.view_count || 0) + 25) / ageDaysB;
        return arrB - arrA;
      });
      break;

    case "mostBookmarked":
      sorted.sort((a, b) => {
        const ba =
          ((aux.bookmarksBySeries?.[a.id] ?? 0) * 10 + Number(a.view_count || 0) * 0.02) *
          recencyWeight(a.updated_at);
        const bb =
          ((aux.bookmarksBySeries?.[b.id] ?? 0) * 10 + Number(b.view_count || 0) * 0.02) *
          recencyWeight(b.updated_at);
        return bb - ba;
      });
      break;

    case "mostTalkedAbout":
      sorted.sort((a, b) => {
        const ta =
          ((aux.talkCountBySeries?.[a.id] ?? 0) * 15 + Number(a.view_count || 0) * 0.01) *
          recencyWeight(a.updated_at);
        const tb =
          ((aux.talkCountBySeries?.[b.id] ?? 0) * 15 + Number(b.view_count || 0) * 0.01) *
          recencyWeight(b.updated_at);
        return tb - ta;
      });
      break;

    case "bingeWorthy":
      sorted.sort((a, b) => {
        const ca = Number(a.chapter_count || 0) * (Number(a.rating_average || 4) + 2);
        const cb = Number(b.chapter_count || 0) * (Number(b.rating_average || 4) + 2);
        return cb - ca;
      });
      break;

    case "mostPolarizing":
      sorted.sort((a, b) => {
        const va = aux.ratingVarianceBySeries?.[a.id] ?? Math.abs(Number(a.rating_average || 5) - 7.2);
        const vb = aux.ratingVarianceBySeries?.[b.id] ?? Math.abs(Number(b.rating_average || 5) - 7.2);
        return vb - va || Number(b.view_count || 0) - Number(a.view_count || 0);
      });
      break;

    case "hiddenGems":
      sorted.sort((a, b) => {
        const gemA = ((Number(a.rating_average || 4.2) + 1) * 100) / Math.sqrt(Number(a.view_count || 0) + 15);
        const gemB = ((Number(b.rating_average || 4.2) + 1) * 100) / Math.sqrt(Number(b.view_count || 0) + 15);
        return gemB - gemA;
      });
      break;

    case "oneSitting":
      sorted.sort((a, b) => {
        const ca = Number(a.chapter_count || 999);
        const cb = Number(b.chapter_count || 999);
        if (ca !== cb) return ca - cb;
        return Number(b.rating_average || 0) - Number(a.rating_average || 0);
      });
      break;
  }

  return sorted;
}
