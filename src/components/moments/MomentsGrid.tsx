"use client";

import Link from "next/link";
import { useState } from "react";
import { BookOpen, ExternalLink, Flag, Heart, Loader2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  buildMomentDeepLink,
  deleteMoment,
  reportMoment,
  setMomentLike,
  type MomentRecord,
} from "@/lib/moments";

export interface MomentCardProps {
  moment: MomentRecord;
  /** Series slug used to resolve deep links when the row doesn't carry one. */
  seriesSlug?: string | null;
  showSeries?: boolean;
  onRemoved?: (id: string) => void;
}

export function MomentCard({
  moment,
  seriesSlug,
  showSeries = false,
  onRemoved,
}: MomentCardProps) {
  const { user } = useAuth();
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(moment.like_count || 0);
  const [liking, setLiking] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [removed, setRemoved] = useState(false);

  const isOwn =
    Boolean(moment.own) ||
    (Boolean(user?.id) && moment.user_id === user?.id) ||
    Boolean(moment.id.startsWith("demo-moment-capture-"));
  const slug = moment.series_slug || seriesSlug || "";
  const href = slug ? buildMomentDeepLink(moment, slug) : null;

  if (removed) return null;

  const toggleLike = async () => {
    if (!user?.id) {
      toast.error("Sign in to like Moments");
      return;
    }
    if (liking) return;
    const next = !liked;
    setLiked(next);
    setLikeCount((n) => Math.max(0, n + (next ? 1 : -1)));
    setLiking(true);
    try {
      await setMomentLike(moment.id, user.id, next);
    } catch (err: any) {
      setLiked(!next);
      setLikeCount((n) => Math.max(0, n + (next ? -1 : 1)));
      toast.error(err?.message || "Could not update this Moment");
    } finally {
      setLiking(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      window.setTimeout(() => setConfirmingDelete(false), 3200);
      return;
    }
    setDeleting(true);
    try {
      await deleteMoment(moment);
      setRemoved(true);
      onRemoved?.(moment.id);
      toast.success("Moment removed");
    } catch (err: any) {
      toast.error(err?.message || "Could not delete this Moment");
    } finally {
      setDeleting(false);
    }
  };

  const handleReport = async () => {
    if (reporting) return;
    if (!user?.id) {
      toast.error("Sign in to report Moments");
      return;
    }
    if (moment.demo || moment.id.startsWith("demo-moment-")) {
      toast.info("Reports are unavailable in demo mode.");
      return;
    }
    setReporting(true);
    try {
      await reportMoment(moment.id, user.id);
      toast.success("Thanks — this Moment was reported for review.");
    } catch (err: any) {
      toast.error(err?.message || "Could not report this Moment");
    } finally {
      setReporting(false);
    }
  };

  const image = (
    <div className="relative overflow-hidden rounded-xl bg-black/40">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={moment.media_url}
        alt={moment.caption || "Reader captured Moment"}
        loading="eager"
        decoding="async"
        className="block w-full h-auto max-h-[520px] object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        style={{ aspectRatio: `${Math.max(1, moment.width)} / ${Math.max(1, moment.height)}` }}
      />
      {href && (
        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 text-[10px] font-mono text-white/90 opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100">
          <ExternalLink className="h-3 w-3" />
          Read panel
        </span>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 to-transparent" />
      <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between gap-2">
        <span className="truncate text-[11px] font-mono text-white/85">
          {moment.page_number ? `Page ${moment.page_number}` : "Panel"}
          {typeof moment.page_offset === "number"
            ? ` · ${Math.round(moment.page_offset * 100)}%`
            : ""}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void toggleLike();
          }}
          disabled={liking}
          aria-label={liked ? "Unlike Moment" : "Like Moment"}
          className={`pointer-events-auto inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-bold backdrop-blur-md transition-colors cursor-pointer ${
            liked
              ? "border-rose-400/60 bg-rose-500/30 text-rose-100"
              : "border-white/15 bg-black/60 text-white/85 hover:border-white/30 hover:bg-black/80"
          }`}
        >
          <Heart className={`h-3 w-3 ${liked ? "fill-current" : ""}`} />
          <span className="tabular-nums">{likeCount}</span>
        </button>
      </div>
    </div>
  );

  return (
    <article className="mb-3 break-inside-avoid overflow-hidden rounded-2xl border border-white/10 bg-[#121218] p-2 shadow-lg shadow-black/20 transition-colors hover:border-purple-500/40">
      {href ? (
        <Link href={href} className="group block" scroll={false}>
          {image}
        </Link>
      ) : (
        <div className="group block">{image}</div>
      )}

      <div className="mt-2 space-y-1.5 px-1 pb-1">
        {moment.caption && (
          <p className="line-clamp-2 text-xs leading-relaxed text-neutral-200">
            {moment.caption}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400">
          <div className="min-w-0">
            {showSeries && moment.series_title && (
              <div className="truncate font-semibold text-neutral-200">
                {slug ? (
                  <Link
                    href={`/title/${encodeURIComponent(slug)}`}
                    className="hover:text-purple-300 transition-colors"
                  >
                    {moment.series_title}
                  </Link>
                ) : (
                  moment.series_title
                )}
              </div>
            )}
            <div className="flex items-center gap-1.5 truncate">
              <span className="truncate font-medium text-neutral-300">
                {moment.username ? `@${moment.username.replace(/^@/, "")}` : "Reader"}
              </span>
              {moment.chapter_number != null && (
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-neutral-500">
                  <BookOpen className="h-3 w-3" />
                  Ch. {moment.chapter_number}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void handleReport();
              }}
              disabled={reporting}
              aria-label="Report Moment"
              title="Report Moment"
              className="grid h-7 w-7 place-items-center rounded-lg text-neutral-500 transition-colors hover:bg-white/10 hover:text-amber-300 cursor-pointer disabled:opacity-50"
            >
              {reporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Flag className="h-3.5 w-3.5" />
              )}
            </button>
            {isOwn && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void handleDelete();
                }}
                disabled={deleting}
                aria-label="Remove Moment"
                title={confirmingDelete ? "Click again to remove" : "Remove Moment"}
                className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[10px] font-bold transition-colors cursor-pointer ${
                  confirmingDelete
                    ? "bg-rose-600 text-white"
                    : "text-neutral-500 hover:bg-rose-500/15 hover:text-rose-300"
                }`}
              >
                {deleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                {confirmingDelete && <span>Confirm</span>}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function MomentChip({
  moment,
  seriesSlug,
  className = "",
}: {
  moment?: MomentRecord | null;
  seriesSlug?: string | null;
  className?: string;
}) {
  if (!moment) return null;
  const slug = moment.series_slug || seriesSlug || "";
  if (!slug) return null;
  const href = buildMomentDeepLink(moment, slug);
  if (!href) return null;
  const label = moment.series_title || moment.series_slug || "Series";
  return (
    <Link
      href={href}
      className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border border-purple-500/25 bg-purple-500/10 px-2 py-1 text-[10px] font-semibold text-purple-200 transition-colors hover:border-purple-400/50 hover:bg-purple-500/20 sm:text-[11px] ${className}`}
    >
      <Sparkles className="h-3 w-3 shrink-0" />
      <span className="shrink-0 font-mono uppercase tracking-wide text-purple-300/80">
        moment
      </span>
      <span className="truncate">
        {label}
        {moment.chapter_number != null ? ` · Ch. ${moment.chapter_number}` : ""}
      </span>
    </Link>
  );
}

export function MomentsMasonry({
  moments,
  seriesSlug,
  showSeries = false,
  onRemoved,
}: {
  moments: MomentRecord[];
  seriesSlug?: string | null;
  showSeries?: boolean;
  onRemoved?: (id: string) => void;
}) {
  return (
    <div className="columns-2 gap-3 sm:columns-3 xl:columns-4">
      {moments.map((m) => (
        <MomentCard
          key={m.id}
          moment={m}
          seriesSlug={seriesSlug}
          showSeries={showSeries}
          onRemoved={onRemoved}
        />
      ))}
    </div>
  );
}
