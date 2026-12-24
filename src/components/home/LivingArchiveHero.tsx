"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Gift,
  Pause,
  Play,
  Search,
  Sparkles,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  SITE_COLOR_THEMES,
  TEMPLATE_CONFIG,
  migrateThemeKey,
  type ResolvedThemeKey,
} from "@/config/template";
import {
  resolveHeroSceneForTheme,
  type Hero3DEngineMode,
  type HeroSceneOverrideConfig,
} from "@/config/hero-scenes";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { getCleanChapterSlug } from "@/lib/chapter-utils";
import { getLastReadChapter } from "@/lib/reading-position";
import { OptimizedImage } from "@/components/OptimizedImage";
import { HeroBackground } from "./HeroBackground";

export interface LivingArchiveFeaturedSeries {
  /** Stable canonical database series UUID */
  id: string;
  slug: string;
  title: string;
  coverUrl: string;
  type: string;
  status: string;
  genres: string[];
  synopsis?: string | null;
  chapterCount: number;
  firstChapterSlug?: string | null;
  firstChapterNumber?: number | null;
  latestChapterSlug?: string | null;
  latestChapterNumber?: number | null;
}

export interface LivingArchiveContinueItem {
  seriesId: string;
  seriesSlug: string;
  seriesTitle: string;
  chapterSlug: string | null;
  chapterNumber: number | null;
}

export interface LivingArchiveHeroProps {
  /** Published series resolved by stable database IDs */
  featuredSeries: LivingArchiveFeaturedSeries[];
  /** Optional server/client-resolved latest reading history item */
  initialContinueItem?: LivingArchiveContinueItem | null;
}

const WINTER_EVENT_START_MS = Date.parse("2026-12-01T00:00:00Z");
const WINTER_EVENT_END_MS = Date.parse("2027-01-10T23:59:59Z");

function formatMediaType(raw: string | undefined): string {
  const clean = (raw || "manhwa").trim().toLowerCase();
  if (clean === "manga") return "Manga";
  if (clean === "manhua") return "Manhua";
  if (clean === "novel") return "Novel";
  return "Manhwa";
}

function formatSeriesStatus(raw: string | undefined): string {
  const clean = (raw || "ongoing").trim().toLowerCase();
  if (clean === "completed") return "Completed";
  if (clean === "hiatus") return "Hiatus";
  return "Ongoing";
}

function formatHostedChaptersLabel(item: LivingArchiveFeaturedSeries): string {
  const first = item.firstChapterNumber;
  const latest = item.latestChapterNumber;
  const count = item.chapterCount || 0;
  if (first != null && latest != null && first !== latest) {
    return `Ch. ${first}–${latest} · ${count} available`;
  }
  if (first != null && count > 1) {
    return `From Ch. ${first} · ${count} available`;
  }
  if (first != null) {
    return `Ch. ${first} available`;
  }
  if (count > 0) {
    return `${count} ${count === 1 ? "chapter" : "chapters"} available`;
  }
  return "Preview listed";
}

export function LivingArchiveHero({
  featuredSeries,
  initialContinueItem = null,
}: LivingArchiveHeroProps) {
  const { user } = useAuth();
  const { settings, updateSettings } = useReaderSettings();
  const liveSettings = useLiveSiteSettings();
  const queryClient = useQueryClient();

  // Synchronize effective theme ID cleanly between SSR default and client preference
  const [systemPrefersDark, setSystemPrefersDark] = useState(true);
  const [hasPersonalThemeChoice, setHasPersonalThemeChoice] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (mq) {
      setSystemPrefersDark(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
      mq.addEventListener("change", onChange);
      try {
        const stored = window.localStorage.getItem("readerSettings");
        setHasPersonalThemeChoice(Boolean(stored && JSON.parse(stored)?.colorTheme));
      } catch {}
      return () => mq.removeEventListener("change", onChange);
    }
  }, [settings.colorTheme, settings.themeMode]);

  const effectiveThemeKey: ResolvedThemeKey =
    settings.themeMode === "system"
      ? systemPrefersDark
        ? "obsidian"
        : "paper-light"
      : migrateThemeKey(settings.colorTheme, TEMPLATE_CONFIG.defaultColorTheme);

  const sceneOverride: HeroSceneOverrideConfig = useMemo(
    () => ({
      seasonalSceneThemeId: (liveSettings.heroSeasonalSceneThemeId || "") as
        | ResolvedThemeKey
        | "",
      seasonalStartsAt: liveSettings.heroSeasonalStartsAt || null,
      seasonalEndsAt: liveSettings.heroSeasonalEndsAt || null,
      customDesktopPosterUrl: liveSettings.heroCustomDesktopPosterUrl || null,
      customMobilePosterUrl: liveSettings.heroCustomMobilePosterUrl || null,
      customDesktopVideoUrl: liveSettings.heroCustomDesktopVideoUrl || null,
      customMobileVideoUrl: liveSettings.heroCustomMobileVideoUrl || null,
    }),
    [
      liveSettings.heroSeasonalSceneThemeId,
      liveSettings.heroSeasonalStartsAt,
      liveSettings.heroSeasonalEndsAt,
      liveSettings.heroCustomDesktopPosterUrl,
      liveSettings.heroCustomMobilePosterUrl,
      liveSettings.heroCustomDesktopVideoUrl,
      liveSettings.heroCustomMobileVideoUrl,
    ]
  );

  // Explicit user theme selection always wins; seasonal override applies only when visitor uses default/unpinned theme
  const activeScene = useMemo(
    () =>
      resolveHeroSceneForTheme(effectiveThemeKey, sceneOverride, {
        allowSeasonalOverride: !hasPersonalThemeChoice,
      }),
    [effectiveThemeKey, sceneOverride, hasPersonalThemeChoice]
  );

  const isLightTheme = SITE_COLOR_THEMES[effectiveThemeKey]?.mode === "light";

  // Limit editorial curator strip strictly to 3–5 real published series (never 20 promotional slides)
  const curatedLimit = Math.min(
    5,
    Math.max(3, Number(liveSettings.heroFeaturedLimit) || 5)
  );
  const curatedItems = useMemo(() => {
    const seenIds = new Set<string>();
    const out: LivingArchiveFeaturedSeries[] = [];
    for (const s of featuredSeries) {
      if (!s?.id || !s?.slug || seenIds.has(s.id)) continue;
      seenIds.add(s.id);
      out.push(s);
      if (out.length >= curatedLimit) break;
    }
    return out;
  }, [featuredSeries, curatedLimit]);

  const [selectedSeriesId, setSelectedSeriesId] = useState<string>(
    () => curatedItems[0]?.id || ""
  );

  useEffect(() => {
    if (curatedItems.length === 0) return;
    if (!curatedItems.some((item) => item.id === selectedSeriesId)) {
      setSelectedSeriesId(curatedItems[0].id);
    }
  }, [curatedItems, selectedSeriesId]);

  const activeIdx = Math.max(
    0,
    curatedItems.findIndex((item) => item.id === selectedSeriesId)
  );
  const activeSeries = curatedItems[activeIdx] || curatedItems[0] || null;

  const selectPrev = useCallback(() => {
    if (curatedItems.length <= 1) return;
    const prevIdx = (activeIdx - 1 + curatedItems.length) % curatedItems.length;
    setSelectedSeriesId(curatedItems[prevIdx].id);
  }, [activeIdx, curatedItems]);

  const selectNext = useCallback(() => {
    if (curatedItems.length <= 1) return;
    const nextIdx = (activeIdx + 1) % curatedItems.length;
    setSelectedSeriesId(curatedItems[nextIdx].id);
  }, [activeIdx, curatedItems]);

  // Resolve real user reading history (authenticated DB + verified local guest reading progress)
  const authHistoryQuery = useQuery({
    queryKey: ["hero-continue-reading", user?.id],
    enabled: Boolean(user?.id && isSupabaseConfigured()),
    staleTime: 15_000,
    queryFn: async (): Promise<LivingArchiveContinueItem[]> => {
      if (!user?.id) return [];
      const { data, error } = await supabase
        .from("reading_history")
        .select(
          "series_id, updated_at, series:series_id(id, slug, title, is_hidden), chapters:chapter_id(slug, chapter_number, status)"
        )
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(12);
      if (error || !Array.isArray(data)) return [];

      const bySeries = new Map<string, LivingArchiveContinueItem>();
      for (const row of data as any[]) {
        const ser = Array.isArray(row.series) ? row.series[0] : row.series;
        const ch = Array.isArray(row.chapters) ? row.chapters[0] : row.chapters;
        if (!ser?.id || !ser?.slug || ser?.is_hidden) continue;
        if (bySeries.has(ser.id)) continue;
        const chAvailable = ch && ch.status === "published" && ch.slug;
        bySeries.set(ser.id, {
          seriesId: String(ser.id),
          seriesSlug: String(ser.slug),
          seriesTitle: String(ser.title || ser.slug),
          chapterSlug: chAvailable ? getCleanChapterSlug(ch) : null,
          chapterNumber:
            chAvailable && Number.isFinite(Number(ch.chapter_number))
              ? Number(ch.chapter_number)
              : null,
        });
      }
      return Array.from(bySeries.values());
    },
  });

  const [localHistoryMap, setLocalHistoryMap] = useState<
    Record<string, { slug: string; number: number }>
  >({});

  useEffect(() => {
    if (typeof window === "undefined" || curatedItems.length === 0) return;
    const map: Record<string, { slug: string; number: number }> = {};
    const readerKey = user?.id || "guest";
    for (const item of curatedItems) {
      const saved = getLastReadChapter(item.slug, readerKey);
      if (saved?.slug && Number.isFinite(Number(saved.chapter_number))) {
        map[item.id] = {
          slug: getCleanChapterSlug(saved.slug),
          number: Number(saved.chapter_number),
        };
      }
    }
    setLocalHistoryMap(map);
  }, [curatedItems, user?.id]);

  const primaryContinueItem: LivingArchiveContinueItem | null = useMemo(() => {
    if (initialContinueItem?.seriesSlug) return initialContinueItem;
    const authFirst = authHistoryQuery.data?.[0];
    if (authFirst) return authFirst;
    for (const item of curatedItems) {
      const loc = localHistoryMap[item.id];
      if (loc) {
        return {
          seriesId: item.id,
          seriesSlug: item.slug,
          seriesTitle: item.title,
          chapterSlug: loc.slug,
          chapterNumber: loc.number,
        };
      }
    }
    return null;
  }, [initialContinueItem, authHistoryQuery.data, curatedItems, localHistoryMap]);

  const continueHref = useMemo(() => {
    if (!primaryContinueItem) return null;
    if (primaryContinueItem.chapterSlug) {
      return `/title/${primaryContinueItem.seriesSlug}/${primaryContinueItem.chapterSlug}`;
    }
    return `/title/${primaryContinueItem.seriesSlug}`;
  }, [primaryContinueItem]);

  // Active featured series specific resume vs canonical first-chapter route
  const activeSeriesResume = useMemo(() => {
    if (!activeSeries) return null;
    const fromAuth = authHistoryQuery.data?.find((h) => h.seriesId === activeSeries.id);
    if (fromAuth?.chapterSlug) {
      return {
        href: `/title/${activeSeries.slug}/${fromAuth.chapterSlug}`,
        label:
          fromAuth.chapterNumber != null
            ? `Resume Ch. ${fromAuth.chapterNumber}`
            : "Resume Reading",
      };
    }
    const fromLocal = localHistoryMap[activeSeries.id];
    if (fromLocal?.slug) {
      return {
        href: `/title/${activeSeries.slug}/${fromLocal.slug}`,
        label: `Resume Ch. ${fromLocal.number}`,
      };
    }
    if (activeSeries.firstChapterSlug) {
      return {
        href: `/title/${activeSeries.slug}/${getCleanChapterSlug(activeSeries.firstChapterSlug)}`,
        label:
          activeSeries.firstChapterNumber != null
            ? `Start Ch. ${activeSeries.firstChapterNumber}`
            : "Read First Available",
      };
    }
    return {
      href: `/title/${activeSeries.slug}`,
      label: "View Series",
    };
  }, [activeSeries, authHistoryQuery.data, localHistoryMap]);

  // Authenticated bookmark state for curated featured series (`public.bookmarks`)
  const bookmarksQuery = useQuery({
    queryKey: ["hero-bookmarks", user?.id],
    enabled: Boolean(user?.id && isSupabaseConfigured()),
    staleTime: 30_000,
    queryFn: async (): Promise<string[]> => {
      if (!user?.id) return [];
      const { data, error } = await supabase
        .from("bookmarks")
        .select("series_id")
        .eq("user_id", user.id);
      if (error || !Array.isArray(data)) return [];
      return data.map((row) => String(row.series_id));
    },
  });

  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const isBookmarked = Boolean(
    activeSeries && bookmarksQuery.data?.includes(activeSeries.id)
  );

  const handleToggleBookmark = async () => {
    if (!activeSeries) return;
    if (!user) {
      toast.info("Sign in to save series to your personal library.");
      return;
    }
    if (!isSupabaseConfigured() || bookmarkBusy) return;

    setBookmarkBusy(true);
    try {
      if (isBookmarked) {
        const { error } = await supabase
          .from("bookmarks")
          .delete()
          .eq("user_id", user.id)
          .eq("series_id", activeSeries.id);
        if (error) throw error;
        toast.success(`Removed ${activeSeries.title} from bookmarks`);
      } else {
        const { error } = await supabase
          .from("bookmarks")
          .insert({ user_id: user.id, series_id: activeSeries.id });
        if (error) throw error;
        toast.success(`Saved ${activeSeries.title} to bookmarks`);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["hero-bookmarks", user.id] }),
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["home-followed-chapters", user.id] }),
      ]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update bookmark");
    } finally {
      setBookmarkBusy(false);
    }
  };

  // Playback telemetry from HeroBackground
  const [playbackState, setPlaybackState] = useState<{
    isPlaying: boolean;
    canAnimate: boolean;
    activeEngine?: "threejs" | "spline" | "video" | "poster";
    reason: "playing" | "paused-user" | "reduced-motion" | "save-data" | "loading" | "fallback";
  }>({
    isPlaying: false,
    canAnimate: true,
    activeEngine: "threejs",
    reason: "loading",
  });

  const engineMode: Hero3DEngineMode =
    liveSettings.hero3dEngine === "spline" || liveSettings.hero3dEngine === "video"
      ? liveSettings.hero3dEngine
      : "threejs";
  const splineSceneUrl = liveSettings.heroSplineSceneUrl || "";

  const animatedEnabled = settings.animatedBackgrounds !== false;
  const handleToggleMotion = () => {
    if (playbackState.reason === "reduced-motion") {
      updateSettings({ reducedMotion: false, animatedBackgrounds: true });
      toast.success("Enabled animated background scene");
      return;
    }
    const next = !animatedEnabled;
    updateSettings({ animatedBackgrounds: next });
  };

  // Check real seasonal event window (no fabricated countdowns or multiple banners)
  const [isWinterEventOpen, setIsWinterEventOpen] = useState(true);
  useEffect(() => {
    const now = Date.now();
    setIsWinterEventOpen(now >= WINTER_EVENT_START_MS && now <= WINTER_EVENT_END_MS);
  }, []);

  const eyebrowText = (liveSettings.heroEyebrow || "Your next story awaits").trim();
  const headlineText = (liveSettings.heroHeadline || "Beyond Every Page").trim();
  const subheadlineText = (
    liveSettings.heroSubheadline ||
    "Explore high-resolution manhwa, manga, manhua, and serialized light novels — curated for everyday readers and synced across every screen."
  ).trim();

  const discoverFallbackHref = activeSeries
    ? `/title/${activeSeries.slug}`
    : "/recommendations";

  return (
    <section
      aria-labelledby="living-archive-heading"
      data-testid="living-archive-hero"
      className="relative w-full border-b border-[var(--border)] bg-[var(--bg-canvas)] text-foreground overflow-hidden"
    >
      {/* Dedicated Theme-Adaptive 3D WebGL + Poster Controller */}
      <HeroBackground
        scene={activeScene}
        engineMode={engineMode}
        splineSceneUrl={splineSceneUrl}
        activeSeriesIndex={activeIdx}
        animatedEnabled={animatedEnabled}
        userReducedMotion={Boolean(settings.reducedMotion)}
        onPlaybackStateChange={setPlaybackState}
      />

      {/* Main Responsive Grid Container ( Desktop 520–610px target; Mobile compact & reading-first ) */}
      <div className="relative z-10 container mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 pt-4 pb-5 lg:pt-6 lg:pb-7">
        {/* Top Utility Row: Active World Indicator + Accessible Pause/Play Scene Control */}
        <div className="flex items-center justify-between gap-3 mb-4 lg:mb-6">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <span
              aria-hidden="true"
              className="inline-block h-1.5 w-5 rounded-full"
              style={{ backgroundColor: "var(--accent-primary)" }}
            />
            <span>{eyebrowText}</span>
            {playbackState.isPlaying &&
              (playbackState.activeEngine === "threejs" ||
                playbackState.activeEngine === "spline") && (
                <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-1)]/80 px-2.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
                  <Sparkles className="h-2.5 w-2.5 text-[var(--accent-text)]" />
                  <span>
                    {playbackState.activeEngine === "spline"
                      ? "3D Spline Stage"
                      : "Interactive 3D"}
                  </span>
                </span>
              )}
          </div>

          <button
            type="button"
            data-testid="hero-motion-toggle"
            onClick={handleToggleMotion}
            aria-label={
              animatedEnabled && playbackState.reason !== "reduced-motion"
                ? `Pause animated background scene (${activeScene.worldTitle})`
                : `Play animated background scene (${activeScene.worldTitle})`
            }
            className={`inline-flex min-h-[32px] items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              isLightTheme
                ? "border-[var(--border)] bg-[var(--surface-1)]/90 text-[var(--text-secondary)] hover:text-foreground hover:bg-[var(--surface-2)]"
                : "border-white/15 bg-[var(--surface-1)]/85 text-[var(--text-secondary)] hover:text-foreground hover:bg-[var(--surface-2)]"
            }`}
          >
            {animatedEnabled && playbackState.reason !== "reduced-motion" ? (
              <Pause className="h-3 w-3 text-[var(--accent-text)] shrink-0" />
            ) : (
              <Play className="h-3 w-3 text-[var(--accent-text)] shrink-0" />
            )}
            <span>
              {animatedEnabled && playbackState.reason !== "reduced-motion"
                ? "Pause scene"
                : "Play scene"}
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-[var(--muted-foreground)]">
              · {activeScene.worldTitle}
            </span>
          </button>
        </div>

        {/* Single Semantic 12-Column Responsive Composition */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center lg:min-h-[380px] xl:min-h-[410px]">
          {/* LEFT CONTENT AREA (6 cols on lg, 7 cols on xl) */}
          <div className="lg:col-span-6 xl:col-span-7 space-y-4 sm:space-y-5 max-w-2xl">
            <h1
              id="living-archive-heading"
              style={{ fontFamily: "var(--font-display)" }}
              className="text-[clamp(2.35rem,5.4vw,4.35rem)] font-bold tracking-[-0.015em] leading-[0.98] text-foreground"
            >
              {headlineText}
            </h1>

            <p className="text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)] max-w-[52ch]">
              {subheadlineText}
            </p>

            {/* Primary & Secondary Reading CTAs (side-by-side on mobile so Latest Updates stays near fold) */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 pt-0.5">
              <Link
                href="/browse"
                data-christmas-cta="true"
                className="christmas-special-btn inline-flex min-h-[42px] sm:min-h-[44px] items-center justify-center gap-1.5 sm:gap-2 rounded-xl bg-primary px-3.5 sm:px-6 py-2 text-xs sm:text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-92"
              >
                <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                <span className="truncate">Explore Library</span>
                <ArrowRight className="hidden sm:inline h-4 w-4 shrink-0" />
              </Link>

              {continueHref && primaryContinueItem ? (
                <Link
                  href={continueHref}
                  data-testid="hero-secondary-cta"
                  title={`Continue ${primaryContinueItem.seriesTitle}`}
                  className="inline-flex min-h-[42px] sm:min-h-[44px] max-w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]/92 hover:bg-[var(--surface-2)] px-3 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-foreground transition-colors"
                >
                  <span className="truncate">
                    Continue Reading
                    {primaryContinueItem.chapterNumber != null
                      ? ` · Ch. ${primaryContinueItem.chapterNumber}`
                      : ""}
                  </span>
                </Link>
              ) : (
                <Link
                  href={discoverFallbackHref}
                  data-testid="hero-secondary-cta"
                  className="inline-flex min-h-[42px] sm:min-h-[44px] items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]/92 hover:bg-[var(--surface-2)] px-3.5 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-foreground transition-colors"
                >
                  <Compass className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[var(--accent-text)] shrink-0" />
                  <span className="truncate">Discover a Story</span>
                </Link>
              )}

              {/* Accessible Global Search Trigger (mobile already has sticky topbar search button) */}
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("open-global-search"))}
                aria-label="Open global library search"
                className="hidden sm:inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]/80 hover:bg-[var(--surface-2)] px-4 py-2.5 text-xs sm:text-sm text-[var(--muted-foreground)] hover:text-foreground transition-colors cursor-pointer"
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>Search library</span>
                <kbd className="hidden md:inline-block rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                  Ctrl K
                </kbd>
              </button>
            </div>
          </div>

          {/* RIGHT FEATURED AREA: Collector Slipcase Folio + 3–5 Manual Curator Strip */}
          {activeSeries && (
            <div className="lg:col-span-6 xl:col-span-5 space-y-3">
              <article
                aria-label={`Featured series: ${activeSeries.title}`}
                data-testid="hero-featured-folio"
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]/86 backdrop-blur-md p-3.5 sm:p-4 shadow-lg"
              >
                <div className="flex items-stretch gap-3.5 sm:gap-4">
                  {/* Authorized 2:3 Portrait Cover (via OptimizedImage — zero broken-image icon) */}
                  <Link
                    href={`/title/${activeSeries.slug}`}
                    className="relative w-[84px] sm:w-[128px] shrink-0 aspect-[2/3] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)] group"
                  >
                    <OptimizedImage
                      src={activeSeries.coverUrl || null}
                      alt={`${activeSeries.title} cover`}
                      seriesId={activeSeries.id}
                      className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                    />
                  </Link>

                  {/* Series Metadata & Direct Reading Controls */}
                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono font-semibold text-[var(--accent-text)]">
                          {formatMediaType(activeSeries.type)}
                        </span>
                        <span className="rounded-md bg-[var(--surface-2)] px-2 py-0.5 font-medium text-[var(--text-secondary)]">
                          {formatSeriesStatus(activeSeries.status)}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--muted-foreground)] tabular-nums">
                          {formatHostedChaptersLabel(activeSeries)}
                        </span>
                      </div>

                      <h2 className="text-lg sm:text-xl font-bold leading-snug text-foreground line-clamp-2">
                        <Link
                          href={`/title/${activeSeries.slug}`}
                          className="hover:text-[var(--accent-text)] transition-colors"
                        >
                          {activeSeries.title}
                        </Link>
                      </h2>

                      {activeSeries.genres.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {activeSeries.genres.slice(0, 3).map((genre) => (
                            <Link
                              key={genre}
                              href={`/browse?genre=${encodeURIComponent(genre)}`}
                              className="rounded-md bg-[var(--surface-2)] hover:bg-[var(--surface-3)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors"
                            >
                              {genre}
                            </Link>
                          ))}
                        </div>
                      )}

                      {activeSeries.synopsis && (
                        <p className="hidden sm:line-clamp-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
                          {activeSeries.synopsis}
                        </p>
                      )}
                    </div>

                    {/* Featured Series CTAs (Read/Resume + Details + Bookmark) */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {activeSeriesResume && (
                        <Link
                          href={activeSeriesResume.href}
                          data-testid="hero-featured-read-cta"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs sm:text-[13px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                        >
                          <span>{activeSeriesResume.label}</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                        </Link>
                      )}

                      <Link
                        href={`/title/${activeSeries.slug}`}
                        className="inline-flex min-h-[38px] items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] px-3 py-1.5 text-xs sm:text-[13px] font-medium text-foreground transition-colors"
                      >
                        Series Details
                      </Link>

                      <button
                        type="button"
                        onClick={handleToggleBookmark}
                        disabled={bookmarkBusy}
                        aria-pressed={isBookmarked}
                        aria-label={
                          isBookmarked
                            ? `Remove ${activeSeries.title} from bookmarks`
                            : `Bookmark ${activeSeries.title}`
                        }
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          isBookmarked
                            ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                            : "border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--text-secondary)] hover:text-foreground"
                        }`}
                      >
                        <Bookmark
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isBookmarked ? "fill-current" : ""
                          }`}
                        />
                        <span className="hidden xl:inline">
                          {isBookmarked ? "Saved" : "Bookmark"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>

              {/* Manually Navigable Strip of 3–5 Editorially Selected Titles (Never Auto-Rotates) */}
              {curatedItems.length > 1 && (
                <div
                  aria-label="Editorially selected featured titles"
                  data-testid="hero-curator-strip"
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft") {
                      e.preventDefault();
                      selectPrev();
                    } else if (e.key === "ArrowRight") {
                      e.preventDefault();
                      selectNext();
                    }
                  }}
                  className="space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <span className="text-[11px] font-medium text-[var(--muted-foreground)]">
                      Featured selection{" "}
                      <span className="font-mono text-foreground tabular-nums">
                        {String(activeIdx + 1).padStart(2, "0")} /{" "}
                        {String(curatedItems.length).padStart(2, "0")}
                      </span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={selectPrev}
                        aria-label="Previous featured series"
                        className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-1)]/90 hover:bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={selectNext}
                        aria-label="Next featured series"
                        className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-1)]/90 hover:bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground transition-colors cursor-pointer"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {curatedItems.map((item, idx) => {
                      const selected = item.id === activeSeries.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedSeriesId(item.id)}
                          aria-pressed={selected}
                          aria-label={`Select featured series ${idx + 1}: ${item.title}`}
                          className={`group flex items-center gap-2 rounded-xl border p-1.5 text-left transition-colors cursor-pointer min-w-0 ${
                            selected
                              ? "border-[var(--accent-primary)] bg-[var(--surface-2)]"
                              : "border-[var(--border)] bg-[var(--surface-1)]/85 hover:bg-[var(--surface-2)] opacity-85 hover:opacity-100"
                          } ${idx >= 3 ? "hidden sm:flex" : "flex"}`}
                        >
                          <div
                            aria-hidden="true"
                            className="h-9 w-7 sm:h-11 sm:w-8 shrink-0 overflow-hidden rounded-md bg-[var(--surface-3)]"
                          >
                            <OptimizedImage
                              src={item.coverUrl || null}
                              alt=""
                              seriesId={item.id}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <span className="min-w-0 flex-1">
                            <span className="block font-mono text-[10px] text-[var(--muted-foreground)] tabular-nums">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <span className="block truncate text-[11px] font-semibold text-foreground">
                              {item.title}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* INTEGRATED BOTTOM TRANSITION BAR: Format Discovery + Single Active Seasonal Event Entry */}
      <div className="relative z-10 border-t border-[var(--border)] bg-[var(--surface-1)]/88">
        <div className="container mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <nav
            aria-label="Browse library by format"
            className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-hide"
          >
            <span className="hidden md:inline text-xs font-medium text-[var(--muted-foreground)] mr-1 shrink-0">
              Browse formats:
            </span>
            {[
              { label: "Manhwa", href: "/browse?type=manhwa" },
              { label: "Manga", href: "/browse?type=manga" },
              { label: "Manhua", href: "/browse?type=manhua" },
              { label: "Novels", href: "/novels" },
            ].map((cat) => (
              <Link
                key={cat.label}
                href={cat.href}
                className="inline-flex min-h-[32px] shrink-0 items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)]/80 hover:bg-[var(--surface-3)] hover:border-[var(--accent-border)] px-3.5 py-1 text-xs font-semibold text-foreground transition-colors"
              >
                {cat.label}
              </Link>
            ))}
          </nav>

          {isWinterEventOpen && (
            <Link
              href="/christmas"
              data-testid="hero-seasonal-event-link"
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] hover:bg-[var(--surface-2)] px-3.5 py-1 text-xs font-semibold text-foreground transition-colors"
            >
              <Gift className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0" />
              <span>Winter Solstice Event</span>
              <Sparkles className="h-3 w-3 text-[var(--accent-text)] shrink-0" />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
