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

export const revalidate = 10; // ISR cache for 10s — ultra fast fresh edge delivery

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

async function fetchHomeInitialData(): Promise<HomeInitialData> {
  if (!isSupabaseConfigured()) {
    return isDemoFallbackEnabled()
      ? (getDemoHomeInitialData() as HomeInitialData)
      : { carouselItems: [], latestUpdates: [], popular: [], highScore: [] };
  }

  try {
    // Only the first page of Latest Updates is serialized into the HTML.
    // The full catalog (up to 1000 series) is fetched on demand from
    // /api/home/latest-updates when the reader clicks "Load More".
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
            series_genres(genres(name))
          )
        `)
        .eq("is_active", true)
        .order("position", { ascending: true })
        .limit(20),
      getLatestUpdates(INITIAL_LATEST_UPDATES_LIMIT),
      supabase
        .from("series")
        .select("id,slug,title,cover_url,type,rating_average,status,view_count")
        .order("view_count", { ascending: false })
        .limit(15),
      supabase
        .from("series")
        .select("id,slug,title,cover_url,type,rating_average,status,view_count")
        .order("rating_average", { ascending: false })
        .limit(15),
      fetchHomeCommunityData(),
    ]);

    const rawCarousel = (carouselRes.data ?? []).filter((item: any) => item.series);
    // Fetch each carousel series' actual earliest & latest published chapter by stable series.id
    // so Read/Resume never guesses chapter-1 and displays real hosted chapter ranges.
    const chapterBoundPairs = await Promise.all(
      rawCarousel.slice(0, 8).map(async (item: any) => {
        try {
          const [firstRes, latestRes] = await Promise.all([
            supabase
              .from("chapters")
              .select("slug,chapter_number,scanlation_group")
              .eq("series_id", item.series.id)
              .eq("status", "published")
              .order("chapter_number", { ascending: true })
              .limit(1),
            supabase
              .from("chapters")
              .select("slug,chapter_number,scanlation_group")
              .eq("series_id", item.series.id)
              .eq("status", "published")
              .order("chapter_number", { ascending: false })
              .limit(1),
          ]);
          return [
            item.series.id,
            {
              first: firstRes.data?.[0] ?? null,
              latest: latestRes.data?.[0] ?? null,
            },
          ] as const;
        } catch {
          return [item.series.id, { first: null, latest: null }] as const;
        }
      })
    );
    const chapterBoundsMap = new Map(chapterBoundPairs);

    const carouselItems = rawCarousel.map((item: any) => {
      const rawGenres = Array.isArray(item.series?.series_genres)
        ? item.series.series_genres
            .map((sg: any) => sg?.genres?.name)
            .filter((name: unknown): name is string => typeof name === "string" && name.length > 0)
        : [];
      const bounds = chapterBoundsMap.get(item.series.id);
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
          first_chapter: bounds?.first ?? null,
          latest_chapter: bounds?.latest ?? null,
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

export default async function Page() {
  const initialData = await fetchHomeInitialData();
  return <HomeClient initialData={initialData} />;
}
