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
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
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
  fontFamily: "var(--font-montserrat), var(--font-inter), sans-serif",
} as const;
const SCRIPT_FONT = {
  fontFamily: "var(--font-caveat), cursive",
} as const;

export function HiveEditorialHero({
  slides,
  studioNote,
}: {
  slides: HiveHeroSlide[];
  studioNote?: string;
}) {
  const liveSettings = useLiveSiteSettings();
  const { settings } = useReaderSettings();
  const isLight = settings.colorTheme === "clean-paper";

  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [typedTagline, setTypedTagline] = useState("");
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
  const activeSlideId = activeSlide?.id || "";
  const fullTagline = activeSlide?.accentTagline || "";

  // Smooth typewriter motion on the accent tagline (respects prefers-reduced-motion)
  useEffect(() => {
    if (!activeSlideId) return;
    if (typeof window === "undefined") {
      setTypedTagline(fullTagline);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !fullTagline) {
      setTypedTagline(fullTagline);
      return;
    }
    setTypedTagline("");
    let i = 0;
    let intervalId: number | undefined;
    const startTimeout = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        i += 1;
        setTypedTagline(fullTagline.slice(0, i));
        if (i >= fullTagline.length && intervalId !== undefined) {
          window.clearInterval(intervalId);
        }
      }, 34);
    }, 110);
    return () => {
      window.clearTimeout(startTimeout);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [activeSlideId, fullTagline]);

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
  const secondaryAccent = "var(--accent-secondary)";
  const formattedIdx = String(activeIdx + 1).padStart(2, "0");
  const formattedTotal = String(count).padStart(2, "0");
  const readHref = activeSlide.firstChapterSlug
    ? `/title/${activeSlide.slug}/${activeSlide.firstChapterSlug}`
    : `/title/${activeSlide.slug}`;
  const readLabel =
    activeSlide.firstChapterNumber != null && activeSlide.firstChapterNumber !== 1
      ? `Read Ch. ${activeSlide.firstChapterNumber}`
      : "Read Series";

  const activeSiteName = liveSettings.siteName || "MommyScans";
  const noteParts =
    studioNote && studioNote.trim()
      ? studioNote
          .split(",")
          .map((part) => part.trim())
          .filter(Boolean)
      : [
          activeSiteName,
          /mommy/i.test(activeSiteName) ? "Spoils You Daily" : "Finest Scans Daily",
        ];

  const featuredGlassBg = isLight
    ? "linear-gradient(155deg, color-mix(in srgb, var(--accent-secondary) 24%, rgba(255,255,255,0.82)), color-mix(in srgb, var(--accent-secondary) 12%, rgba(244,245,248,0.88)))"
    : "linear-gradient(155deg, color-mix(in srgb, var(--accent-secondary) 32%, rgba(16,18,22,0.62)), color-mix(in srgb, var(--accent-secondary) 16%, rgba(12,14,18,0.74)))";

  return (
    <section
      className="w-full pb-5 space-y-5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {/* ─── MOBILE HERO (Exact HiveToons Mobile Layout) ─── */}
      <div className={`${isLight ? "" : "theme-preserve-white "}lg:hidden w-full`}>
        <div className="px-4 sm:px-6 pt-5 pb-3 space-y-3">
          <h1
            style={DISPLAY_FONT}
            className={`text-[clamp(2.55rem,11.8vw,3.9rem)] font-black uppercase leading-[0.94] tracking-[-0.02em] ${
              isLight ? "text-foreground" : "text-white"
            }`}
          >
            <span className="block">{activeSlide.headlineTop}</span>
            <span className="block">{activeSlide.headlineBottom}</span>
          </h1>

          <div
            aria-label={fullTagline}
            className="text-[clamp(1.15rem,5vw,1.55rem)] font-extrabold uppercase tracking-[0.01em] min-h-[1.3em]"
            style={{ ...DISPLAY_FONT, color: secondaryAccent }}
          >
            <span>{typedTagline}</span>
            <span
              aria-hidden="true"
              className="inline-block w-[0.11em] h-[0.88em] ml-1 align-[-0.06em] animate-pulse"
              style={{ backgroundColor: secondaryAccent }}
            />
          </div>

          <div className="flex items-center gap-2.5 pt-1.5">
            <Link
              href={readHref}
              className="theme-preserve-white inline-flex h-[42px] items-center gap-2.5 rounded-full px-5 text-xs font-bold text-white transition-all hover:brightness-110 active:scale-[0.98]"
              style={{
                backgroundColor: primaryAccent,
                boxShadow: "0 8px 22px color-mix(in srgb, var(--accent-primary) 34%, transparent)",
              }}
            >
              <span>{readLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href={`/title/${activeSlide.slug}`}
              className={`inline-flex h-[42px] items-center rounded-full border px-5 text-xs font-semibold transition-colors ${
                isLight
                  ? "border-black/15 bg-transparent hover:bg-black/[0.06] text-foreground"
                  : "border-white/15 bg-transparent hover:bg-white/[0.06] text-white"
              }`}
            >
              Explore Series
            </Link>
          </div>
        </div>

        {/* Full-bleed edge-to-edge artwork dissolved top & bottom (fits portrait covers without over-zoom) */}
        <div className="relative w-full h-[380px] sm:h-[440px] overflow-hidden">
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
              const src = s.bannerUrl || s.coverUrl || "/brand/mommyscans-hero.jpg?v=manhwa2k";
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
                        sizes="100vw"
                        referrerPolicy="no-referrer"
                        onLoad={(e) => handleHeroImgLoad(s.id, e)}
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

          {/* Lower-left frosted FEATURED SERIES card (no thumbnail) */}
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
              className={`text-[9px] font-mono font-semibold uppercase tracking-[0.14em] ${
                isLight ? "text-foreground/70" : "text-white/75"
              }`}
            >
              Featured Series
            </div>
            <div
              className={`mt-1.5 text-[17px] font-extrabold leading-[1.2] line-clamp-3 ${
                isLight ? "text-foreground" : "text-white"
              }`}
            >
              {activeSlide.title}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {activeSlide.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                    isLight ? "bg-black/[0.08] text-foreground" : "bg-white/12 text-white/90"
                  }`}
                >
                  {g}
                </span>
              ))}
            </div>
            <div
              className={`mt-3 text-[11px] font-medium ${
                isLight ? "text-foreground/75" : "text-white/80"
              }`}
            >
              {activeSlide.chapterCount} chapters
            </div>
          </Link>
        </div>
      </div>

      {/* ─── DESKTOP HERO (Exact HiveToons Desktop Layout — Full-bleed blended canvas) ─── */}
      <div
        className={`${isLight ? "" : "theme-preserve-white "}relative hidden lg:flex w-full min-h-[540px] xl:min-h-[600px] items-center overflow-hidden bg-transparent`}
      >
        {/* Showcase artwork anchored right so portrait covers & wide banners fit cleanly without over-zoom */}
        <div
          className="absolute inset-y-0 left-[34%] right-0 xl:left-[38%] pointer-events-none select-none overflow-hidden"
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
              const src = s.bannerUrl || s.coverUrl || "/brand/mommyscans-hero.jpg?v=manhwa2k";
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

        {/* Left readability fade strictly synced to active page canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, var(--bg-canvas) 0%, var(--bg-canvas) 28%, color-mix(in srgb, var(--bg-canvas) 70%, transparent) 44%, transparent 64%)",
          }}
        />

        {/* Tilted Handwritten Studio Signature Note */}
        <div
          aria-hidden="true"
          className="hidden xl:block absolute right-10 top-12 z-20 -rotate-6 select-none pointer-events-none text-right"
        >
          <div
            style={SCRIPT_FONT}
            className={`text-[1.9rem] leading-[1.02] font-bold drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)] ${
              isLight ? "text-foreground/85" : "text-white"
            }`}
          >
            <span className="block">{noteParts[0] || activeSiteName}</span>
            <span className="block">
              {noteParts[1] ||
                (/mommy/i.test(activeSiteName) ? "Spoils You Daily" : "Finest Scans Daily")}
            </span>
          </div>
          <svg
            viewBox="0 0 150 14"
            fill="none"
            className={`ml-auto mt-0.5 w-32 ${isLight ? "text-foreground/60" : "text-white/85"}`}
          >
            <path
              d="M4 10C42 3 98 2 146 7"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Inner aligned content wrapper */}
        <div className="relative z-10 w-full max-w-[1680px] mx-auto px-6 lg:px-10 py-14 flex items-end justify-between gap-10">
          {/* Clean Left Copy Column (No metadata clutter, no synopsis) */}
          <div className="w-full max-w-[58%] space-y-5 self-center">
            <h1
              style={DISPLAY_FONT}
              className={`text-[clamp(3.6rem,5.8vw,5.6rem)] font-black uppercase leading-[0.94] tracking-[-0.02em] ${
                isLight ? "text-foreground" : "text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.55)]"
              }`}
            >
              <span className="block">{activeSlide.headlineTop}</span>
              <span className="block">{activeSlide.headlineBottom}</span>
            </h1>

            <div
              aria-label={fullTagline}
              className="text-[clamp(1.65rem,2.7vw,2.55rem)] font-extrabold uppercase tracking-[0.01em] min-h-[1.3em]"
              style={{ ...DISPLAY_FONT, color: secondaryAccent }}
            >
              <span>{typedTagline}</span>
              <span
                aria-hidden="true"
                className="inline-block w-[0.11em] h-[0.88em] ml-1.5 align-[-0.06em] animate-pulse"
                style={{ backgroundColor: secondaryAccent }}
              />
            </div>

            <div className="flex items-center gap-3.5 pt-2">
              <Link
                href={readHref}
                className="theme-preserve-white inline-flex h-[46px] items-center gap-3 rounded-full px-7 text-sm font-bold text-white transition-all hover:brightness-110 active:scale-[0.98]"
                style={{
                  backgroundColor: primaryAccent,
                  boxShadow: "0 10px 26px color-mix(in srgb, var(--accent-primary) 36%, transparent)",
                }}
              >
                <span>{readLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={`/title/${activeSlide.slug}`}
                className={`inline-flex h-[46px] items-center rounded-full border px-7 text-sm font-semibold transition-colors ${
                  isLight
                    ? "border-black/15 bg-transparent hover:bg-black/[0.06] text-foreground"
                    : "border-white/15 bg-transparent hover:bg-white/[0.06] text-white"
                }`}
              >
                Explore Series
              </Link>
            </div>
          </div>

          {/* Right Bottom-Aligned Floating FEATURED SERIES Glass Card (No thumbnail) */}
          <Link
            href={`/title/${activeSlide.slug}`}
            className="w-[258px] xl:w-[274px] shrink-0 rounded-2xl border-0 p-5 backdrop-blur-xl transition-transform duration-300 hover:-translate-y-1 group"
            style={{
              background: featuredGlassBg,
              boxShadow: isLight
                ? "0 16px 34px rgba(15,23,42,0.14)"
                : "0 20px 44px rgba(0,0,0,0.42)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[10px] font-mono font-semibold uppercase tracking-[0.14em] ${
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
              className={`mt-2 text-lg font-extrabold leading-[1.2] line-clamp-3 ${
                isLight ? "text-foreground" : "text-white"
              }`}
            >
              {activeSlide.title}
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {activeSlide.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                    isLight ? "bg-black/[0.08] text-foreground" : "bg-white/10 text-white/90"
                  }`}
                >
                  {g}
                </span>
              ))}
            </div>

            <div
              className={`mt-3.5 text-[11px] font-medium ${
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
          className={`hidden lg:block border-t pt-5 space-y-4 ${
            isLight ? "border-black/[0.08]" : "border-white/[0.08]"
          }`}
        >
          <div className="flex items-center gap-5">
            <div className="w-[110px] shrink-0 flex items-center gap-3">
              <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-muted-foreground leading-snug">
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
                      src={slide.coverUrl}
                      alt={slide.title}
                      width={62}
                      height={82}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      fetchPriority="low"
                      className="w-[62px] h-[82px] shrink-0 object-cover object-top bg-black transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="flex-1 min-w-0 py-2.5 pr-3 flex flex-col justify-between">
                      <div
                        className={`text-xs font-bold leading-snug line-clamp-2 ${
                          isLight ? "text-foreground" : "text-white"
                        }`}
                      >
                        {slide.title}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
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
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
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
            <span className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-muted-foreground shrink-0">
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
                    src={slide.coverUrl}
                    alt={slide.title}
                    width={98}
                    height={130}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    fetchPriority="low"
                    className="h-full w-full object-cover object-top"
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

          <a
            href={liveSettings.discordUrl || "/profile"}
            target={liveSettings.discordUrl ? "_blank" : undefined}
            rel={liveSettings.discordUrl ? "noopener noreferrer" : undefined}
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
              <div className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-[var(--accent-secondary)]">
                Instant 3D Fate Roller
              </div>
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight leading-snug">
                Roll Your Fate
              </h2>
              <p className="text-xs text-muted-foreground">
                One roll, 4 curated picks to try — zero cooldown, instant filters &amp; direct Read Now.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("open-dice-roll"))}
            className="theme-preserve-white relative inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-6 text-sm font-bold text-[var(--accent-secondary-foreground)] shadow-lg cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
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
