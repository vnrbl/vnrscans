import { unstable_cache } from "next/cache";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { isDemoFallbackEnabled } from "@/config/template";
import {
  getDemoChaptersForSeries,
  getDemoChapterFullData,
  isDemoSeriesId,
} from "@/data/demo-catalog";
import { fetchSeriesBySlug } from "@/lib/series-slug";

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
    let { data, error } = await supabase
      .from("chapters")
      .select(
        "id,slug,chapter_number,title,chapter_type,created_at,status,scheduled_at,uploaded_by,scanlation_group,source_url"
      )
      .eq("series_id", seriesId)
      .in("status", ["published", "scheduled"])
      .order("chapter_number", { ascending: false });

    if (error && (error.code === "42703" || error.message?.includes("source_url"))) {
      const fallback = await supabase
        .from("chapters")
        .select(
          "id,slug,chapter_number,title,chapter_type,created_at,status,scheduled_at,uploaded_by,scanlation_group"
        )
        .eq("series_id", seriesId)
        .in("status", ["published", "scheduled"])
        .order("chapter_number", { ascending: false });
      data = (fallback.data ?? []).map((c: any) => ({ ...c, source_url: null }));
    }

    return (data ?? []).filter((c) => c.chapter_number != null);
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
    "id, slug, title, cover_url, type, description"
  );

  if (series?.id && String(series.id).startsWith("demo-series-")) {
    return getDemoChapterFullData(seriesSlug, chapterSlug);
  }

  let chapter: any = null;

  // 2. If series is resolved, look up chapter within that series
  if (series) {
    // 2a. Match exact series_id and chapter slug (use limit(1) to avoid PGRST116)
    const { data: chExact } = await supabase
      .from("chapters")
      .select(`
        *,
        series:series_id (
          id,
          slug,
          title,
          cover_url,
          type,
          description
        )
      `)
      .eq("series_id", series.id)
      .eq("slug", chapterSlug)
      .limit(1);

    if (chExact && chExact.length > 0) {
      chapter = chExact[0];
    } else {
      // 2b. Try partial slug match within series
      const { data: chPartial } = await supabase
        .from("chapters")
        .select(`
          *,
          series:series_id (
            id,
            slug,
            title,
            cover_url,
            type,
            description
          )
        `)
        .eq("series_id", series.id)
        .ilike("slug", `%${chapterSlug}%`)
        .limit(1);

      if (chPartial && chPartial.length > 0) {
        chapter = chPartial[0];
      } else {
        // 2c. Try chapter number match within series
        const match =
          chapterSlug.match(/chapter[_-]?([0-9]+(?:\.[0-9]+)?)/i) ||
          chapterSlug.match(/^([0-9]+(?:\.[0-9]+)?)$/);
        if (match) {
          const num = parseFloat(match[1]);
          const { data: chByNum } = await supabase
            .from("chapters")
            .select(`
              *,
              series:series_id (
                id,
                slug,
                title,
                cover_url,
                type,
                description
              )
            `)
            .eq("series_id", series.id)
            .eq("chapter_number", num)
            .order("created_at", { ascending: false })
            .limit(1);

          if (chByNum && chByNum.length > 0) {
            chapter = chByNum[0];
          }
        }
      }
    }
  }

  // 3. Global fallback if series was not found or chapter wasn't found in series
  if (!chapter) {
    const { data: chGlobal } = await supabase
      .from("chapters")
      .select(`
        *,
        series:series_id (
          id,
          slug,
          title,
          cover_url,
          type,
          description
        )
      `)
      .eq("slug", chapterSlug)
      .limit(1);

    if (chGlobal && chGlobal.length > 0) {
      chapter = chGlobal[0];
    }
  }

  if (!chapter) return null;

  // In parallel, fetch chapter pages and sibling chapters for instant navigation
  const [pagesRes, siblingsRes] = await Promise.all([
    supabase
      .from("chapter_pages")
      .select("id,page_number,image_url")
      .eq("chapter_id", chapter.id)
      .order("page_number"),
    supabase
      .from("chapters")
      .select("id,slug,chapter_number,title,scanlation_group")
      .eq("series_id", chapter.series_id)
      .in("status", ["published", "scheduled"])
      .order("chapter_number", { ascending: true }),
  ]);

  return {
    chapter,
    pages: pagesRes.data ?? [],
    siblings: siblingsRes.data ?? [],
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
