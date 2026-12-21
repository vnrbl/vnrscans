"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Heart,
  MessageCircle,
  Share2,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { useLiveSiteSettings } from "@/lib/site-settings-store";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { IsometricDiceIcon } from "@/components/DiceRollOverlay";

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
}

const SLIDE_INTERVAL_MS = 6500;

export function HiveEditorialHero({
  slides,
  studioNote = "Darker Stories, Sharper Scans",
}: {
  slides: HiveHeroSlide[];
  studioNote?: string;
}) {
  const liveSettings = useLiveSiteSettings();
  const { settings } = useReaderSettings();
  const isChristmas = settings.colorTheme === "christmas-noir";
  const isLight = settings.colorTheme === "clean-paper";

  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [typedTagline, setTypedTagline] = useState("");
  const deckTrackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const safeSlides = slides.slice(0, 20);
  const count = safeSlides.length;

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
    const id = window.setInterval(goNext, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [count, paused, goNext]);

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

  if (count === 0) return null;

  const activeSlide = safeSlides[activeIdx] || safeSlides[0];
  const fullTagline = activeSlide.accentTagline || "";

  // Smooth typewriter motion on the accent tagline (respects prefers-reduced-motion)
  useEffect(() => {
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
  }, [activeSlide.id, fullTagline]);

  // Center active portrait card HORIZONTALLY inside deck track only (never hijack vertical scroll)
  useEffect(() => {
    const track = deckTrackRef.current;
    const btn = cardRefs.current[activeIdx];
    if (!track || !btn) return;
    const targetLeft = Math.max(0, btn.offsetLeft - (track.clientWidth - btn.clientWidth) / 2);
    track.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [activeIdx]);

  // Strictly synced to active 3-color theme (never overridden by per-series accentHex)
  const accent = activeIdx % 2 === 0 ? "var(--accent-primary)" : "var(--accent-secondary)";
  const formattedIdx = String(activeIdx + 1).padStart(2, "0");
  const formattedTotal = String(count).padStart(2, "0");
  const readHref = activeSlide.firstChapterSlug
    ? `/title/${activeSlide.slug}/${activeSlide.firstChapterSlug}`
    : `/title/${activeSlide.slug}`;

  return (
    <section
      className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-5 space-y-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {/* Signature MommyScans Editorial Hero Stage (Borderless, synced to active canvas) */}
      <div
        className={`${isLight ? "" : "theme-preserve-white "}relative overflow-hidden rounded-2xl bg-[var(--bg-canvas)] min-h-[430px] sm:min-h-[480px] lg:min-h-[540px] flex flex-col justify-end lg:justify-center transition-colors duration-500`}
      >
        {/* Full-bleed crossfading artwork layer */}
        <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
          {safeSlides.map((s, idx) => (
            <img
              key={s.id}
              src={s.bannerUrl || s.coverUrl || "/brand/mommyscans-hero.jpg?v=manhwa2k"}
              alt={idx === activeIdx ? s.title : ""}
              aria-hidden={idx !== activeIdx}
              loading={idx === 0 ? "eager" : "lazy"}
              className={`absolute inset-0 h-full w-full object-cover object-[center_20%] lg:object-[72%_20%] transition-all duration-700 ease-out ${
                idx === activeIdx
                  ? "opacity-100 scale-100"
                  : "opacity-0 scale-105"
              }`}
            />
          ))}

          {/* Precision edge-feathered vignette synced with active background color */}
          <div
            className="hidden lg:block absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, var(--bg-canvas) 0%, color-mix(in srgb, var(--bg-canvas) 96%, transparent) 30%, color-mix(in srgb, var(--bg-canvas) 62%, transparent) 54%, color-mix(in srgb, var(--bg-canvas) 14%, transparent) 80%, var(--bg-canvas) 100%)",
            }}
          />
          <div
            className="lg:hidden absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, var(--bg-canvas) 0%, color-mix(in srgb, var(--bg-canvas) 28%, transparent) 22%, color-mix(in srgb, var(--bg-canvas) 35%, transparent) 44%, color-mix(in srgb, var(--bg-canvas) 94%, transparent) 74%, var(--bg-canvas) 100%)",
            }}
          />
          <div
            className="absolute inset-x-0 top-0 h-20"
            style={{ background: "linear-gradient(180deg, var(--bg-canvas) 0%, transparent 100%)" }}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-32"
            style={{ background: "linear-gradient(0deg, var(--bg-canvas) 0%, transparent 100%)" }}
          />
          {/* Dynamic zero-blur ambient accent aura */}
          <div
            className="absolute inset-0 transition-opacity duration-700"
            style={{
              background: `radial-gradient(circle 340px at 88% 82%, color-mix(in srgb, ${accent} ${isLight ? "16%" : "30%"}, transparent), transparent 72%)`,
            }}
          />
        </div>

        {/* Decorative Top-Right Studio Signature */}
        <div
          aria-hidden="true"
          className="hidden xl:block absolute right-8 top-10 z-10 text-right select-none pointer-events-none"
        >
          <div
            className={`inline-flex items-center gap-2 rounded-full backdrop-blur-md px-3 py-1 text-[10px] font-mono uppercase tracking-[0.18em] ${
              isLight
                ? "border border-black/10 bg-white/70 text-foreground"
                : "border border-white/12 bg-black/45 text-neutral-200"
            }`}
          >
            {isChristmas ? "❄ Winter Edition • " : ""}
            {studioNote}
          </div>
        </div>

        {/* Left Copy Column */}
        <div className="relative z-10 w-full lg:w-[57%] p-5 sm:p-8 lg:pl-12 lg:py-12 space-y-3 sm:space-y-4">
          {/* Top Metadata Status Strip */}
          <div className="flex flex-wrap items-center gap-2">
            {activeSlide.rating != null && activeSlide.rating > 0 && (
              <span
                className={`inline-flex items-center gap-1 rounded-full backdrop-blur-md px-2.5 py-0.5 text-[11px] font-mono font-bold ${
                  isLight
                    ? "border border-amber-600/25 bg-amber-500/15 text-amber-800"
                    : "border border-amber-400/35 bg-amber-500/15 text-amber-300"
                }`}
              >
                <Star className={`h-3 w-3 ${isLight ? "fill-amber-600 text-amber-600" : "fill-amber-400 text-amber-400"}`} />
                {Number(activeSlide.rating).toFixed(1)}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full backdrop-blur-md px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider ${
                isLight
                  ? "border border-emerald-700/25 bg-emerald-500/12 text-emerald-800"
                  : "border border-emerald-400/30 bg-emerald-500/12 text-emerald-300"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full animate-pulse ${isLight ? "bg-emerald-600" : "bg-emerald-400"}`} />
              {activeSlide.status || "Ongoing"}
            </span>
            <span
              className={`rounded-full backdrop-blur-md px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider ${
                isLight
                  ? "border border-black/15 bg-black/[0.06] text-foreground"
                  : "border border-white/15 bg-black/45 text-neutral-200"
              }`}
            >
              {activeSlide.type || "Manhwa"}
            </span>
            <span
              className={`rounded-full backdrop-blur-md px-2.5 py-0.5 text-[10px] font-mono ${
                isLight
                  ? "border border-black/10 bg-black/[0.05] text-muted-foreground"
                  : "border border-white/12 bg-black/45 text-neutral-300"
              }`}
            >
              {activeSlide.chapterCount} chapters
            </span>
          </div>

          <h1
            className={`text-[clamp(2.25rem,6vw,4.9rem)] font-black uppercase leading-[0.94] tracking-[-0.035em] ${
              isLight ? "text-foreground" : "text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.75)]"
            }`}
          >
            <span className="block">{activeSlide.headlineTop}</span>
            <span className="block">{activeSlide.headlineBottom}</span>
          </h1>

          <div
            aria-label={fullTagline}
            className="text-[clamp(1rem,2.1vw,1.75rem)] font-black uppercase tracking-tight transition-colors duration-500 min-h-[1.35em]"
            style={{ color: accent }}
          >
            <span>{typedTagline}</span>
            <span
              aria-hidden="true"
              className="inline-block w-[0.12em] h-[0.92em] ml-1 align-[-0.08em] animate-pulse"
              style={{ backgroundColor: accent }}
            />
          </div>

          {activeSlide.synopsis && (
            <p className={`text-xs sm:text-sm max-w-lg leading-relaxed line-clamp-2 ${isLight ? "text-muted-foreground" : "text-neutral-300"}`}>
              {activeSlide.synopsis}
            </p>
          )}

          {/* Crisp Action Row */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1.5">
            <Link
              href={readHref}
              className="theme-preserve-white inline-flex min-h-[46px] items-center gap-2 rounded-full px-6 sm:px-7 text-xs sm:text-sm font-bold text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.98]"
              style={{
                backgroundColor: accent,
                boxShadow: `0 10px 30px color-mix(in srgb, ${accent} 42%, transparent)`,
              }}
            >
              <BookOpen className="h-4 w-4" />
              Start Reading
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={`/title/${activeSlide.slug}`}
              className={`inline-flex min-h-[46px] items-center rounded-full border px-5 sm:px-6 text-xs sm:text-sm font-semibold backdrop-blur-md transition-colors ${
                isLight
                  ? "border-black/15 bg-black/[0.06] hover:bg-black/[0.12] text-foreground"
                  : "border-white/25 bg-white/[0.06] hover:bg-white/[0.14] text-white"
              }`}
            >
              Series Details
            </Link>
            <Link
              href="/browse"
              className={`hidden sm:inline-flex min-h-[46px] items-center rounded-full border px-5 text-xs sm:text-sm font-medium backdrop-blur-md transition-colors ${
                isLight
                  ? "border-black/12 bg-black/[0.04] hover:bg-black/[0.09] text-foreground"
                  : "border-white/12 bg-black/50 hover:bg-white/10 text-neutral-200"
              }`}
            >
              Explore Catalog
            </Link>
          </div>

          {/* Mobile Compact Spotlight Card with Cover (Borderless, synced with canvas) */}
          <Link
            href={`/title/${activeSlide.slug}`}
            className="lg:hidden mt-2 flex items-center gap-3 rounded-2xl border-0 backdrop-blur-xl p-2.5 transition-colors"
            style={{
              backgroundColor: "color-mix(in srgb, var(--bg-canvas) 82%, transparent)",
              boxShadow: isLight
                ? "0 12px 28px rgba(15,23,42,0.12)"
                : "0 18px 40px rgba(0,0,0,0.35)",
            }}
          >
            <img
              src={activeSlide.coverUrl}
              alt={activeSlide.title}
              className="h-16 w-11 shrink-0 rounded-lg border-0 object-cover bg-black"
            />
            <div className="min-w-0 flex-1">
              <div className={`text-[9px] font-mono font-bold uppercase tracking-widest ${isLight ? "text-muted-foreground" : "text-neutral-400"}`}>
                Featured Spotlight
              </div>
              <div className={`truncate text-sm font-bold ${isLight ? "text-foreground" : "text-white"}`}>{activeSlide.title}</div>
              <div className={`text-[11px] truncate ${isLight ? "text-muted-foreground" : "text-neutral-400"}`}>
                {activeSlide.genres.slice(0, 2).join(" • ")} • {activeSlide.chapterCount} ch.
              </div>
            </div>
            <span
              className="theme-preserve-white grid h-8 w-8 shrink-0 place-items-center rounded-full text-white"
              style={{ backgroundColor: `color-mix(in srgb, ${accent} 70%, transparent)` }}
            >
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </Link>
        </div>

        {/* Upgraded Desktop Floating Spotlight Card WITH Embedded 2:3 Cover (Borderless, synced with canvas) */}
        <Link
          href={`/title/${activeSlide.slug}`}
          className="hidden lg:flex absolute right-6 xl:right-8 bottom-6 xl:bottom-8 z-20 w-[330px] xl:w-[356px] items-center gap-3.5 rounded-2xl border-0 p-3.5 backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 group"
          style={{
            backgroundColor: "color-mix(in srgb, var(--bg-canvas) 82%, transparent)",
            boxShadow: isLight
              ? "0 12px 28px rgba(15,23,42,0.12)"
              : "0 18px 40px rgba(0,0,0,0.35)",
          }}
        >
          <img
            src={activeSlide.coverUrl}
            alt={activeSlide.title}
            className="h-28 w-[76px] shrink-0 rounded-xl border-0 object-cover shadow-lg bg-black transition-transform duration-300 group-hover:scale-105"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className={`text-[9px] font-mono font-bold uppercase tracking-[0.16em] ${isLight ? "text-muted-foreground" : "text-white/65"}`}>
                  Featured Spotlight
                </div>
                <div className={`mt-0.5 text-base font-extrabold leading-snug line-clamp-2 ${isLight ? "text-foreground" : "text-white"}`}>
                  {activeSlide.title}
                </div>
              </div>
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors ${
                  isLight
                    ? "bg-black/[0.07] text-foreground group-hover:bg-black/[0.14]"
                    : "bg-white/12 text-white/90 group-hover:bg-white/25"
                }`}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </div>

            <div className="flex flex-wrap gap-1">
              {activeSlide.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                    isLight
                      ? "bg-black/[0.06] text-foreground"
                      : "bg-white/10 text-neutral-100"
                  }`}
                >
                  {g}
                </span>
              ))}
            </div>

            <div className={`flex items-center justify-between text-[11px] font-mono ${isLight ? "text-muted-foreground" : "text-white/70"}`}>
              <span>{activeSlide.chapterCount} ch.</span>
              {activeSlide.rating != null && activeSlide.rating > 0 && (
                <span className={`inline-flex items-center gap-1 font-bold ${isLight ? "text-amber-700" : "text-amber-300"}`}>
                  <Star className={`h-3 w-3 ${isLight ? "fill-amber-600 text-amber-600" : "fill-amber-400 text-amber-400"}`} />
                  {Number(activeSlide.rating).toFixed(1)}
                </span>
              )}
            </div>
          </div>
        </Link>
      </div>

      {/* Interactive Portrait Spotlight Deck (Up to 20 cards in one scrollable line, borderless) */}
      <div className="pt-2 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3 xl:gap-5">
          <div className="flex items-center gap-3 shrink-0 xl:w-[120px]">
            <span className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-muted-foreground leading-snug">
              Spotlight
              <br className="hidden xl:block" /> Deck
            </span>
            <span className={`hidden xl:block h-px w-6 ${isLight ? "bg-black/15" : "bg-white/20"}`} />
          </div>

          <div
            ref={deckTrackRef}
            className="flex flex-nowrap items-center gap-2 sm:gap-2.5 overflow-x-auto scrollbar-hide py-2 px-1 flex-1 min-w-0 snap-x snap-mandatory"
          >
            {safeSlides.map((slide, idx) => {
              const isActive = idx === activeIdx;

              return (
                <button
                  key={slide.id}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveIdx(idx)}
                  className={`group relative w-[68px] sm:w-[82px] md:w-[92px] shrink-0 aspect-[2/3] snap-start overflow-hidden rounded-xl border-0 bg-[var(--bg-canvas)] text-left cursor-pointer transition-all duration-300 ${
                    isActive
                      ? "opacity-100 -translate-y-1 scale-[1.03] shadow-[0_14px_28px_rgba(0,0,0,0.45)] z-10"
                      : "opacity-65 hover:opacity-95 hover:-translate-y-0.5"
                  }`}
                >
                  <img
                    src={slide.coverUrl}
                    alt={slide.title}
                    className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                  />
                  {/* Smooth bottom legibility scrim */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(0deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.34) 48%, transparent 80%)",
                    }}
                  />
                  <div className="theme-preserve-white absolute inset-x-0 bottom-0 p-1.5 sm:p-2 space-y-0.5">
                    <div className="text-[9px] sm:text-[11px] font-bold text-white line-clamp-2 leading-tight drop-shadow">
                      {slide.title}
                    </div>
                    <div className="hidden sm:flex items-center gap-1 text-[9px] font-mono text-white/80">
                      {slide.rating != null && slide.rating > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-amber-300">
                          <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                          {Number(slide.rating).toFixed(1)}
                        </span>
                      )}
                      <span>•</span>
                      <span className="truncate">{slide.chapterCount} ch.</span>
                    </div>
                  </div>

                  {/* Active thin bottom accent indicator inside the card edge */}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px]"
                      style={{
                        backgroundColor: "var(--accent-primary)",
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Counter, Progress & Controls */}
          {count > 1 && (
            <div className="flex items-center justify-center gap-3 shrink-0 pt-0.5 xl:pt-0">
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                <strong className={isLight ? "text-foreground" : "text-white"}>{formattedIdx}</strong> / {formattedTotal}
              </span>

              <div className={`hidden sm:block h-[2px] w-24 rounded-full overflow-hidden ${isLight ? "bg-black/12" : "bg-white/12"}`}>
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${((activeIdx + 1) / count) * 100}%`,
                    background: "linear-gradient(90deg, var(--accent-primary), var(--accent-highlight))",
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
          href="/about"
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
    </section>
  );
}
