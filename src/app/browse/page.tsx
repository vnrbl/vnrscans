import type { Metadata } from "next";
import BrowsePage, { type BrowseInitialData } from "./BrowseClient";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { TEMPLATE_CONFIG, isDemoFallbackEnabled } from "@/config/template";
import { getDemoBrowseInitialData } from "@/data/demo-catalog";

// Render dynamically with short edge s-maxage controlled in middleware (prevents Next.js's 1-year stale-while-revalidate=31535940 serving pre-deploy HTML)
export const dynamic = "force-dynamic";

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

async function fetchInitialData(): Promise<BrowseInitialData> {
  if (!isSupabaseConfigured()) {
    return isDemoFallbackEnabled()
      ? (getDemoBrowseInitialData() as BrowseInitialData)
      : { genres: [], tags: [], defaultManhwa: [] };
  }

  try {
    const [genresRes, tagsRes, defaultManhwaRes] = await Promise.all([
      supabase
        .from("genres")
        .select("id,name,slug,series_genres!inner(series_id)")
        .order("name"),
      supabase
        .from("tags")
        .select("id,name,slug,description,color,icon,series_tags!inner(series_id)")
        .order("name"),
      supabase
        .from("series")
        .select(
          "id,slug,title,alternative_titles,description,cover_url,type,rating_average,status,author,artist,release_year,created_at,updated_at,view_count,content_rating,chapter_count,series_genres(genre:genres(id,name,slug)),series_tags(tag:tags(id,name,slug))"
        )
        .eq("is_hidden", false)
        .order("view_count", { ascending: false }),
    ]);

    if (genresRes.error) throw genresRes.error;
    if (tagsRes.error) throw tagsRes.error;
    if (defaultManhwaRes.error) throw defaultManhwaRes.error;

    const seriesWithRealCounts = defaultManhwaRes.data ?? [];

    const CORE_GENRES_SET = new Set([
      "action", "adventure", "boys love", "comedy", "crime", "cyberpunk", "drama",
      "ecchi", "erotica", "fantasy", "girls love", "harem", "historical", "horror",
      "isekai", "josei", "martial arts", "mecha", "medical", "mystery", "psychological",
      "reincarnation", "romance", "sci-fi", "seinen", "shoujo", "shounen", "slice of life",
      "sports", "supernatural", "thriller", "wuxia", "xianxia", "xuanhuan", "yaoi", "yuri",
      "monsters", "magic", "cultivation", "webtoon", "manhwa", "manhua", "manga",
    ]);

    const uniqueGenresMap = new Map<string, { id: string; name: string; slug: string }>();
    (genresRes.data ?? []).forEach((g: any) => {
      if (g?.slug && !uniqueGenresMap.has(g.slug.toLowerCase())) {
        uniqueGenresMap.set(g.slug.toLowerCase(), { id: g.id, name: g.name, slug: g.slug });
      }
    });

    (tagsRes.data ?? []).forEach((t: any) => {
      const slug = (t?.slug || "").toLowerCase().trim();
      const name = (t?.name || "").toLowerCase().trim();
      if ((CORE_GENRES_SET.has(slug) || CORE_GENRES_SET.has(name)) && !uniqueGenresMap.has(slug)) {
        uniqueGenresMap.set(slug, { id: t.id, name: t.name, slug: t.slug });
      }
    });

    const uniqueTagsMap = new Map<string, any>();
    (tagsRes.data ?? []).forEach((t: any) => {
      if (!uniqueTagsMap.has(t.id)) {
        uniqueTagsMap.set(t.id, {
          id: t.id,
          name: t.name,
          slug: t.slug,
          description: t.description ?? null,
          color: t.color,
          icon: t.icon,
        });
      }
    });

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

export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [initialData, resolvedParams] = await Promise.all([
    fetchInitialData(),
    searchParams ? searchParams.catch(() => ({})) : Promise.resolve({}),
  ]);

  const initialQueryRecord: Record<string, string> = {};
  for (const [k, v] of Object.entries(resolvedParams || {})) {
    if (typeof v === "string") initialQueryRecord[k] = v;
    else if (Array.isArray(v) && v.length > 0 && typeof v[0] === "string") {
      initialQueryRecord[k] = v[0];
    }
  }

  return <BrowsePage initialData={initialData} initialQuery={initialQueryRecord} />;
}
