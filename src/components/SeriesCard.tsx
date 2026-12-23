import { memo } from "react";
import { Link } from "@/lib/router-compat";
import { Star } from "lucide-react";
import { TITLE_COVER_CLASS } from "@/components/titleCardStyles";
import { OptimizedImage } from "@/components/OptimizedImage";

type Series = {
  id: string;
  slug: string;
  title: string;
  cover_url: string | null;
  type: string;
  rating_average: number | null;
  status?: string | null;
  chapter_count?: number | null;
};

export const SeriesCard = memo(function SeriesCard({ s, rank }: { s: Series; rank?: number }) {
  const rating = s.rating_average ? Number(s.rating_average) : 0;
  const showFestiveRibbon = rank !== undefined && rank <= 10;

  return (
    <Link
      to="/title/$slug"
      params={{ slug: s.slug }}
      title={s.title}
      className="series-christmas-card group block rounded-lg overflow-hidden border border-[var(--border)] bg-[var(--surface-1)] transition-transform duration-200 ease-out hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-text)]"
    >
      <div className={`${TITLE_COVER_CLASS} relative overflow-hidden bg-[var(--surface-2)]`}>
        <OptimizedImage
          src={s.cover_url}
          alt={s.title}
          seriesId={s.id}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />

        {/* Miniature cranberry-and-gold bookmark ribbon on featured titles (Christmas themes only via CSS) */}
        {showFestiveRibbon && (
          <svg
            viewBox="0 0 18 26"
            width="15"
            height="22"
            fill="none"
            aria-hidden="true"
            className="xmas-card-ribbon pointer-events-none absolute top-0 left-9 z-10 hidden"
          >
            <path
              d="M1 0 H17 V24 L9 18.5 L1 24 Z"
              fill="#A52639"
              stroke="#D9B674"
              strokeWidth="1.1"
            />
            <circle cx="9" cy="9" r="2" fill="#D9B674" />
          </svg>
        )}

        {/* Subtle bottom scrim solely for rating legibility over artwork */}
        {rating > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/65 to-transparent"
          />
        )}

        {rank !== undefined && (
          <div className="theme-preserve-white absolute left-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-md bg-black/80 px-1.5 text-[11px] font-mono font-semibold text-white tabular-nums">
            #{rank}
          </div>
        )}

        <div className={rank !== undefined ? "absolute right-2 top-2" : "absolute left-2 top-2"}>
          <span className="xmas-card-badge theme-preserve-white inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white leading-none">
            <span aria-hidden="true" className="xmas-card-star hidden text-[#D9B674]">
              ✦
            </span>
            {s.type}
          </span>
        </div>

        {rating > 0 && (
          <div className="theme-preserve-white absolute right-2 bottom-2 flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-white tabular-nums">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
            {rating.toFixed(1)}
          </div>
        )}
      </div>

      <div className="p-2.5">
        <h3
          title={s.title}
          className="line-clamp-2 text-[13px] font-semibold leading-snug text-foreground group-hover:text-[var(--accent-text)] transition-colors duration-150 min-h-[2.25rem]"
          style={{ fontFamily: "var(--font-inter), Inter, sans-serif" }}
        >
          {s.title}
        </h3>
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)] tabular-nums">
          {s.chapter_count !== undefined && s.chapter_count !== null && s.chapter_count > 0 ? (
            <span>
              {s.chapter_count} {s.chapter_count === 1 ? "Ch" : "Chs"}
            </span>
          ) : (
            <span className="capitalize">{s.status || s.type}</span>
          )}
          {s.status && s.chapter_count && s.chapter_count > 0 ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="capitalize truncate">{s.status}</span>
            </>
          ) : null}
        </div>
      </div>
    </Link>
  );
});

export function SeriesCardSkeleton() {
  return (
    <div className="series-christmas-card rounded-lg overflow-hidden border border-[var(--border)] bg-[var(--surface-1)]">
      <div className={`${TITLE_COVER_CLASS} bg-[var(--surface-2)] animate-pulse`} />
      <div className="p-2.5 space-y-2">
        <div className="h-3.5 w-3/4 rounded bg-[var(--surface-2)] animate-pulse" />
        <div className="h-2.5 w-1/3 rounded bg-[var(--surface-2)] animate-pulse" />
      </div>
    </div>
  );
}
