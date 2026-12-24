import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ARTICLES } from "@/lib/articles";

/**
 * Static-pages + taxonomy sitemap.
 * Served at /sitemap-static.xml
 *
 * Includes all public, indexable routes that are not series/chapter detail
 * pages (those live in sitemap-series-* and sitemap-chapters-*).
 * Articles (/articles/*) are included even though they're not linked in the
 * navbar menu — sitemap presence drives discovery for hidden pages.
 */
export const revalidate = 3600;
export const dynamic = "force-dynamic";

const BASE_URL = "https://www.vnrscans.com";

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function createAdminClient() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

type SitemapEntry = {
  path: string;
  changefreq: string;
  priority: string;
  lastmod?: string;
};

/** Public indexable pages (no auth, no disallowed robots paths). */
const STATIC_PAGES: SitemapEntry[] = [
  { path: "", changefreq: "daily", priority: "1.0" },
  { path: "/home", changefreq: "daily", priority: "0.9" },
  { path: "/browse", changefreq: "daily", priority: "0.9" },
  { path: "/rankings", changefreq: "daily", priority: "0.7" },
  { path: "/leaderboard", changefreq: "daily", priority: "0.7" },
  { path: "/recommendations", changefreq: "weekly", priority: "0.6" },
  { path: "/tags", changefreq: "weekly", priority: "0.7" },
  { path: "/articles", changefreq: "weekly", priority: "0.7" },
  { path: "/data-map", changefreq: "daily", priority: "0.8" },
  { path: "/about", changefreq: "monthly", priority: "0.5" },
  { path: "/contact", changefreq: "monthly", priority: "0.5" },
  { path: "/dmca", changefreq: "monthly", priority: "0.5" },
  { path: "/privacy", changefreq: "monthly", priority: "0.5" },
  { path: "/terms", changefreq: "monthly", priority: "0.5" },
  { path: "/request-series", changefreq: "monthly", priority: "0.4" },
];

/** Editorial articles (src/lib/articles.ts) — NOT in navbar menu, indexable. */
const ARTICLE_PAGES: SitemapEntry[] = ARTICLES.map((a) => ({
  path: `/articles/${a.slug}`,
  changefreq: "weekly",
  priority: "0.6",
  lastmod: a.dateModified ?? a.datePublished,
}));

export async function GET() {
  const now = new Date().toISOString().split("T")[0];
  const entries: SitemapEntry[] = [...STATIC_PAGES, ...ARTICLE_PAGES];

  // Tag detail pages: /tags/{slug} — canonical indexable tag pages (never query-param URLs)
  const supabase = createAdminClient();
  if (supabase) {
    try {
      const [{ data: tags }, { count: novelCount }] = await Promise.all([
        supabase
          .from("tags")
          .select("slug, updated_at")
          .not("slug", "is", null)
          .gt("usage_count", 0)
          .order("usage_count", { ascending: false })
          .limit(5000),
        supabase
          .from("series")
          .select("id", { count: "exact", head: true })
          .eq("is_hidden", false)
          .eq("type", "novel"),
      ]);

      if ((novelCount ?? 0) > 0) {
        entries.push({
          path: "/novels",
          changefreq: "daily",
          priority: "0.8",
          lastmod: now,
        });
      }

      for (const tag of tags ?? []) {
        if (!tag.slug) continue;
        entries.push({
          path: `/tags/${tag.slug}`,
          changefreq: "weekly",
          priority: "0.6",
          lastmod: tag.updated_at
            ? new Date(tag.updated_at).toISOString().split("T")[0]
            : now,
        });
      }
    } catch {
      // Prefer serving core static URLs over failing the whole sitemap
    }
  }

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.flatMap((p) => [
      "  <url>",
      `    <loc>${escapeXml(`${BASE_URL}${p.path}`)}</loc>`,
      `    <lastmod>${p.lastmod ?? now}</lastmod>`,
      `    <changefreq>${p.changefreq}</changefreq>`,
      `    <priority>${p.priority}</priority>`,
      "  </url>",
    ]),
    "</urlset>",
    "",
  ].join("\n");

  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
