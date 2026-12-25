// Server entry for /home. Prefetches the three anonymous carousels server-side
// (latest updates, popular, high score) so the client mounts already-hydrated.
// User-scoped sections (followed chapters, reading history) stay client-side
// because they need the auth session.

import type { Metadata } from "next";
import HomeClient, {
  type HomeInitialData,
  type HomeLatestUpdate,
  type HomeSeriesCard,
} from "./HomeClient";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { TEMPLATE_CONFIG, isDemoFallbackEnabled } from "@/config/template";
import { getDemoHomeInitialData } from "@/data/demo-catalog";
import { getLatestUpdates, INITIAL_LATEST_UPDATES_LIMIT } from "@/lib/home-latest";
import { fetchHomeCommunityData } from "@/lib/home-community";
import { runWithServerCache } from "@/lib/catalog-cache";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `${TEMPLATE_CONFIG.tagline} — ${TEMPLATE_CONFIG.siteName}`,
  description: TEMPLATE_CONFIG.description,
  alternates: {
    canonical: `${TEMPLATE_CONFIG.siteUrl}/home`,
  },
  openGraph: {
    title: `${TEMPLATE_CONFIG.tagline} — ${TEMPLATE_CONFIG.siteName}`,
    description: TEMPLATE_CONFIG.description,
    type: "website",
    url: `${TEMPLATE_CONFIG.siteUrl}/home`,
  },
};

async function loadHomeInitialDataUncached(): Promise<HomeInitialData> {
  if (!isSupabaseConfigured()) {
    return isDemoFallbackEnabled()
      ? (getDemoHomeInitialData() as HomeInitialData)
      : { carouselItems: [], latestUpdates: [], popular: [], highScore: [] };
  }

  try {
    // Only the first page of Latest Updates is serialized into the HTML.
    // Carousel slides fetch their earliest published chapter via a single
    // PostgREST embedded lateral join (zero N+1 chapter round-trips).
    const [carouselRes, latestUpdates, popularRes, highScoreRes, communityData] = await Promise.all([
      supabase
        .from("carousel_items")
        .select(`
          id,
          position,
          headline_top,
          headline_bottom,
          accent_tagline,
          banner_url,
          series:series_id(
            id,
            title,
            slug,
            cover_url,
            description,
            type,
            status,
            rating_average,
            chapter_count,
            series_genres(genres(name)),
            first_chapters:chapters(slug,chapter_number,scanlation_group)
          )
        `)
        .eq("is_active", true)
        .eq("series.first_chapters.status", "published")
        .order("position", { ascending: true })
        .order("chapter_number", {
          referencedTable: "series.first_chapters",
          ascending: true,
        })
        .limit(1, { referencedTable: "series.first_chapters" })
        .limit(20),
      getLatestUpdates(INITIAL_LATEST_UPDATES_LIMIT),
      supabase
        .from("series")
        .select("id,slug,title,cover_url,type,rating_average,status,view_count")
        .eq("is_hidden", false)
        .order("view_count", { ascending: false })
        .limit(15),
      supabase
        .from("series")
        .select("id,slug,title,cover_url,type,rating_average,status,view_count")
        .eq("is_hidden", false)
        .order("rating_average", { ascending: false })
        .limit(15),
      fetchHomeCommunityData(),
    ]);

    const rawCarousel = (carouselRes.data ?? []).filter((item: any) => item.series);

    const carouselItems = rawCarousel.map((item: any) => {
      const rawGenres = Array.isArray(item.series?.series_genres)
        ? item.series.series_genres
            .map((sg: any) => sg?.genres?.name)
            .filter((name: unknown): name is string => typeof name === "string" && name.length > 0)
        : [];
      const embeddedFirst = Array.isArray(item.series?.first_chapters)
        ? item.series.first_chapters[0] ?? null
        : null;
      return {
        id: item.id,
        position: item.position,
        headline_top: item.headline_top ?? null,
        headline_bottom: item.headline_bottom ?? null,
        accent_tagline: item.accent_tagline ?? null,
        banner_url: item.banner_url ?? null,
        series: {
          id: item.series.id,
          title: item.series.title,
          slug: item.series.slug,
          cover_url: item.series.cover_url,
          description: item.series.description,
          type: item.series.type,
          status: item.series.status ?? "ongoing",
          rating_average: item.series.rating_average ?? null,
          chapter_count: item.series.chapter_count ?? null,
          genres: rawGenres,
          first_chapter: embeddedFirst,
        },
      };
    });

    if (latestUpdates.length === 0 && isDemoFallbackEnabled()) {
      return { ...(getDemoHomeInitialData() as HomeInitialData), carouselItems };
    }

    return {
      carouselItems,
      latestUpdates: latestUpdates as HomeLatestUpdate[],
      popular: (popularRes.data ?? []) as HomeSeriesCard[],
      highScore: (highScoreRes.data ?? []) as HomeSeriesCard[],
      latestComments: communityData.latestComments,
      topMembers: communityData.topMembers,
    };
  } catch {
    return isDemoFallbackEnabled()
      ? (getDemoHomeInitialData() as HomeInitialData)
      : { carouselItems: [], latestUpdates: [], popular: [], highScore: [] };
  }
}

async function fetchHomeInitialData(): Promise<HomeInitialData> {
  return runWithServerCache(
    loadHomeInitialDataUncached,
    ["home-initial-data-v2"],
    {
      revalidate: 60,
      tags: ["home", "catalog", "series", "chapters"],
    }
  );
}

export default async function Page() {
  const initialData = await fetchHomeInitialData();
  return <HomeClient initialData={initialData} />;
}
