import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  loadAllSeriesCmsMetaMap,
  saveSeriesCmsMetaFallback,
} from "@/lib/admin/server-service";
import {
  extractTrackerLinksFromMangaBaka,
  getMangaBakaSeriesBySourceId,
  getMangaBakaSeriesFull,
  getMangaBakaSeriesImages,
  matchMangaBakaSeries,
  pickMangaBakaPrimaryTitle,
  searchMangaBakaSeries,
  type MangaBakaAnimeInfo,
  type MangaBakaSeriesRecord,
} from "@/lib/mangabaka";

export type MetadataProviderSource =
  | "atsu.moe"
  | "comick.dev"
  | "anilist.co"
  | "mangabaka.org";

export interface ExternalMetadataCandidate {
  atsuId: string | null;
  comickHid: string | null;
  comickSlug: string | null;
  anilistId?: number | null;
  mangabakaId?: number | null;
  title: string;
  englishTitle: string | null;
  otherNames: string[];
  authors: string[];
  type: "manhwa" | "manhua" | "manga" | "novel";
  status: "ongoing" | "completed" | "hiatus";
  releaseYear: number | null;
  synopsisPreview: string;
  sources: MetadataProviderSource[];
}

export interface ImportedSeriesMetadata {
  atsuId: string | null;
  comickHid: string | null;
  comickSlug: string | null;
  anilistId?: number | null;
  malId?: number | null;
  mangabakaId?: number | null;
  trackerLinks?: Record<string, string>;
  coverGalleryUrls?: string[];
  anime?: MangaBakaAnimeInfo | null;
  totalChapters?: number | null;
  finalVolume?: number | null;
  publisher?: string | null;
  originalLanguage?: string | null;
  title: string;
  alternativeTitles: string;
  altTitlesList: string[];
  description: string;
  author: string;
  artist: string;
  genres: string[];
  tags: string[];
  type: "manhwa" | "manhua" | "manga" | "novel";
  status: "ongoing" | "completed" | "hiatus";
  releaseYear: number | null;
  sources: MetadataProviderSource[];
}

export interface ApplyMetadataSelection {
  importSynopsis?: boolean;
  importAuthorArtist?: boolean;
  importAlternativeTitles?: boolean;
  importGenresAndTags?: boolean;
  importStatusAndYear?: boolean;
  importOriginType?: boolean;
  importTrackers?: boolean;
  importVolumeCovers?: boolean;
  replaceTaxonomy?: boolean;
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/**
 * Authoritative fallback map of Comick's `/genre` taxonomy IDs -> [name, group].
 * Used instantaneously when Cloudflare Workers cannot reach `atsu.moe` (AS13335 challenge)
 * or if `api.comick.dev/genre` is temporarily rate-limited, while also refreshing live from `/genre`.
 */
const COMICK_TAXONOMY_FALLBACK: ReadonlyArray<readonly [number, string, string]> = [
  [1, "Gender Bender", "Genre"],
  [2, "Adult", "Content"],
  [3, "Mature", "Content"],
  [4, "Mahjong", "Theme"],
  [5, "Adult Cast", "Theme"],
  [6, "Space", "Theme"],
  [7, "Shounen", "Demographic"],
  [8, "Detective", "Theme"],
  [9, "Team Sports", "Theme"],
  [10, "Love Polygon", "Theme"],
  [11, "Visual Arts", "Theme"],
  [12, "Josei", "Demographic"],
  [13, "Racing", "Theme"],
  [14, "Seinen", "Demographic"],
  [15, "Suspense", "Genre"],
  [16, "School Life", "Theme"],
  [17, "Combat Sports", "Theme"],
  [18, "Gag Humor", "Theme"],
  [19, "Avant Garde", "Genre"],
  [20, "Organized Crime", "Theme"],
  [21, "Vampires", "Theme"],
  [22, "Gourmet", "Genre"],
  [23, "Superpowers", "Theme"],
  [24, "Game Elements", "Theme"],
  [25, "Shoujo", "Demographic"],
  [26, "Strategy Game", "Theme"],
  [27, "Mythology", "Theme"],
  [28, "CGDCT", "Theme"],
  [29, "Magical Girls", "Theme"],
  [30, "Urban Fantasy", "Theme"],
  [31, "Girls Love", "Genre"],
  [32, "Childcare", "Theme"],
  [33, "Parody", "Theme"],
  [34, "Showbiz", "Theme"],
  [35, "Boys Love", "Genre"],
  [36, "Hentai", "Content"],
  [37, "Magical Sex Shift", "Theme"],
  [38, "Otaku Culture", "Theme"],
  [39, "Office Workers", "Theme"],
  [40, "Iyashikei", "Theme"],
  [41, "Kids", "Demographic"],
  [42, "Performing Arts", "Theme"],
  [43, "High Stakes", "Theme"],
  [44, "Anthropomorphic", "Theme"],
  [45, "Idols (Female)", "Theme"],
  [46, "Erotica", "Content"],
  [47, "Pets", "Theme"],
  [48, "Educational", "Theme"],
  [49, "Idols (Male)", "Theme"],
  [50, "Love Status Quo", "Theme"],
  [243, "4-Koma", "Format"],
  [244, "Action", "Genre"],
  [245, "Adventure", "Genre"],
  [246, "Award Winning", "Format"],
  [247, "Comedy", "Genre"],
  [248, "Cooking", "Theme"],
  [249, "Doujinshi", "Format"],
  [250, "Drama", "Genre"],
  [251, "Ecchi", "Content"],
  [252, "Fantasy", "Genre"],
  [253, "Gyaru", "Theme"],
  [254, "Harem", "Genre"],
  [255, "Historical", "Genre"],
  [256, "Horror", "Genre"],
  [257, "Martial Arts", "Genre"],
  [258, "Mecha", "Genre"],
  [259, "Medical", "Genre"],
  [260, "Music", "Theme"],
  [261, "Mystery", "Genre"],
  [262, "Oneshot", "Format"],
  [263, "Psychological", "Genre"],
  [264, "Romance", "Genre"],
  [265, "School Life", "Genre"],
  [266, "Sci-Fi", "Genre"],
  [267, "Shoujo Ai", "Genre"],
  [268, "Shounen Ai", "Genre"],
  [269, "Slice of Life", "Genre"],
  [270, "Smut", "Content"],
  [271, "Sports", "Genre"],
  [272, "Supernatural", "Genre"],
  [273, "Tragedy", "Genre"],
  [274, "Long Strip", "Format"],
  [275, "Yaoi", "Genre"],
  [276, "Yuri", "Genre"],
  [277, "Game Elements", "Theme"],
  [278, "Isekai", "Genre"],
  [279, "Adaptation", "Format"],
  [280, "Anthology", "Format"],
  [281, "Webtoon", "Format"],
  [282, "Full Color", "Format"],
  [283, "User Created", "Format"],
  [284, "Official Colored", "Format"],
  [285, "Fan Colored", "Format"],
  [286, "Gore", "Content"],
  [287, "Sexual Violence", "Content"],
  [288, "Crime", "Genre"],
  [289, "Magical Girls", "Genre"],
  [290, "Philosophical", "Genre"],
  [291, "Superhero", "Genre"],
  [292, "Thriller", "Genre"],
  [293, "Wuxia", "Genre"],
  [294, "Aliens", "Theme"],
  [295, "Animals", "Theme"],
  [296, "Crossdressing", "Theme"],
  [297, "Demons", "Theme"],
  [298, "Delinquents", "Theme"],
  [299, "Genderswap", "Theme"],
  [300, "Ghosts & Spirits", "Theme"],
  [301, "Monster Girls", "Theme"],
  [302, "Loli", "Theme"],
  [303, "Magic", "Genre"],
  [304, "Military", "Theme"],
  [305, "Monsters", "Genre"],
  [306, "Ninja", "Theme"],
  [307, "Office Workers", "Theme"],
  [308, "Police", "Theme"],
  [309, "Post-Apocalyptic", "Theme"],
  [310, "Reincarnation", "Genre"],
  [311, "Reverse Harem", "Theme"],
  [312, "Samurai", "Theme"],
  [313, "Shota", "Theme"],
  [314, "Survival", "Theme"],
  [315, "Time Travel", "Theme"],
  [316, "Vampires", "Theme"],
  [317, "Traditional Games", "Theme"],
  [318, "Virtual Reality", "Theme"],
  [319, "Zombies", "Theme"],
  [320, "Incest", "Content"],
  [321, "Mafia", "Theme"],
  [322, "Villainess", "Theme"],
];

/**
 * Core genres aligned with `public.genres` and `SeriesHeader.tsx` (`CORE_GENRES_SET`).
 */
const CORE_GENRE_NAMES = new Map<string, string>([
  ["action", "Action"],
  ["adventure", "Adventure"],
  ["boys love", "Boys Love"],
  ["comedy", "Comedy"],
  ["crime", "Crime"],
  ["cultivation", "Cultivation"],
  ["cyberpunk", "Cyberpunk"],
  ["drama", "Drama"],
  ["ecchi", "Ecchi"],
  ["fantasy", "Fantasy"],
  ["girls love", "Girls Love"],
  ["harem", "Harem"],
  ["historical", "Historical"],
  ["horror", "Horror"],
  ["isekai", "Isekai"],
  ["josei", "Josei"],
  ["magic", "Magic"],
  ["magical girls", "Magical Girls"],
  ["martial arts", "Martial Arts"],
  ["mecha", "Mecha"],
  ["medical", "Medical"],
  ["monsters", "Monsters"],
  ["murim", "Murim"],
  ["mystery", "Mystery"],
  ["philosophical", "Philosophical"],
  ["psychological", "Psychological"],
  ["regression", "Regression"],
  ["reincarnation", "Reincarnation"],
  ["revenge", "Revenge"],
  ["romance", "Romance"],
  ["school life", "School Life"],
  ["sci-fi", "Sci-Fi"],
  ["scifi", "Sci-Fi"],
  ["science fiction", "Sci-Fi"],
  ["seinen", "Seinen"],
  ["shoujo", "Shoujo"],
  ["shoujo ai", "Girls Love"],
  ["shounen", "Shounen"],
  ["shounen ai", "Boys Love"],
  ["slice of life", "Slice of Life"],
  ["sports", "Sports"],
  ["superhero", "Superhero"],
  ["supernatural", "Supernatural"],
  ["suspense", "Thriller"],
  ["thriller", "Thriller"],
  ["tragedy", "Tragedy"],
  ["wuxia", "Wuxia"],
  ["xianxia", "Cultivation"],
  ["xuanhuan", "Cultivation"],
  ["yaoi", "Yaoi"],
  ["yuri", "Yuri"],
]);

/**
 * Canonical tag aliases so external providers map cleanly onto existing VNRScans `public.tags`
 * without generating near-duplicate singular/plural rows.
 */
const TAG_CANONICAL_ALIASES: Record<string, string> = {
  "super power": "Superpowers",
  "super powers": "Superpowers",
  superpowers: "Superpowers",
  dungeon: "Dungeons",
  dungeons: "Dungeons",
  necromancy: "Necromancer",
  necromancer: "Necromancer",
  "web comic": "Webtoon",
  webcomic: "Webtoon",
  webtoon: "Webtoon",
  "video game": "Game Elements",
  "video games": "Game Elements",
  "game elements": "Game Elements",
  "level system": "System",
  system: "System",
  "ghosts": "Ghosts & Spirits",
  "ghost": "Ghosts & Spirits",
  "ghosts & spirits": "Ghosts & Spirits",
  "high stakes game": "High Stakes",
  "high stakes": "High Stakes",
  "anti-hero": "Antihero",
  antihero: "Antihero",
  assassin: "Assassins",
  assassins: "Assassins",
  alien: "Aliens",
  aliens: "Aliens",
  monster: "Monsters",
  vampire: "Vampires",
  vampires: "Vampires",
  zombie: "Zombies",
  zombies: "Zombies",
  demon: "Demons",
  demons: "Demons",
  school: "Academy",
  workplace: "Office Workers",
};

/**
 * Editorial/release packaging labels that add clutter rather than story discovery value.
 */
const IGNORED_TAXONOMY_LABELS = new Set([
  "user created",
  "official colored",
  "fan colored",
  "adaptation",
  "award winning",
  "long strip",
  "adult",
  "hentai",
  "erotica",
  "smut",
  "sexual violence",
  "incest",
  "loli",
  "shota",
]);

let cachedComickGenres: Map<number, { name: string; group: string }> | null = null;
let cachedComickGenresAt = 0;

async function getComickGenreMap(): Promise<Map<number, { name: string; group: string }>> {
  const now = Date.now();
  if (cachedComickGenres && now - cachedComickGenresAt < 60 * 60 * 1000) {
    return cachedComickGenres;
  }

  const map = new Map<number, { name: string; group: string }>();
  for (const [id, name, group] of COMICK_TAXONOMY_FALLBACK) {
    map.set(id, { name, group });
  }

  const liveList = await fetchJsonSafe("https://api.comick.dev/genre", 4500);
  if (Array.isArray(liveList) && liveList.length > 0) {
    for (const entry of liveList) {
      const id = Number(entry?.id);
      const name = String(entry?.name || "").trim();
      const group = String(entry?.group || "Theme").trim();
      if (Number.isFinite(id) && name && !map.has(id)) {
        map.set(id, { name, group });
      }
    }
  }

  cachedComickGenres = map;
  cachedComickGenresAt = now;
  return map;
}

export function normalizeExtractedTaxonomy(input: {
  rawGenres: string[];
  rawTags: string[];
  maxTags?: number;
}): { genres: string[]; tags: string[] } {
  const maxTags = input.maxTags ?? 24;
  const genreMap = new Map<string, string>();
  const tagMap = new Map<string, string>();

  const considerItem = (rawName: string, preferGenre: boolean) => {
    const trimmed = String(rawName || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!trimmed) return;
    const lower = trimmed.toLowerCase();
    if (IGNORED_TAXONOMY_LABELS.has(lower)) return;

    const aliased = TAG_CANONICAL_ALIASES[lower] || trimmed;
    const aliasedLower = aliased.toLowerCase();
    if (IGNORED_TAXONOMY_LABELS.has(aliasedLower)) return;

    const coreGenre = CORE_GENRE_NAMES.get(aliasedLower) || CORE_GENRE_NAMES.get(lower);
    if (coreGenre) {
      const key = toTaxonomySlug(coreGenre);
      if (key && !genreMap.has(key)) {
        genreMap.set(key, coreGenre);
      }
      return;
    }

    if (preferGenre) {
      const key = toTaxonomySlug(aliased);
      if (key && !genreMap.has(key)) {
        genreMap.set(key, aliased);
      }
      return;
    }

    const key = toTaxonomySlug(aliased);
    if (key && !genreMap.has(key) && !tagMap.has(key)) {
      tagMap.set(key, aliased);
    }
  };

  for (const g of input.rawGenres) considerItem(g, true);
  for (const t of input.rawTags) considerItem(t, false);

  // Remove any tag whose slug ended up in genres
  for (const gKey of genreMap.keys()) {
    tagMap.delete(gKey);
  }

  return {
    genres: Array.from(genreMap.values()),
    tags: Array.from(tagMap.values()).slice(0, maxTags),
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCodePoint(n) : _;
    });
}

export function cleanSynopsisText(raw: unknown): string {
  if (!raw) return "";
  const str = String(raw)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p\s*>/gi, "\n\n")
    .replace(/<\/div\s*>/gi, "\n")
    .replace(/<li\s*>/gi, "• ")
    .replace(/<\/li\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n*\(Source:\s*[^)]+\)\s*$/i, "");
  return decodeHtmlEntities(str)
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeSeriesType(
  rawType?: unknown,
  rawCountry?: unknown
): "manhwa" | "manhua" | "manga" | "novel" {
  const t = String(rawType || "").toLowerCase().trim();
  if (t.includes("novel")) return "novel";
  if (t === "manhwa" || t.includes("korean")) return "manhwa";
  if (t === "manhua" || t.includes("chinese")) return "manhua";
  if (t.includes("japanese") || t === "oel") return "manga";

  // Check country before generic "manga" (AniList sets format="MANGA" for KR manhwa & CN manhua)
  const c = String(rawCountry || "").toLowerCase().trim();
  if (c === "kr" || c === "ko") return "manhwa";
  if (c === "cn" || c === "zh" || c === "hk" || c === "tw") return "manhua";
  if (c === "jp" || c === "ja") return "manga";

  if (t === "manga") return "manga";
  return "manhwa";
}

function normalizeSeriesStatus(rawStatus?: unknown): "ongoing" | "completed" | "hiatus" {
  if (typeof rawStatus === "number") {
    if (rawStatus === 2) return "completed";
    if (rawStatus === 4) return "hiatus";
    return "ongoing";
  }
  const s = String(rawStatus || "").toLowerCase().trim();
  if (s.includes("complet") || s.includes("finish")) return "completed";
  if (s.includes("hiatus") || s.includes("pause")) return "hiatus";
  return "ongoing";
}

function normalizeReleaseYear(rawYear?: unknown): number | null {
  if (rawYear == null || rawYear === "") return null;
  const match = String(rawYear).match(/\b(19\d{2}|20\d{2})\b/);
  if (!match) return null;
  const yr = Number(match[1]);
  return yr >= 1950 && yr <= 2100 ? yr : null;
}

export function toTaxonomySlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseInputQuery(rawInput: string): {
  directAtsuId: string | null;
  comickSlugHint: string | null;
  directAnilistId: number | null;
  directMangabakaId: number | null;
  searchQuery: string;
} {
  const trimmed = rawInput.trim().slice(0, 240);

  // Direct mangabaka.org URL: https://mangabaka.org/manhwa/3397/Solo-Leveling or https://mangabaka.org/3397
  const mbMatch = trimmed.match(
    /mangabaka\.org\/(?:(?:manga|manhwa|manhua|novel|oel|other|series)\/)?(\d{1,10})(?:\/([A-Za-z0-9_-]+))?/i
  );
  if (mbMatch) {
    const mbId = Number(mbMatch[1]);
    const readableSlug = mbMatch[2] ? mbMatch[2].replace(/[-_]+/g, " ").trim() : String(mbId);
    return {
      directAtsuId: null,
      comickSlugHint: null,
      directAnilistId: null,
      directMangabakaId: Number.isFinite(mbId) && mbId > 0 ? mbId : null,
      searchQuery: readableSlug || String(mbId),
    };
  }

  // Direct atsu.moe URL: https://atsu.moe/manga/<id>
  const atsuMatch = trimmed.match(/atsu\.moe\/manga\/([A-Za-z0-9_-]{3,40})/i);
  if (atsuMatch) {
    return {
      directAtsuId: atsuMatch[1],
      comickSlugHint: null,
      directAnilistId: null,
      directMangabakaId: null,
      searchQuery: atsuMatch[1],
    };
  }

  // Direct comick.dev / comick.io URL: https://comick.dev/comic/<slug>
  const comickMatch = trimmed.match(/comick\.(?:dev|io)\/comic\/([A-Za-z0-9_-]{2,140})/i);
  if (comickMatch) {
    const rawSlug = comickMatch[1];
    const readable = rawSlug
      .replace(/^\d{1,3}-/, "")
      .replace(/[-_]+/g, " ")
      .trim();
    return {
      directAtsuId: null,
      comickSlugHint: rawSlug,
      directAnilistId: null,
      directMangabakaId: null,
      searchQuery: readable || rawSlug,
    };
  }

  // Direct anilist.co URL: https://anilist.co/manga/<id>/...
  const anilistMatch = trimmed.match(/anilist\.co\/manga\/(\d{1,10})/i);
  if (anilistMatch) {
    const idNum = Number(anilistMatch[1]);
    return {
      directAtsuId: null,
      comickSlugHint: null,
      directAnilistId: Number.isFinite(idNum) && idNum > 0 ? idNum : null,
      directMangabakaId: null,
      searchQuery: String(idNum),
    };
  }

  return {
    directAtsuId: null,
    comickSlugHint: null,
    directAnilistId: null,
    directMangabakaId: null,
    searchQuery: trimmed,
  };
}

async function fetchJsonSafe(url: string, timeoutMs = 8000): Promise<any | null> {
  const parsed = new URL(url);
  if (parsed.hostname !== "atsu.moe" && parsed.hostname !== "api.comick.dev") {
    throw new Error("Disallowed metadata host");
  }
  try {
    const res = await fetch(parsed.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": BROWSER_UA,
      },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("json")) return null;
    return await res.json();
  } catch {
    return null;
  }
}

const ANILIST_MEDIA_FIELDS = `
  id
  countryOfOrigin
  format
  status
  startDate { year }
  title { romaji english native }
  synonyms
  description(asHtml: false)
  genres
  tags { name category rank isMediaSpoiler isGeneralSpoiler }
  staff(perPage: 16) {
    edges {
      role
      node { name { full } }
    }
  }
`;

async function queryAnilistSafe(
  query: string,
  variables: Record<string, unknown>,
  timeoutMs = 7000
): Promise<any | null> {
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "VNRScans/1.0 (+https://vnrscans.com)",
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as any;
    return json?.data ?? null;
  } catch {
    return null;
  }
}

export function extractAnilistCreators(staffEdges: unknown): {
  writers: string[];
  artists: string[];
} {
  const edges = Array.isArray(staffEdges) ? staffEdges : [];
  const writers: string[] = [];
  const artists: string[] = [];
  const excludedRoleRe =
    /\b(translator|translation|lettering|letterer|touch-up|touchup|editing|editor|assistant|localization|proofread|logo|design|publisher|producer)\b/i;

  for (const edge of edges) {
    const role = String(edge?.role || "").trim();
    const name = String(edge?.node?.name?.full || "").trim();
    if (!name || !role) continue;
    if (excludedRoleRe.test(role)) continue;

    const isStory = /\b(story|original creator|original story|author|writer|script)\b/i.test(role);
    const isArt = /\b(art|artist|illustration|illustrator)\b/i.test(role);

    if (isStory) writers.push(name);
    if (isArt) artists.push(name);
  }

  return {
    writers: dedupeCaseInsensitive(writers),
    artists: dedupeCaseInsensitive(artists),
  };
}

function dedupeCaseInsensitive(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    const k = clean.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(clean);
  }
  return out;
}

function normalizeTitleKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, "");
}

function anilistMatchesTitle(media: any, targetTitle: string): boolean {
  const targetKey = normalizeTitleKey(targetTitle);
  if (!targetKey) return false;
  const candidates: string[] = [
    media?.title?.english,
    media?.title?.romaji,
    media?.title?.native,
    ...(Array.isArray(media?.synonyms) ? media.synonyms : []),
  ]
    .map((v) => String(v || "").trim())
    .filter(Boolean);

  for (const cand of candidates) {
    const ck = normalizeTitleKey(cand);
    if (!ck) continue;
    if (ck === targetKey) return true;
    if (targetKey.length >= 6 && (ck.includes(targetKey) || targetKey.includes(ck))) {
      return true;
    }
  }
  return false;
}

export async function searchExternalSeriesMetadata(
  rawQuery: string
): Promise<ExternalMetadataCandidate[]> {
  const {
    directAtsuId,
    comickSlugHint,
    directAnilistId,
    directMangabakaId,
    searchQuery,
  } = parseInputQuery(rawQuery);
  if (!searchQuery) return [];

  if (directAtsuId || directAnilistId || directMangabakaId) {
    const details = await fetchExternalSeriesMetadataDetails({
      atsuId: directAtsuId,
      anilistId: directAnilistId,
      mangabakaId: directMangabakaId,
      title: directMangabakaId ? searchQuery : null,
    });
    if (details) {
      return [
        {
          atsuId: details.atsuId,
          comickHid: details.comickHid,
          comickSlug: details.comickSlug,
          anilistId: details.anilistId ?? null,
          mangabakaId: details.mangabakaId ?? null,
          title: details.title,
          englishTitle: details.title,
          otherNames: details.altTitlesList,
          authors: dedupeCaseInsensitive([details.author, details.artist].filter(Boolean)),
          type: details.type,
          status: details.status,
          releaseYear: details.releaseYear,
          synopsisPreview: details.description.slice(0, 220),
          sources: details.sources,
        },
      ];
    }
  }

  const atsuSearchUrl = `https://atsu.moe/collections/manga/documents/search?q=${encodeURIComponent(
    searchQuery
  )}&query_by=title,englishTitle,otherNames&limit=8`;
  const comickSearchUrl = `https://api.comick.dev/v1.0/search?q=${encodeURIComponent(
    searchQuery
  )}&limit=6&tachiyomi=true`;
  const anilistSearchQuery = `
    query ($search: String) {
      Page(perPage: 6) {
        media(search: $search, type: MANGA, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
          ${ANILIST_MEDIA_FIELDS}
        }
      }
    }
  `;

  const [atsuJson, comickJson, anilistData, mangabakaHits] = await Promise.all([
    fetchJsonSafe(atsuSearchUrl),
    fetchJsonSafe(comickSearchUrl),
    queryAnilistSafe(anilistSearchQuery, { search: searchQuery }),
    searchMangaBakaSeries(searchQuery, 6),
  ]);

  const atsuHits: any[] = Array.isArray(atsuJson?.hits)
    ? atsuJson.hits.map((h: any) => h?.document).filter(Boolean)
    : [];
  const rawComickHits: any[] = Array.isArray(comickJson) ? comickJson : [];
  const comickHits = comickSlugHint
    ? [...rawComickHits].sort((a, b) => {
        const aExact =
          String(a?.slug || "").toLowerCase() === comickSlugHint.toLowerCase() ||
          String(a?.hid || "").toLowerCase() === comickSlugHint.toLowerCase();
        const bExact =
          String(b?.slug || "").toLowerCase() === comickSlugHint.toLowerCase() ||
          String(b?.hid || "").toLowerCase() === comickSlugHint.toLowerCase();
        return Number(bExact) - Number(aExact);
      })
    : rawComickHits;
  const anilistHits: any[] = Array.isArray(anilistData?.Page?.media)
    ? anilistData.Page.media
    : [];

  const comickByHid = new Map<string, any>();
  const comickByTitle = new Map<string, any>();
  for (const item of comickHits) {
    if (item?.hid) comickByHid.set(String(item.hid), item);
    if (item?.title) comickByTitle.set(normalizeTitleKey(String(item.title)), item);
  }

  const anilistById = new Map<number, any>();
  const anilistByTitle = new Map<string, any>();
  for (const m of anilistHits) {
    if (m?.id) anilistById.set(Number(m.id), m);
    for (const t of [m?.title?.english, m?.title?.romaji, m?.title?.native]) {
      if (t) {
        const k = normalizeTitleKey(String(t));
        if (k && !anilistByTitle.has(k)) anilistByTitle.set(k, m);
      }
    }
  }

  const mangabakaByAnilistId = new Map<number, MangaBakaSeriesRecord>();
  const mangabakaByTitle = new Map<string, MangaBakaSeriesRecord>();
  for (const mb of mangabakaHits) {
    const mbAni = Number(mb?.source?.anilist?.id || 0);
    if (mbAni > 0) mangabakaByAnilistId.set(mbAni, mb);
    const pTitle = pickMangaBakaPrimaryTitle(mb);
    if (pTitle) {
      const k = normalizeTitleKey(pTitle);
      if (k && !mangabakaByTitle.has(k)) mangabakaByTitle.set(k, mb);
    }
    for (const t of mb?.titles || []) {
      if (t?.title) {
        const k = normalizeTitleKey(t.title);
        if (k && !mangabakaByTitle.has(k)) mangabakaByTitle.set(k, mb);
      }
    }
  }

  const results: ExternalMetadataCandidate[] = [];
  const matchedComickHids = new Set<string>();
  const matchedAnilistIds = new Set<number>();
  const matchedMangabakaIds = new Set<number>();

  for (const doc of atsuHits) {
    const atsuId = doc.id ? String(doc.id) : null;
    const comickHid = doc.comickHid ? String(doc.comickHid) : null;
    const primaryTitle = String(doc.englishTitle || doc.title || "").trim();
    if (!primaryTitle) continue;

    const matchedComick =
      (comickHid && comickByHid.get(comickHid)) ||
      comickByTitle.get(normalizeTitleKey(primaryTitle)) ||
      (doc.title ? comickByTitle.get(normalizeTitleKey(String(doc.title))) : null) ||
      null;

    if (matchedComick?.hid) matchedComickHids.add(String(matchedComick.hid));

    const extAnilistId = Number(
      doc.anilistId || matchedComick?.external_ids?.anilist || 0
    );
    const matchedAnilist =
      (extAnilistId > 0 && anilistById.get(extAnilistId)) ||
      anilistByTitle.get(normalizeTitleKey(primaryTitle)) ||
      (doc.title ? anilistByTitle.get(normalizeTitleKey(String(doc.title))) : null) ||
      null;

    if (matchedAnilist?.id) matchedAnilistIds.add(Number(matchedAnilist.id));

    const otherNamesSet = new Set<string>();
    const addOther = (val: unknown) => {
      const clean = String(val || "").trim();
      if (clean && clean.toLowerCase() !== primaryTitle.toLowerCase()) {
        otherNamesSet.add(clean);
      }
    };
    addOther(doc.title);
    if (Array.isArray(doc.otherNames)) doc.otherNames.forEach(addOther);
    if (Array.isArray(matchedComick?.md_titles)) {
      matchedComick.md_titles.forEach((t: any) => addOther(t?.title));
    }
    if (matchedAnilist) {
      addOther(matchedAnilist.title?.english);
      addOther(matchedAnilist.title?.romaji);
      addOther(matchedAnilist.title?.native);
      if (Array.isArray(matchedAnilist.synonyms)) matchedAnilist.synonyms.forEach(addOther);
    }

    const resolvedAniForRow =
      (matchedAnilist?.id ? Number(matchedAnilist.id) : null) ||
      (extAnilistId > 0 ? extAnilistId : null);
    const matchedMb =
      (resolvedAniForRow && mangabakaByAnilistId.get(resolvedAniForRow)) ||
      mangabakaByTitle.get(normalizeTitleKey(primaryTitle)) ||
      (doc.title ? mangabakaByTitle.get(normalizeTitleKey(String(doc.title))) : null) ||
      null;
    if (matchedMb?.id) matchedMangabakaIds.add(Number(matchedMb.id));

    const sources: MetadataProviderSource[] = ["atsu.moe"];
    if (matchedComick || comickHid) sources.push("comick.dev");
    if (matchedAnilist) sources.push("anilist.co");
    if (matchedMb) sources.push("mangabaka.org");

    const docAuthors = Array.isArray(doc.authors)
      ? doc.authors
          .map((a: any) => String(typeof a === "string" ? a : a?.name || "").trim())
          .filter(Boolean)
      : [];
    const aniCreators = matchedAnilist
      ? extractAnilistCreators(matchedAnilist.staff?.edges)
      : { writers: [], artists: [] };

    results.push({
      atsuId,
      comickHid: comickHid || (matchedComick?.hid ? String(matchedComick.hid) : null),
      comickSlug: matchedComick?.slug ? String(matchedComick.slug) : null,
      anilistId: resolvedAniForRow,
      mangabakaId: matchedMb?.id ? Number(matchedMb.id) : null,
      title: primaryTitle,
      englishTitle: doc.englishTitle ? String(doc.englishTitle) : null,
      otherNames: Array.from(otherNamesSet).slice(0, 16),
      authors: dedupeCaseInsensitive([
        ...docAuthors,
        ...aniCreators.writers,
        ...aniCreators.artists,
      ]),
      type: normalizeSeriesType(
        doc.type ?? matchedAnilist?.format,
        matchedComick?.country ?? matchedAnilist?.countryOfOrigin
      ),
      status: normalizeSeriesStatus(
        doc.status ?? matchedComick?.status ?? matchedAnilist?.status
      ),
      releaseYear: normalizeReleaseYear(
        doc.year ??
          doc.released ??
          matchedComick?.year ??
          matchedAnilist?.startDate?.year
      ),
      synopsisPreview: cleanSynopsisText(
        doc.synopsis ?? matchedComick?.desc ?? matchedAnilist?.description
      ).slice(0, 220),
      sources,
    });
  }

  for (const item of comickHits) {
    const hid = item?.hid ? String(item.hid) : null;
    if (hid && matchedComickHids.has(hid)) continue;
    const primaryTitle = String(item?.title || "").trim();
    if (!primaryTitle) continue;

    const extAnilistId = Number(item?.external_ids?.anilist || 0);
    const matchedAnilist =
      (extAnilistId > 0 && anilistById.get(extAnilistId)) ||
      anilistByTitle.get(normalizeTitleKey(primaryTitle)) ||
      null;
    if (matchedAnilist?.id) matchedAnilistIds.add(Number(matchedAnilist.id));

    const otherNamesSet = new Set<string>();
    const addOther = (val: unknown) => {
      const clean = String(val || "").trim();
      if (clean && clean.toLowerCase() !== primaryTitle.toLowerCase()) {
        otherNamesSet.add(clean);
      }
    };
    if (Array.isArray(item?.md_titles)) {
      item.md_titles.forEach((t: any) => addOther(t?.title));
    }
    if (matchedAnilist) {
      addOther(matchedAnilist.title?.english);
      addOther(matchedAnilist.title?.romaji);
      addOther(matchedAnilist.title?.native);
      if (Array.isArray(matchedAnilist.synonyms)) matchedAnilist.synonyms.forEach(addOther);
    }

    const aniCreators = matchedAnilist
      ? extractAnilistCreators(matchedAnilist.staff?.edges)
      : { writers: [], artists: [] };

    const sources: MetadataProviderSource[] = ["comick.dev"];
    if (matchedAnilist) sources.push("anilist.co");

    results.push({
      atsuId: null,
      comickHid: hid,
      comickSlug: item?.slug ? String(item.slug) : null,
      anilistId:
        (matchedAnilist?.id ? Number(matchedAnilist.id) : null) ||
        (extAnilistId > 0 ? extAnilistId : null),
      title: primaryTitle,
      englishTitle: primaryTitle,
      otherNames: Array.from(otherNamesSet).slice(0, 16),
      authors: dedupeCaseInsensitive([...aniCreators.writers, ...aniCreators.artists]),
      type: normalizeSeriesType(
        item?.media_type ?? matchedAnilist?.format,
        item?.country ?? matchedAnilist?.countryOfOrigin
      ),
      status: normalizeSeriesStatus(item?.status ?? matchedAnilist?.status),
      releaseYear: normalizeReleaseYear(
        item?.year ?? item?.mu_comics?.year ?? matchedAnilist?.startDate?.year
      ),
      synopsisPreview: cleanSynopsisText(item?.desc ?? matchedAnilist?.description).slice(
        0,
        220
      ),
      sources,
    });
  }

  for (const media of anilistHits) {
    const id = Number(media?.id || 0);
    if (!id || matchedAnilistIds.has(id)) continue;
    const primaryTitle = String(
      media?.title?.english || media?.title?.romaji || media?.title?.native || ""
    ).trim();
    if (!primaryTitle) continue;

    const otherNames = dedupeCaseInsensitive(
      [
        media?.title?.romaji,
        media?.title?.native,
        ...(Array.isArray(media?.synonyms) ? media.synonyms : []),
      ]
        .map((v) => String(v || "").trim())
        .filter((v) => Boolean(v) && v.toLowerCase() !== primaryTitle.toLowerCase())
    ).slice(0, 16);

    const creators = extractAnilistCreators(media?.staff?.edges);

    results.push({
      atsuId: null,
      comickHid: null,
      comickSlug: null,
      anilistId: id,
      title: primaryTitle,
      englishTitle: media?.title?.english ? String(media.title.english) : null,
      otherNames,
      authors: dedupeCaseInsensitive([...creators.writers, ...creators.artists]),
      type: normalizeSeriesType(media?.format, media?.countryOfOrigin),
      status: normalizeSeriesStatus(media?.status),
      releaseYear: normalizeReleaseYear(media?.startDate?.year),
      synopsisPreview: cleanSynopsisText(media?.description).slice(0, 220),
      sources: ["anilist.co"],
    });
  }

  for (const mb of mangabakaHits) {
    const mbId = Number(mb?.id || 0);
    if (!mbId || matchedMangabakaIds.has(mbId)) continue;
    const mbAni = Number(mb?.source?.anilist?.id || 0);
    if (mbAni > 0 && matchedAnilistIds.has(mbAni)) continue;

    const primaryTitle = pickMangaBakaPrimaryTitle(mb);
    if (!primaryTitle) continue;

    const otherNames = dedupeCaseInsensitive(
      (mb.titles || [])
        .map((t) => String(t?.title || "").trim())
        .filter((v) => Boolean(v) && v.toLowerCase() !== primaryTitle.toLowerCase())
    ).slice(0, 16);

    results.push({
      atsuId: null,
      comickHid: null,
      comickSlug: null,
      anilistId: mbAni > 0 ? mbAni : null,
      mangabakaId: mbId,
      title: primaryTitle,
      englishTitle: primaryTitle,
      otherNames,
      authors: dedupeCaseInsensitive([...(mb.authors || []), ...(mb.artists || [])]),
      type: normalizeSeriesType(mb.type, mb.original_language),
      status: normalizeSeriesStatus(mb.status),
      releaseYear: normalizeReleaseYear(mb.published?.start_date),
      synopsisPreview: cleanSynopsisText(mb.description).slice(0, 220),
      sources: ["mangabaka.org"],
    });
  }

  return results.slice(0, 12);
}

export async function fetchExternalSeriesMetadataDetails(params: {
  atsuId?: string | null;
  comickHid?: string | null;
  comickSlug?: string | null;
  anilistId?: number | null;
  mangabakaId?: number | null;
  title?: string | null;
  releaseYear?: number | null;
}): Promise<ImportedSeriesMetadata | null> {
  let resolvedAtsuId = params.atsuId?.trim() || null;

  // Pre-resolve direct MangaBaka ID if supplied first (e.g. mangabaka.org URL paste)
  let mangabakaRecord: MangaBakaSeriesRecord | null =
    params.mangabakaId && params.mangabakaId > 0
      ? await getMangaBakaSeriesFull(Number(params.mangabakaId))
      : null;

  const mbSeedTitle = mangabakaRecord ? pickMangaBakaPrimaryTitle(mangabakaRecord) : "";
  const initialQuery = (params.title || mbSeedTitle || params.comickSlug || "")
    .replace(/^\d{1,3}-/, "")
    .replace(/[-_]+/g, " ")
    .trim();

  // Resolve matching atsuId via title or comickHid when starting from a comick/anilist candidate
  if (!resolvedAtsuId && initialQuery) {
    const atsuSearch = await fetchJsonSafe(
      `https://atsu.moe/collections/manga/documents/search?q=${encodeURIComponent(
        initialQuery
      )}&query_by=title,englishTitle,otherNames&limit=6`
    );
    const docs: any[] = Array.isArray(atsuSearch?.hits)
      ? atsuSearch.hits.map((h: any) => h?.document).filter(Boolean)
      : [];
    const exactByHid =
      params.comickHid &&
      docs.find((d) => String(d.comickHid || "") === String(params.comickHid));
    const exactByTitle =
      params.title &&
      docs.find(
        (d) =>
          normalizeTitleKey(String(d.englishTitle || d.title || "")) ===
            normalizeTitleKey(params.title!) ||
          normalizeTitleKey(String(d.title || "")) === normalizeTitleKey(params.title!)
      );
    const picked = exactByHid || exactByTitle || docs[0];
    if (picked?.id) resolvedAtsuId = String(picked.id);
  }

  // Fetch atsu page & Comick genre dictionary in parallel
  const [pageJson, comickGenreMap] = await Promise.all([
    resolvedAtsuId
      ? fetchJsonSafe(
          `https://atsu.moe/api/manga/page?id=${encodeURIComponent(resolvedAtsuId)}`
        )
      : Promise.resolve(null),
    getComickGenreMap(),
  ]);
  const mangaPage: any = pageJson?.mangaPage || pageJson || null;

  // Comick search enrichment (resolves numeric `genres`, `md_titles`, `external_ids.anilist`, `desc`, `country`)
  const lookupTitle = String(
    mangaPage?.englishTitle || mangaPage?.title || params.title || initialQuery || ""
  ).trim();

  let comickMatch: any = null;
  if (lookupTitle) {
    const comickList = await fetchJsonSafe(
      `https://api.comick.dev/v1.0/search?q=${encodeURIComponent(
        lookupTitle
      )}&limit=6&tachiyomi=true`
    );
    if (Array.isArray(comickList)) {
      const targetHid = mangaPage?.comickHid || params.comickHid;
      const targetSlug = params.comickSlug?.trim().toLowerCase();
      comickMatch =
        (targetHid && comickList.find((c: any) => String(c?.hid) === String(targetHid))) ||
        (targetSlug &&
          comickList.find((c: any) => String(c?.slug || "").toLowerCase() === targetSlug)) ||
        comickList.find(
          (c: any) => normalizeTitleKey(String(c?.title || "")) === normalizeTitleKey(lookupTitle)
        ) ||
        null;
    }
  }

  // AniList enrichment (resolves genres, non-spoiler tags, separated Story vs Art staff, and localized titles)
  const resolvedAnilistId = Number(
    params.anilistId ||
      mangabakaRecord?.source?.anilist?.id ||
      mangaPage?.anilistId ||
      comickMatch?.external_ids?.anilist ||
      0
  );

  let anilistMedia: any = null;
  if (resolvedAnilistId > 0) {
    const aniData = await queryAnilistSafe(
      `query ($id: Int) { Media(id: $id, type: MANGA) { ${ANILIST_MEDIA_FIELDS} } }`,
      { id: resolvedAnilistId }
    );
    anilistMedia = aniData?.Media ?? null;
  } else if (lookupTitle) {
    const aniData = await queryAnilistSafe(
      `query ($search: String) { Media(search: $search, type: MANGA, sort: [SEARCH_MATCH, POPULARITY_DESC]) { ${ANILIST_MEDIA_FIELDS} } }`,
      { search: lookupTitle }
    );
    const candidate = aniData?.Media ?? null;
    if (candidate && anilistMatchesTitle(candidate, lookupTitle)) {
      anilistMedia = candidate;
    }
  }

  // MangaBaka enrichment (cross-site tracker IDs across 7+ trackers, weighted tags, anime start/end chapters, & volume cover gallery)
  const effectiveAnilistForMb = Number(anilistMedia?.id || resolvedAnilistId || 0);
  if (!mangabakaRecord) {
    if (effectiveAnilistForMb > 0) {
      mangabakaRecord = await getMangaBakaSeriesBySourceId("anilist", effectiveAnilistForMb);
    }
    if (!mangabakaRecord && lookupTitle) {
      const mbMatches = await matchMangaBakaSeries(lookupTitle, 3);
      const matched =
        mbMatches.find(
          (m) =>
            normalizeTitleKey(pickMangaBakaPrimaryTitle(m)) === normalizeTitleKey(lookupTitle) ||
            (m.titles || []).some((t) => normalizeTitleKey(t.title || "") === normalizeTitleKey(lookupTitle))
        ) || null;
      if (matched?.id) {
        mangabakaRecord = await getMangaBakaSeriesFull(Number(matched.id));
      }
    }
  }

  const coverGalleryUrls = mangabakaRecord?.id
    ? await getMangaBakaSeriesImages(Number(mangabakaRecord.id), 12)
    : [];

  if (!mangaPage && !comickMatch && !anilistMedia && !mangabakaRecord) return null;

  const primaryTitle = String(
    mangaPage?.englishTitle ||
      mangaPage?.title ||
      comickMatch?.title ||
      anilistMedia?.title?.english ||
      (mangabakaRecord ? pickMangaBakaPrimaryTitle(mangabakaRecord) : "") ||
      anilistMedia?.title?.romaji ||
      anilistMedia?.title?.native ||
      params.title ||
      ""
  ).trim();

  // Multi-language alternative titles (Korean, Japanese, Chinese, Romaji, English variants)
  const altSet = new Set<string>();
  const pushAlt = (val: unknown) => {
    const clean = String(val || "").trim();
    if (!clean) return;
    if (clean.toLowerCase() === primaryTitle.toLowerCase()) return;
    altSet.add(clean);
  };

  pushAlt(mangaPage?.title);
  pushAlt(mangaPage?.englishTitle);
  if (Array.isArray(mangaPage?.otherNames)) {
    for (const name of mangaPage.otherNames) pushAlt(name);
  }
  if (Array.isArray(comickMatch?.md_titles)) {
    for (const entry of comickMatch.md_titles) pushAlt(entry?.title);
  }
  if (anilistMedia) {
    pushAlt(anilistMedia.title?.english);
    pushAlt(anilistMedia.title?.romaji);
    pushAlt(anilistMedia.title?.native);
    if (Array.isArray(anilistMedia.synonyms)) {
      for (const syn of anilistMedia.synonyms) pushAlt(syn);
    }
  }
  if (mangabakaRecord) {
    pushAlt(mangabakaRecord.native_title);
    pushAlt(mangabakaRecord.romanized_title);
    for (const t of mangabakaRecord.titles || []) {
      pushAlt(t?.title);
    }
  }

  // Author & Artist separation (merges atsu.moe + AniList staff credits cleanly)
  const rawAtsuAuthors: Array<{ name: string; type: string }> = Array.isArray(mangaPage?.authors)
    ? mangaPage.authors
        .map((a: any) =>
          typeof a === "string"
            ? { name: a.trim(), type: "Author" }
            : { name: String(a?.name || "").trim(), type: String(a?.type || "Author").trim() }
        )
        .filter((a: { name: string }) => Boolean(a.name))
    : [];

  const atsuWriters = rawAtsuAuthors
    .filter((a) => !a.type || /author|writer|story|creator|original/i.test(a.type))
    .map((a) => a.name);
  const atsuArtists = rawAtsuAuthors
    .filter((a) => /artist|illustrator|art/i.test(a.type))
    .map((a) => a.name);
  const atsuAllCreators = rawAtsuAuthors.map((a) => a.name);

  const aniCreators = anilistMedia
    ? extractAnilistCreators(anilistMedia.staff?.edges)
    : { writers: [], artists: [] };

  const writerNames = dedupeCaseInsensitive([
    ...(atsuWriters.length > 0 ? atsuWriters : aniCreators.writers),
    ...(mangabakaRecord?.authors || []),
  ]);
  const artistNames = dedupeCaseInsensitive([
    ...(atsuArtists.length > 0 ? atsuArtists : aniCreators.artists),
    ...(mangabakaRecord?.artists || []),
  ]);

  const fallbackAllCreators = dedupeCaseInsensitive([
    ...atsuAllCreators,
    ...aniCreators.writers,
    ...aniCreators.artists,
  ]);
  const finalAuthors = writerNames.length > 0 ? writerNames : fallbackAllCreators;
  const finalArtists = artistNames.length > 0 ? artistNames : finalAuthors;

  // Genres & Tags fusion across atsu.moe + Comick numeric taxonomy + AniList non-spoiler tags
  const rawGenres: string[] = [];
  const rawTags: string[] = [];

  if (Array.isArray(mangaPage?.genres)) {
    for (const g of mangaPage.genres) {
      const name = String(typeof g === "string" ? g : g?.name || "").trim();
      if (name) rawGenres.push(name);
    }
  }

  if (Array.isArray(mangaPage?.tags)) {
    for (const t of mangaPage.tags) {
      if (typeof t !== "string" && t?.isSpoiler) continue;
      const name = String(typeof t === "string" ? t : t?.name || "").trim();
      if (name) rawTags.push(name);
    }
  }

  if (Array.isArray(comickMatch?.genres)) {
    for (const rawId of comickMatch.genres) {
      if (typeof rawId === "string" && Number.isNaN(Number(rawId))) {
        rawGenres.push(rawId);
        continue;
      }
      const mapped = comickGenreMap.get(Number(rawId));
      if (!mapped) continue;
      if (mapped.group.toLowerCase() === "genre") {
        rawGenres.push(mapped.name);
      } else {
        rawTags.push(mapped.name);
      }
    }
  }

  if (Array.isArray(anilistMedia?.genres)) {
    for (const g of anilistMedia.genres) {
      const name = String(g || "").trim();
      if (name) rawGenres.push(name);
    }
  }

  if (Array.isArray(anilistMedia?.tags)) {
    const sortedAniTags = [...anilistMedia.tags]
      .filter((t: any) => t && !t.isMediaSpoiler && !t.isGeneralSpoiler && (t.rank ?? 50) >= 45)
      .sort((a: any, b: any) => Number(b?.rank ?? 0) - Number(a?.rank ?? 0));
    for (const t of sortedAniTags) {
      const name = String(t?.name || "").trim();
      if (name) rawTags.push(name);
    }
  }

  if (Array.isArray(mangabakaRecord?.tags)) {
    for (const t of mangabakaRecord.tags) {
      if (!t || t.is_spoiler || t.is_explicit) continue;
      const name = String(t.name || "").trim();
      if (!name) continue;
      if (t.is_genre) rawGenres.push(name);
      else rawTags.push(name);
    }
  }

  const { genres, tags } = normalizeExtractedTaxonomy({
    rawGenres,
    rawTags,
    maxTags: 28,
  });

  const description = cleanSynopsisText(
    mangaPage?.synopsis ??
      comickMatch?.desc ??
      mangabakaRecord?.description ??
      anilistMedia?.description ??
      ""
  );
  const type = normalizeSeriesType(
    mangaPage?.type ?? comickMatch?.media_type ?? mangabakaRecord?.type ?? anilistMedia?.format,
    comickMatch?.country ?? mangabakaRecord?.original_language ?? anilistMedia?.countryOfOrigin
  );
  const status = normalizeSeriesStatus(
    mangaPage?.status ?? comickMatch?.status ?? mangabakaRecord?.status ?? anilistMedia?.status
  );
  const releaseYear = normalizeReleaseYear(
    mangaPage?.released ??
      mangaPage?.year ??
      comickMatch?.year ??
      comickMatch?.mu_comics?.year ??
      mangabakaRecord?.published?.start_date ??
      anilistMedia?.startDate?.year ??
      params.releaseYear
  );

  const sources: MetadataProviderSource[] = [];
  if (mangaPage) sources.push("atsu.moe");
  if (comickMatch || mangaPage?.comickHid || params.comickHid) sources.push("comick.dev");
  if (anilistMedia) sources.push("anilist.co");
  if (mangabakaRecord) sources.push("mangabaka.org");

  const altTitlesList = Array.from(altSet);

  const mbExtracted = mangabakaRecord
    ? extractTrackerLinksFromMangaBaka(mangabakaRecord)
    : { mangabakaId: null, anilistId: null, malId: null, trackerLinks: {} };

  const finalAnilistId =
    (anilistMedia?.id ? Number(anilistMedia.id) : null) ||
    mbExtracted.anilistId ||
    (resolvedAnilistId > 0 ? resolvedAnilistId : null);
  const rawMalId = Number(
    mangaPage?.malId ||
      mbExtracted.malId ||
      comickMatch?.external_ids?.mal ||
      comickMatch?.links?.mal ||
      0
  );
  const finalMalId = Number.isInteger(rawMalId) && rawMalId > 0 ? rawMalId : null;
  const finalComickHid =
    String(mangaPage?.comickHid || comickMatch?.hid || params.comickHid || "") || null;
  const finalComickSlug =
    String(comickMatch?.slug || params.comickSlug || "") || null;

  // Harvest direct atsu.moe / comick.dev / anilist.co / mangabaka.org tracker links
  const trackerLinks: Record<string, string> = { ...mbExtracted.trackerLinks };
  const putSafeUrl = (key: string, candidate: unknown) => {
    if (typeof candidate !== "string" || !candidate.trim()) return;
    try {
      const u = new URL(candidate.trim());
      if (u.protocol === "https:") trackerLinks[key] = u.toString();
    } catch {}
  };

  if (finalAnilistId) trackerLinks.anilist = `https://anilist.co/manga/${finalAnilistId}`;
  if (finalMalId) {
    trackerLinks.mal = `https://myanimelist.net/manga/${finalMalId}`;
    trackerLinks.kuroiru = `https://kuroiru.co/manga/${finalMalId}`;
  }
  if (finalComickSlug || finalComickHid) {
    trackerLinks.comick = `https://comick.dev/comic/${encodeURIComponent(
      finalComickSlug || finalComickHid!
    )}`;
  }

  const extLinksObj =
    (mangaPage && typeof mangaPage.externalLinks === "object" && mangaPage.externalLinks) ||
    (mangaPage && typeof mangaPage.links === "object" && mangaPage.links) ||
    (comickMatch && typeof comickMatch.links === "object" && comickMatch.links) ||
    null;
  if (extLinksObj && !Array.isArray(extLinksObj)) {
    const rec = extLinksObj as Record<string, unknown>;
    putSafeUrl("anilist", rec.al || rec.anilist);
    putSafeUrl("mal", rec.mal || rec.myanimelist);
    putSafeUrl("kuroiru", rec.ko || rec.kuroiru);
    putSafeUrl("mangaupdates", rec.mu || rec.mangaupdates);
    putSafeUrl("mangabaka", rec.mb || rec.mangabaka);
    putSafeUrl("kenmei", rec.kenmei);
    putSafeUrl("animeplanet", rec.ap || rec.animeplanet || rec["anime-planet"]);
    putSafeUrl("kitsu", rec.kt || rec.kitsu);
    putSafeUrl("ann", rec.ann);
    putSafeUrl("comick", rec.comick);
    putSafeUrl("toraka", rec.toraka);
    putSafeUrl("source", rec.raw || rec.engtl || rec.source);
  } else if (Array.isArray(extLinksObj)) {
    for (const entry of extLinksObj) {
      const urlStr = typeof entry === "string" ? entry : String(entry?.url || entry?.href || "");
      if (!urlStr.startsWith("https://")) continue;
      if (urlStr.includes("anilist.co/")) putSafeUrl("anilist", urlStr);
      else if (urlStr.includes("myanimelist.net/")) putSafeUrl("mal", urlStr);
      else if (urlStr.includes("kuroiru.co/")) putSafeUrl("kuroiru", urlStr);
      else if (urlStr.includes("mangaupdates.com/")) putSafeUrl("mangaupdates", urlStr);
      else if (urlStr.includes("mangabaka.org/")) putSafeUrl("mangabaka", urlStr);
      else if (urlStr.includes("kenmei.co/")) putSafeUrl("kenmei", urlStr);
      else if (urlStr.includes("anime-planet.com/")) putSafeUrl("animeplanet", urlStr);
      else if (urlStr.includes("kitsu.io/")) putSafeUrl("kitsu", urlStr);
      else if (urlStr.includes("animenewsnetwork.com/")) putSafeUrl("ann", urlStr);
      else if (urlStr.includes("comick.")) putSafeUrl("comick", urlStr);
      else if (urlStr.includes("toraka.com/")) putSafeUrl("toraka", urlStr);
    }
  }

  const primaryPublisher =
    mangabakaRecord?.publishers?.find((p) => p.language === "en")?.name ||
    mangabakaRecord?.publishers?.[0]?.name ||
    null;

  return {
    atsuId: resolvedAtsuId,
    comickHid: finalComickHid,
    comickSlug: finalComickSlug,
    anilistId: finalAnilistId,
    malId: finalMalId,
    mangabakaId: mbExtracted.mangabakaId,
    trackerLinks,
    coverGalleryUrls,
    anime: mangabakaRecord?.anime ?? null,
    totalChapters:
      typeof mangabakaRecord?.total_chapters === "number"
        ? mangabakaRecord.total_chapters
        : null,
    finalVolume:
      typeof mangabakaRecord?.final_volume === "number"
        ? mangabakaRecord.final_volume
        : null,
    publisher: primaryPublisher,
    originalLanguage: mangabakaRecord?.original_language ?? null,
    title: primaryTitle,
    alternativeTitles: altTitlesList.join(" | "),
    altTitlesList,
    description,
    author: finalAuthors.join(", "),
    artist: finalArtists.join(", "),
    genres,
    tags,
    type,
    status,
    releaseYear,
    sources,
  };
}

export async function applyImportedMetadataToSeries(
  seriesId: string,
  metadata: Partial<ImportedSeriesMetadata>,
  selection: ApplyMetadataSelection = {}
): Promise<{
  genresLinked: number;
  tagsLinked: number;
  genresAdded: number;
  tagsAdded: number;
  updatedFields: string[];
}> {
  const {
    importSynopsis = true,
    importAuthorArtist = true,
    importAlternativeTitles = true,
    importGenresAndTags = true,
    importStatusAndYear = true,
    importOriginType = true,
    importTrackers = true,
    importVolumeCovers = false,
    replaceTaxonomy = false,
  } = selection;

  const seriesPatch: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };
  const updatedFields: string[] = [];

  if (importSynopsis && metadata.description && metadata.description.trim()) {
    seriesPatch.description = metadata.description.trim();
    updatedFields.push("description");
  }

  if (importAuthorArtist) {
    if (metadata.author && metadata.author.trim()) {
      seriesPatch.author = metadata.author.trim();
      updatedFields.push("author");
    }
    if (metadata.artist && metadata.artist.trim()) {
      seriesPatch.artist = metadata.artist.trim();
      updatedFields.push("artist");
    }
  }

  if (importAlternativeTitles && metadata.alternativeTitles && metadata.alternativeTitles.trim()) {
    seriesPatch.alternative_titles = metadata.alternativeTitles.trim();
    updatedFields.push("alternative_titles");
  }

  if (importOriginType && metadata.type) {
    seriesPatch.type = metadata.type;
    updatedFields.push("type");
  }

  if (importStatusAndYear) {
    if (metadata.status) {
      seriesPatch.status = metadata.status;
      updatedFields.push("status");
    }
    if (metadata.releaseYear && Number.isFinite(Number(metadata.releaseYear))) {
      seriesPatch.release_year = Number(metadata.releaseYear);
      updatedFields.push("release_year");
    }
  }

  if (updatedFields.length > 0) {
    const { error: updateErr } = await (supabaseAdmin.from("series") as any)
      .update(seriesPatch)
      .eq("id", seriesId);
    if (updateErr) throw new Error(updateErr.message);
  }

  // Non-destructively persist harvested direct tracker links / external IDs / anime cutoffs into series.cms_metadata + site_settings fallback
  if (
    importTrackers &&
    ((metadata.trackerLinks && Object.keys(metadata.trackerLinks).length > 0) ||
      metadata.anilistId ||
      metadata.malId ||
      metadata.mangabakaId ||
      metadata.comickSlug ||
      metadata.comickHid ||
      metadata.atsuId ||
      metadata.anime ||
      metadata.totalChapters ||
      metadata.publisher)
  ) {
    try {
      const cmsMap = await loadAllSeriesCmsMetaMap();
      let prevCms: Record<string, any> = { ...(cmsMap[seriesId] || {}) };
      try {
        const { data: curRow } = await (supabaseAdmin.from("series") as any)
          .select("cms_metadata")
          .eq("id", seriesId)
          .maybeSingle();
        if (curRow && curRow.cms_metadata && typeof curRow.cms_metadata === "object") {
          prevCms = { ...prevCms, ...curRow.cms_metadata };
        }
      } catch {}

      const prevLinks =
        prevCms.tracker_links && typeof prevCms.tracker_links === "object"
          ? prevCms.tracker_links
          : {};
      const nextCms: Record<string, any> = {
        ...prevCms,
        ...(metadata.atsuId ? { atsu_id: metadata.atsuId } : {}),
        ...(metadata.anilistId ? { anilist_id: metadata.anilistId } : {}),
        ...(metadata.malId ? { mal_id: metadata.malId } : {}),
        ...(metadata.mangabakaId ? { mangabaka_id: metadata.mangabakaId } : {}),
        ...(metadata.comickHid ? { comick_hid: metadata.comickHid } : {}),
        ...(metadata.comickSlug ? { comick_slug: metadata.comickSlug } : {}),
        ...(metadata.totalChapters && !prevCms.originalChapterTotal
          ? { originalChapterTotal: metadata.totalChapters }
          : {}),
        ...(metadata.finalVolume ? { finalVolume: metadata.finalVolume } : {}),
        ...(metadata.publisher && !prevCms.publisher
          ? { publisher: metadata.publisher }
          : {}),
        ...(metadata.originalLanguage && !prevCms.originalLanguage
          ? { originalLanguage: metadata.originalLanguage }
          : {}),
        ...(metadata.anime ? { anime: metadata.anime } : {}),
        tracker_links: {
          ...prevLinks,
          ...(metadata.trackerLinks || {}),
        },
      };
      await saveSeriesCmsMetaFallback(seriesId, nextCms as any);
      if (!updatedFields.includes("tracker_links")) updatedFields.push("tracker_links");
    } catch {
      // Safe no-op if fallback storage unavailable
    }
  }

  // Non-destructively import MangaBaka volume covers into public.series_covers gallery
  if (
    importVolumeCovers &&
    Array.isArray(metadata.coverGalleryUrls) &&
    metadata.coverGalleryUrls.length > 0
  ) {
    try {
      const { data: existingCovers } = await supabaseAdmin
        .from("series_covers")
        .select("image_url, position")
        .eq("series_id", seriesId)
        .order("position", { ascending: true });
      const existingUrls = new Set(
        (existingCovers || []).map((c: any) => String(c.image_url || "").trim())
      );
      let nextPos =
        existingCovers && existingCovers.length > 0
          ? Math.max(...existingCovers.map((c: any) => Number(c.position || 0))) + 1
          : 1;
      const toInsert = metadata.coverGalleryUrls
        .filter((u) => typeof u === "string" && u.startsWith("https://") && !existingUrls.has(u))
        .slice(0, 12)
        .map((image_url) => ({
          series_id: seriesId,
          image_url,
          position: nextPos++,
        }));
      if (toInsert.length > 0) {
        await supabaseAdmin.from("series_covers").insert(toInsert);
        updatedFields.push("series_covers");
      }
    } catch {}
  }

  let genresLinked = 0;
  let tagsLinked = 0;
  let genresAdded = 0;
  let tagsAdded = 0;

  if (importGenresAndTags) {
    const normalized = normalizeExtractedTaxonomy({
      rawGenres: (metadata.genres || []).map((g) => String(g || "").trim()).filter(Boolean),
      rawTags: (metadata.tags || []).map((t) => String(t || "").trim()).filter(Boolean),
      maxTags: 40,
    });

    const rawGenres = normalized.genres;
    if (rawGenres.length > 0) {
      const { data: existingGenres, error: readGenresErr } = await supabaseAdmin
        .from("genres")
        .select("id, name, slug");
      if (readGenresErr) throw new Error(`Failed reading genres: ${readGenresErr.message}`);

      const bySlug = new Map<string, string>();
      const byLower = new Map<string, string>();
      for (const g of existingGenres || []) {
        bySlug.set(String(g.slug).toLowerCase(), g.id);
        byLower.set(String(g.name).toLowerCase(), g.id);
      }

      const genreIds: string[] = [];
      for (const name of rawGenres) {
        const slug = toTaxonomySlug(name);
        if (!slug) continue;
        const foundId = bySlug.get(slug) || byLower.get(name.toLowerCase());
        if (foundId) {
          genreIds.push(foundId);
          continue;
        }
        const { data: inserted, error: insertGenreErr } = await supabaseAdmin
          .from("genres")
          .upsert({ name, slug }, { onConflict: "slug" })
          .select("id")
          .maybeSingle();
        if (inserted?.id) {
          bySlug.set(slug, inserted.id);
          byLower.set(name.toLowerCase(), inserted.id);
          genreIds.push(inserted.id);
        } else {
          const { data: fallbackGenre } = await supabaseAdmin
            .from("genres")
            .select("id")
            .eq("slug", slug)
            .maybeSingle();
          if (fallbackGenre?.id) {
            bySlug.set(slug, fallbackGenre.id);
            byLower.set(name.toLowerCase(), fallbackGenre.id);
            genreIds.push(fallbackGenre.id);
          } else if (insertGenreErr) {
            throw new Error(`Failed creating genre "${name}": ${insertGenreErr.message}`);
          }
        }
      }

      const uniqueGenreIds = Array.from(new Set(genreIds));
      if (uniqueGenreIds.length > 0) {
        const { data: existingLinks } = await supabaseAdmin
          .from("series_genres")
          .select("genre_id")
          .eq("series_id", seriesId);
        const existingSet = new Set((existingLinks || []).map((r: any) => String(r.genre_id)));

        if (replaceTaxonomy) {
          const { error: delErr } = await supabaseAdmin
            .from("series_genres")
            .delete()
            .eq("series_id", seriesId);
          if (delErr) throw new Error(`Failed clearing previous genres: ${delErr.message}`);
          existingSet.clear();
        }

        const missingGenreIds = uniqueGenreIds.filter((id) => !existingSet.has(id));
        if (missingGenreIds.length > 0) {
          const { error: sgErr } = await supabaseAdmin.from("series_genres").upsert(
            missingGenreIds.map((genre_id) => ({ series_id: seriesId, genre_id })),
            { onConflict: "series_id,genre_id", ignoreDuplicates: true }
          );
          if (sgErr) throw new Error(`Failed linking genres: ${sgErr.message}`);
          genresAdded = missingGenreIds.length;
        }
        genresLinked = uniqueGenreIds.length;
        if (!updatedFields.includes("genres")) updatedFields.push("genres");
      }
    }

    const rawTags = normalized.tags;
    if (rawTags.length > 0) {
      const { data: existingTags, error: readTagsErr } = await supabaseAdmin
        .from("tags")
        .select("id, name, slug");
      if (readTagsErr) throw new Error(`Failed reading tags: ${readTagsErr.message}`);

      const tagBySlug = new Map<string, string>();
      const tagByLower = new Map<string, string>();
      for (const t of existingTags || []) {
        tagBySlug.set(String(t.slug).toLowerCase(), t.id);
        tagByLower.set(String(t.name).toLowerCase(), t.id);
      }

      const tagIds: string[] = [];
      for (const name of rawTags) {
        const slug = toTaxonomySlug(name);
        if (!slug) continue;
        const foundId = tagBySlug.get(slug) || tagByLower.get(name.toLowerCase());
        if (foundId) {
          tagIds.push(foundId);
          continue;
        }
        const { data: insertedTag, error: insertTagErr } = await supabaseAdmin
          .from("tags")
          .upsert({ name, slug, color: "#64748b" }, { onConflict: "slug" })
          .select("id")
          .maybeSingle();
        if (insertedTag?.id) {
          tagBySlug.set(slug, insertedTag.id);
          tagByLower.set(name.toLowerCase(), insertedTag.id);
          tagIds.push(insertedTag.id);
        } else {
          const { data: fallbackTag } = await supabaseAdmin
            .from("tags")
            .select("id")
            .eq("slug", slug)
            .maybeSingle();
          if (fallbackTag?.id) {
            tagBySlug.set(slug, fallbackTag.id);
            tagByLower.set(name.toLowerCase(), fallbackTag.id);
            tagIds.push(fallbackTag.id);
          } else if (insertTagErr) {
            throw new Error(`Failed creating tag "${name}": ${insertTagErr.message}`);
          }
        }
      }

      const uniqueTagIds = Array.from(new Set(tagIds));
      if (uniqueTagIds.length > 0) {
        const { data: existingTagLinks } = await supabaseAdmin
          .from("series_tags")
          .select("tag_id")
          .eq("series_id", seriesId);
        const existingTagSet = new Set(
          (existingTagLinks || []).map((r: any) => String(r.tag_id))
        );

        if (replaceTaxonomy) {
          const { error: delTagErr } = await supabaseAdmin
            .from("series_tags")
            .delete()
            .eq("series_id", seriesId);
          if (delTagErr) throw new Error(`Failed clearing previous tags: ${delTagErr.message}`);
          existingTagSet.clear();
        }

        const missingTagIds = uniqueTagIds.filter((id) => !existingTagSet.has(id));
        if (missingTagIds.length > 0) {
          const { error: stErr } = await supabaseAdmin.from("series_tags").upsert(
            missingTagIds.map((tag_id) => ({ series_id: seriesId, tag_id })),
            { onConflict: "series_id,tag_id", ignoreDuplicates: true }
          );
          if (stErr) throw new Error(`Failed linking tags: ${stErr.message}`);
          tagsAdded = missingTagIds.length;
        }
        tagsLinked = uniqueTagIds.length;
        if (!updatedFields.includes("tags")) updatedFields.push("tags");
      }
    }
  }

  return {
    genresLinked,
    tagsLinked,
    genresAdded,
    tagsAdded,
    updatedFields,
  };
}
