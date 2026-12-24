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
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DEMO_SERIES } from "@/data/demo-catalog";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { getCleanChapterSlug } from "@/lib/chapter-utils";
import { IsometricDiceIcon } from "@/components/IsometricDiceIcon";
export { IsometricDiceIcon };

export type DicePipValue = 1 | 2 | 3 | 4 | 5 | 6;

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
  { id: "all", label: "All Formats" },
  { id: "manhwa", label: "Manhwa" },
  { id: "ongoing", label: "Ongoing" },
  { id: "top", label: "Top Rated" },
  { id: "action", label: "Action" },
  { id: "fantasy", label: "Fantasy" },
];

function rollRandomPip(): DicePipValue {
  return (Math.floor(Math.random() * 6) + 1) as DicePipValue;
}

function clampToPip(val: number | null | undefined): DicePipValue | null {
  if (typeof val !== "number" || !Number.isFinite(val)) return null;
  const rounded = Math.round(val);
  if (rounded >= 1 && rounded <= 6) return rounded as DicePipValue;
  return null;
}

/**
 * Single ivory SVG face for the 3D CSS dice cube using open-book pip glyphs.
 */
function BookPipFace({ value }: { value: DicePipValue }) {
  const coords: Record<DicePipValue, Array<[number, number]>> = {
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
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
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
            fill="var(--accent-primary, #C93A28)"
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
function DiceCube3D({ targetPip }: { targetPip: DicePipValue }) {
  const faceStyle: React.CSSProperties = {
    position: "absolute",
    width: 96,
    height: 96,
    backfaceVisibility: "hidden",
  };

  return (
    <div className="flex flex-col items-center justify-center py-10 gap-6 select-none">
      <div className="text-center space-y-1">
        <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[var(--accent-text)]">
          Fate Die in Motion
        </div>
        <div className="text-xl font-bold text-foreground tracking-tight">
          Rolling 1–6 recommendations…
        </div>
      </div>

      <div
        className="relative h-36 w-36 flex items-center justify-center"
        style={{ perspective: 650 }}
        aria-label={`Rolling die (landing on ${targetPip})`}
      >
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

      <div
        className="h-4 w-28 rounded-full blur-md dice-shadow-spinning"
        style={{ backgroundColor: "var(--accent-soft)" }}
      />
    </div>
  );
}

function RollResultCard({
  item,
  rankIdx,
  delayMs,
  featuredSingle = false,
  onNavigate,
  onClose,
}: {
  item: DiceSeries;
  rankIdx: number;
  delayMs: number;
  featuredSingle?: boolean;
  onNavigate: (slug: string) => void;
  onClose: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const [imgSrc, setImgSrc] = useState(
    item.cover_url || "/brand/mommyscans-hero.jpg?v=manhwa2k"
  );

  useEffect(() => {
    setImgSrc(item.cover_url || "/brand/mommyscans-hero.jpg?v=manhwa2k");
  }, [item.cover_url]);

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

  const rating = Number(item.rating_average || 0);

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
      className={`theme-preserve-white group relative aspect-[3/4] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] cursor-pointer transition-transform duration-300 hover:-translate-y-1 animate-in fade-in slide-in-from-bottom-3 fill-mode-both ${
        featuredSingle ? "w-full max-w-[256px] mx-auto" : "w-full"
      }`}
    >
      <img
        src={imgSrc}
        alt={item.title}
        referrerPolicy="no-referrer"
        onError={() => setImgSrc("/brand/mommyscans-hero.jpg?v=manhwa2k")}
        className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/35 to-transparent" />

      {/* Top row: Pick badge + Type Pill + Bookmark button */}
      <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <span className="rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-mono font-bold text-white border border-white/15">
            #{rankIdx + 1}
          </span>
          <span
            className="rounded-md px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider"
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--primary-foreground)",
            }}
          >
            {item.type || "Manhwa"}
          </span>
        </div>
        <button
          type="button"
          onClick={toggleBookmark}
          aria-label={saved ? "Remove bookmark" : "Bookmark series"}
          className={`grid h-7 w-7 place-items-center rounded-lg backdrop-blur-md border cursor-pointer transition-colors ${
            saved
              ? "bg-primary border-white/30 text-primary-foreground"
              : "bg-black/60 border-white/15 text-neutral-200 hover:text-white"
          }`}
        >
          {saved ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Bottom info & quick Read Now */}
      <div className="absolute inset-x-2.5 bottom-2.5 space-y-1.5">
        <div className="text-xs sm:text-sm font-extrabold text-white line-clamp-2 leading-tight">
          {item.title}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
          {rating > 0 && (
            <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold">
              <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
              {rating.toFixed(1)}
            </span>
          )}
          <span className="text-neutral-300">
            {item.chapter_count ? `${item.chapter_count} Chs` : "Archive"}
          </span>
          <span className="rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
            {item.status || "Ongoing"}
          </span>
        </div>
        <Link
          href={readHref}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="inline-flex min-h-[30px] w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-bold transition-opacity hover:opacity-90"
          style={{
            backgroundColor: "var(--accent-primary)",
            color: "var(--primary-foreground)",
          }}
        >
          <BookOpen className="h-3 w-3" />
          <span>Read Now</span>
        </Link>
      </div>
    </div>
  );
}

/**
 * 3D Fate Die Recommendation Modal.
 * Rolls an authentic 1–6 pip value and recommends that exact number of series:
 * roll 1 -> 1 pick, roll 5 -> 5 picks, roll 6 -> 6 picks.
 */
export function DiceRollOverlay({
  open,
  diceResult,
  series,
  onClose,
  onNavigate,
  onRollAgain,
}: DiceRollOverlayProps) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"spinning" | "revealed">("spinning");
  const [rollCount, setRollCount] = useState(1);
  const [rolledPip, setRolledPip] = useState<DicePipValue>(
    () => clampToPip(diceResult) ?? 4
  );
  const [rollSeed, setRollSeed] = useState(0);
  const [filter, setFilter] = useState<DiceFilter>("all");
  const [cooldown, setCooldown] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Roll a fresh 1..6 value whenever the modal opens
  useEffect(() => {
    if (!open) return;
    const nextPip = clampToPip(diceResult) ?? rollRandomPip();
    setRolledPip(nextPip);
    setRollSeed(Math.floor(Math.random() * 100000));
    setPhase("spinning");
    const timer = window.setTimeout(() => setPhase("revealed"), 780);
    return () => window.clearTimeout(timer);
  }, [open, diceResult]);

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

    return base.map((item) => {
      const demo = DEMO_SERIES.find((d) => d.slug === item.slug);
      return {
        ...item,
        status: item.status || demo?.status || "ongoing",
        rating_average: item.rating_average ?? demo?.rating_average ?? 0,
        chapter_count: item.chapter_count ?? demo?.chapters.length ?? 20,
        genreSlugs: item.genreSlugs || demo?.genreSlugs || ["action", "fantasy"],
        firstChapterSlug: item.firstChapterSlug || demo?.chapters[0]?.slug,
      };
    });
  }, [series]);

  const filteredPool = useMemo(() => {
    let list = [...enrichedPool];
    if (filter === "manhwa") {
      list = list.filter((s) => (s.type || "").toLowerCase() === "manhwa");
    } else if (filter === "ongoing") {
      list = list.filter((s) => (s.status || "").toLowerCase() === "ongoing");
    } else if (filter === "top") {
      list = list.sort(
        (a, b) => Number(b.rating_average || 0) - Number(a.rating_average || 0)
      );
    } else if (filter === "action") {
      list = list.filter((s) =>
        (s.genreSlugs || []).some((g) => g.toLowerCase().includes("action"))
      );
    } else if (filter === "fantasy") {
      list = list.filter((s) =>
        (s.genreSlugs || []).some((g) => g.toLowerCase().includes("fantasy"))
      );
    }
    return list.length > 0 ? list : enrichedPool;
  }, [enrichedPool, filter]);

  const recommendedPicks = useMemo(() => {
    if (filteredPool.length === 0) return [];
    const copy = [...filteredPool];
    // Deterministic seeded Fisher-Yates per roll so filter switches stay stable within a roll
    let s = (rollSeed + rollCount * 7919) >>> 0;
    for (let i = copy.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const j = s % (i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    if (filter === "top") {
      copy.sort(
        (a, b) => Number(b.rating_average || 0) - Number(a.rating_average || 0)
      );
    }
    return copy.slice(0, Math.min(rolledPip, copy.length));
  }, [filteredPool, rolledPip, rollSeed, rollCount, filter]);

  const handleTriggerReroll = () => {
    if (cooldown || phase === "spinning") return;
    setCooldown(true);
    const nextPip = rollRandomPip();
    setRolledPip(nextPip);
    setRollSeed(Math.floor(Math.random() * 100000));
    setRollCount((c) => c + 1);
    setPhase("spinning");
    onRollAgain();
    window.setTimeout(() => {
      setPhase("revealed");
      setCooldown(false);
    }, 780);
  };

  if (!mounted || !open) return null;

  const count = recommendedPicks.length;
  const gridClass =
    count === 1
      ? "grid-cols-1 max-w-[260px] mx-auto"
      : count === 2
        ? "grid-cols-2 max-w-[460px] mx-auto"
        : count === 4
          ? "grid-cols-2 sm:grid-cols-4"
          : "grid-cols-2 sm:grid-cols-3";

  const pipHeadline: Record<DicePipValue, string> = {
    1: "Singular Destiny — 1 Exclusive Series",
    2: "Twin Chronicles — 2 Curated Series",
    3: "Triad Draw — 3 Curated Series",
    4: "Fourfold Spread — 4 Curated Series",
    5: "Five-Star Hand — 5 Curated Series",
    6: "Jackpot Roll — 6 Curated Series",
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Roll Your Fate — Dice Series Recommendations"
    >
      <div
        data-lenis-prevent
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[760px] max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--background)] text-foreground shadow-2xl flex flex-col"
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-1)]/95 backdrop-blur-xl px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <IsometricDiceIcon className="h-9 w-9 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold uppercase tracking-tight text-foreground">
                  Roll Your Fate
                </h2>
                <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--accent-text)]">
                  Roll #{rollCount}
                </span>
              </div>
              <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                {phase === "spinning"
                  ? "Tumbling the 6-sided fate die…"
                  : `Die landed on ${rolledPip} — recommending ${count} ${count === 1 ? "series" : "series"}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close random roll"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-foreground cursor-pointer transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Instant Filter Chips */}
        <div className="px-5 pt-3.5 flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
          {FILTER_CHIPS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                filter === c.id
                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                  : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--muted-foreground)] hover:text-foreground"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Body: 3D Dice Spin -> Exact N (1..6) Recommendations */}
        <div className="p-5 flex-1">
          {phase === "spinning" ? (
            <DiceCube3D targetPip={rolledPip} />
          ) : (
            <div className="space-y-4">
              {/* Landed Die Result Banner */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-11 w-11 shrink-0 rounded-xl shadow-sm">
                    <BookPipFace value={rolledPip} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--accent-text)]">
                      Rolled {rolledPip} on the Die
                    </div>
                    <div className="text-sm font-bold text-foreground truncate">
                      {pipHeadline[rolledPip]}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-mono font-bold tabular-nums text-foreground">
                  {count} {count === 1 ? "PICK" : "PICKS"}
                </span>
              </div>

              {/* Dynamic 1..6 Card Grid */}
              <div className={`grid gap-3 ${gridClass}`}>
                {recommendedPicks.map((item, idx) => (
                  <RollResultCard
                    key={`pick-${item.id}-${rollCount}-${rolledPip}`}
                    item={item}
                    rankIdx={idx}
                    delayMs={idx * 70}
                    featuredSingle={count === 1}
                    onNavigate={onNavigate}
                    onClose={onClose}
                  />
                ))}
              </div>

              <div className="text-center pt-1">
                <Link
                  href="/browse"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-text)] transition-colors"
                >
                  <span>Browse Full Catalog</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer: Instant Roll Again */}
        <div className="sticky bottom-0 border-t border-[var(--border)] bg-[var(--surface-1)]/95 backdrop-blur-xl px-5 py-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={cooldown || phase === "spinning"}
            onClick={handleTriggerReroll}
            data-christmas-cta="true"
            className="christmas-special-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground disabled:opacity-55 text-sm font-bold cursor-pointer disabled:cursor-not-allowed transition-opacity hover:opacity-95"
          >
            <Dices className="h-4 w-4" />
            <span>{phase === "spinning" ? "Rolling…" : "Roll Again (1–6 Picks)"}</span>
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
export function GlobalDiceRollModal({ initialOpen = false }: { initialOpen?: boolean } = {}) {
  const router = useRouter();
  const [open, setOpen] = useState(initialOpen);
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
        .select(
          "id,slug,title,cover_url,type,status,rating_average,chapter_count,series_genres(genres(slug))"
        )
        .eq("is_hidden", false)
        .limit(40);
      if (data && data.length > 0) {
        const shuffled = [...data].sort(() => Math.random() - 0.5);
        const firstChapters = await Promise.all(
          shuffled.slice(0, 20).map(async (s) => {
            const { data: ch } = await supabase
              .from("chapters")
              .select("slug,chapter_number,scanlation_group")
              .eq("series_id", s.id)
              .eq("status", "published")
              .order("chapter_number", { ascending: true })
              .limit(1);
            return [s.id, ch?.[0] ? getCleanChapterSlug(ch[0]) : undefined] as const;
          })
        );
        const firstMap = new Map(firstChapters);
        setPool(
          shuffled.map((s: any) => {
            const genreSlugs = Array.isArray(s.series_genres)
              ? s.series_genres
                  .map((sg: any) => sg?.genres?.slug)
                  .filter((slug: unknown): slug is string => typeof slug === "string")
              : ["action", "fantasy"];
            return {
              id: s.id,
              slug: s.slug,
              title: s.title,
              cover_url: s.cover_url,
              type: s.type,
              status: s.status,
              rating_average: s.rating_average,
              chapter_count: s.chapter_count,
              genreSlugs: genreSlugs.length > 0 ? genreSlugs : ["action", "fantasy"],
              firstChapterSlug: firstMap.get(s.id),
            };
          })
        );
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
    if (initialOpen) {
      loadPool();
    }
    const handleOpen = () => {
      loadPool();
      setOpen(true);
    };
    window.addEventListener("open-dice-roll", handleOpen);
    return () => window.removeEventListener("open-dice-roll", handleOpen);
  }, [loadPool, initialOpen]);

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
