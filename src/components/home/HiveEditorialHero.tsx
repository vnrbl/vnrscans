"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Heart,
  MessageCircle,
  Pause,
  Play,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import { getConfiguredSocialUrl, useLiveSiteSettings } from "@/lib/site-settings-store";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { SITE_COLOR_THEMES, isKnitThemeKey, migrateThemeKey } from "@/config/template";
import { HERO_THEME_SCENES } from "@/config/hero-scenes";
import { CURATED_WIDE_HERO_BANNERS } from "@/lib/editorial-deck-copy";
import { IsometricDiceIcon } from "@/components/IsometricDiceIcon";

export interface HiveHeroSlide {
  id: string;
  slug: string;
  title: string;
  headlineTop: string;
  headlineBottom: string;
  accentTagline: string;
  bannerUrl: string;
  coverUrl: string;
  genres: string[];
  chapterCount: number;
  accentHex?: string;
  rating?: number;
  status?: string;
  synopsis?: string;
  type?: string;
  firstChapterSlug?: string;
  firstChapterNumber?: number | null;
}

const SLIDE_INTERVAL_MS = 7000;
const DISPLAY_FONT = {
  fontFamily: "var(--font-type-display, var(--font-display))",
} as const;

export function HiveEditorialHero({
  slides,
}: {
  slides: HiveHeroSlide[];
  studioNote?: string;
}) {
  const liveSettings = useLiveSiteSettings();
  const { settings } = useReaderSettings();
  const resolvedTheme =
    settings.themeMode === "system" && typeof window !== "undefined"
      ? window.matchMedia?.("(prefers-color-scheme: dark)")?.matches
        ? "obsidian"
        : "paper-light"
      : migrateThemeKey(settings.colorTheme, "obsidian");
  const isLight = SITE_COLOR_THEMES[resolvedTheme]?.mode === "light";
  const isKnit = isKnitThemeKey(resolvedTheme);
  const knitHeroScene = isKnit ? HERO_THEME_SCENES[resolvedTheme] : null;

  const [activeIdx, setActiveIdx] = useState(0);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [osReducedMotion, setOsReducedMotion] = useState(false);
  const [warmNeighbors, setWarmNeighbors] = useState(false);
  const [landscapeMap, setLandscapeMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Defer adjacent slide pre-rendering until idle so initial LCP image gets full bandwidth
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(() => setWarmNeighbors(true), { timeout: 2200 });
      return () => {
        win.cancelIdleCallback?.(idleId);
      };
    }
    const timer = globalThis.setTimeout(() => setWarmNeighbors(true), 1500);
    return () => {
      globalThis.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setOsReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const motionDisabled = Boolean(
    settings.reducedMotion || settings.lowPowerMode || osReducedMotion
  );
  const effectivePaused = userPaused || hoverPaused || motionDisabled;

  const handleHeroImgLoad = useCallback(
    (id: string, e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      if (!img.naturalWidth || !img.naturalHeight) return;
      const isWide = img.naturalWidth > img.naturalHeight * 1.15;
      setLandscapeMap((prev) => (prev[id] === isWide ? prev : { ...prev, [id]: isWide }));
    },
    []
  );

  const deckRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const visitedSlidesRef = useRef<Set<number>>(new Set([0]));
  visitedSlidesRef.current.add(activeIdx);

  const safeSlides = slides.slice(0, 20);
  const count = safeSlides.length;

  const shouldRenderSlideImg = (idx: number): boolean => {
    if (count <= 1) return true;
    if (idx === activeIdx || visitedSlidesRef.current.has(idx)) return true;
    if (!warmNeighbors) return false;
    const nextIdx = (activeIdx + 1) % count;
    return idx === nextIdx;
  };

  useEffect(() => {
    if (activeIdx >= count && count > 0) {
      setActiveIdx(0);
    }
  }, [activeIdx, count]);

  const goNext = useCallback(() => {
    if (count <= 1) return;
    setActiveIdx((prev) => (prev + 1) % count);
  }, [count]);

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    setActiveIdx((prev) => (prev - 1 + count) % count);
  }, [count]);

  useEffect(() => {
    if (count <= 1 || effectivePaused) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      goNext();
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [count, effectivePaused, goNext]);

  const activeSlide = safeSlides[activeIdx] || safeSlides[0];
  const fullTagline = activeSlide?.accentTagline || "";

  // 3-stage resilient image fallback: proxy untrusted external origins upfront
  const [bannerFallbackStage, setBannerFallbackStage] = useState<Record<string, number>>({});
  const [deckCoverFailed, setDeckCoverFailed] = useState<Record<string, number>>({});

  const toSafeImageUrl = useCallback((rawUrl: string): string => {
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith("/api/proxy/image")) {
      return rawUrl;
    }
    try {
      const host = new URL(rawUrl).hostname.toLowerCase();
      if (
        host === "vnrscans.com" ||
        host.endsWith(".vnrscans.com") ||
        host.endsWith(".supabase.co") ||
        host.endsWith(".anilist.co")
      ) {
        return rawUrl;
      }
    } catch {
      // fall through to proxy
    }
    return `/api/proxy/image?url=${encodeURIComponent(rawUrl)}`;
  }, []);

  const resolveHeroSrc = useCallback(
    (slide: HiveHeroSlide): string => {
      const stage = bannerFallbackStage[slide.id] ?? 0;
      const curated = CURATED_WIDE_HERO_BANNERS[slide.slug] || "";
      const primary =
        slide.bannerUrl || curated || slide.coverUrl || "/brand/mommyscans-hero.jpg?v=manhwa2k";
      const cover = slide.coverUrl || "/brand/mommyscans-hero.jpg?v=manhwa2k";
      if (stage === 0) return toSafeImageUrl(primary);
      if (stage === 1 && curated && curated !== primary) return toSafeImageUrl(curated);
      if (stage <= 2) return toSafeImageUrl(cover);
      return "/brand/mommyscans-hero.jpg?v=manhwa2k";
    },
    [bannerFallbackStage, toSafeImageUrl]
  );

  const handleHeroImgError = useCallback((slideId: string) => {
    setBannerFallbackStage((prev) => {
      const cur = prev[slideId] ?? 0;
      if (cur >= 3) return prev;
      return { ...prev, [slideId]: cur + 1 };
    });
  }, []);

  const resolveDeckCoverSrc = useCallback(
    (slide: HiveHeroSlide): string => {
      const stage = deckCoverFailed[slide.id] ?? 0;
      const raw = slide.coverUrl || slide.bannerUrl || "/brand/mommyscans-hero.jpg?v=manhwa2k";
      if (stage === 0) return toSafeImageUrl(raw);
      return "/brand/mommyscans-hero.jpg?v=manhwa2k";
    },
    [deckCoverFailed, toSafeImageUrl]
  );

  const handleDeckCoverError = useCallback((slideId: string) => {
    setDeckCoverFailed((prev) => {
      const cur = prev[slideId] ?? 0;
      if (cur >= 1) return prev;
      return { ...prev, [slideId]: cur + 1 };
    });
  }, []);

  // Center active card horizontally inside the single unified deck track
  useEffect(() => {
    const track = deckRef.current;
    const btn = cardRefs.current[activeIdx] ?? null;
    if (!track || !btn || track.clientWidth === 0) return;
    const targetLeft = Math.max(0, btn.offsetLeft - (track.clientWidth - btn.clientWidth) / 2);
    track.scrollTo({ left: targetLeft, behavior: motionDisabled ? "auto" : "smooth" });
  }, [activeIdx, count, motionDisabled]);

  if (count === 0 || !activeSlide) return null;

  const primaryAccent = "var(--accent-primary)";
  const secondaryAccent = "var(--accent-text)";
  const formattedIdx = String(activeIdx + 1).padStart(2, "0");
  const formattedTotal = String(count).padStart(2, "0");
  const readHref = activeSlide.firstChapterSlug
    ? `/title/${activeSlide.slug}/${activeSlide.firstChapterSlug}`
    : `/title/${activeSlide.slug}`;
  const readLabel =
    activeSlide.firstChapterNumber != null
      ? `Read Ch. ${activeSlide.firstChapterNumber}`
      : "Explore Series";

  const featuredCardBg = isLight
    ? "color-mix(in srgb, var(--surface-1) 95%, transparent)"
    : "color-mix(in srgb, var(--surface-1) 88%, transparent)";

  return (
    <section
      aria-label="Featured series showcase"
      className={`w-full ${
        isKnit
          ? "bg-[var(--knit-surface-solid)] border-b border-[var(--knit-edge)]"
          : "pb-3 space-y-3.5"
      }`}
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocusCapture={() => setHoverPaused(true)}
      onBlurCapture={() => setHoverPaused(false)}
    >
      {/* ─── UNIFIED RESPONSIVE HERO STAGE (Single DOM tree across mobile & desktop) ─── */}
      <div
        className={`${
          isLight ? "" : "theme-preserve-white "
        }relative flex w-full flex-col lg:min-h-[468px] xl:min-h-[512px] lg:flex-row lg:items-center overflow-hidden border-b ${
          isKnit
            ? "bg-[var(--knit-surface-solid)] border-[var(--knit-edge)]/60"
            : "border-[var(--border-subtle)] bg-transparent"
        }`}
      >
        {/* Cozy Winter Knit Scene Layer (Subtle atmospheric depth without muddy seams) */}
        {isKnit && knitHeroScene && (
          <img
            src={knitHeroScene.desktop.posterWebp}
            alt=""
            aria-hidden="true"
            width={1280}
            height={640}
            loading="lazy"
            decoding="async"
            className="hidden lg:block pointer-events-none select-none absolute inset-0 h-full w-full object-cover object-right opacity-25"
          />
        )}

        {/* Single Unified Showcase Artwork Stage (Mobile framed banner -> Desktop right-anchored canvas) */}
        <div
          className="order-2 lg:order-none relative w-full h-[252px] sm:h-[296px] lg:h-auto lg:absolute lg:inset-y-0 lg:left-[34%] lg:right-0 xl:left-[38%] overflow-hidden select-none"
          style={{
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0%, black 8%, black 88%, transparent 100%)",
            maskImage:
              "linear-gradient(to bottom, transparent 0%, black 8%, black 88%, transparent 100%)",
          }}
        >
          <div className="absolute inset-0 pointer-events-none lg:[mask-image:linear-gradient(90deg,transparent_0%,rgba(0,0,0,0.45)_18%,black_34%,black_90%,transparent_100%)]">
            {safeSlides.map((s, idx) => {
              const src = resolveHeroSrc(s);
              const isActiveSlide = idx === activeIdx;
              const isWide = Boolean(landscapeMap[s.id]);
              const renderImg = shouldRenderSlideImg(idx);
              return (
                <div
                  key={s.id}
                  aria-hidden={!isActiveSlide}
                  className={`absolute inset-0 flex items-center justify-center ${
                    motionDisabled ? "" : "transition-opacity duration-500 ease-out"
                  } ${isActiveSlide ? "opacity-100" : "opacity-0 pointer-events-none"}`}
                >
                  {renderImg && (
                    <>
                      {!isWide && (
                        <img
                          src={src}
                          alt=""
                          aria-hidden="true"
                          width={600}
                          height={900}
                          sizes="66vw"
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          fetchPriority="low"
                          className="hidden lg:block absolute inset-0 h-full w-full object-cover object-center opacity-35 blur-2xl scale-110"
                        />
                      )}
                      <img
                        src={src}
                        alt={isActiveSlide ? s.title : ""}
                        width={isWide ? 1600 : 600}
                        height={isWide ? 900 : 900}
                        sizes="(max-width: 1024px) 100vw, 62vw"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleHeroImgLoad(s.id, e)}
                        onError={() => handleHeroImgError(s.id)}
                        loading={isActiveSlide || idx === 0 ? "eager" : "lazy"}
                        decoding={isActiveSlide && idx === 0 ? "sync" : "async"}
                        fetchPriority={isActiveSlide ? "high" : "low"}
                        className={
                          isWide
                            ? "relative h-full w-full object-cover object-center"
                            : "relative h-full w-auto max-w-full mx-auto object-contain object-center"
                        }
                      />
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Desktop Left readability fade strictly synced to the exact hero surface (no two-tone Knit seam!) */}
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute inset-0"
          style={{
            background: isKnit
              ? "linear-gradient(90deg, var(--knit-surface-solid) 0%, var(--knit-surface-solid) 30%, color-mix(in srgb, var(--knit-surface-solid) 76%, transparent) 46%, transparent 66%)"
              : "linear-gradient(90deg, var(--bg-canvas) 0%, var(--bg-canvas) 30%, color-mix(in srgb, var(--bg-canvas) 74%, transparent) 46%, transparent 66%)",
          }}
        />

        {/* Copy + Single Unified Featured Series Card */}
        <div className="order-1 lg:order-none relative z-10 w-full max-w-[1680px] mx-auto lg:px-10 lg:py-10 flex flex-col lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          {/* Stable Copy & CTA Column — NEVER wrapped in .knit-surface so headline floats cleanly across all 24 themes */}
          <div className="px-4 sm:px-6 pt-4 pb-2.5 space-y-2.5 lg:p-0 lg:w-full lg:max-w-[56%] lg:min-h-[244px] lg:flex lg:flex-col lg:justify-between lg:self-center">
            <div className="space-y-2">
              <div className="flex items-center gap-2 type-meta font-semibold uppercase tracking-[0.1em] text-[var(--muted-foreground)]">
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: primaryAccent }}
                />
                <span>Featured Archive · {activeSlide.type || "Manhwa"}</span>
              </div>

              <h1
                style={DISPLAY_FONT}
                className={`hero-display-headline type-hero max-w-[18ch] min-h-[2.12em] ${
                  isLight ? "text-foreground" : "text-white"
                }`}
              >
                <span className="block truncate">{activeSlide.headlineTop}</span>
                <span className="block truncate">{activeSlide.headlineBottom}</span>
              </h1>

              {/* Complete subtitle — never half-typed or mid-word clipped */}
              <p
                className="type-body font-medium max-w-[52ch] line-clamp-2 min-h-[1.5em]"
                style={{ color: secondaryAccent }}
              >
                {fullTagline}
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div className="hidden lg:flex flex-wrap items-center gap-2 min-h-[28px]">
                {activeSlide.genres.slice(0, 4).map((g) => (
                  <span
                    key={g}
                    className={`rounded-md border px-2.5 py-0.5 type-meta font-medium ${
                      isLight
                        ? "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)]"
                        : "border-white/15 bg-black/35 text-white/85"
                    }`}
                  >
                    {g}
                  </span>
                ))}
                {activeSlide.chapterCount > 0 && (
                  <span
                    className={`type-meta tabular-nums ${
                      isLight ? "text-[var(--muted-foreground)]" : "text-white/75"
                    }`}
                  >
                    {activeSlide.chapterCount} chapters available
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 lg:gap-3">
                <Link
                  href={readHref}
                  className="inline-flex h-[42px] lg:h-[44px] items-center gap-2 rounded-lg px-5 type-control font-semibold tabular-nums text-primary-foreground transition-opacity hover:opacity-90 active:scale-[0.99]"
                  style={{ backgroundColor: primaryAccent }}
                >
                  <span>{readLabel}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={`/title/${activeSlide.slug}`}
                  className={`inline-flex h-[42px] lg:h-[44px] items-center rounded-lg border px-4.5 lg:px-5 type-control font-medium transition-colors ${
                    isLight
                      ? "border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] text-foreground"
                      : "border-white/20 bg-black/30 hover:bg-white/10 text-white"
                  }`}
                >
                  Series Details
                </Link>
              </div>
            </div>
          </div>

          {/* Single Unified Featured Series Card (Desktop right card + Mobile compact bar) */}
          <Link
            href={`/title/${activeSlide.slug}`}
            className="mx-4 sm:mx-6 mb-2 lg:mx-0 lg:mb-0 flex lg:block items-center justify-between gap-3 lg:w-[260px] xl:w-[276px] shrink-0 rounded-xl border border-[var(--border)] px-4 py-3 lg:p-4 transition-colors hover:border-[var(--border-strong)] group"
            style={{ background: featuredCardBg }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`type-meta font-mono font-semibold uppercase tracking-[0.08em] ${
                    isLight ? "text-[var(--muted-foreground)]" : "text-white/70"
                  }`}
                >
                  Featured Series
                </span>
                <ArrowUpRight
                  className={`hidden lg:block h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                    isLight ? "text-foreground/75" : "text-white/80"
                  }`}
                />
              </div>

              <div
                className={`mt-1 type-card-title font-semibold line-clamp-2 ${
                  isLight ? "text-foreground" : "text-white"
                }`}
              >
                {activeSlide.title}
              </div>

              <div className="hidden lg:flex mt-2.5 flex-wrap gap-1.5">
                {activeSlide.genres.slice(0, 3).map((g) => (
                  <span
                    key={g}
                    className={`rounded-md px-2 py-0.5 type-meta font-medium ${
                      isLight ? "bg-black/[0.06] text-foreground" : "bg-white/10 text-white/90"
                    }`}
                  >
                    {g}
                  </span>
                ))}
              </div>
            </div>

            <div
              className={`shrink-0 lg:mt-3 type-meta font-medium tabular-nums ${
                isLight ? "text-[var(--text-secondary)]" : "text-white/80"
              }`}
            >
              {activeSlide.chapterCount} chs
            </div>
          </Link>
        </div>
      </div>

      {/* ─── SINGLE UNIFIED FEATURED DECK + PAUSEABLE ROTATION CONTROLS ─── */}
      <div
        className={`w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 ${
          isKnit ? "py-3.5" : ""
        }`}
      >
        <div className="flex flex-col gap-2.5 pt-0.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="type-meta font-semibold text-muted-foreground">
                Find Your Next Story
              </span>
              <span className="h-px w-6 bg-[var(--border)]" />
              <span className="font-mono type-meta text-muted-foreground tabular-nums">
                <strong className="text-foreground">{formattedIdx}</strong> / {formattedTotal}
              </span>
            </div>

            {count > 1 && (
              <div className="flex items-center gap-1.5" role="group" aria-label="Featured carousel controls">
                <button
                  type="button"
                  onClick={() => setUserPaused((p) => !p)}
                  aria-pressed={userPaused}
                  aria-label={userPaused ? "Resume slide rotation" : "Pause slide rotation"}
                  title={userPaused ? "Resume auto-rotation" : "Pause auto-rotation"}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2.5 type-meta font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
                >
                  {userPaused || motionDisabled ? (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Paused</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Pause</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous featured series"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next featured series"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-foreground cursor-pointer transition-colors"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <div
            ref={deckRef}
            className="flex flex-nowrap items-stretch gap-3 overflow-x-auto scrollbar-hide py-1 snap-x snap-mandatory"
          >
            {safeSlides.map((slide, idx) => {
              const isActive = idx === activeIdx;
              return (
                <button
                  key={slide.id}
                  data-deck-card="true"
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  type="button"
                  aria-pressed={isActive}
                  aria-label={`Select featured series: ${slide.title}`}
                  onClick={() => setActiveIdx(idx)}
                  style={
                    isActive
                      ? {
                          borderColor: "var(--accent-primary)",
                          boxShadow: "inset 0 0 0 1px var(--accent-primary)",
                        }
                      : undefined
                  }
                  className={`group w-[224px] sm:w-[244px] lg:w-[264px] min-h-[86px] shrink-0 snap-start rounded-xl border overflow-hidden flex items-stretch gap-3 text-left cursor-pointer transition-all ${
                    isKnit
                      ? "bg-[var(--knit-surface)] border-[var(--knit-edge)]"
                      : "bg-[var(--surface-1)]"
                  } ${
                    isActive
                      ? "border-[var(--accent-primary)] shadow-[inset_0_0_0_1px_var(--accent-primary)] opacity-100"
                      : "border-[var(--border-subtle)] opacity-85 hover:opacity-100 hover:border-[var(--border)]"
                  }`}
                >
                  <div
                    data-series-cover="true"
                    className="relative w-[64px] sm:w-[68px] self-stretch shrink-0 overflow-hidden bg-neutral-950 border-r border-black/10 dark:border-white/[0.06]"
                  >
                    <img
                      src={resolveDeckCoverSrc(slide)}
                      alt=""
                      aria-hidden="true"
                      width={68}
                      height={96}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      fetchPriority="low"
                      onError={() => handleDeckCoverError(slide.id)}
                      className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex-1 min-w-0 py-2.5 pr-3 flex flex-col justify-between">
                    <div className="text-[13.5px] font-semibold text-foreground line-clamp-2 leading-snug">
                      {slide.title}
                    </div>
                    <div className="flex items-center justify-between gap-1.5 text-[11.5px] text-muted-foreground tabular-nums">
                      <span className="truncate">Read on {liveSettings.siteName}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {isKnit && <div className="knit-woven-trim" aria-hidden="true" />}
    </section>
  );
}

/**
 * Optional gamification (`Roll Your Fate`) & community/patron actions,
 * placed below primary reading (`Continue Reading` & `Latest Updates`) on Home.
 */
export function HomeSecondaryDiscoveryBand() {
  const liveSettings = useLiveSiteSettings();
  const configuredDiscordUrl = getConfiguredSocialUrl(liveSettings.discordUrl, "discord");

  const handleShare = async () => {
    try {
      const shareUrl = window.location.origin + "/home";
      if (navigator.share) {
        await navigator.share({
          title: liveSettings.siteName,
          text: liveSettings.tagline,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast.success(`Copied ${liveSettings.siteName} link to clipboard!`);
      }
    } catch {
      // Cancelled share sheet
    }
  };

  return (
    <section
      aria-label="Discovery tools and community"
      className="container mx-auto px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 py-6 space-y-4 border-t border-[var(--border-subtle)]"
    >
      {/* Interactive Fate Roller */}
      <div className="editorial-card rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <IsometricDiceIcon className="h-11 w-11 sm:h-12 sm:w-12 shrink-0" />
          <div className="min-w-0">
            <div className="type-meta font-semibold text-[var(--accent-text)]">
              Random Recommendation
            </div>
            <h2 className="type-subheading font-semibold text-foreground">
              Roll Your Fate
            </h2>
            <p className="type-meta text-[var(--text-secondary)]">
              Roll 1–6 on the die for curated series picks with one-click reading.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("open-dice-roll"))}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-5 type-control font-semibold text-primary-foreground cursor-pointer transition-opacity hover:opacity-90 active:scale-[0.99]"
        >
          <span className="h-4 w-4 inline-flex items-center justify-center">
            <IsometricDiceIcon className="h-4 w-4" />
          </span>
          <span>Roll Your Fate</span>
        </button>
      </div>

      {/* 3-Card Community & Patron Triad */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={handleShare}
          className="editorial-card group flex items-center gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] p-4 text-left cursor-pointer transition-colors"
        >
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)] border border-[var(--accent-secondary-border)]">
            <Share2 className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="type-meta font-semibold text-[var(--accent-text)]">
              Spread the Word
            </div>
            <div className="type-card-title font-semibold text-foreground truncate">
              Share {liveSettings.siteName}
            </div>
            <div className="type-meta text-[var(--text-secondary)] truncate">
              Send a reading link to friends.
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted-foreground)] group-hover:text-foreground transition-colors" />
        </button>

        {configuredDiscordUrl ? (
          <a
            href={configuredDiscordUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="editorial-card group flex items-center gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] p-4 transition-colors"
          >
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-highlight-soft)] text-[var(--accent-highlight)] border border-[var(--accent-highlight-border)]">
              <MessageCircle className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="type-meta font-semibold text-[var(--accent-text)]">
                Community Server
              </div>
              <div className="type-card-title font-semibold text-foreground truncate">
                {liveSettings.siteName} Discord
              </div>
              <div className="type-meta text-[var(--text-secondary)] truncate">
                Discuss chapters with readers.
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted-foreground)] group-hover:text-foreground transition-colors" />
          </a>
        ) : (
          <button
            type="button"
            onClick={() =>
              toast.info(`Official ${liveSettings.siteName} Discord invite link is not configured yet.`)
            }
            aria-label={`${liveSettings.siteName} Discord invite unavailable`}
            className="editorial-card flex items-center gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-4 text-left cursor-pointer opacity-90 hover:opacity-100 transition-opacity"
          >
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--surface-2)] text-[var(--muted-foreground)] border border-[var(--border)]">
              <MessageCircle className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="type-meta font-semibold text-[var(--muted-foreground)]">
                Community Server
              </div>
              <div className="type-card-title font-semibold text-foreground truncate">
                {liveSettings.siteName} Discord
              </div>
              <div className="type-meta text-[var(--text-secondary)] truncate">
                Official invite link coming soon.
              </div>
            </div>
            <span className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 type-meta font-mono text-[var(--muted-foreground)]">
              Soon
            </span>
          </button>
        )}

        <Link
          href="/vip"
          className="editorial-card group flex items-center gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] p-4 transition-colors"
        >
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)]">
            <Heart className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="type-meta font-semibold text-[var(--accent-text)]">
              Support {liveSettings.siteName}
            </div>
            <div className="type-card-title font-semibold text-foreground truncate">
              VIP &amp; Supporter Perks
            </div>
            <div className="type-meta text-[var(--text-secondary)] truncate">
              Collectible regalia &amp; ad-free archive support.
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted-foreground)] group-hover:text-foreground transition-colors" />
        </Link>
      </div>
    </section>
  );
}
