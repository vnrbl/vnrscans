import { unstable_cache } from "next/cache";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { isDemoFallbackEnabled } from "@/config/template";
import {
  getDemoChaptersForSeries,
  getDemoChapterFullData,
  isDemoSeriesId,
} from "@/data/demo-catalog";
import { fetchSeriesBySlug } from "@/lib/series-slug";
import {
  loadRelatedSeriesForTitle,
  type RelatedSeriesRecommendation,
} from "@/lib/series-discovery";

/**
 * Server-only tagged data cache for public catalog reads.
 *
 * Cache tags used (kept in sync with /api/revalidate and
 * src/lib/catalog-revalidate.ts):
 *   series:<slug>              -> series row + metadata, any page for that series
 *   series-chapters:<slug>     -> chapter list + chapter pages for that series
 *   chapter:<series>:<chapter> -> one chapter payload
 *   tag:<slug>                 -> one tag page payload
 *   tags                       -> all tag payloads
 *
 * The full-route ISR cache also records these tags, so calling revalidateTag
 * from the admin publish flow purges both the data cache and the rendered
 * page, and the next visitor gets a fresh render.
 */

const SERIES_TTL = 120;
const CHAPTERS_TTL = 60;
const CHAPTER_TTL = 120;
const TAG_TTL = 120;

/**
 * Safe wrapper around `unstable_cache` that falls back cleanly to direct execution
 * when invoked outside a Next.js request/build context (e.g. `node --test`).
 */
export async function runWithServerCache<T>(
  loader: () => Promise<T>,
  keyParts: string[],
  options: { revalidate: number; tags: string[] }
): Promise<T> {
  try {
    const cachedFn = unstable_cache(loader, keyParts, options);
    return await cachedFn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("incrementalCache")) {
      return await loader();
    }
    throw err;
  }
}

export async function getSeriesBySlugCached(
  slug: string,
  selectQuery: string = "*,series_genres(genre:genres(id,name,slug)),series_tags(tag:tags(id,name,slug,color,icon))"
): Promise<any> {
  const cached = unstable_cache(
    () => fetchSeriesBySlug(slug, selectQuery),
    ["catalog-series", slug, selectQuery],
    { revalidate: SERIES_TTL, tags: ["series", `series:${slug}`] }
  );
  return cached();
}

export async function getChaptersBySeriesCached(
  seriesId: string,
  seriesSlug: string
): Promise<any[]> {
  const load = async () => {
    if (!isSupabaseConfigured() || isDemoSeriesId(seriesId)) {
      return getDemoChaptersForSeries(seriesId);
    }
    let { data, error } = await (supabase.from("chapters") as any)
      .select(
        "id,slug,chapter_number,title,chapter_type,created_at,status,scheduled_at,uploaded_by,scanlation_group,source_url,is_sample,manifest_status"
      )
      .eq("series_id", seriesId)
      .in("status", ["published", "scheduled"])
      .order("chapter_number", { ascending: false });

    if (
      error &&
      (error.code === "42703" ||
        error.message?.includes("source_url") ||
        error.message?.includes("is_sample") ||
        error.message?.includes("manifest_status"))
    ) {
      const fallback = await supabase
        .from("chapters")
        .select(
          "id,slug,chapter_number,title,chapter_type,created_at,status,scheduled_at,uploaded_by,scanlation_group"
        )
        .eq("series_id", seriesId)
        .in("status", ["published", "scheduled"])
        .order("chapter_number", { ascending: false });
      data = (fallback.data ?? []).map((c: any) => ({
        ...c,
        source_url: null,
        is_sample: false,
        manifest_status: null,
      }));
    }

    return ((data ?? []) as any[]).filter((c) => c.chapter_number != null);
  };

  const cached = unstable_cache(load, ["catalog-series-chapters", seriesId], {
    revalidate: CHAPTERS_TTL,
    tags: ["chapters", `series-chapters:${seriesSlug}`],
  });
  return cached();
}

async function loadChapterFullData(seriesSlug: string, chapterSlug: string) {
  if (!isSupabaseConfigured()) {
    return isDemoFallbackEnabled()
      ? getDemoChapterFullData(seriesSlug, chapterSlug)
      : null;
  }

  // 1. Resolve series by slug (with encoding/hyphen/punctuation-insensitive fallback)
  const series = await getSeriesBySlugCached(
    seriesSlug,
    "id, slug, title, cover_url, type, description, is_hidden"
  );

  if (series?.is_hidden) {
    return null;
  }

  if (series?.id && String(series.id).startsWith("demo-series-")) {
    return getDemoChapterFullData(seriesSlug, chapterSlug);
  }

  let chapter: any = null;
  let siblingsPreloaded: any[] | null = null;

  // 2. If series is resolved, look up chapter strictly within that series.
  //    Never use substring ilike (%chapter-1% would match chapter-181) or
  //    cross-series global fallbacks (could serve another series' chapter).
  if (series) {
    const chSelect = `
      *,
      series:series_id (
        id,
        slug,
        title,
        cover_url,
        type,
        description
      )
    `;

    const match =
      chapterSlug.match(/chapter[_-]?([0-9]+(?:\.[0-9]+)?)/i) ||
      chapterSlug.match(/^([0-9]+(?:\.[0-9]+)?)$/);
    const parsedNum = match ? parseFloat(match[1]) : null;

    const [exactRes, numRes, siblingsRes] = await Promise.all([
      supabase
        .from("chapters")
        .select(chSelect)
        .eq("series_id", series.id)
        .eq("slug", chapterSlug)
        .limit(1),
      parsedNum != null && !Number.isNaN(parsedNum)
        ? supabase
            .from("chapters")
            .select(chSelect)
            .eq("series_id", series.id)
            .eq("chapter_number", parsedNum)
            .order("created_at", { ascending: false })
            .limit(1)
        : Promise.resolve({ data: null }),
      supabase
        .from("chapters")
        .select("id,slug,chapter_number,title,scanlation_group")
        .eq("series_id", series.id)
        .in("status", ["published", "scheduled"])
        .order("chapter_number", { ascending: true }),
    ]);

    siblingsPreloaded = siblingsRes.data ?? [];

    if (exactRes.data && exactRes.data.length > 0) {
      chapter = exactRes.data[0];
    } else if (numRes.data && numRes.data.length > 0) {
      chapter = numRes.data[0];
    }
  }

  if (!chapter || (chapter.status !== "published" && chapter.status !== "scheduled")) return null;

  // Never embed locked future-scheduled page URLs or novel prose into public ISR HTML
  const isFutureScheduled =
    chapter.status === "scheduled" &&
    chapter.scheduled_at &&
    new Date(chapter.scheduled_at).getTime() > Date.now();

  if (isFutureScheduled) {
    return {
      chapter: { ...chapter, novel_content: null },
      pages: [],
      siblings: siblingsPreloaded ?? [],
    };
  }

  // Fetch chapter pages with exact intrinsic dimensions for zero-CLS rendering
  const pagesRes = await (supabase.from("chapter_pages") as any)
    .select("id,page_number,image_url,width,height,is_credit_page,content_sha256")
    .eq("chapter_id", chapter.id)
    .order("page_number");

  let pages: Array<{
    id: string;
    page_number: number;
    image_url: string;
    width: number | null;
    height: number | null;
    is_credit_page?: boolean | null;
    content_sha256?: string | null;
  }> = pagesRes.data ?? [];
  if (pagesRes.error) {
    const fallbackPages = await supabase
      .from("chapter_pages")
      .select("id,page_number,image_url,width,height")
      .eq("chapter_id", chapter.id)
      .order("page_number");
    pages = fallbackPages.data ?? [];
  }

  return {
    chapter,
    pages,
    siblings: siblingsPreloaded ?? [],
  };
}

export async function getChapterFullDataCached(seriesSlug: string, chapterSlug: string) {
  const cached = unstable_cache(
    () => loadChapterFullData(seriesSlug, chapterSlug),
    ["catalog-chapter-full", seriesSlug, chapterSlug],
    {
      revalidate: CHAPTER_TTL,
      tags: [
        "chapters",
        `series:${seriesSlug}`,
        `series-chapters:${seriesSlug}`,
        `chapter:${seriesSlug}:${chapterSlug}`,
      ],
    }
  );
  return cached();
}

export async function getTagBySlugCached(slug: string) {
  const load = async () => {
    try {
      const { data: tag, error: tagError } = await supabase
        .from("tags")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();

      if (tagError || !tag) {
        return { tag: null as any, series: [] as any[] };
      }

      const { data: seriesTags } = await supabase
        .from("series_tags")
        .select(`
          series:series_id (
            id,
            slug,
            title,
            cover_url,
            type,
            status,
            rating_average,
            view_count,
            chapter_count,
            description
          )
        `)
        .eq("tag_id", tag.id);

      const series = (seriesTags || [])
        .map((item: any) => item.series)
        .filter((s: any) => s !== null);

      return { tag, series };
    } catch {
      return { tag: null as any, series: [] as any[] };
    }
  };

  const cached = unstable_cache(load, ["catalog-tag", slug], {
    revalidate: TAG_TTL,
    tags: ["tags", `tag:${slug}`],
  });
  return cached();
}

export async function getRelatedSeriesCached(
  currentSeries: any,
  limit: number = 6
): Promise<RelatedSeriesRecommendation[]> {
  if (!currentSeries?.id) return [];
  const slug = String(currentSeries.slug || currentSeries.id);
  return runWithServerCache(
    () => loadRelatedSeriesForTitle(currentSeries, limit),
    ["catalog-related-series", String(currentSeries.id), String(limit)],
    {
      revalidate: SERIES_TTL,
      tags: ["series", "catalog", `series:${slug}`],
    }
  );
}
