"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  Dices,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";

export interface DiceSeries {
  id: string;
  slug: string;
  title: string;
  cover_url: string | null;
  type: string;
  status?: string;
  rating_average?: number | null;
  chapter_count?: number | null;
  genreSlugs?: string[];
  firstChapterSlug?: string;
}

interface DiceRollOverlayProps {
  open: boolean;
  diceResult: number | null;
  series: DiceSeries[];
  onClose: () => void;
  onNavigate: (slug: string) => void;
  onRollAgain: () => void;
}

type DiceFilter = "all" | "manhwa" | "ongoing" | "top" | "action" | "fantasy";

const FILTER_CHIPS: Array<{ id: DiceFilter; label: string }> = [
  { id: "all", label: "All Picks" },
  { id: "manhwa", label: "Manhwa" },
  { id: "ongoing", label: "Ongoing" },
  { id: "top", label: "Top Rated" },
  { id: "action", label: "Action" },
  { id: "fantasy", label: "Fantasy" },
];

/**
 * Isometric two-dice icon SVG (modeled cleanly on kaynscans.com's book-pip motif).
 */
export function IsometricDiceIcon({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      {/* Back die */}
      <rect
        x="24"
        y="6"
        width="32"
        height="32"
        rx="7"
        fill="#E7E0D3"
        stroke="#23262C"
        strokeWidth="2.5"
        transform="rotate(8 40 22)"
      />
      <circle cx="34" cy="15" r="2.6" fill="#3A3F4A" />
      <circle cx="46" cy="28" r="2.6" fill="#3A3F4A" />
      <circle cx="46" cy="16" r="2.6" fill="#3A3F4A" />
      <circle cx="33" cy="27" r="2.6" fill="#3A3F4A" />
      {/* Front die */}
      <rect
        x="7"
        y="22"
        width="36"
        height="36"
        rx="8"
        fill="#F4EFE6"
        stroke="#23262C"
        strokeWidth="2.5"
        transform="rotate(-7 25 40)"
      />
      {/* Open-book centerpiece pip in accent emerald/violet */}
      <path
        d="M19 37c2.4-1.2 4.6-.4 6 .9 1.4-1.3 3.6-2.1 6-.9v7.5c-2.4-1.1-4.6-.3-6 1-1.4-1.3-3.6-2.1-6-1V37z"
        fill="var(--accent-hex, #10b981)"
      />
      <circle cx="15.5" cy="31.5" r="2.3" fill="#23262C" />
      <circle cx="34.5" cy="49.5" r="2.3" fill="#23262C" />
    </svg>
  );
}

/**
 * Single ivory SVG face for the 3D CSS dice cube using open-book pip glyphs.
 */
function BookPipFace({ value }: { value: 1 | 2 | 3 | 4 | 5 | 6 }) {
  const coords: Record<number, Array<[number, number]>> = {
    1: [[50, 50]],
    2: [
      [28, 28],
      [72, 72],
    ],
    3: [
      [28, 28],
      [50, 50],
      [72, 72],
    ],
    4: [
      [28, 28],
      [72, 28],
      [28, 72],
      [72, 72],
    ],
    5: [
      [26, 26],
      [74, 26],
      [50, 50],
      [26, 74],
      [74, 74],
    ],
    6: [
      [28, 24],
      [72, 24],
      [28, 50],
      [72, 50],
      [28, 76],
      [72, 76],
    ],
  };

  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <rect
        x="3"
        y="3"
        width="94"
        height="94"
        rx="18"
        fill="#F4EFE6"
        stroke="#23262C"
        strokeWidth="4"
      />
      {coords[value].map(([cx, cy], idx) =>
        value === 1 ? (
          <path
            key={idx}
            d="M36 42c6-3 11-1 14 2 3-3 8-5 14-2v18c-6-2.5-11-.5-14 2.5-3-3-8-5-14-2.5V42z"
            fill="var(--accent-hex, #10b981)"
          />
        ) : (
          <g key={idx} transform={`translate(${cx - 9} ${cy - 7})`}>
            <path
              d="M0 2c4-2 7-.5 9 1.5C11 1.5 14 0 18 2v10c-4-1.5-7 0-9 2-2-2-5-3.5-9-2V2z"
              fill="#23262C"
            />
          </g>
        )
      )}
    </svg>
  );
}

/**
 * 3D CSS Tumbling Ivory Dice Cube (perspective: 650px, preserve-3d).
 */
function DiceCube3D() {
  const faceStyle: React.CSSProperties = {
    position: "absolute",
    width: 96,
    height: 96,
    backfaceVisibility: "hidden",
  };

  return (
    <div className="flex flex-col items-center justify-center py-8 gap-6 select-none">
      <div className="text-center space-y-1">
        <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-emerald-400">
          Your next obsession
        </div>
        <div className="text-xl font-black text-white tracking-tight">Rolling your fate…</div>
      </div>

      <div className="relative h-36 w-36 flex items-center justify-center" style={{ perspective: 650 }}>
        <div
          className="relative dice-cube-spinning"
          style={{
            width: 96,
            height: 96,
            transformStyle: "preserve-3d",
          }}
        >
          <div style={{ ...faceStyle, transform: "translateZ(48px)" }}>
            <BookPipFace value={1} />
          </div>
          <div style={{ ...faceStyle, transform: "rotateY(180deg) translateZ(48px)" }}>
            <BookPipFace value={6} />
          </div>
          <div style={{ ...faceStyle, transform: "rotateY(90deg) translateZ(48px)" }}>
            <BookPipFace value={3} />
          </div>
          <div style={{ ...faceStyle, transform: "rotateY(-90deg) translateZ(48px)" }}>
            <BookPipFace value={4} />
          </div>
          <div style={{ ...faceStyle, transform: "rotateX(90deg) translateZ(48px)" }}>
            <BookPipFace value={2} />
          </div>
          <div style={{ ...faceStyle, transform: "rotateX(-90deg) translateZ(48px)" }}>
            <BookPipFace value={5} />
          </div>
        </div>
      </div>

      <div className="h-5 w-32 rounded-full bg-emerald-500/25 blur-lg dice-shadow-spinning" />
    </div>
  );
}

function RollResultCard({
  item,
  delayMs,
  onNavigate,
  onClose,
}: {
  item: DiceSeries;
  delayMs: number;
  onNavigate: (slug: string) => void;
  onClose: () => void;
}) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      const bm = window.localStorage.getItem(`mommyscans_bookmark_${item.slug}`);
      setSaved(Boolean(bm && bm !== "none"));
    } catch {}
  }, [item.slug]);

  const toggleBookmark = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      if (saved) {
        window.localStorage.removeItem(`mommyscans_bookmark_${item.slug}`);
        setSaved(false);
        toast.info(`Removed "${item.title}" from bookmarks`);
      } else {
        window.localStorage.setItem(`mommyscans_bookmark_${item.slug}`, "plan_to_read");
        setSaved(true);
        toast.success(`Saved "${item.title}" to bookmarks`);
      }
    } catch {}
  };

  const readHref = item.firstChapterSlug
    ? `/title/${item.slug}/${item.firstChapterSlug}`
    : `/title/${item.slug}`;

  return (
    <div
      style={{ animationDelay: `${delayMs}ms` }}
      onClick={() => onNavigate(item.slug)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onNavigate(item.slug);
        }
      }}
      className="group relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/12 bg-[var(--surface-1)] cursor-pointer transition-all duration-300 hover:border-emerald-400/55 hover:-translate-y-1 hover:shadow-[0_14px_30px_var(--accent-secondary-glow)] animate-in fade-in slide-in-from-bottom-4 fill-mode-both"
    >
      <img
        src={item.cover_url || "/brand/mommyscans-hero.jpg?v=manhwa2k"}
        alt={item.title}
        className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/35 to-transparent" />

      {/* Top row: Type Pill + Bookmark button */}
      <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1.5">
        <span className="rounded-md bg-purple-600/85 backdrop-blur-sm px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-white">
          {item.type || "Manhwa"}
        </span>
        <button
          type="button"
          onClick={toggleBookmark}
          aria-label={saved ? "Remove bookmark" : "Bookmark series"}
          className={`grid h-7 w-7 place-items-center rounded-lg backdrop-blur-md border cursor-pointer transition-colors ${
            saved
              ? "bg-emerald-500/85 border-emerald-300/60 text-white"
              : "bg-black/60 border-white/15 text-neutral-200 hover:text-emerald-300 hover:border-emerald-400/50"
          }`}
        >
          {saved ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Bottom info & quick Read Ch. 1 */}
      <div className="absolute inset-x-2.5 bottom-2.5 space-y-1.5">
        <div className="text-xs sm:text-sm font-extrabold text-white line-clamp-2 leading-tight drop-shadow">
          {item.title}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
          {item.rating_average != null && item.rating_average > 0 && (
            <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold">
              <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
              {Number(item.rating_average).toFixed(1)}
            </span>
          )}
          <span className="text-neutral-300">Ch. {item.chapter_count ?? 5}</span>
          <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
            {item.status || "Ongoing"}
          </span>
        </div>
        <Link
          href={readHref}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 py-1.5 text-[10px] font-bold text-white transition-colors"
        >
          <BookOpen className="h-3 w-3" />
          Read Now
        </Link>
      </div>
    </div>
  );
}

/**
 * Upgraded KaynScans-inspired 3D Dice Roll Overlay.
 * Features instant filters, zero 30s lockout, 4 unblocked picks (2 Trending + 2 Random),
 * bookmark toggle, and direct Read Now button.
 */
export function DiceRollOverlay({
  open,
  series,
  onClose,
  onNavigate,
  onRollAgain,
}: DiceRollOverlayProps) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"spinning" | "revealed">("spinning");
  const [rollCount, setRollCount] = useState(1);
  const [filter, setFilter] = useState<DiceFilter>("all");
  const [cooldown, setCooldown] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setPhase("spinning");
    const timer = window.setTimeout(() => setPhase("revealed"), 850);
    return () => window.clearTimeout(timer);
  }, [open, rollCount]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const enrichedPool = useMemo<DiceSeries[]>(() => {
    const base: DiceSeries[] =
      series && series.length > 0
        ? series
        : DEMO_SERIES.map((s) => ({
            id: s.id,
            slug: s.slug,
            title: s.title,
            cover_url: s.cover_url,
            type: s.type,
            status: s.status,
            rating_average: s.rating_average,
            chapter_count: s.chapters.length,
            genreSlugs: s.genreSlugs,
            firstChapterSlug: s.chapters[0]?.slug,
          }));

    // Merge metadata from demo catalog when slugs match
    return base.map((item) => {
      const demo = DEMO_SERIES.find((d) => d.slug === item.slug);
      return {
        ...item,
        status: item.status || demo?.status || "ongoing",
        rating_average: item.rating_average ?? demo?.rating_average ?? 4.8,
        chapter_count: item.chapter_count ?? demo?.chapters.length ?? 5,
        genreSlugs: item.genreSlugs || demo?.genreSlugs || ["action", "fantasy"],
        firstChapterSlug: item.firstChapterSlug || demo?.chapters[0]?.slug,
      };
    });
  }, [series]);

  const filteredPool = useMemo(() => {
    let list = [...enrichedPool];
    if (filter === "manhwa") list = list.filter((s) => (s.type || "").toLowerCase() === "manhwa");
    else if (filter === "ongoing")
      list = list.filter((s) => (s.status || "").toLowerCase() === "ongoing");
    else if (filter === "top")
      list = list.sort((a, b) => Number(b.rating_average || 0) - Number(a.rating_average || 0));
    else if (filter === "action")
      list = list.filter((s) => (s.genreSlugs || []).includes("action"));
    else if (filter === "fantasy")
      list = list.filter((s) => (s.genreSlugs || []).includes("fantasy"));
    return list.length > 0 ? list : enrichedPool;
  }, [enrichedPool, filter]);

  const { trendingPicks, randomPicks } = useMemo(() => {
    // Deterministic-per-roll shuffle so switching filter immediately updates picks
    const copy = [...filteredPool];
    const seedShift = rollCount % Math.max(1, copy.length);
    const rotated = [...copy.slice(seedShift), ...copy.slice(0, seedShift)];
    const byRating = [...copy].sort(
      (a, b) => Number(b.rating_average || 0) - Number(a.rating_average || 0)
    );
    const trending = byRating.slice(0, 2);
    const trendingIds = new Set(trending.map((t) => t.id));
    const remaining = rotated.filter((r) => !trendingIds.has(r.id));
    const random = (remaining.length >= 2 ? remaining : rotated).slice(0, 2);
    return { trendingPicks: trending, randomPicks: random };
  }, [filteredPool, rollCount]);

  const handleTriggerReroll = () => {
    if (cooldown) return;
    setCooldown(true);
    setRollCount((c) => c + 1);
    onRollAgain();
    window.setTimeout(() => setCooldown(false), 1100);
  };

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Random Roll — Roll Your Fate"
    >
      <div
        data-lenis-prevent
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[740px] max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-emerald-500/25 bg-gradient-to-b from-[var(--surface-2)] via-[var(--surface-1)] to-[var(--background)] shadow-2xl flex flex-col"
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-[var(--surface-1)]/95 backdrop-blur-xl px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <IsometricDiceIcon className="h-9 w-9 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-white">
                  Random Roll
                </h2>
                <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300">
                  Roll #{rollCount}
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 truncate">
                4 unblocked picks — filter, bookmark, or jump straight into Ch. 1
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close random roll"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/12 bg-white/5 text-neutral-300 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Instant Filter Chips (Beats KaynScans — zero reload!) */}
        <div className="px-5 pt-3.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {FILTER_CHIPS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                filter === c.id
                  ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                  : "border-white/10 bg-white/[0.03] text-neutral-400 hover:text-white"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Body: 3D Dice Spin -> 2x2 Result Groups */}
        <div className="p-5 flex-1">
          {phase === "spinning" ? (
            <DiceCube3D />
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Group 1: Trending Picks (Unblocked for Guests!) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-amber-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      Trending Now
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">2 PICKS</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {trendingPicks.map((item, idx) => (
                      <RollResultCard
                        key={`trend-${item.id}-${rollCount}`}
                        item={item}
                        delayMs={idx * 100}
                        onNavigate={onNavigate}
                        onClose={onClose}
                      />
                    ))}
                  </div>
                </div>

                {/* Group 2: Random Fate Picks */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-purple-300">
                      <Dices className="h-3.5 w-3.5" />
                      Random Fate
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">2 PICKS</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {randomPicks.map((item, idx) => (
                      <RollResultCard
                        key={`rand-${item.id}-${rollCount}`}
                        item={item}
                        delayMs={200 + idx * 100}
                        onNavigate={onNavigate}
                        onClose={onClose}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="text-center pt-1">
                <Link
                  href="/browse"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-300 hover:text-emerald-300 transition-colors"
                >
                  View All Series
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer: Instant Roll Again (Zero 30s lockout!) */}
        <div className="sticky bottom-0 border-t border-white/10 bg-[var(--surface-1)]/95 backdrop-blur-xl px-5 py-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={cooldown || phase === "spinning"}
            onClick={handleTriggerReroll}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 disabled:opacity-55 text-sm font-bold text-white shadow-lg shadow-emerald-950/60 cursor-pointer disabled:cursor-not-allowed transition-all active:scale-[0.99]"
          >
            <Dices className="h-4 w-4" />
            {phase === "spinning" ? "Rolling…" : "Roll Again"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Global Dice Roll Modal controller — mounted once in Providers.tsx.
 * Any button anywhere dispatches `window.dispatchEvent(new Event("open-dice-roll"))`.
 */
export function GlobalDiceRollModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pool, setPool] = useState<DiceSeries[]>([]);

  const loadPool = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setPool(
        DEMO_SERIES.map((s) => ({
          id: s.id,
          slug: s.slug,
          title: s.title,
          cover_url: s.cover_url,
          type: s.type,
          status: s.status,
          rating_average: s.rating_average,
          chapter_count: s.chapters.length,
          genreSlugs: s.genreSlugs,
          firstChapterSlug: s.chapters[0]?.slug,
        }))
      );
      return;
    }
    try {
      const { data } = await supabase
        .from("series")
        .select("id,slug,title,cover_url,type,status,rating_average")
        .limit(40);
      if (data && data.length > 0) {
        const shuffled = [...data].sort(() => Math.random() - 0.5);
        setPool(shuffled as DiceSeries[]);
        return;
      }
    } catch {}
    setPool(
      DEMO_SERIES.map((s) => ({
        id: s.id,
        slug: s.slug,
        title: s.title,
        cover_url: s.cover_url,
        type: s.type,
        status: s.status,
        rating_average: s.rating_average,
        chapter_count: s.chapters.length,
        genreSlugs: s.genreSlugs,
        firstChapterSlug: s.chapters[0]?.slug,
      }))
    );
  }, []);

  useEffect(() => {
    const handleOpen = () => {
      loadPool();
      setOpen(true);
    };
    window.addEventListener("open-dice-roll", handleOpen);
    return () => window.removeEventListener("open-dice-roll", handleOpen);
  }, [loadPool]);

  return (
    <DiceRollOverlay
      open={open}
      diceResult={null}
      series={pool}
      onClose={() => setOpen(false)}
      onNavigate={(slug) => {
        setOpen(false);
        router.push(`/title/${slug}`);
      }}
      onRollAgain={() => {
        setPool((prev) => [...prev].sort(() => Math.random() - 0.5));
      }}
    />
  );
}
