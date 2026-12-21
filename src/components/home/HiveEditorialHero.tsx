"use client";

import React, { useCallback, useEffect, useState } from "react";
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

  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeSlides = slides.slice(0, 5);
  const count = safeSlides.length;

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
      {/* Signature MommyScans Editorial Hero Stage (Refined beyond HiveToons) */}
      <div
        className="theme-preserve-white relative overflow-hidden rounded-3xl border bg-[var(--background)] shadow-2xl min-h-[450px] sm:min-h-[500px] lg:min-h-[560px] flex flex-col justify-end lg:justify-center transition-colors duration-500"
        style={{
          borderColor: isChristmas
            ? "rgba(251, 191, 36, 0.24)"
            : `color-mix(in srgb, ${accent} 24%, rgba(255,255,255,0.1))`,
        }}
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

          {/* Precision editorial vignette */}
          <div
            className="hidden lg:block absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, #07080b 0%, rgba(7,8,11,0.94) 33%, rgba(7,8,11,0.58) 56%, rgba(7,8,11,0.14) 84%, rgba(7,8,11,0.45) 100%)",
            }}
          />
          <div
            className="lg:hidden absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(7,8,11,0.48) 0%, rgba(7,8,11,0.34) 34%, rgba(7,8,11,0.93) 70%, #07080b 100%)",
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-36"
            style={{ background: "linear-gradient(0deg, #07080b 0%, transparent 100%)" }}
          />
          {/* Dynamic zero-blur ambient accent aura */}
          <div
            className="absolute inset-0 transition-opacity duration-700"
            style={{
              background: `radial-gradient(circle 340px at 88% 82%, color-mix(in srgb, ${accent} 34%, transparent), transparent 72%)`,
            }}
          />
        </div>

        {/* Decorative Top-Right Studio Signature */}
        <div
          aria-hidden="true"
          className="hidden xl:block absolute right-8 top-10 z-10 text-right select-none pointer-events-none"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/45 backdrop-blur-md px-3 py-1 text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-200">
            {isChristmas ? "❄ Winter Edition • " : ""}
            {studioNote}
          </div>
        </div>

        {/* Left Copy Column */}
        <div className="relative z-10 w-full lg:w-[57%] p-5 sm:p-8 lg:pl-12 lg:py-12 space-y-3 sm:space-y-4">
          {/* Top Metadata Status Strip */}
          <div className="flex flex-wrap items-center gap-2">
            {activeSlide.rating != null && activeSlide.rating > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 backdrop-blur-md px-2.5 py-0.5 text-[11px] font-mono font-bold text-amber-300">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                {Number(activeSlide.rating).toFixed(1)}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/12 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {activeSlide.status || "Ongoing"}
            </span>
            <span className="rounded-full border border-white/15 bg-black/45 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-200">
              {activeSlide.type || "Manhwa"}
            </span>
            <span className="rounded-full border border-white/12 bg-black/45 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-mono text-neutral-300">
              {activeSlide.chapterCount} chapters
            </span>
          </div>

          <h1 className="text-[clamp(2.25rem,6vw,4.9rem)] font-black uppercase leading-[0.94] tracking-[-0.035em] text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.75)]">
            <span className="block">{activeSlide.headlineTop}</span>
            <span className="block">{activeSlide.headlineBottom}</span>
          </h1>

          <div
            className="text-[clamp(1rem,2.1vw,1.75rem)] font-black uppercase tracking-tight transition-colors duration-500"
            style={{ color: accent }}
          >
            {activeSlide.accentTagline}
          </div>

          {activeSlide.synopsis && (
            <p className="text-xs sm:text-sm text-neutral-300 max-w-lg leading-relaxed line-clamp-2">
              {activeSlide.synopsis}
            </p>
          )}

          {/* Crisp Action Row */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1.5">
            <Link
              href={readHref}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full px-6 sm:px-7 text-xs sm:text-sm font-bold text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.98]"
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
              className="inline-flex min-h-[46px] items-center rounded-full border border-white/25 bg-white/[0.06] hover:bg-white/[0.14] px-5 sm:px-6 text-xs sm:text-sm font-semibold text-white backdrop-blur-md transition-colors"
            >
              Series Details
            </Link>
            <Link
              href="/browse"
              className="hidden sm:inline-flex min-h-[46px] items-center rounded-full border border-white/12 bg-black/50 hover:bg-white/10 px-5 text-xs sm:text-sm font-medium text-neutral-200 backdrop-blur-md transition-colors"
            >
              Explore Catalog
            </Link>
          </div>

          {/* Mobile Compact Spotlight Card with Cover */}
          <Link
            href={`/title/${activeSlide.slug}`}
            className="lg:hidden mt-2 flex items-center gap-3 rounded-2xl border bg-black/65 backdrop-blur-xl p-2.5"
            style={{
              borderColor: `color-mix(in srgb, ${accent} 48%, rgba(255,255,255,0.16))`,
            }}
          >
            <img
              src={activeSlide.coverUrl}
              alt={activeSlide.title}
              className="h-16 w-11 shrink-0 rounded-lg object-cover bg-black"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[9px] font-mono font-bold uppercase tracking-widest text-neutral-400">
                Featured Spotlight
              </div>
              <div className="truncate text-sm font-bold text-white">{activeSlide.title}</div>
              <div className="text-[11px] text-neutral-400 truncate">
                {activeSlide.genres.slice(0, 2).join(" • ")} • {activeSlide.chapterCount} ch.
              </div>
            </div>
            <span
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white"
              style={{ backgroundColor: `color-mix(in srgb, ${accent} 40%, rgba(255,255,255,0.1))` }}
            >
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </Link>
        </div>

        {/* Upgraded Desktop Floating Spotlight Card WITH Embedded 2:3 Cover */}
        <Link
          href={`/title/${activeSlide.slug}`}
          className="hidden lg:flex absolute right-6 xl:right-8 bottom-6 xl:bottom-8 z-20 w-[330px] xl:w-[356px] items-center gap-3.5 rounded-2xl p-3.5 backdrop-blur-2xl transition-all duration-300 hover:-translate-y-1 group"
          style={{
            background: `linear-gradient(145deg, color-mix(in srgb, ${accent} 24%, rgba(12,12,18,0.78)), rgba(7,8,12,0.82))`,
            border: `1px solid ${isChristmas ? "rgba(251,191,36,0.35)" : `color-mix(in srgb, ${accent} 52%, rgba(255,255,255,0.22))`}`,
            boxShadow: `0 20px 44px rgba(0,0,0,0.6), 0 0 32px color-mix(in srgb, ${accent} 18%, transparent)`,
          }}
        >
          <img
            src={activeSlide.coverUrl}
            alt={activeSlide.title}
            className="h-28 w-[76px] shrink-0 rounded-xl object-cover shadow-lg border border-white/15 bg-black transition-transform duration-300 group-hover:scale-105"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[9px] font-mono font-bold uppercase tracking-[0.16em] text-white/65">
                  Featured Spotlight
                </div>
                <div className="mt-0.5 text-base font-extrabold leading-snug text-white line-clamp-2">
                  {activeSlide.title}
                </div>
              </div>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/12 text-white/90 group-hover:bg-white/25 transition-colors">
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </div>

            <div className="flex flex-wrap gap-1">
              {activeSlide.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className="rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-neutral-100"
                >
                  {g}
                </span>
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-white/70">
              <span>{activeSlide.chapterCount} ch.</span>
              {activeSlide.rating != null && activeSlide.rating > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  {Number(activeSlide.rating).toFixed(1)}
                </span>
              )}
            </div>
          </div>
        </Link>
      </div>

      {/* 5-Card Interactive Spotlight Deck */}
      <div className="border-t border-white/10 pt-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3 xl:gap-4">
          <div className="flex items-center gap-3 shrink-0 xl:w-[140px]">
            <span className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-neutral-400 leading-snug">
              Spotlight
              <br className="hidden xl:block" /> Deck
            </span>
            <span className="hidden xl:block h-px w-6 bg-white/20" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 flex-1 min-w-0">
            {safeSlides.map((slide, idx) => {
              const isActive = idx === activeIdx;
              const slideAccent =
                idx % 2 === 0 ? "var(--accent-primary)" : "var(--accent-secondary)";

              return (
                <button
                  key={slide.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveIdx(idx)}
                  className={`group relative overflow-hidden flex items-center gap-2.5 rounded-xl border p-2 text-left cursor-pointer transition-all min-w-0 ${
                    isActive
                      ? "bg-[var(--surface-2)] shadow-xl -translate-y-0.5"
                      : "border-white/10 bg-[var(--surface-1)] hover:border-primary/40 hover:bg-[var(--surface-2)]"
                  }`}
                  style={
                    isActive
                      ? {
                          borderColor: isChristmas ? "rgba(251,191,36,0.55)" : slideAccent,
                          boxShadow: `0 10px 24px rgba(0,0,0,0.45), 0 0 18px color-mix(in srgb, ${slideAccent} 24%, transparent)`,
                        }
                      : undefined
                  }
                >
                  <img
                    src={slide.coverUrl}
                    alt={slide.title}
                    className="h-14 w-10 sm:h-16 sm:w-12 shrink-0 rounded-lg object-cover object-top bg-black transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[11px] sm:text-xs font-bold text-white line-clamp-2 leading-tight">
                      {slide.title}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-neutral-400">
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

                  {/* Active bottom progress sweep bar */}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px]"
                      style={{
                        background: `linear-gradient(90deg, ${slideAccent}, ${isChristmas ? "#fbbf24" : "#ffffff90"})`,
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Counter, Progress & Controls */}
        {count > 1 && (
          <div className="flex items-center justify-center gap-3 pt-0.5">
            <span className="font-mono text-xs text-neutral-400 tabular-nums">
              <strong className="text-white">{formattedIdx}</strong> / {formattedTotal}
            </span>

            <div className="hidden sm:block h-[2px] w-28 rounded-full bg-white/12 overflow-hidden">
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
                className="grid h-8 w-8 place-items-center rounded-lg border border-white/12 bg-[var(--surface-1)] text-neutral-300 hover:bg-[var(--surface-2)] hover:text-white cursor-pointer transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next slide"
                className="grid h-8 w-8 place-items-center rounded-lg border border-white/12 bg-[var(--surface-1)] text-neutral-300 hover:bg-[var(--surface-2)] hover:text-white cursor-pointer transition-colors"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Upgraded 3-Card Glowing Community Action Bar — 100% Theme-Synced Triad */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
        <button
          type="button"
          onClick={handleShare}
          className="editorial-card group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[var(--surface-2)] to-[var(--surface-1)] p-4 text-left cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--accent-secondary-border)]"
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
          className="editorial-card group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[var(--surface-2)] to-[var(--surface-1)] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--accent-highlight-border)]"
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
          className="editorial-card group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[var(--surface-2)] to-[var(--surface-1)] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--accent-border)]"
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
