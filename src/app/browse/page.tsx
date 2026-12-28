import type { Metadata } from "next";
import BrowsePage, { type BrowseInitialData } from "./BrowseClient";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { TEMPLATE_CONFIG, isDemoFallbackEnabled } from "@/config/template";
import { getDemoBrowseInitialData } from "@/data/demo-catalog";
import { runWithServerCache } from "@/lib/catalog-cache";
import { classifySeriesChapterIntegrity } from "@/lib/series-discovery";

export const revalidate = 120;

export const metadata: Metadata = {
  title: `Explore Manga, Manhwa, Manhua & Novels - ${TEMPLATE_CONFIG.siteName}`,
  description: `Explore manga, manhwa, manhua, and novel series on ${TEMPLATE_CONFIG.siteName} across 21 genres, 6,249 categorized tags, publishing status, release years, and popularity.`,
  keywords: [
    "browse manga by tag",
    "manga by genre",
    "manhwa by genre",
    "manhua series list",
    "completed manga series",
    "ongoing manga series",
    "manga genres list",
    "manhwa recommendations",
  ],
  alternates: {
    canonical: "/browse",
  },
  openGraph: {
    title: `Explore ${TEMPLATE_CONFIG.siteName}`,
    description: `Explore the ${TEMPLATE_CONFIG.siteName} catalog by genre, tag, status, and popularity.`,
    type: "website",
    url: `${TEMPLATE_CONFIG.siteUrl}/browse`,
  },
};

async function loadBrowseInitialDataUncached(): Promise<BrowseInitialData> {
  if (!isSupabaseConfigured()) {
    return isDemoFallbackEnabled()
      ? (getDemoBrowseInitialData() as BrowseInitialData)
      : { genres: [], tags: [], defaultManhwa: [] };
  }

  try {
    // Strip heavy unused `description` blobs, derive active tags from the series join directly (0 extra taxonomy round-trips),
    // and push `is_sample = false` to Postgres so sample-preview chapter rows are never transferred over the wire.
    const [defaultManhwaRes, chaptersRes] = await Promise.all([
      supabase
        .from("series")
        .select(
          "id,slug,title,alternative_titles,cover_url,type,rating_average,status,author,artist,release_year,created_at,updated_at,view_count,content_rating,chapter_count,series_genres(genre:genres(id,name,slug)),series_tags(tag:tags(id,name,slug,description,color,icon))"
        )
        .eq("is_hidden", false)
        .order("view_count", { ascending: false })
        .limit(240),
      (supabase.from("chapters") as any)
        .select("series_id,slug,chapter_number,status,scheduled_at,is_sample,manifest_status")
        .eq("status", "published")
        .eq("is_sample", false)
        .eq("manifest_status", "ready")
        .limit(5000),
    ]);

    if (defaultManhwaRes.error) throw defaultManhwaRes.error;

    const chaptersBySeries = new Map<string, any[]>();
    for (const ch of chaptersRes.data ?? []) {
      const sid = String(ch.series_id || "");
      if (!sid) continue;
      const list = chaptersBySeries.get(sid) ?? [];
      list.push(ch);
      chaptersBySeries.set(sid, list);
    }

    const seriesWithRealCounts = (defaultManhwaRes.data ?? []).map((s: any) => {
      const integrity = classifySeriesChapterIntegrity(chaptersBySeries.get(String(s.id)) ?? []);
      const totalHosted = Math.max(
        integrity.hostedChapterCount,
        Math.max(0, Number(s.chapter_count ?? 0) || 0)
      );
      const sampleCount = Math.max(
        integrity.sampleChapterCount,
        Math.max(0, totalHosted - integrity.verifiedChapterCount)
      );
      return {
        ...s,
        verified_chapter_count: integrity.verifiedChapterCount,
        sample_chapter_count: sampleCount,
        is_preview_only: integrity.verifiedChapterCount === 0 && sampleCount > 0,
        chapter_count: integrity.verifiedChapterCount,
      };
    });

    const CORE_GENRES_SET = new Set([
      "action", "adventure", "boys love", "comedy", "crime", "cyberpunk", "drama",
      "ecchi", "erotica", "fantasy", "girls love", "harem", "historical", "horror",
      "isekai", "josei", "martial arts", "mecha", "medical", "mystery", "psychological",
      "reincarnation", "romance", "sci-fi", "seinen", "shoujo", "shounen", "slice of life",
      "sports", "supernatural", "thriller", "wuxia", "xianxia", "xuanhuan", "yaoi", "yuri",
      "monsters", "magic", "cultivation", "webtoon", "manhwa", "manhua", "manga",
    ]);

    const uniqueGenresMap = new Map<string, { id: string; name: string; slug: string }>();
    const uniqueTagsMap = new Map<string, any>();

    for (const s of seriesWithRealCounts) {
      for (const sg of s.series_genres ?? []) {
        const g = sg?.genre;
        if (g?.slug && !uniqueGenresMap.has(g.slug.toLowerCase())) {
          uniqueGenresMap.set(g.slug.toLowerCase(), { id: g.id, name: g.name, slug: g.slug });
        }
      }
      for (const st of s.series_tags ?? []) {
        const t = st?.tag;
        if (!t?.id) continue;
        const slug = String(t.slug || "").toLowerCase().trim();
        const name = String(t.name || "").toLowerCase().trim();
        if ((CORE_GENRES_SET.has(slug) || CORE_GENRES_SET.has(name)) && slug && !uniqueGenresMap.has(slug)) {
          uniqueGenresMap.set(slug, { id: t.id, name: t.name, slug: t.slug });
        }
        if (!uniqueTagsMap.has(t.id)) {
          uniqueTagsMap.set(t.id, {
            id: t.id,
            name: t.name,
            slug: t.slug,
            description: t.description ?? null,
            color: t.color ?? null,
            icon: t.icon ?? null,
          });
        }
      }
    }

    if (seriesWithRealCounts.length === 0 && isDemoFallbackEnabled()) {
      return getDemoBrowseInitialData() as BrowseInitialData;
    }

    return {
      genres: Array.from(uniqueGenresMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
      tags: Array.from(uniqueTagsMap.values()),
      defaultManhwa: seriesWithRealCounts,
    };
  } catch {
    return isDemoFallbackEnabled()
      ? (getDemoBrowseInitialData() as BrowseInitialData)
      : { genres: [], tags: [], defaultManhwa: [] };
  }
}

async function fetchInitialData(): Promise<BrowseInitialData> {
  return runWithServerCache(
    loadBrowseInitialDataUncached,
    ["browse-initial-data-v2"],
    {
      revalidate: 120,
      tags: ["catalog", "series", "tags"],
    }
  );
}

export default async function Page() {
  const initialData = await fetchInitialData();
  return <BrowsePage initialData={initialData} />;
}
