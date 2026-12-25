import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getArticle, ARTICLES, type Article } from "@/lib/articles";
import {
  buildArticleLd,
  buildArticlesBreadcrumbLd,
  buildFaqLd,
} from "@/lib/article-schema";
import { safeJsonLd } from "@/lib/security";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { runWithServerCache } from "@/lib/catalog-cache";
import ArticleBody from "./ArticleBody";

export const revalidate = 300;

export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) return { title: "Article Not Found — MommyScans" };

  return {
    title: article.seoTitle,
    description: article.description,
    keywords: article.keywords,
    alternates: { canonical: `/articles/${article.slug}` },
    openGraph: {
      title: article.seoTitle,
      description: article.description,
      url: `https://www.vnrscans.com/articles/${article.slug}`,
      type: "article",
      publishedTime: article.datePublished,
      modifiedTime: article.dateModified,
    },
    twitter: {
      card: "summary_large_image",
      title: article.seoTitle,
      description: article.description,
    },
  };
}

async function hydrateSingleArticle(article: Article): Promise<Article> {
  if (!isSupabaseConfigured()) return article;
  return runWithServerCache(
    async () => {
      const slugs = Array.from(
        new Set(
          article.sections.flatMap((sec) => (sec.seriesList ?? []).map((item) => item.slug))
        )
      );
      if (slugs.length === 0) return article;

      try {
        const { data } = await supabase
          .from("series")
          .select("slug, title, cover_url, status, chapter_count, rating_average")
          .in("slug", slugs);
        if (!data || data.length === 0) return article;

        const bySlug = new Map(data.map((row) => [row.slug, row]));
        return {
          ...article,
          sections: article.sections.map((sec) => ({
            ...sec,
            seriesList: sec.seriesList?.map((rec) => {
              const live = bySlug.get(rec.slug);
              if (!live) return rec;
              const liveRating = Number(live.rating_average || 0);
              return {
                ...rec,
                title: live.title || rec.title,
                coverUrl: live.cover_url || rec.coverUrl,
                status: live.status
                  ? live.status.charAt(0).toUpperCase() + live.status.slice(1)
                  : rec.status,
                chapterCount: live.chapter_count ?? rec.chapterCount,
                rating: liveRating > 0 ? liveRating.toFixed(1) : undefined,
              };
            }),
          })),
        };
      } catch {
        return article;
      }
    },
    ["article-hydrated-v2", article.slug],
    {
      revalidate: 300,
      tags: ["catalog", "series"],
    }
  );
}

export default async function ArticlePage({ params }: PageProps) {
  const { slug } = await params;
  const rawArticle = getArticle(slug);
  if (!rawArticle) notFound();

  const article = await hydrateSingleArticle(rawArticle);

  const articleLd = buildArticleLd(article);
  const breadcrumbLd = buildArticlesBreadcrumbLd(article.title, article.slug);
  const faqLd = article.faq ? buildFaqLd(article.faq) : null;

  return (
    <div className="min-h-screen bg-background text-foreground py-10 sm:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(articleLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbLd) }}
      />
      {faqLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(faqLd) }}
        />
      )}

      <ArticleBody article={article} />
    </div>
  );
}
