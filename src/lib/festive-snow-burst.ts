"use client";

/**
 * Emits a lightweight WAAPI (transform + opacity only) snow-crystal burst
 * on successful actions or special CTA clicks when a Christmas theme is active.
 * Respects reduced-motion preferences and causes zero React re-renders.
 */
export function isChristmasEffectsActive(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  const root = document.documentElement;
  const theme = root.getAttribute("data-color-theme") || "";
  if (!theme.startsWith("christmas-")) return false;
  if (root.getAttribute("data-reduced-motion") === "true") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return false;
  try {
    const raw = window.localStorage.getItem("readerSettings");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.snowfallEnabled === false || parsed?.reducedMotion === true) {
        return false;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return true;
}

export function emitFestiveSnowBurst(
  origin?: HTMLElement | { x: number; y: number } | null,
  count = 9
): void {
  if (!isChristmasEffectsActive()) return;

  let cx = window.innerWidth / 2;
  let cy = window.innerHeight / 3;
  if (origin && "getBoundingClientRect" in origin) {
    const rect = origin.getBoundingClientRect();
    cx = rect.left + rect.width / 2;
    cy = rect.top + Math.min(12, rect.height / 3);
  } else if (origin && typeof origin.x === "number" && typeof origin.y === "number") {
    cx = origin.x;
    cy = origin.y;
  }

  const isIvory = document.documentElement.getAttribute("data-color-theme") === "christmas-ivory";
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText =
    "position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:9999;overflow:visible;";
  document.body.appendChild(host);

  const animations: Animation[] = [];
  for (let i = 0; i < count; i++) {
    const p = document.createElement("span");
    const angle = (Math.PI * 2 * i) / count + (i % 2 === 0 ? -0.18 : 0.18);
    const dist = 22 + (i % 4) * 11;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - 14;
    const size = i % 3 === 0 ? 7 : 5;
    const isGold = i % 3 === 1;
    const color = isGold
      ? isIvory
        ? "#9A6B16"
        : "#D9B674"
      : isIvory
        ? "#2C6E91"
        : "#F7F0E2";

    p.style.cssText = `position:fixed;left:${cx}px;top:${cy}px;width:${size}px;height:${size}px;margin-left:${-size / 2}px;margin-top:${-size / 2}px;border-radius:${i % 2 === 0 ? "1px" : "9999px"};background:${color};pointer-events:none;`;
    host.appendChild(p);

    if (typeof p.animate === "function") {
      animations.push(
        p.animate(
          [
            { opacity: 0.95, transform: "translate3d(0,0,0) scale(0.6) rotate(0deg)" },
            {
              opacity: 0.9,
              transform: `translate3d(${(dx * 0.65).toFixed(1)}px, ${(dy * 0.65).toFixed(1)}px, 0) scale(1.05) rotate(95deg)`,
              offset: 0.45,
            },
            {
              opacity: 0,
              transform: `translate3d(${dx.toFixed(1)}px, ${(dy + 22).toFixed(1)}px, 0) scale(0.35) rotate(190deg)`,
            },
          ],
          {
            duration: 680 + (i % 3) * 90,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "forwards",
          }
        )
      );
    }
  }

  const cleanup = () => {
    host.remove();
  };
  if (animations.length > 0) {
    Promise.allSettled(animations.map((a) => a.finished)).then(cleanup);
  } else {
    window.setTimeout(cleanup, 780);
  }
}
