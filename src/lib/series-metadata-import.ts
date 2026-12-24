import { supabaseAdmin } from "@/integrations/supabase/client.server";

export interface ExternalMetadataCandidate {
  atsuId: string | null;
  comickHid: string | null;
  comickSlug: string | null;
  title: string;
  englishTitle: string | null;
  otherNames: string[];
  authors: string[];
  type: "manhwa" | "manhua" | "manga" | "novel";
  status: "ongoing" | "completed" | "hiatus";
  releaseYear: number | null;
  synopsisPreview: string;
  sources: Array<"atsu.moe" | "comick.dev">;
}

export interface ImportedSeriesMetadata {
  atsuId: string | null;
  comickHid: string | null;
  comickSlug: string | null;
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
  sources: Array<"atsu.moe" | "comick.dev">;
}

export interface ApplyMetadataSelection {
  importSynopsis?: boolean;
  importAuthorArtist?: boolean;
  importAlternativeTitles?: boolean;
  importGenresAndTags?: boolean;
  importStatusAndYear?: boolean;
  importOriginType?: boolean;
  replaceTaxonomy?: boolean;
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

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
    .replace(/<[^>]+>/g, "");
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
  if (t === "manga" || t.includes("japanese") || t === "oel") return "manga";

  const c = String(rawCountry || "").toLowerCase().trim();
  if (c === "kr" || c === "ko") return "manhwa";
  if (c === "cn" || c === "zh" || c === "hk" || c === "tw") return "manhua";
  if (c === "jp" || c === "ja") return "manga";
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

function toTaxonomySlug(name: string): string {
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
  searchQuery: string;
} {
  const trimmed = rawInput.trim().slice(0, 240);

  // Direct atsu.moe URL: https://atsu.moe/manga/<id>
  const atsuMatch = trimmed.match(/atsu\.moe\/manga\/([A-Za-z0-9_-]{3,40})/i);
  if (atsuMatch) {
    return {
      directAtsuId: atsuMatch[1],
      comickSlugHint: null,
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
      searchQuery: readable || rawSlug,
    };
  }

  return {
    directAtsuId: null,
    comickSlugHint: null,
    searchQuery: trimmed,
  };
}

async function fetchJsonSafe(url: string, timeoutMs = 8500): Promise<any | null> {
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

function normalizeTitleKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, "");
}

export async function searchExternalSeriesMetadata(
  rawQuery: string
): Promise<ExternalMetadataCandidate[]> {
  const { directAtsuId, searchQuery } = parseInputQuery(rawQuery);
  if (!searchQuery) return [];

  if (directAtsuId) {
    const details = await fetchExternalSeriesMetadataDetails({ atsuId: directAtsuId });
    if (details) {
      return [
        {
          atsuId: details.atsuId,
          comickHid: details.comickHid,
          comickSlug: details.comickSlug,
          title: details.title,
          englishTitle: details.title,
          otherNames: details.altTitlesList,
          authors: [details.author, details.artist].filter(Boolean),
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

  const [atsuJson, comickJson] = await Promise.all([
    fetchJsonSafe(atsuSearchUrl),
    fetchJsonSafe(comickSearchUrl),
  ]);

  const atsuHits: any[] = Array.isArray(atsuJson?.hits)
    ? atsuJson.hits.map((h: any) => h?.document).filter(Boolean)
    : [];
  const comickHits: any[] = Array.isArray(comickJson) ? comickJson : [];

  const comickByHid = new Map<string, any>();
  const comickByTitle = new Map<string, any>();
  for (const item of comickHits) {
    if (item?.hid) comickByHid.set(String(item.hid), item);
    if (item?.title) comickByTitle.set(normalizeTitleKey(String(item.title)), item);
  }

  const results: ExternalMetadataCandidate[] = [];
  const matchedComickHids = new Set<string>();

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

    const otherNamesSet = new Set<string>();
    if (doc.title && String(doc.title).trim() !== primaryTitle) {
      otherNamesSet.add(String(doc.title).trim());
    }
    if (Array.isArray(doc.otherNames)) {
      for (const n of doc.otherNames) {
        const clean = String(n || "").trim();
        if (clean && clean !== primaryTitle) otherNamesSet.add(clean);
      }
    }
    if (Array.isArray(matchedComick?.md_titles)) {
      for (const t of matchedComick.md_titles) {
        const clean = String(t?.title || "").trim();
        if (clean && clean !== primaryTitle) otherNamesSet.add(clean);
      }
    }

    const sources: Array<"atsu.moe" | "comick.dev"> = ["atsu.moe"];
    if (matchedComick || comickHid) sources.push("comick.dev");

    results.push({
      atsuId,
      comickHid: comickHid || (matchedComick?.hid ? String(matchedComick.hid) : null),
      comickSlug: matchedComick?.slug ? String(matchedComick.slug) : null,
      title: primaryTitle,
      englishTitle: doc.englishTitle ? String(doc.englishTitle) : null,
      otherNames: Array.from(otherNamesSet).slice(0, 16),
      authors: Array.isArray(doc.authors)
        ? doc.authors.map((a: any) => String(typeof a === "string" ? a : a?.name || "").trim()).filter(Boolean)
        : [],
      type: normalizeSeriesType(doc.type, matchedComick?.country),
      status: normalizeSeriesStatus(doc.status ?? matchedComick?.status),
      releaseYear: normalizeReleaseYear(doc.year ?? doc.released ?? matchedComick?.year),
      synopsisPreview: cleanSynopsisText(doc.synopsis ?? matchedComick?.desc).slice(0, 220),
      sources,
    });
  }

  for (const item of comickHits) {
    const hid = item?.hid ? String(item.hid) : null;
    if (hid && matchedComickHids.has(hid)) continue;
    const primaryTitle = String(item?.title || "").trim();
    if (!primaryTitle) continue;

    const otherNames = Array.isArray(item?.md_titles)
      ? Array.from(
          new Set<string>(
            item.md_titles
              .map((t: any) => String(t?.title || "").trim())
              .filter((t: string) => Boolean(t) && t !== primaryTitle)
          )
        ).slice(0, 16)
      : [];

    results.push({
      atsuId: null,
      comickHid: hid,
      comickSlug: item?.slug ? String(item.slug) : null,
      title: primaryTitle,
      englishTitle: primaryTitle,
      otherNames,
      authors: [],
      type: normalizeSeriesType(undefined, item?.country),
      status: normalizeSeriesStatus(item?.status),
      releaseYear: normalizeReleaseYear(item?.year),
      synopsisPreview: cleanSynopsisText(item?.desc).slice(0, 220),
      sources: ["comick.dev"],
    });
  }

  return results.slice(0, 10);
}

export async function fetchExternalSeriesMetadataDetails(params: {
  atsuId?: string | null;
  comickHid?: string | null;
  comickSlug?: string | null;
  title?: string | null;
  releaseYear?: number | null;
}): Promise<ImportedSeriesMetadata | null> {
  let resolvedAtsuId = params.atsuId?.trim() || null;

  // Resolve matching atsuId via title or comickHid when starting from a comick.dev candidate
  if (!resolvedAtsuId && (params.title || params.comickSlug)) {
    const q = (params.title || params.comickSlug || "").replace(/[-_]+/g, " ").trim();
    if (q) {
      const atsuSearch = await fetchJsonSafe(
        `https://atsu.moe/collections/manga/documents/search?q=${encodeURIComponent(
          q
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
  }

  let mangaPage: any = null;
  if (resolvedAtsuId) {
    const pageJson = await fetchJsonSafe(
      `https://atsu.moe/api/manga/page?id=${encodeURIComponent(resolvedAtsuId)}`
    );
    mangaPage = pageJson?.mangaPage || pageJson || null;
  }

  // Optional parallel comick.dev search enrichment for country/year/alt titles
  const lookupTitle = String(
    mangaPage?.englishTitle || mangaPage?.title || params.title || params.comickSlug || ""
  ).trim();
  let comickMatch: any = null;
  if (lookupTitle) {
    const comickList = await fetchJsonSafe(
      `https://api.comick.dev/v1.0/search?q=${encodeURIComponent(
        lookupTitle
      )}&limit=5&tachiyomi=true`
    );
    if (Array.isArray(comickList)) {
      const targetHid = mangaPage?.comickHid || params.comickHid;
      comickMatch =
        (targetHid && comickList.find((c: any) => String(c?.hid) === String(targetHid))) ||
        comickList.find(
          (c: any) => normalizeTitleKey(String(c?.title || "")) === normalizeTitleKey(lookupTitle)
        ) ||
        null;
    }
  }

  if (!mangaPage && !comickMatch) return null;

  const primaryTitle = String(
    mangaPage?.englishTitle || mangaPage?.title || comickMatch?.title || params.title || ""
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

  // Author & Artist separation
  const rawAuthors: Array<{ name: string; type: string }> = Array.isArray(mangaPage?.authors)
    ? mangaPage.authors
        .map((a: any) =>
          typeof a === "string"
            ? { name: a.trim(), type: "Author" }
            : { name: String(a?.name || "").trim(), type: String(a?.type || "Author").trim() }
        )
        .filter((a: { name: string }) => Boolean(a.name))
    : [];

  const writerNames = Array.from(
    new Set(
      rawAuthors
        .filter((a) => !a.type || /author|writer|story|creator|original/i.test(a.type))
        .map((a) => a.name)
    )
  );
  const artistNames = Array.from(
    new Set(rawAuthors.filter((a) => /artist|illustrator|art/i.test(a.type)).map((a) => a.name))
  );

  const fallbackAllCreators = Array.from(new Set(rawAuthors.map((a) => a.name)));
  const finalAuthors = writerNames.length > 0 ? writerNames : fallbackAllCreators;
  const finalArtists = artistNames.length > 0 ? artistNames : finalAuthors;

  // Genres & Tags
  const genres = Array.from(
    new Set<string>(
      (Array.isArray(mangaPage?.genres) ? mangaPage.genres : [])
        .map((g: any) => String(typeof g === "string" ? g : g?.name || "").trim())
        .filter(Boolean)
    )
  );

  const genreLowerSet = new Set(genres.map((g) => g.toLowerCase()));
  const tags = Array.from(
    new Set<string>(
      (Array.isArray(mangaPage?.tags) ? mangaPage.tags : [])
        .filter((t: any) => typeof t === "string" || !t?.isSpoiler)
        .map((t: any) => String(typeof t === "string" ? t : t?.name || "").trim())
        .filter((name: string) => Boolean(name) && !genreLowerSet.has(name.toLowerCase()))
    )
  );

  const description = cleanSynopsisText(mangaPage?.synopsis ?? comickMatch?.desc ?? "");
  const type = normalizeSeriesType(mangaPage?.type, comickMatch?.country);
  const status = normalizeSeriesStatus(mangaPage?.status ?? comickMatch?.status);
  const releaseYear = normalizeReleaseYear(
    mangaPage?.released ?? mangaPage?.year ?? comickMatch?.year ?? params.releaseYear
  );

  const sources: Array<"atsu.moe" | "comick.dev"> = [];
  if (mangaPage) sources.push("atsu.moe");
  if (comickMatch || mangaPage?.comickHid || params.comickHid) sources.push("comick.dev");

  const altTitlesList = Array.from(altSet);

  return {
    atsuId: resolvedAtsuId,
    comickHid: String(mangaPage?.comickHid || comickMatch?.hid || params.comickHid || "") || null,
    comickSlug: String(comickMatch?.slug || params.comickSlug || "") || null,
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
  updatedFields: string[];
}> {
  const {
    importSynopsis = true,
    importAuthorArtist = true,
    importAlternativeTitles = true,
    importGenresAndTags = true,
    importStatusAndYear = true,
    importOriginType = true,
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

  let genresLinked = 0;
  let tagsLinked = 0;

  if (importGenresAndTags) {
    const rawGenres = (metadata.genres || [])
      .map((g) => String(g || "").trim())
      .filter(Boolean);

    if (rawGenres.length > 0) {
      const { data: existingGenres } = await supabaseAdmin
        .from("genres")
        .select("id, name, slug");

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
        const { data: inserted } = await supabaseAdmin
          .from("genres")
          .insert({ name, slug })
          .select("id")
          .maybeSingle();
        if (inserted?.id) {
          bySlug.set(slug, inserted.id);
          byLower.set(name.toLowerCase(), inserted.id);
          genreIds.push(inserted.id);
        }
      }

      const uniqueGenreIds = Array.from(new Set(genreIds));
      if (replaceTaxonomy && uniqueGenreIds.length > 0) {
        await supabaseAdmin.from("series_genres").delete().eq("series_id", seriesId);
      }
      if (uniqueGenreIds.length > 0) {
        const { error: sgErr } = await supabaseAdmin.from("series_genres").upsert(
          uniqueGenreIds.map((genre_id) => ({ series_id: seriesId, genre_id })),
          { onConflict: "series_id,genre_id", ignoreDuplicates: true }
        );
        if (!sgErr) genresLinked = uniqueGenreIds.length;
      }
    }

    const rawTags = (metadata.tags || [])
      .map((t) => String(t || "").trim())
      .filter(Boolean);

    if (rawTags.length > 0) {
      const { data: existingTags } = await supabaseAdmin
        .from("tags")
        .select("id, name, slug");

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
        const { data: insertedTag } = await supabaseAdmin
          .from("tags")
          .insert({ name, slug, color: "#64748b" })
          .select("id")
          .maybeSingle();
        if (insertedTag?.id) {
          tagBySlug.set(slug, insertedTag.id);
          tagByLower.set(name.toLowerCase(), insertedTag.id);
          tagIds.push(insertedTag.id);
        }
      }

      const uniqueTagIds = Array.from(new Set(tagIds));
      if (replaceTaxonomy && uniqueTagIds.length > 0) {
        await supabaseAdmin.from("series_tags").delete().eq("series_id", seriesId);
      }
      if (uniqueTagIds.length > 0) {
        const { error: stErr } = await supabaseAdmin.from("series_tags").upsert(
          uniqueTagIds.map((tag_id) => ({ series_id: seriesId, tag_id })),
          { onConflict: "series_id,tag_id", ignoreDuplicates: true }
        );
        if (!stErr) tagsLinked = uniqueTagIds.length;
      }
    }
  }

  return {
    genresLinked,
    tagsLinked,
    updatedFields,
  };
}
