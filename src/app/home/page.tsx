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
    const [carouselRes, latestUpdates, popularRes, highScoreRes] = await Promise.all([
      supabase
        .from("carousel_items")
        .select(`
          id,
          series:series_id(
            id,
            title,
            slug,
            cover_url,
            description,
            type
          )
        `)
        .eq("is_active", true)
        .order("position", { ascending: true }),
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
    ]);

    const carouselItems = (carouselRes.data ?? [])
      .filter((item: any) => item.series)
      .map((item: any) => ({
        id: item.id,
        series: item.series,
      }));

    if (latestUpdates.length === 0 && isDemoFallbackEnabled()) {
      return { ...(getDemoHomeInitialData() as HomeInitialData), carouselItems };
    }

    return {
      carouselItems,
      latestUpdates: latestUpdates as HomeLatestUpdate[],
      popular: (popularRes.data ?? []) as HomeSeriesCard[],
      highScore: (highScoreRes.data ?? []) as HomeSeriesCard[],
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
