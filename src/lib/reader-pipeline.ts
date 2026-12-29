import type { ReaderSettings } from "@/contexts/ReaderSettingsContext";
import { isSharedSampleImageUrl } from "@/lib/chapter-integrity";

export function buildReaderImageFilter(
  settings: Pick<
    ReaderSettings,
    "imageDim" | "imageWarmth" | "imageGrayscale" | "imageSaturation" | "imageContrast"
  >
): string {
  const parts: string[] = [];
  const dim = Math.max(0, Math.min(70, settings.imageDim || 0));
  const warmth = Math.max(0, Math.min(60, settings.imageWarmth || 0));
  const grayscale = Math.max(0, Math.min(100, settings.imageGrayscale || 0));
  const saturation = Math.max(0, Math.min(200, settings.imageSaturation ?? 100));
  const contrast = Math.max(50, Math.min(150, settings.imageContrast ?? 100));

  if (dim > 0) parts.push(`brightness(${(100 - dim) / 100})`);
  if (warmth > 0) parts.push(`sepia(${warmth / 100})`);
  if (grayscale > 0) parts.push(`grayscale(${grayscale / 100})`);
  if (saturation !== 100) parts.push(`saturate(${saturation / 100})`);
  if (contrast !== 100) parts.push(`contrast(${contrast / 100})`);

  return parts.length > 0 ? parts.join(" ") : "none";
}

export interface NetworkDeviceHints {
  saveData?: boolean;
  effectiveType?: string;
  deviceMemory?: number;
  lowPowerMode?: boolean;
  preloadMode?: "none" | "partial" | "full";
}

export function getRuntimeNetworkDeviceHints(
  opts?: Pick<NetworkDeviceHints, "lowPowerMode" | "preloadMode">
): NetworkDeviceHints {
  if (typeof navigator === "undefined") {
    return {
      lowPowerMode: Boolean(opts?.lowPowerMode),
      preloadMode: opts?.preloadMode ?? "partial",
    };
  }
  const nav = navigator as unknown as {
    connection?: { saveData?: boolean; effectiveType?: string };
    deviceMemory?: number;
  };
  return {
    saveData: Boolean(nav.connection?.saveData),
    effectiveType: nav.connection?.effectiveType,
    deviceMemory: typeof nav.deviceMemory === "number" ? nav.deviceMemory : undefined,
    lowPowerMode: Boolean(opts?.lowPowerMode),
    preloadMode: opts?.preloadMode ?? "partial",
  };
}

/**
 * Computes a bounded IntersectionObserver rootMargin for chapter panels.
 * Keeps mounted decoded bitmaps tight on constrained Android / Save-Data devices
 * while still preventing white flashes during normal desktop scrolling.
 */
export function computeReaderLookaheadMargin(hints: NetworkDeviceHints): string {
  const eff = hints.effectiveType;
  if (
    hints.saveData ||
    hints.lowPowerMode ||
    hints.preloadMode === "none" ||
    eff === "slow-2g" ||
    eff === "2g"
  ) {
    return "360px 0px 720px 0px";
  }
  if (eff === "3g" || (typeof hints.deviceMemory === "number" && hints.deviceMemory <= 4)) {
    return "540px 0px 1080px 0px";
  }
  return "840px 0px 1680px 0px";
}

/**
 * Bounded lookahead prefetch count ahead of the currently visible panel.
 */
export function computePanelPrefetchCount(hints: NetworkDeviceHints): number {
  const eff = hints.effectiveType;
  if (
    hints.saveData ||
    hints.lowPowerMode ||
    hints.preloadMode === "none" ||
    eff === "slow-2g" ||
    eff === "2g"
  ) {
    return 0;
  }
  if (eff === "3g" || (typeof hints.deviceMemory === "number" && hints.deviceMemory <= 2)) {
    return 1;
  }
  return hints.preloadMode === "full" ? 3 : 2;
}

/**
 * Builds a cache-busted retry URL for the EXACT same authorized panel URL.
 * Guarantees we NEVER substitute unrelated shared preview pages on failure.
 */
export function buildPanelRetryUrl(originalUrl: string, attempt: number, now = Date.now()): string {
  const clean = (originalUrl || "").trim();
  if (!clean) return "";
  const sep = clean.includes("?") ? "&" : "?";
  return `${clean}${sep}retry=${Math.max(1, attempt)}&t=${now}`;
}

/**
 * Guards against accidentally substituting a shared sample placeholder when retrying
 * a verified chapter's panel.
 */
export function isUnauthorizedSampleSubstitution(
  originalUrl: string,
  candidateUrl: string
): boolean {
  if (!originalUrl || !candidateUrl) return false;
  return !isSharedSampleImageUrl(originalUrl) && isSharedSampleImageUrl(candidateUrl);
}

/**
 * Computes the current panel index and intra-panel vertical offset (0..1) relative to
 * the top reading line so orientation, theme, or width changes can re-anchor cleanly.
 */
export function capturePanelAnchor(
  chapterId: string,
  anchorViewportOffsetPx = 56
): { pageIndex: number; pageOffsetRatio: number; scrollTop: number } | null {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  const scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
  const selector = `[data-stream-page="true"][data-stream-chapter-id="${CSS.escape(chapterId)}"]`;
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  if (nodes.length === 0) return null;

  let chosen: HTMLElement = nodes[0];
  let bestDist = Number.POSITIVE_INFINITY;

  for (const el of nodes) {
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) continue;
    // Prefer the panel currently spanning the anchor line
    if (rect.top <= anchorViewportOffsetPx && rect.bottom > anchorViewportOffsetPx) {
      chosen = el;
      bestDist = 0;
      break;
    }
    const dist = Math.abs(rect.top - anchorViewportOffsetPx);
    if (dist < bestDist) {
      bestDist = dist;
      chosen = el;
    }
  }

  const idx = parseInt(chosen.getAttribute("data-page-index") || "0", 10);
  const rect = chosen.getBoundingClientRect();
  const rawOffset =
    rect.height > 0 ? (anchorViewportOffsetPx - rect.top) / rect.height : 0;
  return {
    pageIndex: Number.isFinite(idx) && idx >= 0 ? idx : 0,
    pageOffsetRatio: Math.max(0, Math.min(0.99, Number(rawOffset.toFixed(4)))),
    scrollTop,
  };
}

/**
 * Waits for layout stabilization (optional font readiness capped at 160ms +
 * 2 animation frames where the target panel's vertical geometry stops shifting)
 * before restoring scroll position instantaneously without visible jump.
 */
export async function waitForLayoutStabilization(
  getTargetEl: () => HTMLElement | null,
  opts?: { signal?: AbortSignal; maxFrames?: number; fontTimeoutMs?: number }
): Promise<HTMLElement | null> {
  if (typeof window === "undefined") return null;
  const signal = opts?.signal;
  const maxFrames = opts?.maxFrames ?? 12;
  const fontTimeoutMs = opts?.fontTimeoutMs ?? 160;

  if (typeof document !== "undefined" && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready.catch(() => undefined),
      new Promise<void>((r) => setTimeout(r, fontTimeoutMs)),
    ]);
  }
  if (signal?.aborted) return null;

  const nextFrame = () =>
    new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => resolve());
    });

  let prevTop: number | null = null;
  let prevHeight: number | null = null;
  let stableStreak = 0;

  for (let frame = 0; frame < maxFrames; frame++) {
    await nextFrame();
    if (signal?.aborted) return null;
    const el = getTargetEl();
    if (!el) {
      stableStreak = 0;
      prevTop = null;
      prevHeight = null;
      continue;
    }
    const rect = el.getBoundingClientRect();
    const absTop = rect.top + (window.pageYOffset || document.documentElement.scrollTop || 0);
    if (
      prevTop !== null &&
      prevHeight !== null &&
      rect.height > 0 &&
      Math.abs(absTop - prevTop) <= 2 &&
      Math.abs(rect.height - prevHeight) <= 2
    ) {
      stableStreak++;
      if (stableStreak >= 2) {
        return el;
      }
    } else {
      stableStreak = 0;
    }
    prevTop = absTop;
    prevHeight = rect.height;
  }

  return getTargetEl();
}
