import { cache } from "react";
import ReactDOM from "react-dom";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TitleDetailPageContent from "./TitleDetailPageContent";
import { TEMPLATE_CONFIG } from "@/config/template";

import { getCleanChapterSlug } from "@/lib/chapter-utils";
import { safeJsonLd } from "@/lib/security";
import {
  getSeriesBySlugCached,
  getChaptersBySeriesCached,
  getRelatedSeriesCached,
} from "@/lib/catalog-cache";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";

export const revalidate = 120;
export const dynamicParams = true;
export const maxDuration = 300; // Allow server actions up to 5 minutes for chapter imports

export async function generateStaticParams() {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data } = await supabase
      .from("series")
      .select("slug")
      .eq("is_hidden", false)
      .order("view_count", { ascending: false })
      .limit(40);
    return (data ?? [])
      .filter((row): row is { slug: string } => Boolean(row?.slug))
      .map((row) => ({ slug: row.slug }));
  } catch {
    return [];
  }
}

type PageProps = {
  params: Promise<{ slug: string }>;
};

/* ------------------------------------------------------------------ */
/*  Single server-side prefetch wrapped in React.cache to guarantee   */
/*  deduplication between generateMetadata and Page render.           */
/* ------------------------------------------------------------------ */

const getSeriesData = cache(async (slug: string) => {
  return await getSeriesBySlugCached(slug);
});

const getChaptersData = cache(async (seriesId: string, seriesSlug: string) => {
  return await getChaptersBySeriesCached(seriesId, seriesSlug);
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const series = await getSeriesData(slug);

  const seriesTitle = series?.title || slug;
  const seriesType = series?.type || "manga";
  const altTitles = series?.alternative_titles ? ` (${series.alternative_titles})` : "";
  
  // High CTR title pattern for series detail page
  const title = `Read ${seriesTitle}${altTitles} Online — ${TEMPLATE_CONFIG.siteName}`;
  
  // Concise description with search keywords
  const description = series?.description
    ? `${series.description.slice(0, 160).trim()}... Read the latest chapters of ${seriesTitle} (${seriesType}) on ${TEMPLATE_CONFIG.siteName}.`
    : `Read ${seriesTitle} ${seriesType} online in high quality on ${TEMPLATE_CONFIG.siteName}.`;

  // Dynamic tags & genres for keywords
  const genres = series?.series_genres?.map((g: any) => g.genre?.name).filter(Boolean) || [];
  const tags = series?.series_tags?.map((t: any) => t.tag?.name).filter(Boolean) || [];
  const keywords = [
    seriesTitle,
    series?.alternative_titles,
    `read ${seriesTitle}`,
    `read ${seriesTitle} online`,
    `read ${seriesTitle} online free`,
    `read ${seriesTitle} ${seriesType}`,
    `${seriesTitle} ${seriesType}`,
    `${seriesTitle} english`,
    `${seriesTitle} chapters`,
    ...genres,
    ...tags,
    "manga",
    "manhwa",
    "manhua",
    TEMPLATE_CONFIG.siteName
  ].filter((item): item is string => typeof item === 'string' && item.length > 0);

  return {
    title,
    description,
    keywords,
    alternates: {
      canonical: `${TEMPLATE_CONFIG.siteUrl}/title/${slug}`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: `${TEMPLATE_CONFIG.siteUrl}/title/${slug}`,
      images: series?.cover_url ? [{ url: series.cover_url, alt: `${seriesTitle} Cover` }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: series?.cover_url ? [series.cover_url] : [],
    },
  };
}

export default async function Page({ params }: PageProps) {
  const { slug } = await params;

  // Reuses the same request-scoped data from generateMetadata (deduped)
  const initialSeriesData = await getSeriesData(slug);

  // Return a real 404 (instead of HTTP 200 "Series not found") so that
  // dead/mock URLs are removed from Google's index instead of crawling
  // thin error pages that hurt sitewide quality signals.
  if (!initialSeriesData) {
    notFound();
  }

  // Preload cover image in document head for instant discovery
  if (initialSeriesData.cover_url) {
    ReactDOM.preload(initialSeriesData.cover_url, { as: "image", fetchPriority: "high" });
  }

  // Fetch chapters and verified related series in parallel (zero waterfall)
  const [initialChaptersData, initialRelatedSeries] = await Promise.all([
    getChaptersData(initialSeriesData.id, slug),
    getRelatedSeriesCached(initialSeriesData, 6),
  ]);

  // Generate the Schema.org JSON-LD object for rich search snippets
  const jsonLd = initialSeriesData ? {
    "@context": "https://schema.org",
    "@type": initialSeriesData.type === "novel" ? "Book" : "ComicSeries",
    "name": initialSeriesData.title,
    "alternativeHeadline": initialSeriesData.alternative_titles,
    "description": initialSeriesData.description,
    "image": initialSeriesData.cover_url,
    "author": (initialSeriesData as any).author ? { "@type": "Person", "name": (initialSeriesData as any).author } : undefined,
    "publisher": {
      "@type": "Organization",
      "name": TEMPLATE_CONFIG.siteName,
      "url": TEMPLATE_CONFIG.siteUrl
    },
    "genre": initialSeriesData.series_genres?.map((g: any) => g.genre?.name).filter(Boolean) || [],
    "about": initialSeriesData.series_tags?.map((t: any) => t.tag?.name).filter(Boolean) || [],
    "hasPart": initialChaptersData?.slice(0, 50).map((c: any) => ({
      "@type": "WebPage",
      "name": `${initialSeriesData.title} Chapter ${c.chapter_number}${c.title ? `: ${c.title}` : ""}`,
      "url": `${TEMPLATE_CONFIG.siteUrl}/title/${slug}/${getCleanChapterSlug(c)}`
    }))
  } : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
        />
      )}
      <TitleDetailPageContent
        slug={slug}
        initialSeriesData={initialSeriesData}
        initialChaptersData={initialChaptersData}
        initialRelatedSeries={initialRelatedSeries}
      />
    </>
  );
}
