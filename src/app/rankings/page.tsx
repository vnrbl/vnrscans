import type { Metadata } from "next";
import { TEMPLATE_CONFIG } from "@/config/template";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { runWithServerCache } from "@/lib/catalog-cache";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { RankingsClient, type RankedSeries } from "./RankingsClient";

export const revalidate = 120;

export const metadata: Metadata = {
  title: `Series Rankings — ${TEMPLATE_CONFIG.siteName}`,
  description: `Top-rated, trending, most-viewed, and most-followed manga, manhwa, and manhua series on ${TEMPLATE_CONFIG.siteName}.`,
  alternates: {
    canonical: `${TEMPLATE_CONFIG.siteUrl}/rankings`,
  },
};

async function loadInitialTopRated(): Promise<RankedSeries[]> {
  return runWithServerCache(
    async () => {
      if (!isSupabaseConfigured()) {
        return DEMO_SERIES.map((s) => ({
          id: s.id,
          slug: s.slug,
          title: s.title,
          cover_url: s.cover_url,
          type: s.type,
          status: s.status,
          rating_average: s.rating_average,
          view_count: s.view_count,
          chapter_count: s.chapters.length,
        }));
      }
      try {
        const { data, error } = await supabase
          .from("series")
          .select(
            "id,slug,title,cover_url,type,rating_average,view_count,status,chapter_count"
          )
          .eq("is_hidden", false)
          .order("rating_average", { ascending: false, nullsFirst: false })
          .order("view_count", { ascending: false })
          .limit(50);
        if (error || !data) return [];
        const rows = data as RankedSeries[];
        return rows.sort((a, b) => {
          const aRated = Number(a.rating_average ?? 0) > 0 ? 1 : 0;
          const bRated = Number(b.rating_average ?? 0) > 0 ? 1 : 0;
          if (bRated !== aRated) return bRated - aRated;
          const aScore = Number(a.rating_average ?? 0);
          const bScore = Number(b.rating_average ?? 0);
          if (bScore !== aScore) return bScore - aScore;
          return Number(b.view_count ?? 0) - Number(a.view_count ?? 0);
        });
      } catch {
        return [];
      }
    },
    ["rankings-top-rated-v1"],
    { revalidate: 120, tags: ["catalog", "series"] }
  );
}

export default async function RankingsPage() {
  const initialTopRated = await loadInitialTopRated();
  return <RankingsClient initialTopRated={initialTopRated} />;
}
