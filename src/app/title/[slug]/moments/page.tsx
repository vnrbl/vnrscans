import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SeriesMomentsView } from "@/components/moments/SeriesMomentsView";
import { getSeriesBySlugCached, getChaptersBySeriesCached } from "@/lib/catalog-cache";
import { TEMPLATE_CONFIG } from "@/config/template";

export const revalidate = 120;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const series = await getSeriesBySlugCached(slug, "title,slug");
  if (!series) return { title: `Moments — ${TEMPLATE_CONFIG.siteName}` };
  const title = `${series.title} Moments — ${TEMPLATE_CONFIG.siteName}`;
  const description = `Reader-captured Moments from ${series.title}. Hold any panel in the reader to capture one.`;
  return {
    title,
    description,
    alternates: {
      canonical: `${TEMPLATE_CONFIG.siteUrl}/title/${slug}/moments`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: `${TEMPLATE_CONFIG.siteUrl}/title/${slug}/moments`,
    },
  };
}

export default async function SeriesMomentsPage({ params }: PageProps) {
  const { slug } = await params;
  const series = await getSeriesBySlugCached(
    slug,
    "id,slug,title,cover_url,type"
  );
  if (!series) notFound();

  const chapters = await getChaptersBySeriesCached(series.id, slug);

  return (
    <div>
      <div className="container mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-8">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/home" },
            { label: series.title, href: `/title/${slug}` },
            { label: "Moments" },
          ]}
        />
      </div>
      <SeriesMomentsView
        series={{
          id: series.id,
          slug: series.slug || slug,
          title: series.title,
          cover_url: series.cover_url,
        }}
        chapters={chapters || []}
      />
    </div>
  );
}
