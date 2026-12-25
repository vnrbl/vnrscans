import type { Metadata } from "next";
import Link from "next/link";
import { ARTICLES, type Article } from "@/lib/articles";
import { buildArticlesIndexBreadcrumbLd } from "@/lib/article-schema";
import { safeJsonLd } from "@/lib/security";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { runWithServerCache } from "@/lib/catalog-cache";
import ArticlesDirectory from "./ArticlesDirectory";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Editorial Guides, Reading Lists & Platform Notes — MommyScans",
  description:
    "Curated manhwa, manhua, and manga reading guides, Murim & regression starter packs, and deep dives into MommyScans' reader engine, 18 themes, and collectibles.",
  keywords: [
    "manhwa reading guides",
    "best action manhwa 2026",
    "murim cultivation starter guide",
    "best manga to read 2026",
    "manga vs manhwa vs manhua",
    "MommyScans guides",
  ],
  alternates: {
    canonical: "/articles",
  },
  openGraph: {
    title: "Editorial Guides & Curated Reading Lists — MommyScans",
    description:
      "Hand-picked reading lists, genre primers, and reader guides backed directly by the live MommyScans catalog.",
    url: "https://www.vnrscans.com/articles",
    type: "website",
  },
};

async function hydrateArticlesWithLiveCatalog(articles: Article[]): Promise<Article[]> {
  if (!isSupabaseConfigured()) return articles;
  return runWithServerCache(
    async () => {
      try {
        const { data } = await supabase
          .from("series")
          .select("slug, title, cover_url, status, chapter_count, rating_average")
          .eq("is_hidden", false);
        if (!data || data.length === 0) return articles;

        const bySlug = new Map(data.map((row) => [row.slug, row]));
        return articles.map((article) => ({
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
        }));
      } catch {
        return articles;
      }
    },
    ["articles-index-hydrated-v2"],
    {
      revalidate: 300,
      tags: ["catalog", "series"],
    }
  );
}

export default async function ArticlesIndexPage() {
  const breadcrumbLd = buildArticlesIndexBreadcrumbLd();
  const hydratedArticles = await hydrateArticlesWithLiveCatalog(ARTICLES);
  const totalCuratedSeries = new Set(
    hydratedArticles.flatMap((a) =>
      a.sections.flatMap((s) => (s.seriesList ?? []).map((item) => item.slug))
    )
  ).size;

  return (
    <div className="min-h-screen bg-background text-foreground py-10 sm:py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbLd) }}
      />

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="text-xs text-[var(--muted-foreground)] mb-6 flex items-center gap-1.5"
        >
          <Link href="/home" className="hover:text-[var(--accent-text)] transition-colors">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-foreground font-medium">Editorial &amp; Guides</span>
        </nav>

        {/* Journal Masthead */}
        <header className="border-b border-[var(--border)] pb-7 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-mono font-semibold text-[var(--accent-text)]">
              MommyScans Reading Journal
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-foreground leading-[1.08]">
              Editorial Guides &amp; Curated Lists
            </h1>
            <p
              className="text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]"
              style={{ textWrap: "pretty" }}
            >
              Genre primers, curated manhwa, manhua, and manga recommendations linked directly to our live archive, and practical notes on getting the most out of the MommyScans reader.
            </p>
          </div>

          <dl className="flex items-center gap-5 sm:gap-7 shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] px-5 py-3.5">
            <div>
              <dd className="font-mono text-xl font-bold tabular-nums text-foreground">
                {hydratedArticles.length}
              </dd>
              <dt className="text-[11px] text-[var(--muted-foreground)]">Published Guides</dt>
            </div>
            <div className="h-8 w-px bg-[var(--divider)]" aria-hidden="true" />
            <div>
              <dd className="font-mono text-xl font-bold tabular-nums text-foreground">
                {totalCuratedSeries}
              </dd>
              <dt className="text-[11px] text-[var(--muted-foreground)]">Indexed Archive Titles</dt>
            </div>
          </dl>
        </header>

        {/* Interactive Filterable Journal Directory */}
        <ArticlesDirectory articles={hydratedArticles} />
      </div>
    </div>
  );
}
