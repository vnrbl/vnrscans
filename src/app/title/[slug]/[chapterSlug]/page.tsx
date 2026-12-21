import { cache } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import ChapterReaderContent from "./ChapterReaderContent";
import { TEMPLATE_CONFIG } from "@/config/template";
import { getCleanChapterSlug } from "@/lib/chapter-utils";
import { getChapterFullDataCached } from "@/lib/catalog-cache";

export const revalidate = 120; // Edge cached for 2 minutes — fast instant loading

type PageProps = {
  params: Promise<{ slug: string; chapterSlug: string }>;
};

// Required for ISR on this dynamic route. Chapter combinations are unbounded,
// so none are pre-rendered at build time: the first request for a chapter
// renders and caches it, and later requests are served from the ISR cache.
export async function generateStaticParams(): Promise<
  { slug: string; chapterSlug: string }[]
> {
  return [];
}

// Request-level dedup between generateMetadata and Page. The underlying data
// is cached across requests with tags in src/lib/catalog-cache.ts.
const getChapterFullData = cache((seriesSlug: string, chapterSlug: string) =>
  getChapterFullDataCached(seriesSlug, chapterSlug)
);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, chapterSlug } = await params;
  const fullData = await getChapterFullData(slug, chapterSlug);
  const data = fullData?.chapter;

  if (!data || !data.series) {
    return {
      title: `Chapter Not Found — ${TEMPLATE_CONFIG.siteName}`,
      robots: { index: false, follow: false },
    };
  }

  // Cast series because of Supabase join types
  const series = data.series as unknown as {
    title: string;
    cover_url: string | null;
    type: string;
    description: string | null;
  };

  const seriesTitle = series.title;
  const chapterNum = data.chapter_number;
  const chapterTitle = data.title ? `: ${data.title}` : "";
  const seriesType = series.type || "manga";

  // High CTR title pattern
  const title = `Read ${seriesTitle} Chapter ${chapterNum}${chapterTitle} English Online — ${TEMPLATE_CONFIG.siteName}`;
  
  // Concise description with search keywords
  const description = `Read ${seriesTitle} Chapter ${chapterNum} online in high quality on ${TEMPLATE_CONFIG.siteName}.`;

  const keywords = [
    seriesTitle,
    `read ${seriesTitle} chapter ${chapterNum}`,
    `read ${seriesTitle} chapter ${chapterNum} online`,
    `${seriesTitle} chapter ${chapterNum} english`,
    `${seriesTitle} ch ${chapterNum}`,
    `chapter ${chapterNum}`,
    TEMPLATE_CONFIG.siteName,
    seriesType,
  ].filter(Boolean);

  const cleanChapterSlug = data ? getCleanChapterSlug(data) : chapterSlug;

  return {
    title,
    description,
    keywords,
    alternates: {
      canonical: `${TEMPLATE_CONFIG.siteUrl}/title/${slug}/${cleanChapterSlug}`,
    },
    openGraph: {
      title,
      description,
      type: "article",
      url: `${TEMPLATE_CONFIG.siteUrl}/title/${slug}/${cleanChapterSlug}`,
      images: series.cover_url ? [{ url: series.cover_url, alt: `${seriesTitle} Chapter ${chapterNum} Cover` }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: series.cover_url ? [series.cover_url] : [],
    }
  };
}

export default async function Page({ params }: PageProps) {
  const { slug, chapterSlug } = await params;
  const fullData = await getChapterFullData(slug, chapterSlug);
  const data = fullData?.chapter;

  if (!data || !data.series) {
    notFound();
  }

  // Canonical clean slug strictly up to chapter number (e.g. chapter-1, not chapter-1-the-change)
  const cleanSlug = getCleanChapterSlug(data);
  if (chapterSlug !== cleanSlug) {
    redirect(`/title/${slug}/${cleanSlug}`);
  }

  const series = data.series as unknown as {
    title: string;
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": TEMPLATE_CONFIG.siteUrl
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": series.title,
        "item": `${TEMPLATE_CONFIG.siteUrl}/title/${slug}`
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": `Chapter ${data.chapter_number}`,
        "item": `${TEMPLATE_CONFIG.siteUrl}/title/${slug}/${cleanSlug}`
      }
    ]
  };

  return (
    <>
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />
      )}
      <ChapterReaderContent
        slug={slug}
        chapterSlug={cleanSlug}
        initialChapterData={data}
        initialPagesData={fullData?.pages}
        initialSiblingsData={fullData?.siblings}
      />
    </>
  );
}
