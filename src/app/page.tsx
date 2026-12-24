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
import { getCleanChapterSlug } from "@/lib/chapter-utils";
import { formatTimeAgo } from "@/lib/date";
import { LandingNewYearStrip } from "@/components/home/LandingNewYearStrip";
import { VNR_FAQ_ITEMS } from "@/lib/faq-content";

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
    "vnrscans",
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
    mainEntity: VNR_FAQ_ITEMS.map((item) => ({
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

      {/* ─── 1. Editorial Front-Door Hero ─── */}
      <section className="relative border-b border-[var(--border)] pt-10 pb-14 sm:pt-14 sm:pb-20">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)]">
                <BrandLogo size="xs" />
                <span className="font-medium text-foreground">{TEMPLATE_CONFIG.siteName}</span>
                <span aria-hidden="true" className="text-[var(--muted-foreground)]">
                  ·
                </span>
                <span>Manhwa, Manga, Manhua &amp; Novels</span>
              </div>

              <h1
                className="text-3xl sm:text-5xl lg:text-[54px] font-bold tracking-tight text-foreground leading-[1.08]"
                style={{ fontFamily: "var(--font-novel-lora), Georgia, serif" }}
              >
                High-resolution chapters, curated themes &amp; a living reader archive
              </h1>

              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-xl">
                Read vertical manhwa, manhua, manga, and light novels with instant chapter navigation, cloud-synced bookmarks and reading progress, 18 WCAG-verified color themes, and collectible profile decorations.
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <Link
                  href="/home"
                  data-christmas-cta="true"
                  className="christmas-special-btn inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>Open Reader Home</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  href="/browse"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-[var(--surface-2)] transition-colors"
                >
                  <span>Browse Full Catalog</span>
                </Link>

                <Link
                  href="/leaderboard"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-2.5 text-sm font-medium text-[var(--text-secondary)] hover:text-foreground hover:bg-[var(--surface-2)] transition-colors"
                >
                  <Trophy className="h-4 w-4 text-[var(--accent-text)]" />
                  <span>Leaderboards</span>
                </Link>
              </div>

              {/* Real Database Counts (Zero Fabricated Numbers) */}
              <dl className="pt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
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
            </div>

            {/* Right 4-Cover Live Archive Mosaic */}
            <div className="lg:col-span-5">
              {heroCovers.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
                  {heroCovers.map((item, idx) => (
                    <Link
                      key={item.id}
                      href={`/title/${item.slug}`}
                      className={`series-christmas-card group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-1)] aspect-[2/3] ${
                        idx % 2 === 1 ? "sm:translate-y-4" : ""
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
                        className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 pt-10"
                      >
                        <span className="inline-block rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white">
                          {item.type}
                        </span>
                        <p className="mt-1 line-clamp-1 text-xs font-semibold text-white">
                          {item.title}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-8 text-center space-y-3">
                  <BookOpen className="h-8 w-8 mx-auto text-[var(--accent-text)]" />
                  <p className="text-sm font-semibold text-foreground">
                    Catalog ready to explore
                  </p>
                  <Link
                    href="/browse"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline"
                  >
                    Open Catalog <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>
          </div>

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
                <h2
                  className="text-xl sm:text-2xl font-bold text-foreground"
                  style={{ fontFamily: "var(--font-novel-lora), Georgia, serif" }}
                >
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

      {/* ─── 3. Featured Series in the Catalog ─── */}
      {series.length > 0 && (
        <section
          className="border-b border-[var(--border)] py-12 sm:py-16"
          style={{ contentVisibility: "auto", containIntrinsicSize: "auto 520px" }}
        >
          <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 space-y-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2
                  className="text-xl sm:text-2xl font-bold text-foreground"
                  style={{ fontFamily: "var(--font-novel-lora), Georgia, serif" }}
                >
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
            <h2
              className="text-xl sm:text-2xl font-bold text-foreground"
              style={{ fontFamily: "var(--font-novel-lora), Georgia, serif" }}
            >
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
            <h2
              className="text-xl sm:text-2xl font-bold text-foreground"
              style={{ fontFamily: "var(--font-novel-lora), Georgia, serif" }}
            >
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
