/**
 * Unified MangaBaka API Client & Cross-Tracker Bridge (https://api.mangabaka.org)
 *
 * Covers:
 * - Public catalog search, exact title match, full series detail, cover galleries,
 *   cross-provider ID lookups (AniList, MAL, MangaUpdates, Kitsu, Anime-Planet),
 *   and discovery rails (Rising, Hidden Gems, Readers Also Like, Multi-Seed Mix).
 * - Authenticated `/my` endpoints supporting both Personal Access Tokens (`x-api-key: mb-...`)
 *   and OAuth 2.0 / OIDC Bearer tokens (`Authorization: Bearer ...`).
 */

export const MANGABAKA_API_BASE = "https://api.mangabaka.org";
export const MANGABAKA_OAUTH_AUTHORIZE_URL = "https://mangabaka.org/auth/oauth2/authorize";
export const MANGABAKA_OAUTH_TOKEN_URL = "https://mangabaka.org/auth/oauth2/token";
export const MANGABAKA_OAUTH_REVOKE_URL = "https://mangabaka.org/auth/oauth2/revoke";

const MANGABAKA_UA = "MommyScans/1.0 (+https://vnrscans.com; https://mangabaka.org)";

export interface MangaBakaTitleEntry {
  language?: string | null;
  traits?: string[];
  title: string;
  is_primary?: boolean;
}

export interface MangaBakaTagEntry {
  id: number;
  name: string;
  name_path?: string | null;
  is_genre?: boolean;
  is_spoiler?: boolean;
  is_explicit?: boolean;
  level?: number;
  weight?: string | null;
}

export interface MangaBakaAnimeInfo {
  exists: boolean;
  start?: string | null;
  end?: string | null;
}

export interface MangaBakaSeriesRecord {
  id: number;
  state?: string | null;
  merged_with?: number | null;
  canonical_url?: string | null;
  title?: string | null;
  native_title?: string | null;
  romanized_title?: string | null;
  titles?: MangaBakaTitleEntry[];
  authors?: string[];
  artists?: string[];
  description?: string | null;
  published?: {
    start_date?: string | null;
    end_date?: string | null;
  } | null;
  status?: string | null;
  is_licensed?: boolean;
  content_rating?: string | null;
  type?: string | null;
  original_language?: string | null;
  rating?: number | null;
  rating_count?: number | null;
  total_chapters?: number | null;
  final_volume?: number | null;
  anime?: MangaBakaAnimeInfo | null;
  publishers?: Array<{
    id: number;
    name: string;
    canonical_url?: string | null;
    language?: string | null;
  }>;
  source?: {
    anilist?: { id?: number | string | null; rating?: number | null } | null;
    my_anime_list?: { id?: number | string | null; rating?: number | null } | null;
    manga_updates?: { id?: string | number | null; rating?: number | null } | null;
    anime_planet?: { id?: string | number | null; rating?: number | null } | null;
    kitsu?: { id?: number | string | null; rating?: number | null } | null;
    anime_news_network?: { id?: number | string | null; rating?: number | null } | null;
    shikimori?: { id?: number | string | null; rating?: number | null } | null;
  } | null;
  cover?: {
    url_template?: string | null;
    raw?: string | { url?: string | null } | null;
    x350?: string | null;
    x250?: string | null;
    x150?: string | null;
  } | null;
  tags?: MangaBakaTagEntry[];
}

export type MangaBakaAuthCredential =
  | { kind: "pat"; token: string }
  | { kind: "oauth"; accessToken: string };

export function buildMangaBakaAuthHeaders(
  cred: MangaBakaAuthCredential
): Record<string, string> {
  if (cred.kind === "pat") {
    return { "x-api-key": cred.token.trim() };
  }
  return { Authorization: `Bearer ${cred.accessToken.trim()}` };
}

/**
 * Resolves a safe HTTPS cover URL from a MangaBaka `cover` or `/images` object.
 * Replaces `{width}` (120, 180, 240, 280, 360, 480, 560, 720, 960) and `{format}` (`avif`, `jpg`, `png`).
 */
export function resolveMangaBakaCoverUrl(
  coverOrImage: any,
  width: 240 | 360 | 480 | 720 | 960 = 480,
  format: "jpg" | "avif" | "png" = "jpg"
): string | null {
  if (!coverOrImage || typeof coverOrImage !== "object") return null;
  const tpl =
    typeof coverOrImage.url_template === "string"
      ? coverOrImage.url_template
      : typeof coverOrImage.image?.url_template === "string"
        ? coverOrImage.image.url_template
        : null;

  if (tpl && tpl.startsWith("https://")) {
    return tpl
      .replace("{width}", String(width))
      .replace("{format}", format);
  }

  for (const cand of [
    coverOrImage.x350,
    coverOrImage.x250,
    typeof coverOrImage.raw === "string" ? coverOrImage.raw : coverOrImage.raw?.url,
    coverOrImage.image?.raw?.url,
  ]) {
    if (typeof cand === "string" && cand.startsWith("https://")) {
      return cand;
    }
  }
  return null;
}

/**
 * Resolves the best display title from a MangaBaka v2 record.
 */
export function pickMangaBakaPrimaryTitle(rec: MangaBakaSeriesRecord): string {
  if (typeof rec.title === "string" && rec.title.trim()) return rec.title.trim();
  const titles = Array.isArray(rec.titles) ? rec.titles : [];
  const enOfficial = titles.find(
    (t) => t.language === "en" && Array.isArray(t.traits) && t.traits.includes("official")
  );
  if (enOfficial?.title) return enOfficial.title.trim();
  const enAny = titles.find((t) => t.language === "en" && t.title);
  if (enAny?.title) return enAny.title.trim();
  const romaji = titles.find(
    (t) => (t.language === "ko-Latn" || t.language === "ja-Latn" || t.language === "zh-Latn") && t.title
  );
  if (romaji?.title) return romaji.title.trim();
  if (titles[0]?.title) return titles[0].title.trim();
  if (rec.canonical_url) {
    const seg = rec.canonical_url.split("/").pop() || "";
    if (seg) return decodeURIComponent(seg).replace(/-/g, " ").trim();
  }
  return `Series #${rec.id}`;
}

/**
 * Extracts verified HTTPS direct tracker deep-links from a MangaBaka series record.
 * Populates up to 8 of MommyScans' 11 external trackers in one lookup!
 */
export function extractTrackerLinksFromMangaBaka(rec: MangaBakaSeriesRecord): {
  mangabakaId: number | null;
  anilistId: number | null;
  malId: number | null;
  trackerLinks: Record<string, string>;
} {
  const trackerLinks: Record<string, string> = {};
  const mangabakaId = Number.isInteger(Number(rec?.id)) && Number(rec.id) > 0 ? Number(rec.id) : null;

  if (typeof rec?.canonical_url === "string" && rec.canonical_url.startsWith("https://mangabaka.org/")) {
    trackerLinks.mangabaka = rec.canonical_url;
  } else if (mangabakaId) {
    trackerLinks.mangabaka = `https://mangabaka.org/${rec.type || "manga"}/${mangabakaId}`;
  }

  const rawAnilist = Number(rec?.source?.anilist?.id || 0);
  const anilistId = Number.isInteger(rawAnilist) && rawAnilist > 0 ? rawAnilist : null;
  if (anilistId) {
    trackerLinks.anilist = `https://anilist.co/manga/${anilistId}`;
  }

  const rawMal = Number(rec?.source?.my_anime_list?.id || rec?.source?.shikimori?.id || 0);
  const malId = Number.isInteger(rawMal) && rawMal > 0 ? rawMal : null;
  if (malId) {
    trackerLinks.mal = `https://myanimelist.net/manga/${malId}`;
    trackerLinks.kuroiru = `https://kuroiru.co/manga/${malId}`;
  }

  const muId = String(rec?.source?.manga_updates?.id || "").trim();
  if (muId && /^[A-Za-z0-9_-]{1,60}$/.test(muId)) {
    trackerLinks.mangaupdates = `https://www.mangaupdates.com/series/${encodeURIComponent(muId)}`;
  }

  const apId = String(rec?.source?.anime_planet?.id || "").trim();
  if (apId && /^[A-Za-z0-9_-]{1,140}$/.test(apId)) {
    trackerLinks.animeplanet = `https://www.anime-planet.com/manga/${encodeURIComponent(apId)}`;
  }

  const kitsuId = String(rec?.source?.kitsu?.id || "").trim();
  if (kitsuId && /^[A-Za-z0-9_-]{1,80}$/.test(kitsuId)) {
    trackerLinks.kitsu = `https://kitsu.io/manga/${encodeURIComponent(kitsuId)}`;
  }

  const annId = Number(rec?.source?.anime_news_network?.id || 0);
  if (Number.isInteger(annId) && annId > 0) {
    trackerLinks.ann = `https://www.animenewsnetwork.com/encyclopedia/manga.php?id=${annId}`;
  }

  return {
    mangabakaId,
    anilistId,
    malId,
    trackerLinks,
  };
}

async function fetchMangaBakaJson<T = any>(
  pathname: string,
  opts: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    query?: Record<string, string | number | boolean | Array<string | number> | null | undefined>;
    headers?: Record<string, string>;
    body?: unknown;
    timeoutMs?: number;
  } = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const url = new URL(pathname, MANGABAKA_API_BASE);
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) {
      if (v === undefined || v === null || v === "") continue;
      if (Array.isArray(v)) {
        for (const item of v) {
          if (item !== undefined && item !== null && item !== "") {
            url.searchParams.append(k, String(item));
          }
        }
      } else {
        url.searchParams.set(k, String(v));
      }
    }
  }

  try {
    const res = await fetch(url.toString(), {
      method: opts.method || "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": MANGABAKA_UA,
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(opts.headers || {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 7000),
      cache: "no-store",
    });

    const json = (await res.json().catch(() => null)) as any;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        error: json?.message || json?.error_description || json?.error || `HTTP ${res.status}`,
      };
    }
    return { ok: true, status: res.status, data: json as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}

export async function searchMangaBakaSeries(
  q: string,
  limit = 6
): Promise<MangaBakaSeriesRecord[]> {
  const res = await fetchMangaBakaJson<{ data?: MangaBakaSeriesRecord[] }>("/v2/series/search", {
    query: { q, limit },
  });
  return Array.isArray(res.data?.data) ? res.data!.data! : [];
}

export async function matchMangaBakaSeries(
  q: string,
  limit = 4
): Promise<MangaBakaSeriesRecord[]> {
  const res = await fetchMangaBakaJson<{ data?: MangaBakaSeriesRecord[] }>("/v2/series/match", {
    query: { q, limit },
  });
  return Array.isArray(res.data?.data) ? res.data!.data! : [];
}

export async function getMangaBakaSeriesFull(
  id: number
): Promise<MangaBakaSeriesRecord | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const res = await fetchMangaBakaJson<{ data?: MangaBakaSeriesRecord }>(`/v2/series/${id}`, {
    query: { schema: "full" },
  });
  const rec = res.data?.data ?? null;
  if (rec?.merged_with && Number(rec.merged_with) > 0 && Number(rec.merged_with) !== id) {
    const mergedRes = await fetchMangaBakaJson<{ data?: MangaBakaSeriesRecord }>(
      `/v2/series/${Number(rec.merged_with)}`,
      { query: { schema: "full" } }
    );
    return mergedRes.data?.data ?? rec;
  }
  return rec;
}

export async function getMangaBakaSeriesBySourceId(
  source: "anilist" | "my-anime-list" | "manga-updates" | "kitsu" | "anime-planet",
  externalId: string | number
): Promise<MangaBakaSeriesRecord | null> {
  const res = await fetchMangaBakaJson<{ data?: { series?: MangaBakaSeriesRecord[] } }>(
    `/v1/source/${source}/${encodeURIComponent(String(externalId))}`
  );
  const first = res.data?.data?.series?.[0];
  if (!first?.id) return null;
  return await getMangaBakaSeriesFull(Number(first.id));
}

export async function getMangaBakaSeriesImages(
  id: number,
  limit = 12
): Promise<string[]> {
  if (!Number.isInteger(id) || id <= 0) return [];
  const res = await fetchMangaBakaJson<{ data?: any[] }>(`/v1/series/${id}/images`, {
    query: { limit },
  });
  const items = Array.isArray(res.data?.data) ? res.data!.data! : [];
  const urls: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (item?.content_rating === "pornographic" || item?.content_rating === "erotica") continue;
    const url = resolveMangaBakaCoverUrl(item, 720, "jpg");
    if (url && !seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }
  return urls;
}

export async function getMangaBakaReadersAlsoLike(
  id: number,
  limit = 12
): Promise<Array<{ score: number; shared_users: number; series: MangaBakaSeriesRecord }>> {
  const res = await fetchMangaBakaJson<{
    data?: Array<{ score: number; shared_users: number; series: MangaBakaSeriesRecord }>;
  }>(`/v2/series/${id}/readers-also-like`, {
    query: { limit, content_rating: ["safe", "suggestive"] },
  });
  return Array.isArray(res.data?.data) ? res.data!.data! : [];
}

export async function getMangaBakaMixRecommendations(
  seedIds: number[],
  limit = 18
): Promise<MangaBakaSeriesRecord[]> {
  if (seedIds.length === 0) return [];
  const res = await fetchMangaBakaJson<{ data?: any[] }>("/v2/series/mix", {
    query: {
      series: seedIds.slice(0, 6),
      limit,
      content_rating: ["safe", "suggestive"],
    },
  });
  const raw = Array.isArray(res.data?.data) ? res.data!.data! : [];
  return raw.map((entry: any) => (entry?.series ? entry.series : entry)).filter((s: any) => s?.id);
}

export async function getMangaBakaRising(
  windowDays = 7,
  limit = 18
): Promise<MangaBakaSeriesRecord[]> {
  const res = await fetchMangaBakaJson<{ data?: MangaBakaSeriesRecord[] }>(
    "/v2/series/discover/rising",
    {
      query: {
        window_days: windowDays,
        limit,
        content_rating: ["safe", "suggestive"],
      },
    }
  );
  return Array.isArray(res.data?.data) ? res.data!.data! : [];
}

export async function getMangaBakaHiddenGems(
  limit = 18
): Promise<MangaBakaSeriesRecord[]> {
  const res = await fetchMangaBakaJson<{ data?: MangaBakaSeriesRecord[] }>(
    "/v2/series/discover/hidden-gems",
    {
      query: {
        limit,
        content_rating: ["safe", "suggestive"],
      },
    }
  );
  return Array.isArray(res.data?.data) ? res.data!.data! : [];
}

export async function getMangaBakaMyProfile(cred: MangaBakaAuthCredential) {
  return await fetchMangaBakaJson<{ data?: any }>("/v1/my/profile", {
    headers: buildMangaBakaAuthHeaders(cred),
  });
}

export async function getMangaBakaMyLibraryPage(
  cred: MangaBakaAuthCredential,
  page = 1,
  limit = 100
) {
  return await fetchMangaBakaJson<{
    pagination?: { count?: number; next?: string | null; page?: number; limit?: number };
    data?: Array<{
      entry: {
        series_id: number;
        state?: string | null;
        rating?: number | null;
        progress_chapter?: number | null;
        progress_volume?: number | null;
        note?: string | null;
      };
      series?: MangaBakaSeriesRecord;
    }>;
  }>("/v2/my/library", {
    headers: buildMangaBakaAuthHeaders(cred),
    query: { page, limit },
    timeoutMs: 10000,
  });
}

export async function batchWriteMangaBakaLibrary(
  cred: MangaBakaAuthCredential,
  entries: Array<{
    series_id: number;
    state?: "reading" | "completed" | "paused" | "dropped" | "plan_to_read" | "rereading";
    progress_chapter?: number;
    rating?: number;
  }>
) {
  if (entries.length === 0) return { ok: true, status: 200, data: { updated: 0 } };
  return await fetchMangaBakaJson("/v1/my/library/batch", {
    method: "POST",
    headers: buildMangaBakaAuthHeaders(cred),
    body: entries.slice(0, 100),
    timeoutMs: 10000,
  });
}
