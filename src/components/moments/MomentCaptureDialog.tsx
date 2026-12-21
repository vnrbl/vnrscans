"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import {
  captureMomentImage,
  createMomentFromPageCapture,
  type MomentRecord,
} from "@/lib/moments";

export interface MomentCaptureDialogProps {
  imageUrl: string;
  offsetRatio: number;
  seriesId: string;
  seriesSlug: string;
  seriesTitle: string;
  chapterId: string;
  chapterNumber: number;
  chapterSlug: string;
  pageNumber: number;
  onClose: () => void;
  onSaved?: (moment: MomentRecord) => void;
}

export function MomentCaptureDialog({
  imageUrl,
  offsetRatio,
  seriesId,
  seriesSlug,
  seriesTitle,
  chapterId,
  chapterNumber,
  chapterSlug,
  pageNumber,
  onClose,
  onSaved,
}: MomentCaptureDialogProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [attachComment, setAttachComment] = useState(false);
  const [preview, setPreview] = useState<{
    url: string;
    blob: Blob;
    width: number;
    height: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [retryTick, setRetryTick] = useState(0);
  const [caption, setCaption] = useState("");
  const [saving, setSaving] = useState(false);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });

    captureMomentImage(imageUrl, offsetRatio)
      .then((captured) => {
        if (cancelled) return;
        const url = URL.createObjectURL(captured.blob);
        previewUrlRef.current = url;
        setPreview({ ...captured, url });
        setLoading(false);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setError(err?.message || "Couldn't capture this panel. Try holding again.");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [imageUrl, offsetRatio, retryTick]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const handleSave = async () => {
    if (!user?.id) {
      toast.error("Sign in to capture Moments");
      onClose();
      return;
    }
    if (!preview || saving) return;
    setSaving(true);
    try {
      const result = await createMomentFromPageCapture({
        imageUrl,
        offsetRatio,
        seriesId,
        seriesSlug,
        seriesTitle,
        chapterId,
        chapterNumber,
        chapterSlug,
        pageNumber,
        userId: user.id,
        caption,
        captured: {
          blob: preview.blob,
          width: preview.width,
          height: preview.height,
        },
      });
      let commentStatus: "none" | "posted" | "failed" = "none";
      if (
        attachComment &&
        !result.demo &&
        isSupabaseConfigured() &&
        !result.moment.id.startsWith("demo-moment-")
      ) {
        const content =
          (caption || "").trim().slice(0, 2000) ||
          `Captured a Moment from page ${pageNumber}.`;
        const { error: commentError } = await (supabase.from("comments") as any).insert({
          user_id: user.id,
          series_id: seriesId || null,
          chapter_id: chapterId || null,
          content,
          moment_id: result.moment.id,
        });
        if (commentError) {
          commentStatus = "failed";
        } else {
          commentStatus = "posted";
          qc.invalidateQueries({ queryKey: ["chapter-comments", chapterId] });
        }
      }
      toast.success(
        result.demo ? "Moment captured (demo mode)" : "Moment captured!",
        {
          description:
            commentStatus === "posted"
              ? "It's now available in this series' Moments tab and as a chapter comment."
              : commentStatus === "failed"
                ? "Moment saved, but the chapter comment could not be posted."
                : "It's now available in this series' Moments tab.",
        }
      );
      onSaved?.(result.moment);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Could not save this Moment");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Capture Moment"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/12 bg-[#14141a] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl border border-purple-500/35 bg-purple-500/15 text-purple-200">
              <Camera className="h-4 w-4" />
            </span>
            <div>
              <div className="text-sm font-bold text-white">Capture Moment</div>
              <div className="text-[11px] text-neutral-400">
                {seriesTitle} · Ch. {chapterNumber} · Page {pageNumber}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close capture dialog"
            className="grid h-8 w-8 place-items-center rounded-lg text-neutral-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div className="relative flex max-h-[46vh] min-h-[200px] items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/60">
            {loading ? (
              <div className="flex flex-col items-center gap-2 py-12 text-neutral-300">
                <Loader2 className="h-6 w-6 animate-spin text-purple-300" />
                <span className="text-xs">Cropping panel…</span>
              </div>
            ) : error ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <p className="text-xs font-medium text-rose-200">{error}</p>
                <button
                  type="button"
                  onClick={() => setRetryTick((n) => n + 1)}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/[0.12] cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Try again
                </button>
              </div>
            ) : preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview.url}
                alt={`Captured panel from Chapter ${chapterNumber} Page ${pageNumber}`}
                className="block max-h-[46vh] w-auto max-w-full object-contain"
              />
            ) : null}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500">
            <span>Anchor: {Math.round(Math.max(0, Math.min(1, offsetRatio)) * 100)}% down page</span>
            <span className="inline-flex items-center gap-1 text-purple-300">
              <Sparkles className="h-3 w-3" />
              Panel Moment
            </span>
          </div>

          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={280}
            rows={2}
            placeholder="Add a caption (optional)"
            className="w-full resize-none rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-neutral-500 outline-none transition-colors focus:border-purple-500/60"
          />

          {isSupabaseConfigured() &&
            !seriesId.startsWith("demo") &&
            Boolean(seriesId) &&
            Boolean(chapterId) && (
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-neutral-300 select-none">
                <input
                  type="checkbox"
                  checked={attachComment}
                  onChange={(e) => setAttachComment(e.target.checked)}
                  className="rounded border-white/20"
                />
                Also post as a chapter comment
              </label>
            )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-neutral-500">{caption.length}/280</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-neutral-300 transition-colors hover:bg-white/[0.1] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || loading || !preview}
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-bold text-white shadow transition-colors hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                {saving ? "Saving..." : "Save Moment"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
