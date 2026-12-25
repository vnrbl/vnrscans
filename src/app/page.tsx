import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Crown,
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
import { getCleanChapterSlug } from "@/lib/chapter-utils";
import { formatTimeAgo } from "@/lib/date";
import { LandingNewYearStrip } from "@/components/home/LandingNewYearStrip";
import {
  LandingMotionBackdrop,
  LandingMotionToggle,
} from "@/components/home/LandingMotionBackdrop";
import { MOMMYSCANS_FAQ_ITEMS } from "@/lib/faq-content";
import { runWithServerCache } from "@/lib/catalog-cache";

const LandingFaq = nextDynamic(
  () => import("./LandingFaq").then((m) => m.LandingFaq),
  { ssr: true }
);

export const revalidate = 120;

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

async function loadLandingDataUncached() {
  if (!isSupabaseConfigured()) {
    const demoSeries = isDemoFallbackEnabled() ? getDemoShowcaseSeries() : [];
    const demoStats = isDemoFallbackEnabled()
      ? getDemoStats()
      : { chapters: 0, series: 0, readers: 0 };
    return {
      series: demoSeries.map((s: any) => ({
        ...s,
        rating_average: null,
        chapter_count: null,
      })) as LandingSeries[],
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
      featuredRes,
      latestChaptersRes,
      seriesCountRes,
      chapterCountRes,
      genreCountRes,
      cosmeticCountRes,
    ] = await Promise.all([
      supabase
        .from("series")
        .select(
          "id, slug, title, description, cover_url, type, status, rating_average, chapter_count, view_count"
        )
        .eq("is_hidden", false)
        .order("view_count", { ascending: false })
        .order("rating_average", { ascending: false })
        .limit(8),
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

    const series = (featuredRes.data ?? []) as LandingSeries[];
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
      latestChapters,
      stats: {
        series: seriesCountRes.count ?? series.length,
        chapters: chapterCountRes.count ?? 0,
        genres: genreCountRes.count ?? 0,
        cosmetics: cosmeticCountRes.count || 368,
      },
    };
  } catch {
    return {
      series: [] as LandingSeries[],
      latestChapters: [] as LandingRecentChapter[],
      stats: { series: 0, chapters: 0, genres: 0, cosmetics: 368 },
    };
  }
}

async function getLandingData() {
  return runWithServerCache(
    loadLandingDataUncached,
    ["landing-page-data-v2"],
    {
      revalidate: 120,
      tags: ["home", "catalog", "series", "chapters"],
    }
  );
}

export default async function RootLandingPage() {
  const { series, latestChapters, stats } = await getLandingData();
  const heroCovers = series.filter((s) => s.cover_url).slice(0, 4);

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

      {/* ─── 1. Awwwards 3-Zone Spatial Front-Door Hero + Interactive 3D Astrolabe Stage ─── */}
      <section className="relative overflow-hidden border-b border-[var(--border)] pt-9 pb-10 sm:pt-12 sm:pb-14">
        <LandingMotionBackdrop />

        <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-12 space-y-8 lg:space-y-10">
          {/* Top Stage Coordinate Bar: Identity on Left, WCAG 3D Motion Toggle on Far Right */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface-1)]/85 backdrop-blur-sm px-3.5 py-1.5 type-meta text-[var(--text-secondary)]">
              <BrandLogo size="xs" />
              <span className="font-semibold text-foreground">{TEMPLATE_CONFIG.siteName}</span>
              <span aria-hidden="true" className="text-[var(--muted-foreground)]">
                ·
              </span>
              <span>Manhwa, Manga, Manhua &amp; Novels</span>
            </div>

            <LandingMotionToggle />
          </div>

          {/* 3-Zone Spatial Grid: Left Editorial Copy (5) · Open Center 3D Atrium (2) · Right 4-Cover Mosaic (5) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center min-h-[420px] xl:min-h-[460px]">
            <div className="lg:col-span-5 space-y-5">
              <h1
                className="font-display font-bold tracking-[-0.02em] text-foreground leading-[1.06] hyphens-none max-w-[15ch]"
                style={{
                  fontSize: "clamp(2.2rem, 1.55rem + 2.1vw, 3.65rem)",
                  textWrap: "balance",
                }}
              >
                High-resolution chapters &amp; a living reader archive.
              </h1>

              <p
                className="type-body text-[var(--text-secondary)] max-w-[46ch]"
                style={{ textWrap: "pretty" }}
              >
                Read vertical manhwa, manga, manhua, and light novels with zero-shift chapter pages, cloud-synced progress, 24 curated themes, and collectible profile regalia.
              </p>

              <div className="pt-1 flex flex-wrap lg:flex-nowrap items-center gap-2.5">
                <Link
                  href="/home"
                  data-christmas-cta="true"
                  className="christmas-special-btn type-control inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-semibold text-primary-foreground transition-opacity hover:opacity-95 shadow-md whitespace-nowrap"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Open Reader Home</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  href="/browse"
                  className="type-control inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]/88 backdrop-blur-sm px-4 py-2.5 font-semibold text-foreground hover:bg-[var(--surface-2)] transition-colors whitespace-nowrap"
                >
                  <span>Browse Catalog</span>
                </Link>

                <Link
                  href="/leaderboard"
                  className="type-control inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]/88 backdrop-blur-sm px-3.5 py-2.5 font-medium text-[var(--text-secondary)] hover:text-foreground hover:bg-[var(--surface-2)] transition-colors whitespace-nowrap"
                >
                  <Trophy className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                  <span>Leaderboards</span>
                </Link>
              </div>
            </div>

            {/* Dedicated Open Center Atrium on Desktop so the 3D Liquid-Metal Astrolabe gleams unobstructed */}
            <div aria-hidden="true" className="hidden lg:block lg:col-span-2 pointer-events-none select-none min-h-[360px]" />

            {/* Right 4-Cover Live Archive Folio Gallery */}
            <div className="lg:col-span-5">
              {heroCovers.length > 0 ? (
                <div className="mx-auto lg:ml-auto lg:mr-0 max-w-[430px] grid grid-cols-2 gap-3 sm:gap-3.5">
                  {heroCovers.map((item, idx) => (
                    <Link
                      key={item.id}
                      href={`/title/${item.slug}`}
                      className={`series-christmas-card group relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] aspect-[2/3] shadow-xl transition-transform duration-300 ease-out hover:-translate-y-1 ${
                        idx % 2 === 1 ? "sm:translate-y-3.5" : ""
                      }`}
                    >
                      <img
                        src={item.cover_url!}
                        alt={item.title}
                        width={320}
                        height={480}
                        decoding="async"
                        fetchPriority={idx === 0 ? "high" : "low"}
                        loading={idx < 2 ? "eager" : "lazy"}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/48 to-transparent p-3 pt-10"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="inline-block rounded-md bg-black/75 px-2 py-0.5 type-meta font-semibold capitalize text-white">
                            {item.type}
                          </span>
                          {item.chapter_count ? (
                            <span className="font-mono type-meta tabular-nums text-white/80">
                              {item.chapter_count} ch
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 line-clamp-1 type-card-title text-white">
                          {item.title}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="mx-auto lg:ml-auto lg:mr-0 max-w-[430px] rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]/88 backdrop-blur-sm p-8 text-center space-y-3">
                  <BookOpen className="h-8 w-8 mx-auto text-[var(--accent-text)]" />
                  <p className="type-subheading text-foreground">
                    Catalog ready to explore
                  </p>
                  <Link
                    href="/browse"
                    className="type-control inline-flex items-center gap-1.5 font-semibold text-[var(--accent-text)] hover:underline"
                  >
                    <span>Open Catalog</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Full-Width Architectural Telemetry Ledger Bar (Real Database Counts, Aligned Across Entire Stage) */}
          <dl className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]/82 backdrop-blur-md overflow-hidden">
            {[
              {
                index: "01",
                label: "Curated Series",
                value: stats.series.toLocaleString(),
                href: "/browse",
              },
              {
                index: "02",
                label: "Published Chapters",
                value: stats.chapters.toLocaleString(),
                href: "/home",
              },
              {
                index: "03",
                label: "Indexed Genres",
                value: stats.genres.toLocaleString(),
                href: "/tags",
              },
              {
                index: "04",
                label: "Profile Collectibles",
                value: stats.cosmetics.toLocaleString(),
                href: "/collections",
              },
            ].map((metric) => (
              <Link
                key={metric.label}
                href={metric.href}
                className="group flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 hover:bg-[var(--surface-2)]/75 transition-colors"
              >
                <div className="space-y-0.5 min-w-0">
                  <dt className="type-meta text-[var(--muted-foreground)] truncate">
                    {metric.label}
                  </dt>
                  <dd className="type-stat text-foreground">
                    {metric.value}
                  </dd>
                </div>
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-[var(--muted-foreground)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[var(--accent-text)]"
                />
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
          <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-12 space-y-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="type-section text-foreground">
                  Latest Chapter Releases
                </h2>
                <p className="type-body text-[var(--muted-foreground)] mt-1">
                  Jump directly into the newest published chapters in the archive.
                </p>
              </div>
              <Link
                href="/home"
                className="type-control inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] hover:underline shrink-0"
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
                    className="series-christmas-card group flex items-center gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3 hover:bg-[var(--surface-2)] transition-colors"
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
                      <p className="type-card-title truncate text-foreground group-hover:text-[var(--accent-text)] transition-colors">
                        {s.title}
                      </p>
                      <div className="type-chapter flex items-center gap-1.5 font-mono font-semibold text-[var(--text-secondary)] tabular-nums">
                        <span>Chapter {ch.chapter_number}</span>
                      </div>
                      <div className="type-meta flex items-center gap-1 text-[var(--muted-foreground)] tabular-nums">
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

      {/* ─── 3. Featured Series in the Catalog ─── */}
      {series.length > 0 && (
        <section
          className="border-b border-[var(--border)] py-12 sm:py-16"
          style={{ contentVisibility: "auto", containIntrinsicSize: "auto 520px" }}
        >
          <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-12 space-y-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="type-section text-foreground">
                  Popular in the Archive
                </h2>
                <p className="type-body text-[var(--muted-foreground)] mt-1">
                  Most-read manhwa, manhua, and manga series synced live from our catalog.
                </p>
              </div>
              <Link
                href="/rankings"
                className="type-control inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] hover:underline shrink-0"
              >
                <span>View Rankings</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3.5 sm:gap-4">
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
                      <span className="absolute left-2 top-2 rounded bg-black/78 px-2 py-0.5 type-meta font-semibold capitalize text-white">
                        {item.type}
                      </span>
                      {rating > 0 && (
                        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded bg-black/82 px-2 py-0.5 type-meta font-mono font-semibold text-white tabular-nums">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {rating.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 sm:p-3">
                      <h3 className="type-card-title line-clamp-2 text-foreground group-hover:text-[var(--accent-text)] transition-colors min-h-[2.5rem]">
                        {item.title}
                      </h3>
                      <p className="type-meta mt-1 font-mono text-[var(--muted-foreground)] tabular-nums">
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
        <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-12 space-y-6">
          <div>
            <h2 className="type-section text-foreground">
              Built for Everyday Readers
            </h2>
            <p className="type-body text-[var(--muted-foreground)] mt-1">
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
                title: "19 Curated Color Themes",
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
                    <h3 className="type-subheading text-foreground">{feat.title}</h3>
                    <p className="text-sm text-[var(--muted-foreground)] leading-relaxed">
                      {feat.desc}
                    </p>
                  </div>
                  <span className="type-control inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] group-hover:underline">
                    <span>{feat.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─── 5. Editorial Split-Layout FAQ Section ─── */}
      <section
        aria-labelledby="faq-heading"
        className="py-14 sm:py-20"
        style={{ contentVisibility: "auto", containIntrinsicSize: "auto 540px" }}
      >
        <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-12">
          <LandingFaq />
        </div>
      </section>
    </div>
  );
}
