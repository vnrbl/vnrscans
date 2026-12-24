import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPopularTagSlugs } from "@/lib/catalog-params";
import { getTagBySlugCached } from "@/lib/catalog-cache";

export const revalidate = 120; // Edge ISR caching for 2 minutes

type PageProps = {
  params: Promise<{ slug: string }>;
};

// Required for ISR on a dynamic route. Warms popular tags; any other tag is
// generated on first request and cached.
export async function generateStaticParams() {
  const slugs = await getPopularTagSlugs(100);
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const { tag } = await getTagBySlugCached(slug);

  if (!tag) {
    return {
      title: "Tag Not Found — MommyScans",
      robots: { index: false, follow: false },
    };
  }

  const tagName = tag.name || slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const title = `Browse ${tagName} Manga, Manhwa, & Manhua — MommyScans`;
  const description = `Discover and read the best manga, manhwa, manhua, and novels tagged with ${tagName} on MommyScans. Fast, high-quality reading experience.`;

  return {
    title,
    description,
    keywords: [tagName, `${tagName} manga`, `${tagName} manhwa`, `${tagName} manhua`, "read online", "MommyScans"],
    alternates: {
      canonical: `https://www.vnrscans.com/tags/${slug}`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: `https://www.vnrscans.com/tags/${slug}`,
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default async function Page({ params }: PageProps) {
  const { slug } = await params;
  redirect(`/browse?tag=${encodeURIComponent(slug)}`);
}
