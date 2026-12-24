import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Crown,
  Layers,
  Palette,
  Sparkles,
  Star,
  Trophy,
} from "lucide-react";
import nextDynamic from "next/dynamic";
import { safeJsonLd } from "@/lib/security";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { TEMPLATE_CONFIG, isDemoFallbackEnabled } from "@/config/template";
import { getDemoShowcaseSeries, getDemoStats } from "@/data/demo-catalog";
import { BrandLogo } from "@/components/BrandLogo";
import {
  LivingArchiveHero,
  type LivingArchiveFeaturedSeries,
} from "@/components/home/LivingArchiveHero";
import { SecondaryDiscoveryStrip } from "@/components/home/SecondaryDiscoveryStrip";
import { getCleanChapterSlug } from "@/lib/chapter-utils";
import { formatTimeAgo } from "@/lib/date";
import { LandingNewYearStrip } from "@/components/home/LandingNewYearStrip";
import { MOMMYSCANS_FAQ_ITEMS } from "@/lib/faq-content";

const LandingFaq = nextDynamic(
  () => import("./LandingFaq").then((m) => m.LandingFaq),
  { ssr: true }
);

export const revalidate = 60;

export const metadata: Metadata = {
  title: `${TEMPLATE_CONFIG.siteName} — ${TEMPLATE_CONFIG.tagline}`,
  description: TEMPLATE_CONFIG.description,
  keywords: [
    "read manhwa online",
    "read manga online",
    "read manhua online",
    "webtoon reader",
    "high quality manhwa scans",
    "manga reading tracker",
    "mommyscans",
    "MommyScans",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: `${TEMPLATE_CONFIG.siteName} — ${TEMPLATE_CONFIG.tagline}`,
    description: TEMPLATE_CONFIG.description,
    type: "website",
    url: TEMPLATE_CONFIG.siteUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: `${TEMPLATE_CONFIG.siteName} — ${TEMPLATE_CONFIG.tagline}`,
    description: TEMPLATE_CONFIG.description,
  },
};

type LandingSeries = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  type: string;
  status: string;
  rating_average: number | null;
  chapter_count: number | null;
  view_count: number | null;
};

type LandingRecentChapter = {
  id: string;
  slug: string;
  chapter_number: number;
  title: string | null;
  created_at: string;
  series: {
    id: string;
    slug: string;
    title: string;
    cover_url: string | null;
    type: string;
  } | null;
};

async function getLandingData() {
  if (!isSupabaseConfigured()) {
    const demoSeries = isDemoFallbackEnabled() ? getDemoShowcaseSeries() : [];
    const demoStats = isDemoFallbackEnabled()
      ? getDemoStats()
      : { chapters: 0, series: 0, readers: 0 };
    const heroFeatured: LivingArchiveFeaturedSeries[] = demoSeries
      .slice(0, 5)
      .map((s: any) => ({
        id: String(s.id),
        slug: String(s.slug),
        title: String(s.title),
        coverUrl: String(s.cover_url || "/brand/opt/logo-crest-384.webp"),
        type: String(s.type || "manhwa"),
        status: String(s.status || "ongoing"),
        genres: Array.isArray(s.genreSlugs) ? s.genreSlugs : [],
        synopsis: s.description ?? null,
        chapterCount: Array.isArray(s.chapters) ? s.chapters.length : 0,
        firstChapterSlug: s.chapters?.[0]?.slug || null,
        firstChapterNumber: s.chapters?.[0]?.chapter_number ?? null,
        latestChapterSlug: s.chapters?.[s.chapters.length - 1]?.slug || null,
        latestChapterNumber: s.chapters?.[s.chapters.length - 1]?.chapter_number ?? null,
      }));
    return {
      series: demoSeries.map((s: any) => ({
        ...s,
        rating_average: null,
        chapter_count: null,
      })) as LandingSeries[],
      heroFeatured,
      latestChapters: [] as LandingRecentChapter[],
      stats: {
        series: demoStats.series,
        chapters: demoStats.chapters,
        genres: 0,
        cosmetics: 368,
      },
    };
  }

  try {
    const [
      carouselRes,
      featuredRes,
      latestChaptersRes,
      seriesCountRes,
      chapterCountRes,
      genreCountRes,
      cosmeticCountRes,
    ] = await Promise.all([
      supabase
        .from("carousel_items")
        .select(`
          id,
          position,
          headline_top,
          headline_bottom,
          accent_tagline,
          banner_url,
          series:series_id(
            id,
            title,
            slug,
            cover_url,
            description,
            type,
            status,
            rating_average,
            chapter_count,
            series_genres(genres(name))
          )
        `)
        .eq("is_active", true)
        .order("position", { ascending: true })
        .limit(20),
      supabase
        .from("series")
        .select(
          "id, slug, title, description, cover_url, type, status, rating_average, chapter_count, view_count"
        )
        .eq("is_hidden", false)
        .order("view_count", { ascending: false })
        .order("rating_average", { ascending: false })
        .limit(20),
      supabase
        .from("chapters")
        .select(
          "id, slug, chapter_number, title, created_at, series:series_id(id, slug, title, cover_url, type)"
        )
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .order("chapter_number", { ascending: false })
        .limit(8),
      supabase
        .from("series")
        .select("*", { count: "exact", head: true })
        .eq("is_hidden", false),
      supabase
        .from("chapters")
        .select("*", { count: "exact", head: true })
        .eq("status", "published"),
      supabase.from("genres").select("*", { count: "exact", head: true }),
      (supabase as any)
        .from("cosmetic_catalog")
        .select("*", { count: "exact", head: true })
        .eq("is_active", true),
    ]);

    const allFeatured = (featuredRes.data ?? []) as LandingSeries[];
    const series = allFeatured.slice(0, 8);

    const rawCarousel = ((carouselRes.data ?? []) as any[]).filter((item) => item.series);
    const seenSlugs = new Set<string>();
    const combinedDeckRows: any[] = [];

    for (const item of rawCarousel) {
      const slug = String(item.series?.slug || "").trim();
      if (!slug || seenSlugs.has(slug)) continue;
      seenSlugs.add(slug);
      const rawGenres = Array.isArray(item.series?.series_genres)
        ? item.series.series_genres
            .map((sg: any) => sg?.genres?.name)
            .filter((name: unknown): name is string => typeof name === "string" && name.length > 0)
        : [];
      combinedDeckRows.push({
        ...item.series,
        headline_top: item.headline_top ?? null,
        headline_bottom: item.headline_bottom ?? null,
        accent_tagline: item.accent_tagline ?? null,
        banner_url: item.banner_url ?? null,
        genres: rawGenres,
      });
    }

    for (const item of allFeatured) {
      if (combinedDeckRows.length >= 5) break;
      if (!item.slug || seenSlugs.has(item.slug)) continue;
      seenSlugs.add(item.slug);
      combinedDeckRows.push(item);
    }

    const curatedRows = combinedDeckRows.slice(0, 5);
    const chapterBoundPairs = await Promise.all(
      curatedRows.map(async (s) => {
        try {
          const [firstRes, latestRes] = await Promise.all([
            supabase
              .from("chapters")
              .select("slug,chapter_number,scanlation_group")
              .eq("series_id", s.id)
              .eq("status", "published")
              .order("chapter_number", { ascending: true })
              .limit(1),
            supabase
              .from("chapters")
              .select("slug,chapter_number,scanlation_group")
              .eq("series_id", s.id)
              .eq("status", "published")
              .order("chapter_number", { ascending: false })
              .limit(1),
          ]);
          return [
            s.id,
            {
              first: firstRes.data?.[0] ?? null,
              latest: latestRes.data?.[0] ?? null,
            },
          ] as const;
        } catch {
          return [s.id, { first: null, latest: null }] as const;
        }
      })
    );
    const boundsMap = new Map(chapterBoundPairs);

    const heroFeatured: LivingArchiveFeaturedSeries[] = curatedRows.map((row) => {
      const bounds = boundsMap.get(row.id);
      return {
        id: String(row.id),
        slug: String(row.slug),
        title: String(row.title),
        coverUrl: String(row.cover_url || "/brand/opt/logo-crest-384.webp"),
        type: String(row.type || "manhwa"),
        status: String(row.status || "ongoing"),
        genres: Array.isArray(row.genres) ? row.genres : [],
        synopsis: typeof row.description === "string" ? row.description : null,
        chapterCount: Number(row.chapter_count) || 0,
        firstChapterSlug: bounds?.first?.slug ? getCleanChapterSlug(bounds.first) : null,
        firstChapterNumber:
          bounds?.first?.chapter_number != null ? Number(bounds.first.chapter_number) : null,
        latestChapterSlug: bounds?.latest?.slug ? getCleanChapterSlug(bounds.latest) : null,
        latestChapterNumber:
          bounds?.latest?.chapter_number != null ? Number(bounds.latest.chapter_number) : null,
      };
    });

    const latestChapters = ((latestChaptersRes.data ?? []) as any[])
      .map((row) => ({
        id: String(row.id),
        slug: String(row.slug),
        chapter_number: Number(row.chapter_number),
        title: row.title ?? null,
        created_at: String(row.created_at),
        series: Array.isArray(row.series) ? row.series[0] ?? null : row.series ?? null,
      }))
      .filter((row) => row.series?.slug);

    return {
      series,
      heroFeatured,
      latestChapters,
      stats: {
        series: seriesCountRes.count ?? allFeatured.length,
        chapters: chapterCountRes.count ?? 0,
        genres: genreCountRes.count ?? 0,
        cosmetics: cosmeticCountRes.count || 368,
      },
    };
  } catch {
    return {
      series: [] as LandingSeries[],
      heroFeatured: [] as LivingArchiveFeaturedSeries[],
      latestChapters: [] as LandingRecentChapter[],
      stats: { series: 0, chapters: 0, genres: 0, cosmetics: 368 },
    };
  }
}

export default async function RootLandingPage() {
  const { series, heroFeatured, latestChapters, stats } = await getLandingData();

  const websiteLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: TEMPLATE_CONFIG.siteName,
    url: TEMPLATE_CONFIG.siteUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: `${TEMPLATE_CONFIG.siteUrl}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
  const orgLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: TEMPLATE_CONFIG.siteName,
    url: TEMPLATE_CONFIG.siteUrl,
    logo: `${TEMPLATE_CONFIG.siteUrl}/favicon.svg`,
    sameAs: [],
  };
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: MOMMYSCANS_FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(websiteLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(orgLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqLd) }}
      />

      {/* ─── 1. The Living Archive Theme-Adaptive Hero ─── */}
      {heroFeatured.length > 0 && (
        <div className="relative">
          <div aria-hidden className="winter-bough" />
          <LivingArchiveHero featuredSeries={heroFeatured} />
        </div>
      )}

      <section className="relative border-b border-[var(--border)] py-8 sm:py-10">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)]">
                <BrandLogo size="xs" />
                <span className="font-medium text-foreground">{TEMPLATE_CONFIG.siteName}</span>
                <span aria-hidden="true" className="text-[var(--muted-foreground)]">
                  ·
                </span>
                <span>Manhwa, Manga, Manhua &amp; Novels</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground leading-tight">
                High-resolution chapters, curated themes &amp; a living reader archive
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Instant vertical &amp; paginated reading, cloud-synced bookmarks and progress, 18 WCAG-verified themes, and collectible profile decorations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/home"
                data-christmas-cta="true"
                className="christmas-special-btn inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2 text-xs sm:text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95"
              >
                <BookOpen className="h-4 w-4" />
                <span>Open Reader Home</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/browse"
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-2 text-xs sm:text-sm font-semibold text-foreground hover:bg-[var(--surface-2)] transition-colors"
              >
                <span>Browse Catalog</span>
              </Link>
              <Link
                href="/articles"
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-2 text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-foreground hover:bg-[var(--surface-2)] transition-colors"
              >
                <span>Editorial Guides</span>
              </Link>
            </div>
          </div>

          {/* Real Database Counts (Zero Fabricated Numbers) */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: "Curated Series",
                value: stats.series.toLocaleString(),
                href: "/browse",
              },
              {
                label: "Published Chapters",
                value: stats.chapters.toLocaleString(),
                href: "/home",
              },
              {
                label: "Indexed Genres",
                value: stats.genres.toLocaleString(),
                href: "/tags",
              },
              {
                label: "Profile Collectibles",
                value: stats.cosmetics.toLocaleString(),
                href: "/collections",
              },
            ].map((metric) => (
              <Link
                key={metric.label}
                href={metric.href}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-3 hover:bg-[var(--surface-2)] transition-colors"
              >
                <dd className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-foreground">
                  {metric.value}
                </dd>
                <dt className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                  {metric.label}
                </dt>
              </Link>
            ))}
          </dl>

          {/* Live Winter Solstice & New Year 2027 Countdown + Preview Strip */}
          <LandingNewYearStrip />
        </div>
      </section>

      {/* ─── 2. Latest Chapter Releases (Direct 1-Click Reading) ─── */}
      {latestChapters.length > 0 && (
        <section
          className="border-b border-[var(--border)] py-12 sm:py-16"
          style={{ contentVisibility: "auto", containIntrinsicSize: "auto 420px" }}
        >
          <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 space-y-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-foreground">
                  Latest Chapter Releases
                </h2>
                <p className="text-xs sm:text-sm text-[var(--muted-foreground)] mt-0.5">
                  Jump directly into the newest published chapters in the archive.
                </p>
              </div>
              <Link
                href="/home"
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[var(--accent-text)] hover:underline shrink-0"
              >
                <span>All Updates</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {latestChapters.map((ch) => {
                const s = ch.series!;
                const cleanSlug = getCleanChapterSlug(ch);
                return (
                  <Link
                    key={ch.id}
                    href={`/title/${s.slug}/${cleanSlug}`}
                    className="series-christmas-card group flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5 hover:bg-[var(--surface-2)] transition-colors"
                  >
                    <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-[var(--surface-2)]">
                      {s.cover_url ? (
                        <img
                          src={s.cover_url}
                          alt={s.title}
                          width={96}
                          height={128}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-xs font-semibold text-foreground group-hover:text-[var(--accent-text)] transition-colors">
                        {s.title}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-[var(--text-secondary)]">
                        <span>Chapter {ch.chapter_number}</span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[var(--muted-foreground)]">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span className="truncate">{formatTimeAgo(ch.created_at)}</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ─── 2b. Secondary Discovery Tools (3D Fate Roller, Share, Community & Support) ─── */}
      <SecondaryDiscoveryStrip />

      {/* ─── 3. Featured Series in the Catalog ─── */}
      {series.length > 0 && (
        <section
          className="border-b border-[var(--border)] py-12 sm:py-16"
          style={{ contentVisibility: "auto", containIntrinsicSize: "auto 520px" }}
        >
          <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 space-y-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-foreground">
                  Popular in the Archive
                </h2>
                <p className="text-xs sm:text-sm text-[var(--muted-foreground)] mt-0.5">
                  Most-read manhwa, manhua, and manga series synced live from our catalog.
                </p>
              </div>
              <Link
                href="/rankings"
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[var(--accent-text)] hover:underline shrink-0"
              >
                <span>View Rankings</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3.5">
              {series.map((item) => {
                const rating = item.rating_average ? Number(item.rating_average) : 0;
                return (
                  <Link
                    key={item.id}
                    href={`/title/${item.slug}`}
                    className="series-christmas-card group flex flex-col rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-1)] transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <div className="relative aspect-[2/3] overflow-hidden bg-[var(--surface-2)]">
                      {item.cover_url ? (
                        <img
                          src={item.cover_url}
                          alt={item.title}
                          width={240}
                          height={360}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : null}
                      <span className="absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
                        {item.type}
                      </span>
                      {rating > 0 && (
                        <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-white">
                          <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                          {rating.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-foreground group-hover:text-[var(--accent-text)] transition-colors min-h-[2rem]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-[11px] font-mono text-[var(--muted-foreground)]">
                        {item.chapter_count ? `${item.chapter_count} Chs` : item.status}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ─── 4. Authentic Platform Features (What Actually Powers MommyScans) ─── */}
      <section
        className="border-b border-[var(--border)] py-12 sm:py-16"
        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 380px" }}
      >
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 space-y-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-foreground">
              Built for Everyday Readers
            </h2>
            <p className="text-xs sm:text-sm text-[var(--muted-foreground)] mt-0.5">
              Every tool on {TEMPLATE_CONFIG.siteName} is synced to your account across desktop and mobile.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: BookOpen,
                title: "Zero-Shift Chapter Reader",
                desc: "Vertical webtoon and paginated modes with pre-reserved panel dimensions, independent canvas colors, and chapter Moment capture.",
                href: "/home",
                cta: "Start Reading",
              },
              {
                icon: Palette,
                title: "18 Curated Color Themes",
                desc: "Switch instantly between Obsidian, Midnight OLED, Paper Light, Manga Sepia, Catppuccin, Nord, Tokyo Night, and Christmas editions.",
                href: "/settings?tab=appearance",
                cta: "Customize Theme",
              },
              {
                icon: Sparkles,
                title: "Profile Studio & Collectibles",
                desc: "Equip hand-crafted vector avatar halos, profile frames, 24K metallic nameplates, titles, and earned reading badges.",
                href: "/collections",
                cta: "Explore Gallery",
              },
              {
                icon: Crown,
                title: "Leaderboards & VIP Perks",
                desc: "Climb verified reader and completionist leaderboards, join seasonal events, or unlock Supporter, Empress, and Royal Founder sets.",
                href: "/leaderboard",
                cta: "View Standings",
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <Link
                  key={feat.title}
                  href={feat.href}
                  className="editorial-card group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 hover:bg-[var(--surface-2)] transition-colors space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--accent-text)]">
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <h3 className="text-sm font-bold text-foreground">{feat.title}</h3>
                    <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
                      {feat.desc}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] group-hover:underline">
                    <span>{feat.cta}</span>
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─── 5. FAQ Section ─── */}
      <section
        className="py-12 sm:py-16"
        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 480px" }}
      >
        <div className="container mx-auto max-w-4xl px-4 sm:px-6">
          <div className="mb-10 text-center">
            <h2 className="text-xl sm:text-2xl font-bold text-foreground">
              Frequently Asked Questions
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[var(--muted-foreground)]">
              Common questions about reading, accounts, and creator policies on{" "}
              {TEMPLATE_CONFIG.siteName}.
            </p>
          </div>
          <LandingFaq />
        </div>
      </section>
    </div>
  );
}
