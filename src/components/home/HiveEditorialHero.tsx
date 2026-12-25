"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Heart,
  MessageCircle,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import { getConfiguredSocialUrl, useLiveSiteSettings } from "@/lib/site-settings-store";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { SITE_COLOR_THEMES, isKnitThemeKey, migrateThemeKey } from "@/config/template";
import { HERO_THEME_SCENES } from "@/config/hero-scenes";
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

const SLIDE_INTERVAL_MS = 6500;
const DISPLAY_FONT = {
  fontFamily: "var(--font-display)",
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
  const [paused, setPaused] = useState(false);
  const [landscapeMap, setLandscapeMap] = useState<Record<string, boolean>>({});

  const handleHeroImgLoad = useCallback(
    (id: string, e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      if (!img.naturalWidth || !img.naturalHeight) return;
      const isWide = img.naturalWidth > img.naturalHeight * 1.15;
      setLandscapeMap((prev) => (prev[id] === isWide ? prev : { ...prev, [id]: isWide }));
    },
    []
  );

  const desktopDeckRef = useRef<HTMLDivElement>(null);
  const desktopCardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mobileDeckRef = useRef<HTMLDivElement>(null);
  const mobileCardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  // Only mount full-size hero <img> for the active slide, its immediate neighbors,
  // and slides already visited (prevents 31+ MB download storm on initial load).
  const visitedSlidesRef = useRef<Set<number>>(new Set([0]));
  visitedSlidesRef.current.add(activeIdx);

  const safeSlides = slides.slice(0, 20);
  const count = safeSlides.length;

  const shouldRenderSlideImg = (idx: number): boolean => {
    if (count <= 1) return true;
    const prevIdx = (activeIdx - 1 + count) % count;
    const nextIdx = (activeIdx + 1) % count;
    return (
      idx === activeIdx ||
      idx === prevIdx ||
      idx === nextIdx ||
      visitedSlidesRef.current.has(idx)
    );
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
    if (count <= 1 || paused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const id = window.setInterval(() => {
      if (document.hidden) return;
      goNext();
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [count, paused, goNext]);

  const activeSlide = safeSlides[activeIdx] || safeSlides[0];
  const fullTagline = activeSlide?.accentTagline || "";

  // Character-by-character typewriter motion for slide transitions, while rendering
  // complete text immediately on initial SSR/first paint so mobile/LCP never clips mid-word.
  const [typedTagline, setTypedTagline] = useState(fullTagline);
  const [isTyping, setIsTyping] = useState(false);
  const hasVisitedFirstSlideRef = useRef(false);

  useEffect(() => {
    if (!fullTagline) {
      setTypedTagline("");
      setIsTyping(false);
      return;
    }
    if (!hasVisitedFirstSlideRef.current) {
      hasVisitedFirstSlideRef.current = true;
      setTypedTagline(fullTagline);
      setIsTyping(false);
      return;
    }
    const prefersReduced =
      Boolean(settings.reducedMotion) ||
      (typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    if (prefersReduced) {
      setTypedTagline(fullTagline);
      setIsTyping(false);
      return;
    }

    let charIdx = 0;
    setTypedTagline("");
    setIsTyping(true);

    let stepTimer: number | undefined;
    const startTimer = window.setTimeout(() => {
      const tick = () => {
        charIdx += 1;
        setTypedTagline(fullTagline.slice(0, charIdx));
        if (charIdx < fullTagline.length) {
          stepTimer = window.setTimeout(tick, 24);
        } else {
          setIsTyping(false);
        }
      };
      tick();
    }, 60);

    return () => {
      window.clearTimeout(startTimer);
      if (stepTimer !== undefined) window.clearTimeout(stepTimer);
    };
  }, [fullTagline, activeIdx, settings.reducedMotion]);

  // 3-stage resilient image fallback: proxy untrusted external origins upfront to avoid
  // Cross-Origin-Resource-Policy (ERR_BLOCKED_BY_RESPONSE.NotSameOrigin) console errors.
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
        host.endsWith(".supabase.co")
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
      const rawBanner = slide.bannerUrl || "";
      const isBlockedWallpaperHost = /4kwallpapers\.com/i.test(rawBanner);
      const primary =
        (!isBlockedWallpaperHost && rawBanner) ||
        slide.coverUrl ||
        "/brand/mommyscans-hero.jpg?v=manhwa2k";
      const cover = slide.coverUrl || "/brand/mommyscans-hero.jpg?v=manhwa2k";
      if (stage === 0) return toSafeImageUrl(primary);
      if (stage === 1) return toSafeImageUrl(cover);
      return "/brand/mommyscans-hero.jpg?v=manhwa2k";
    },
    [bannerFallbackStage, toSafeImageUrl]
  );

  const handleHeroImgError = useCallback((slideId: string) => {
    setBannerFallbackStage((prev) => {
      const cur = prev[slideId] ?? 0;
      if (cur >= 2) return prev;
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

  // Center active card HORIZONTALLY inside whichever deck track is visible (never hijack vertical scroll)
  useEffect(() => {
    const centerTrack = (track: HTMLDivElement | null, btn: HTMLButtonElement | null) => {
      if (!track || !btn || track.clientWidth === 0) return;
      const targetLeft = Math.max(0, btn.offsetLeft - (track.clientWidth - btn.clientWidth) / 2);
      track.scrollTo({ left: targetLeft, behavior: "smooth" });
    };
    centerTrack(desktopDeckRef.current, desktopCardRefs.current[activeIdx] ?? null);
    centerTrack(mobileDeckRef.current, mobileCardRefs.current[activeIdx] ?? null);
  }, [activeIdx, count]);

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
  const configuredDiscordUrl = getConfiguredSocialUrl(liveSettings.discordUrl, "discord");

  const featuredGlassBg = isLight
    ? "var(--surface-1)"
    : "color-mix(in srgb, var(--surface-1) 86%, transparent)";

  return (
    <section
      className="w-full pb-5 space-y-5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {/* ─── UNIFIED RESPONSIVE HERO (Single semantic <h1> across mobile & desktop) ─── */}
      <div
        className={`${isLight ? "" : "theme-preserve-white "}relative flex w-full flex-col lg:min-h-[540px] xl:min-h-[600px] lg:flex-row lg:items-center overflow-hidden ${
          isKnit ? "lg:bg-[var(--knit-surface-solid)] lg:border-b lg:border-[var(--knit-edge)]" : "bg-transparent"
        }`}
      >
        {/* Cozy Winter Knit Cabin / Lodge / Chalet / Fjord / Cashmere Nook Scene Layer (Desktop) */}
        {isKnit && knitHeroScene && (
          <img
            src={knitHeroScene.desktop.posterWebp}
            alt=""
            aria-hidden="true"
            width={1280}
            height={640}
            decoding="async"
            className="hidden lg:block pointer-events-none select-none absolute inset-0 h-full w-full object-cover object-right opacity-55"
          />
        )}

        {/* Desktop Showcase Artwork anchored right */}
        <div
          className="hidden lg:block absolute inset-y-0 left-[34%] right-0 xl:left-[38%] pointer-events-none select-none overflow-hidden"
          style={{
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0%, black 12%, black 82%, transparent 100%)",
            maskImage:
              "linear-gradient(to bottom, transparent 0%, black 12%, black 82%, transparent 100%)",
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              WebkitMaskImage:
                "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.4) 18%, black 34%, black 88%, transparent 100%)",
              maskImage:
                "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.4) 18%, black 34%, black 88%, transparent 100%)",
            }}
          >
            {safeSlides.map((s, idx) => {
              const src = resolveHeroSrc(s);
              const isActiveSlide = idx === activeIdx;
              const isWide = Boolean(landscapeMap[s.id]);
              const renderImg = shouldRenderSlideImg(idx);
              return (
                <div
                  key={s.id}
                  aria-hidden={!isActiveSlide}
                  className={`absolute inset-0 flex items-center justify-center transition-opacity duration-700 ease-out ${
                    isActiveSlide ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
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
                          loading={idx === 0 ? "eager" : "lazy"}
                          decoding="async"
                          fetchPriority="low"
                          className="absolute inset-0 h-full w-full object-cover object-center opacity-30 blur-xl scale-105"
                        />
                      )}
                      <img
                        src={src}
                        alt={isActiveSlide ? s.title : ""}
                        width={isWide ? 1920 : 600}
                        height={isWide ? 1080 : 900}
                        sizes="(max-width: 1024px) 100vw, 66vw"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleHeroImgLoad(s.id, e)}
                        onError={() => handleHeroImgError(s.id)}
                        loading={idx === 0 ? "eager" : "lazy"}
                        decoding="async"
                        fetchPriority={idx === 0 ? "high" : "low"}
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

        {/* Desktop Left readability fade strictly synced to active page canvas */}
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, var(--bg-canvas) 0%, var(--bg-canvas) 28%, color-mix(in srgb, var(--bg-canvas) 70%, transparent) 44%, transparent 64%)",
          }}
        />

        {/* Shared Copy + Desktop Featured Card Row */}
        <div className="relative z-10 w-full max-w-[1680px] mx-auto lg:px-10 lg:py-14 flex flex-col lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <div
            className={`${
              isKnit
                ? "mx-3 mt-3 mb-2 rounded-2xl knit-surface px-4 py-4 space-y-3 lg:mx-0 lg:my-0 lg:rounded-none lg:p-0 lg:[background:none!important] lg:[border:none!important] lg:[box-shadow:none!important]"
                : "px-4 sm:px-6 pt-5 pb-3 space-y-3 lg:p-0"
            } lg:w-full lg:max-w-[58%] lg:space-y-4 lg:self-center`}
          >
            <h1
              style={DISPLAY_FONT}
              className={`hero-display-headline type-hero uppercase ${
                isLight ? "text-foreground" : "text-white"
              }`}
            >
              <span className="block">{activeSlide.headlineTop}</span>
              <span className="block">{activeSlide.headlineBottom}</span>
            </h1>

            <div
              aria-label={fullTagline}
              className="hero-typing-tagline type-subheading font-semibold uppercase tracking-[0.04em] min-h-[1.35em] flex flex-wrap items-center"
              style={{ ...DISPLAY_FONT, color: secondaryAccent }}
            >
              <span aria-hidden="true">{typedTagline}</span>
              <span
                aria-hidden="true"
                className={`hero-typing-caret ml-1 inline-block h-[0.92em] w-[2px] lg:w-[2.5px] rounded-full ${
                  isTyping ? "opacity-100" : "hero-typing-caret-blink"
                }`}
                style={{ backgroundColor: "currentColor" }}
              />
            </div>

            {activeSlide.genres.length > 0 && (
              <div className="hidden lg:flex flex-wrap items-center gap-2 pt-0.5">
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
                    {activeSlide.chapterCount} Chs
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 lg:gap-3 pt-1.5 lg:pt-2">
              <Link
                href={readHref}
                className="inline-flex h-[44px] lg:h-[46px] items-center gap-2 lg:gap-2.5 rounded-lg px-5 lg:px-6 type-control font-semibold tabular-nums text-primary-foreground transition-opacity hover:opacity-90 active:scale-[0.98]"
                style={{ backgroundColor: primaryAccent }}
              >
                <span>{readLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
              </Link>
              <Link
                href={`/title/${activeSlide.slug}`}
                className={`inline-flex h-[44px] lg:h-[46px] items-center rounded-full lg:rounded-lg border px-5 lg:px-6 type-control font-semibold lg:font-medium transition-colors ${
                  isLight
                    ? "border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)] text-foreground"
                    : "border-white/20 bg-black/25 hover:bg-white/10 text-white"
                }`}
              >
                <span className="lg:hidden">Explore Series</span>
                <span className="hidden lg:inline">Series Info</span>
              </Link>
            </div>
          </div>

          {/* Desktop Right Bottom-Aligned Floating FEATURED SERIES Card */}
          <Link
            href={`/title/${activeSlide.slug}`}
            className="hidden lg:block w-[264px] xl:w-[280px] shrink-0 rounded-2xl border-0 p-5 backdrop-blur-xl transition-transform duration-300 hover:-translate-y-1 group"
            style={{
              background: featuredGlassBg,
              boxShadow: isLight
                ? "0 16px 34px rgba(15,23,42,0.14)"
                : "0 20px 44px rgba(0,0,0,0.42)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`type-meta font-mono font-semibold uppercase tracking-[0.08em] ${
                  isLight ? "text-foreground/70" : "text-white/75"
                }`}
              >
                Featured Series
              </span>
              <ArrowUpRight
                className={`h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                  isLight ? "text-foreground/75" : "text-white/80"
                }`}
              />
            </div>

            <div
              className={`mt-2 type-subheading font-bold line-clamp-3 ${
                isLight ? "text-foreground" : "text-white"
              }`}
            >
              {activeSlide.title}
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {activeSlide.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className={`rounded-md px-2 py-0.5 type-meta font-medium ${
                    isLight ? "bg-black/[0.08] text-foreground" : "bg-white/10 text-white/90"
                  }`}
                >
                  {g}
                </span>
              ))}
            </div>

            <div
              className={`mt-3.5 type-meta font-medium tabular-nums ${
                isLight ? "text-foreground/75" : "text-white/80"
              }`}
            >
              {activeSlide.chapterCount} chapters
            </div>
          </Link>
        </div>

        {/* Mobile Full-bleed edge-to-edge artwork + lower-left FEATURED SERIES card */}
        <div className="lg:hidden relative w-full h-[380px] sm:h-[440px] overflow-hidden">
          <div
            className="absolute inset-0 pointer-events-none select-none overflow-hidden"
            style={{
              WebkitMaskImage:
                "linear-gradient(to bottom, transparent 0%, black 15%, black 78%, transparent 100%)",
              maskImage:
                "linear-gradient(to bottom, transparent 0%, black 15%, black 78%, transparent 100%)",
            }}
          >
            {safeSlides.map((s, idx) => {
              const src = resolveHeroSrc(s);
              const isActiveSlide = idx === activeIdx;
              const isWide = Boolean(landscapeMap[s.id]);
              const renderImg = shouldRenderSlideImg(idx);
              return (
                <div
                  key={s.id}
                  aria-hidden={!isActiveSlide}
                  className={`absolute inset-0 flex items-center justify-center transition-opacity duration-700 ease-out ${
                    isActiveSlide ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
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
                          sizes="100vw"
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          fetchPriority="low"
                          className="absolute inset-0 h-full w-full object-cover object-center opacity-30 blur-xl scale-105"
                        />
                      )}
                      <img
                        src={src}
                        alt={isActiveSlide ? s.title : ""}
                        width={isWide ? 1920 : 600}
                        height={isWide ? 1080 : 900}
                        sizes="100vw"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleHeroImgLoad(s.id, e)}
                        onError={() => handleHeroImgError(s.id)}
                        loading={idx === 0 ? "eager" : "lazy"}
                        decoding="async"
                        fetchPriority={idx === 0 ? "high" : "low"}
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

          <Link
            href={`/title/${activeSlide.slug}`}
            className="absolute left-4 sm:left-6 bottom-4 z-10 w-[min(228px,64%)] rounded-2xl border-0 p-4 backdrop-blur-xl transition-transform duration-300 active:scale-[0.98]"
            style={{
              background: featuredGlassBg,
              boxShadow: isLight
                ? "0 14px 30px rgba(15,23,42,0.14)"
                : "0 18px 38px rgba(0,0,0,0.42)",
            }}
          >
            <div
              className={`type-meta font-mono font-semibold uppercase tracking-[0.08em] ${
                isLight ? "text-foreground/70" : "text-white/75"
              }`}
            >
              Featured Series
            </div>
            <div
              className={`mt-1.5 type-subheading font-bold line-clamp-3 ${
                isLight ? "text-foreground" : "text-white"
              }`}
            >
              {activeSlide.title}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {activeSlide.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className={`rounded-md px-2 py-0.5 type-meta font-medium ${
                    isLight ? "bg-black/[0.08] text-foreground" : "bg-white/12 text-white/90"
                  }`}
                >
                  {g}
                </span>
              ))}
            </div>
            <div
              className={`mt-3 type-meta font-medium tabular-nums ${
                isLight ? "text-foreground/75" : "text-white/80"
              }`}
            >
              {activeSlide.chapterCount} chapters
            </div>
          </Link>
        </div>
      </div>

      {/* Container for Dual-Adaptive Deck + Community Bar + Roll Your Fate */}
      <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 space-y-5">
        {/* ─── DESKTOP DECK (Landscape cover-left cards — Screenshot 1) ─── */}
        <div
          className={`hidden lg:block space-y-4 ${
            isKnit
              ? "knit-surface rounded-2xl p-4"
              : `border-t pt-5 ${isLight ? "border-black/[0.08]" : "border-white/[0.08]"}`
          }`}
        >
          <div className="flex items-center gap-5">
            <div className="w-[122px] shrink-0 flex items-center gap-3">
              <span className="type-meta font-semibold text-muted-foreground leading-snug">
                Find Your
                <br />
                Next Story
              </span>
              <span className={`h-px w-6 ${isLight ? "bg-black/15" : "bg-white/15"}`} />
            </div>

            <div
              ref={desktopDeckRef}
              className="flex flex-nowrap items-stretch gap-3 overflow-x-auto scrollbar-hide py-1 flex-1 min-w-0 snap-x snap-mandatory"
            >
              {safeSlides.map((slide, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={slide.id}
                    ref={(el) => {
                      desktopCardRefs.current[idx] = el;
                    }}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveIdx(idx)}
                    className={`group w-[252px] xl:w-[272px] shrink-0 snap-start rounded-xl border-0 overflow-hidden flex items-stretch gap-3 text-left cursor-pointer transition-all bg-[var(--surface-1)]/90 ${
                      isActive ? "opacity-100" : "opacity-75 hover:opacity-100"
                    }`}
                    style={
                      isActive
                        ? { boxShadow: "inset 0 0 0 1px var(--accent-primary)" }
                        : undefined
                    }
                  >
                    <img
                      src={resolveDeckCoverSrc(slide)}
                      alt={slide.title}
                      width={62}
                      height={82}
                      referrerPolicy="no-referrer"
                      loading={idx < 6 ? "eager" : "lazy"}
                      decoding="async"
                      onError={() => handleDeckCoverError(slide.id)}
                      className="w-[62px] h-[82px] shrink-0 object-cover object-top bg-[var(--surface-2)] transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="flex-1 min-w-0 py-2.5 pr-3 flex flex-col justify-between">
                      <div
                        className={`type-card-title font-semibold line-clamp-2 ${
                          isLight ? "text-foreground" : "text-white"
                        }`}
                      >
                        {slide.title}
                      </div>
                      <div className="flex items-center justify-between gap-2 type-meta text-muted-foreground">
                        <span className="truncate">Read on {liveSettings.siteName}</span>
                        <ArrowRight className="h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {count > 1 && (
            <div className="flex items-center justify-center gap-3">
              <span className="font-mono type-meta text-muted-foreground tabular-nums">
                <strong className={isLight ? "text-foreground" : "text-white"}>{formattedIdx}</strong> / {formattedTotal}
              </span>
              <div className={`h-[2px] w-24 rounded-full overflow-hidden ${isLight ? "bg-black/12" : "bg-white/12"}`}>
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${((activeIdx + 1) / count) * 100}%`,
                    backgroundColor: primaryAccent,
                  }}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous slide"
                  className={`grid h-8 w-8 place-items-center rounded-lg border-0 bg-[var(--surface-1)] hover:bg-[var(--surface-2)] cursor-pointer transition-colors ${
                    isLight ? "text-muted-foreground hover:text-foreground" : "text-neutral-300 hover:text-white"
                  }`}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next slide"
                  className={`grid h-8 w-8 place-items-center rounded-lg border-0 bg-[var(--surface-1)] hover:bg-[var(--surface-2)] cursor-pointer transition-colors ${
                    isLight ? "text-muted-foreground hover:text-foreground" : "text-neutral-300 hover:text-white"
                  }`}
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ─── MOBILE DECK (Single-line portrait cover cards — Screenshot 2) ─── */}
        <div className="lg:hidden space-y-2.5 pt-1">
          <div className="flex items-center gap-3">
            <span className="type-meta font-semibold text-muted-foreground shrink-0">
              Find Your Next Story
            </span>
            <span className={`h-px w-10 ${isLight ? "bg-black/15" : "bg-white/15"}`} />
          </div>

          <div
            ref={mobileDeckRef}
            className="flex flex-nowrap items-center gap-2.5 overflow-x-auto scrollbar-hide py-1.5 snap-x snap-mandatory"
          >
            {safeSlides.map((slide, idx) => {
              const isActive = idx === activeIdx;
              return (
                <button
                  key={slide.id}
                  ref={(el) => {
                    mobileCardRefs.current[idx] = el;
                  }}
                  type="button"
                  aria-pressed={isActive}
                  aria-label={slide.title}
                  onClick={() => setActiveIdx(idx)}
                  className={`relative w-[88px] sm:w-[98px] shrink-0 aspect-[3/4] snap-start rounded-xl overflow-hidden border-0 bg-[var(--bg-canvas)] cursor-pointer transition-all duration-300 ${
                    isActive ? "opacity-100 -translate-y-0.5 scale-[1.03] z-10" : "opacity-75 hover:opacity-100"
                  }`}
                  style={
                    isActive
                      ? { boxShadow: "inset 0 0 0 1.5px var(--accent-primary)" }
                      : undefined
                  }
                >
                  <img
                    src={resolveDeckCoverSrc(slide)}
                    alt={slide.title}
                    width={98}
                    height={130}
                    referrerPolicy="no-referrer"
                    loading={idx < 5 ? "eager" : "lazy"}
                    decoding="async"
                    onError={() => handleDeckCoverError(slide.id)}
                    className="h-full w-full object-cover object-top bg-[var(--surface-2)]"
                  />
                </button>
              );
            })}
          </div>

          {count > 1 && (
            <div className="flex items-center justify-center gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous slide"
                className={`grid h-7 w-7 place-items-center rounded-lg border-0 bg-[var(--surface-1)] hover:bg-[var(--surface-2)] cursor-pointer transition-colors ${
                  isLight ? "text-muted-foreground hover:text-foreground" : "text-neutral-300 hover:text-white"
                }`}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                <strong className={isLight ? "text-foreground" : "text-white"}>{formattedIdx}</strong> / {formattedTotal}
              </span>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next slide"
                className={`grid h-7 w-7 place-items-center rounded-lg border-0 bg-[var(--surface-1)] hover:bg-[var(--surface-2)] cursor-pointer transition-colors ${
                  isLight ? "text-muted-foreground hover:text-foreground" : "text-neutral-300 hover:text-white"
                }`}
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Upgraded 3-Card Glowing Community Action Bar — 100% Theme-Synced Triad */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
          <button
            type="button"
            onClick={handleShare}
            className="editorial-card group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[var(--surface-2)] to-[var(--surface-1)] p-4 text-left cursor-pointer transition-all duration-300 hover:-translate-y-0.5"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -left-10 h-28 w-28 rounded-full opacity-55 group-hover:opacity-100 transition-opacity"
              style={{ background: "radial-gradient(circle, var(--accent-secondary-glow), transparent 70%)" }}
            />
            <div
              className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-lg transition-transform group-hover:-rotate-3"
              style={{
                background: "linear-gradient(135deg, var(--accent-secondary), color-mix(in srgb, var(--accent-secondary) 70%, #000))",
                boxShadow: "0 8px 20px var(--accent-secondary-glow)",
              }}
            >
              <Share2 className="h-5 w-5" />
            </div>
            <div className="relative min-w-0 flex-1">
              <div className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--accent-secondary)]">
                Spread the Word
              </div>
              <div className="text-sm font-bold text-white truncate">
                Share {liveSettings.siteName}
              </div>
              <div className="text-[11px] text-neutral-400 truncate">
                Send great manhwa to your friends.
              </div>
            </div>
            <span className="relative shrink-0 inline-flex items-center gap-1 rounded-full border border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] group-hover:bg-[var(--accent-secondary)] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-secondary)] group-hover:text-[var(--accent-secondary-foreground)] transition-colors">
              <span className="hidden sm:inline">Share</span>
              <ArrowRight className="h-3 w-3" />
            </span>
          </button>

          {configuredDiscordUrl ? (
            <a
              href={configuredDiscordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="editorial-card group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[var(--surface-2)] to-[var(--surface-1)] p-4 transition-all duration-300 hover:-translate-y-0.5"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -left-10 h-28 w-28 rounded-full opacity-55 group-hover:opacity-100 transition-opacity"
                style={{ background: "radial-gradient(circle, var(--accent-highlight-glow), transparent 70%)" }}
              />
              <div
                className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-lg transition-transform group-hover:-rotate-3"
                style={{
                  background: "linear-gradient(135deg, var(--accent-highlight), color-mix(in srgb, var(--accent-highlight) 70%, #000))",
                  boxShadow: "0 8px 20px var(--accent-highlight-glow)",
                }}
              >
                <MessageCircle className="h-5 w-5" />
              </div>
              <div className="relative min-w-0 flex-1">
                <div className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--accent-highlight)]">
                  Join the Community
                </div>
                <div className="text-sm font-bold text-white truncate">
                  {liveSettings.siteName} Discord
                </div>
                <div className="text-[11px] text-neutral-400 truncate">
                  Chat, discuss chapters &amp; meet readers.
                </div>
              </div>
              <span className="relative shrink-0 inline-flex items-center gap-1 rounded-full border border-[var(--accent-highlight-border)] bg-[var(--accent-highlight-soft)] group-hover:bg-[var(--accent-highlight)] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-highlight)] group-hover:text-black transition-colors">
                <span className="hidden sm:inline">Join</span>
                <ArrowRight className="h-3 w-3" />
              </span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() =>
                toast.info(`Official ${liveSettings.siteName} Discord invite link is not configured yet.`)
              }
              aria-label={`${liveSettings.siteName} Discord invite unavailable`}
              className="editorial-card group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[var(--surface-2)] to-[var(--surface-1)] p-4 text-left cursor-pointer transition-all duration-300 opacity-90 hover:opacity-100"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -left-10 h-28 w-28 rounded-full opacity-40"
                style={{ background: "radial-gradient(circle, var(--accent-highlight-glow), transparent 70%)" }}
              />
              <div
                className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-lg"
                style={{
                  background: "linear-gradient(135deg, var(--accent-highlight), color-mix(in srgb, var(--accent-highlight) 70%, #000))",
                }}
              >
                <MessageCircle className="h-5 w-5" />
              </div>
              <div className="relative min-w-0 flex-1">
                <div className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--accent-highlight)]">
                  Community Server
                </div>
                <div className="text-sm font-bold text-white truncate">
                  {liveSettings.siteName} Discord
                </div>
                <div className="text-[11px] text-neutral-400 truncate">
                  Official community invite coming soon.
                </div>
              </div>
              <span className="relative shrink-0 inline-flex items-center rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-neutral-300">
                Unavailable
              </span>
            </button>
          )}

          <Link
            href="/vip"
            className="editorial-card group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[var(--surface-2)] to-[var(--surface-1)] p-4 transition-all duration-300 hover:-translate-y-0.5"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -left-10 h-28 w-28 rounded-full opacity-55 group-hover:opacity-100 transition-opacity"
              style={{ background: "radial-gradient(circle, var(--accent-glow), transparent 70%)" }}
            />
            <div
              className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-[var(--primary-foreground)] shadow-lg transition-transform group-hover:-rotate-3"
              style={{
                background: "linear-gradient(135deg, var(--accent-primary), color-mix(in srgb, var(--accent-primary) 70%, #000))",
                boxShadow: "0 8px 20px var(--accent-glow)",
              }}
            >
              <Heart className="h-5 w-5" />
            </div>
            <div className="relative min-w-0 flex-1">
              <div className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-primary">
                Support {liveSettings.siteName}
              </div>
              <div className="text-sm font-bold text-white truncate">Become a Patron</div>
              <div className="text-[11px] text-neutral-400 truncate">
                Support faster releases &amp; HD scans.
              </div>
            </div>
            <span className="relative shrink-0 inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] group-hover:bg-[var(--accent-primary)] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-primary group-hover:text-[var(--primary-foreground)] transition-colors">
              <span className="hidden sm:inline">Support</span>
              <ArrowRight className="h-3 w-3" />
            </span>
          </Link>
        </div>

        {/* KaynScans-Inspired "Roll Your Fate" Interactive Dice Banner */}
        <div className="editorial-card relative overflow-hidden rounded-2xl border border-[var(--accent-secondary-border)] bg-gradient-to-r from-[var(--surface-1)] via-[var(--surface-2)] to-[var(--surface-1)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle 280px at 94% 20%, var(--accent-secondary-glow), transparent 70%)",
            }}
          />
          <div className="relative flex items-center gap-3.5 min-w-0">
            <IsometricDiceIcon className="h-12 w-12 sm:h-14 sm:w-14 shrink-0" />
            <div className="min-w-0">
              <div className="type-meta font-semibold text-[var(--accent-secondary)]">
                Instant 3D Fate Roller
              </div>
              <h2 className="type-section text-white">
                Roll Your Fate
              </h2>
              <p className="type-meta text-muted-foreground">
                Roll 1–6 on the 3D die — get that exact number of curated recommendations with instant Read Now.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("open-dice-roll"))}
            className="theme-preserve-white relative inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-6 type-control font-semibold text-[var(--accent-secondary-foreground)] shadow-lg cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
            style={{
              background: "linear-gradient(90deg, var(--accent-secondary), color-mix(in srgb, var(--accent-secondary) 78%, var(--accent-primary)))",
              boxShadow: "0 10px 26px var(--accent-secondary-glow)",
            }}
          >
            <span className="h-5 w-5 inline-flex items-center justify-center">
              <IsometricDiceIcon className="h-5 w-5" />
            </span>
            Roll Your Fate
          </button>
        </div>
      </div>
    </section>
  );
}
