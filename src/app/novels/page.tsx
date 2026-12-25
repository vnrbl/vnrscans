import type { Metadata } from "next";
import NovelsClient from "./NovelsClient";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { TEMPLATE_CONFIG } from "@/config/template";
import { runWithServerCache } from "@/lib/catalog-cache";

export const revalidate = 120;

export const metadata: Metadata = {
  title: `Read Light Novels & Web Novels Online — ${TEMPLATE_CONFIG.siteName}`,
  description: `Explore our collection of light novels and web novels on ${TEMPLATE_CONFIG.siteName}.`,
  keywords: [
    "read novels online",
    "light novels online",
    "web novels online",
    "novel translations online",
  ],
  alternates: {
    canonical: "/novels",
  },
  openGraph: {
    title: `Read Light Novels & Web Novels Online — ${TEMPLATE_CONFIG.siteName}`,
    description: `Explore our collection of light novels and web novels on ${TEMPLATE_CONFIG.siteName}.`,
    type: "website",
    url: `${TEMPLATE_CONFIG.siteUrl}/novels`,
  },
};

async function loadNovelsDataUncached() {
  if (!isSupabaseConfigured()) return [];
  try {
  const { data: novels, error: novelsError } = await supabase
    .from("series")
    .select("id,slug,title,description,cover_url,type,rating_average,status,view_count,updated_at,author,artist")
    .eq("type", "novel")
    .eq("is_hidden", false)
    .order("view_count", { ascending: false });

  if (novelsError) {
    console.error("Error fetching novels:", novelsError);
    return [];
  }

  if (novels && novels.length > 0) {
    const seriesIds = novels.map(n => n.id);
    const { data: chapters, error: chaptersError } = await supabase
      .from("chapters")
      .select("id,slug,chapter_number,title,created_at,series_id")
      .in("series_id", seriesIds)
      .eq("status", "published")
      .order("chapter_number", { ascending: false });

    if (chaptersError) {
      console.error("Error fetching chapters for novels:", chaptersError);
      return novels.map(n => ({ ...n, recent_chapters: [] }));
    }

    // Attach latest 3 chapters to each novel
    const chaptersBySeries = new Map<string, any[]>();
    (chapters ?? []).forEach(ch => {
      const existing = chaptersBySeries.get(ch.series_id) ?? [];
      if (existing.length < 3) {
        existing.push(ch);
      }
      chaptersBySeries.set(ch.series_id, existing);
    });

    return novels.map(n => ({
      ...n,
      recent_chapters: chaptersBySeries.get(n.id) ?? []
    }));
  }

  return [];
  } catch {
    return [];
  }
}

async function fetchNovelsData() {
  return runWithServerCache(
    loadNovelsDataUncached,
    ["novels-directory-v2"],
    {
      revalidate: 120,
      tags: ["catalog", "series", "chapters"],
    }
  );
}

export default async function Page() {
  const novels = await fetchNovelsData();
  return <NovelsClient initialNovels={novels} />;
}
