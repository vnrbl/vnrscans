import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTagBySlugCached } from "@/lib/catalog-cache";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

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
