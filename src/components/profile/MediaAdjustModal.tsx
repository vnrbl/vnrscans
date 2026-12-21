"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Move,
  RotateCcw,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { resolveProfileAvatarMedia } from "@/lib/avatar-upload";
import type { AvatarShape, MediaFraming } from "@/lib/roles-store";
import { Button } from "@/components/ui/button";

interface MediaAdjustModalProps {
  open: boolean;
  mode: "avatar" | "cover";
  src: string;
  isVideo?: boolean;
  initialFrame: MediaFraming;
  avatarShape?: AvatarShape;
  onClose: () => void;
  onApply: (frame: MediaFraming, shape?: AvatarShape) => void;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function MediaAdjustModal({
  open,
  mode,
  src,
  isVideo: isVideoProp,
  initialFrame,
  avatarShape = "rounded",
  onClose,
  onApply,
}: MediaAdjustModalProps) {
  const [frame, setFrame] = useState<MediaFraming>({
    x: initialFrame.x ?? 50,
    y: initialFrame.y ?? (mode === "cover" ? 25 : 50),
    zoom: initialFrame.zoom ?? 1,
    dim: initialFrame.dim ?? (mode === "cover" ? 22 : 0),
  });
  const [shape, setShape] = useState<AvatarShape>(avatarShape);
  const [dragging, setDragging] = useState(false);
  const [resolved, setResolved] = useState<{ src: string; isVideo: boolean }>({
    src: "",
    isVideo: Boolean(isVideoProp),
  });
  const dragStartRef = useRef<{ px: number; py: number; fx: number; fy: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setFrame({
      x: initialFrame.x ?? 50,
      y: initialFrame.y ?? (mode === "cover" ? 25 : 50),
      zoom: initialFrame.zoom ?? 1,
      dim: initialFrame.dim ?? (mode === "cover" ? 22 : 0),
    });
    setShape(avatarShape);
  }, [open, initialFrame, avatarShape, mode]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let revoke: (() => void) | undefined;

    if (!src || src.startsWith("linear-gradient")) {
      setResolved({ src, isVideo: false });
      return;
    }

    if (src.startsWith("idb://") && mode === "avatar") {
      resolveProfileAvatarMedia(src).then((res) => {
        if (cancelled) {
          res.revoke?.();
          return;
        }
        revoke = res.revoke;
        setResolved({ src: res.src, isVideo: res.isVideo });
      });
    } else {
      setResolved({ src, isVideo: Boolean(isVideoProp) });
    }

    return () => {
      cancelled = true;
      revoke?.();
    };
  }, [open, src, isVideoProp, mode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isGradient = src.startsWith("linear-gradient");

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isGradient) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      px: e.clientX,
      py: e.clientY,
      fx: frame.x,
      fy: frame.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = e.clientX - dragStartRef.current.px;
    const dy = e.clientY - dragStartRef.current.py;
    const sensitivity = Math.max(0.55, 1.3 / Math.max(1, frame.zoom));
    const nextX = clamp(
      Math.round((dragStartRef.current.fx - (dx / Math.max(1, rect.width)) * 100 * sensitivity) * 10) / 10,
      0,
      100
    );
    const nextY = clamp(
      Math.round((dragStartRef.current.fy - (dy / Math.max(1, rect.height)) * 100 * sensitivity) * 10) / 10,
      0,
      100
    );
    setFrame((prev) => ({ ...prev, x: nextX, y: nextY }));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isGradient) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setFrame((prev) => ({
      ...prev,
      zoom: clamp(Math.round((prev.zoom + delta) * 100) / 100, 1, 2.5),
    }));
  };

  const mediaStyle: React.CSSProperties = {
    objectPosition: `${frame.x}% ${frame.y}%`,
    transform: frame.zoom !== 1 ? `scale(${frame.zoom})` : undefined,
    transformOrigin: `${frame.x}% ${frame.y}%`,
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={onClose}
      data-lenis-prevent
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === "avatar" ? "Adjust profile picture" : "Adjust cover banner"}
        className="editorial-card w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-3xl border border-[var(--border-theme)] bg-[var(--surface-1)] p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
        data-lenis-prevent
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/15 text-primary">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-foreground leading-tight">
                {mode === "avatar" ? "Adjust Profile Picture" : "Adjust Cover Banner"}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Drag to reposition, scroll to zoom — works live on images, GIFs &amp; videos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close adjustment studio"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--border-theme)] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive Drag-to-Reposition Preview Canvas */}
        <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-[var(--border-theme)] bg-[var(--background)]/70 p-4 sm:p-5">
          <div
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className={`relative overflow-hidden border-2 border-primary/50 bg-[var(--surface-2)] shadow-xl select-none touch-none ${
              dragging ? "cursor-grabbing" : "cursor-grab"
            } ${
              mode === "avatar"
                ? `h-56 w-56 sm:h-60 sm:w-60 ${shape === "circle" ? "rounded-full" : "rounded-3xl"}`
                : "w-full aspect-[16/6] rounded-2xl"
            }`}
          >
            {isGradient ? (
              <div className="h-full w-full" style={{ backgroundImage: src }} />
            ) : resolved.isVideo && resolved.src ? (
              <video
                key={resolved.src}
                src={resolved.src}
                autoPlay
                loop
                muted
                playsInline
                draggable={false}
                className="h-full w-full object-cover pointer-events-none"
                style={mediaStyle}
              />
            ) : resolved.src ? (
              <img
                src={resolved.src}
                alt=""
                draggable={false}
                className="h-full w-full object-cover pointer-events-none"
                style={mediaStyle}
              />
            ) : null}

            {/* Cover Dim Scrim Preview */}
            {mode === "cover" && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundColor: `rgba(0, 0, 0, ${(frame.dim ?? 22) / 100})`,
                }}
              />
            )}

            {/* Rule-of-thirds / Crosshair Guide while dragging */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 transition-opacity duration-150 ${
                dragging ? "opacity-100" : "opacity-0"
              }`}
            >
              <div className="absolute inset-y-0 left-1/3 w-px bg-white/30" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-white/30" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/30" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/30" />
            </div>

            {/* Subtle Drag Badge */}
            <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-mono text-white backdrop-blur-sm">
              <Move className="h-3 w-3" />
              {Math.round(frame.x)}%, {Math.round(frame.y)}% • {frame.zoom.toFixed(2)}×
            </div>
          </div>

          {/* One-Click Focus Presets */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
            {[
              { label: "Top / Face", x: 50, y: 18 },
              { label: "Center", x: 50, y: 50 },
              { label: "Bottom", x: 50, y: 82 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setFrame((prev) => ({ ...prev, x: p.x, y: p.y }))}
                className="rounded-full border border-[var(--border-theme)] bg-[var(--surface-2)] px-3 py-1 text-[11px] font-medium text-foreground hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                setFrame({
                  x: 50,
                  y: mode === "cover" ? 25 : 50,
                  zoom: 1,
                  dim: mode === "cover" ? 22 : 0,
                })
              }
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-theme)] bg-[var(--surface-2)] px-3 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
        </div>

        {/* Sliders */}
        <div className="space-y-4">
          {/* Zoom */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">Zoom</span>
              <span className="font-mono text-primary tabular-nums">{frame.zoom.toFixed(2)}×</span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setFrame((prev) => ({
                    ...prev,
                    zoom: clamp(Math.round((prev.zoom - 0.1) * 100) / 100, 1, 2.5),
                  }))
                }
                aria-label="Zoom out"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--border-theme)] bg-[var(--surface-2)] text-foreground hover:border-primary/50 cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.05}
                value={frame.zoom}
                onChange={(e) => setFrame((prev) => ({ ...prev, zoom: Number(e.target.value) }))}
                className="w-full accent-[var(--accent-primary)] cursor-pointer"
              />
              <button
                type="button"
                onClick={() =>
                  setFrame((prev) => ({
                    ...prev,
                    zoom: clamp(Math.round((prev.zoom + 0.1) * 100) / 100, 1, 2.5),
                  }))
                }
                aria-label="Zoom in"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--border-theme)] bg-[var(--surface-2)] text-foreground hover:border-primary/50 cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Horizontal & Vertical Fine Tune */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-muted-foreground">Horizontal (X)</span>
                <span className="font-mono text-foreground tabular-nums">{Math.round(frame.x)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={frame.x}
                onChange={(e) => setFrame((prev) => ({ ...prev, x: Number(e.target.value) }))}
                className="w-full accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-muted-foreground">Vertical (Y)</span>
                <span className="font-mono text-foreground tabular-nums">{Math.round(frame.y)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={frame.y}
                onChange={(e) => setFrame((prev) => ({ ...prev, y: Number(e.target.value) }))}
                className="w-full accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>
          </div>

          {/* Mode-Specific Control: Cover Dim or Avatar Shape */}
          {mode === "cover" ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-muted-foreground">Backdrop Dim Overlay</span>
                <span className="font-mono text-foreground tabular-nums">{frame.dim ?? 22}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={2}
                value={frame.dim ?? 22}
                onChange={(e) => setFrame((prev) => ({ ...prev, dim: Number(e.target.value) }))}
                className="w-full accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Avatar Frame Shape</span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "rounded", label: "Rounded Square" },
                    { id: "circle", label: "Circle" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setShape(opt.id)}
                    className={`rounded-xl border py-2 text-xs font-semibold transition-all cursor-pointer ${
                      shape === opt.id
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-[var(--border-theme)] bg-[var(--surface-2)] text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-theme)]">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="border-[var(--border-theme)] text-foreground"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => onApply(frame, mode === "avatar" ? shape : undefined)}
            className="bg-primary text-primary-foreground hover:opacity-95"
          >
            <Check className="mr-1.5 h-4 w-4" />
            Apply Adjustment
          </Button>
        </div>
      </div>
    </div>
  );
}
