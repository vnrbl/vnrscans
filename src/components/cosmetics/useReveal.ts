import { useEffect, useRef } from "react";

const strokes: Record<string, string> = {
  trace: "scaleX(.04) translateY(2px)",
  glide: "translateX(-20px) rotate(-8deg)",
  sway: "rotate(14deg)",
  spark: "scale(.4) rotate(20deg)",
  rise: "translateY(18px) scaleY(.55)",
  turn: "rotateY(82deg)",
  orbit: "rotate(-32deg) scale(.61)",
  bloom: "scale(.38) translateY(9px)",
  unfold: "scaleX(.2) rotateX(60deg)",
  settle: "translateY(-16px)",
  lift: "translateY(10px) scale(.76)",
  strike: "translate(-14px,-14px) rotate(-18deg)",
  tide: "translate(12px,8px) skewX(-15deg)",
  coil: "rotate(-25deg) translateY(9px)",
  split: "scale(1.38,.4)",
  fracture: "translate(-6px,9px) rotate(-12deg)",
  implosion: "scale(1.65) rotate(12deg)",
  ascend: "translateY(22px) scale(.68)",
  cross: "translateX(22px) rotate(14deg)",
  engrave: "scaleY(.05) rotateX(30deg)",
  drape: "translateY(-10px) scaleY(.25)",
  summon: "translateY(16px) scaleX(.1)",
  kindle: "scale(.7,.12) translateY(15px)",
};

export function useReveal(signature: string, identity: string, disabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.IntersectionObserver) return;

    const saveData = Boolean(
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
    );
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const animations: Animation[] = [];
    let visible = true;
    let playedEntrance = false;

    const stop = () => animations.splice(0).forEach((a) => a.cancel());

    const syncState = () => {
      const reduced =
        saveData || reduce.matches || document.documentElement.dataset.reducedMotion === "true";
      el.toggleAttribute("data-offscreen", !visible || document.hidden || reduced);

      if (disabled || !identity || reduced) {
        stop();
        return;
      }
      if (!visible || document.hidden) return;
      if (playedEntrance) return;
      playedEntrance = true;

      const seed = Array.from(identity).reduce((a, b) => a + b.charCodeAt(0), 0);
      const start = strokes[signature] || strokes.engrave;
      const duration = 560 + (seed % 260);
      const targets = el.querySelectorAll<HTMLElement>(
        ":scope > .folio-fittings > img,:scope > :not(.folio-fittings) .folio-face > img,:scope > :not(.folio-fittings) :is(.folio-tag,.folio-title,.folio-pins,.folio-plate,.folio-letter[data-font])",
      );
      targets.forEach((target, i) => {
        const isCrest = target.matches(".folio-crown,.folio-end,.folio-face > img");
        animations.push(
          target.animate(
            [
              { opacity: 0, transform: isCrest ? start : "scale(.86) translateY(4px)" },
              { opacity: 1, transform: "none" },
            ],
            {
              duration,
              delay: i * 38,
              easing: "cubic-bezier(.2,.72,.25,1)",
              fill: "backwards",
            },
          ),
        );
      });
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncState();
    });
    observer.observe(el);

    const prefs = new MutationObserver(syncState);
    prefs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-reduced-motion"],
    });
    reduce.addEventListener("change", syncState);
    document.addEventListener("visibilitychange", syncState);

    return () => {
      observer.disconnect();
      prefs.disconnect();
      reduce.removeEventListener("change", syncState);
      document.removeEventListener("visibilitychange", syncState);
      el.removeAttribute("data-offscreen");
      stop();
    };
  }, [signature, identity, disabled]);
  return ref;
}
