"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { isReaderLayoutPath } from "@/lib/layout";

const GARLAND_LIGHTS = Array.from({ length: 28 }).map((_, i) => {
  const colors = ["#fbbf24", "#f43f5e", "#34d399", "#bae6fd"];
  return {
    id: i,
    color: colors[i % colors.length],
    delay: `${(i % 7) * 0.45}s`,
    duration: `${2.2 + (i % 4) * 0.65}s`,
  };
});

/**
 * Pre-renders a sharp, faceted 6-pointed crystalline glacier snowflake sprite
 * modeled on translucent dendritic ice crystals (ice-blue + specular white core).
 */
function createGlacierCrystalSprite(variant: number, size = 84): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const cx = size / 2;
  const cy = size / 2;
  const armLen = size * 0.42;

  ctx.save();
  ctx.translate(cx, cy);

  // Outer crystalline ice glow
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, armLen * 1.15);
  glow.addColorStop(0, "rgba(224, 242, 254, 0.55)");
  glow.addColorStop(0.5, "rgba(56, 189, 248, 0.16)");
  glow.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, armLen * 1.15, 0, Math.PI * 2);
  ctx.fill();

  const drawBarb = (baseY: number, barbLen: number, barbWidth: number, side: number) => {
    ctx.save();
    ctx.translate(0, baseY);
    ctx.rotate(side * (variant === 1 ? 0.58 : variant === 2 ? 0.72 : 0.64));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-barbWidth, -barbLen * 0.35);
    ctx.lineTo(0, -barbLen);
    ctx.lineTo(barbWidth, -barbLen * 0.35);
    ctx.closePath();

    const grad = ctx.createLinearGradient(-barbWidth, 0, barbWidth, -barbLen);
    grad.addColorStop(0, "rgba(2, 132, 199, 0.78)");
    grad.addColorStop(0.5, "rgba(224, 242, 254, 0.94)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0.98)");
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = "rgba(125, 211, 252, 0.95)";
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Specular spine ridge
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -barbLen * 0.95);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = 0.65;
    ctx.stroke();
    ctx.restore();
  };

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);

    // Main faceted glacial spear arm
    const w = variant === 2 ? 2.6 : 2.1;
    ctx.beginPath();
    ctx.moveTo(0, -armLen * 0.08);
    ctx.lineTo(-w, -armLen * 0.38);
    ctx.lineTo(-w * 0.65, -armLen * 0.76);
    ctx.lineTo(0, -armLen);
    ctx.lineTo(w * 0.65, -armLen * 0.76);
    ctx.lineTo(w, -armLen * 0.38);
    ctx.closePath();

    const armGrad = ctx.createLinearGradient(-w, 0, w, -armLen);
    armGrad.addColorStop(0, "rgba(14, 165, 233, 0.75)");
    armGrad.addColorStop(0.45, "rgba(186, 230, 253, 0.92)");
    armGrad.addColorStop(1, "rgba(255, 255, 255, 1)");
    ctx.fillStyle = armGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.9)";
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Jagged multi-tiered glacial barbs (matching dendritic ice crystal silhouette)
    drawBarb(-armLen * 0.32, armLen * (variant === 0 ? 0.34 : 0.28), 1.8, -1);
    drawBarb(-armLen * 0.32, armLen * (variant === 0 ? 0.34 : 0.28), 1.8, 1);

    drawBarb(-armLen * 0.56, armLen * (variant === 1 ? 0.28 : 0.24), 1.5, -1);
    drawBarb(-armLen * 0.56, armLen * (variant === 1 ? 0.28 : 0.24), 1.5, 1);

    drawBarb(-armLen * 0.76, armLen * 0.16, 1.1, -1);
    drawBarb(-armLen * 0.76, armLen * 0.16, 1.1, 1);

    // Extra fine crystal spur on variant 0 & 2
    if (variant !== 1) {
      drawBarb(-armLen * 0.18, armLen * 0.16, 1.1, -1);
      drawBarb(-armLen * 0.18, armLen * 0.16, 1.1, 1);
    }

    // Center white highlight vein
    ctx.beginPath();
    ctx.moveTo(0, -armLen * 0.08);
    ctx.lineTo(0, -armLen * 0.96);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.restore();
  }

  // Faceted hexagonal center ice core
  const coreR = size * 0.068;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    const px = Math.cos(a) * coreR;
    const py = Math.sin(a) * coreR;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const coreGrad = ctx.createRadialGradient(0, 0, 0.5, 0, 0, coreR);
  coreGrad.addColorStop(0, "#ffffff");
  coreGrad.addColorStop(0.65, "#bae6fd");
  coreGrad.addColorStop(1, "#0284c7");
  ctx.fillStyle = coreGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.restore();
  return canvas;
}

/**
 * Luxury dark-winter Christmas overlay:
 * - Delicate top twinkling champagne-gold, crimson, emerald & ice-blue fairy-light hairline
 * - Soft pine/crimson/glacier-blue corner aurora wash
 * - 60fps faceted crystalline glacier snowflake fall (offscreen pre-rendered sprites)
 */
export function ChristmasThemeOverlay({
  snowfall = true,
}: {
  snowfall?: boolean;
} = {}) {
  const { settings } = useReaderSettings();
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const isChristmas =
    !/^\/(profile|user|vip|admin\/cosmetics)(?:\/|$)/.test(pathname||"") &&
    settings.themeMode !== "system" && settings.colorTheme === "christmas-noir";
  const isReader = isReaderLayoutPath(pathname);
  const showSnow =
    snowfall &&
    isChristmas &&
    settings.snowfallEnabled !== false &&
    !settings.reducedMotion;

  useEffect(() => {
    if (!showSnow) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Pre-render 3 distinct sharp glacier-crystal snowflake sprites
    const sprites = [
      createGlacierCrystalSprite(0, 84),
      createGlacierCrystalSprite(1, 84),
      createGlacierCrystalSprite(2, 84),
    ];

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const isCoarse = window.matchMedia("(pointer: coarse)").matches;
    const flakeCount = isReader ? 8 : isCoarse ? 14 : width < 640 ? 16 : 24;
    const flakes = Array.from({ length: flakeCount }).map((_, idx) => {
      const depth = Math.random(); // 0 far, 1 near
      const baseSize = isReader
        ? 10 + depth * 12
        : width < 640
          ? 11 + depth * 15
          : 12 + depth * 22;
      return {
        spriteIdx: idx % sprites.length,
        x: Math.random() * width,
        y: Math.random() * height,
        size: baseSize,
        speedY: 0.42 + depth * 0.92,
        swayAmp: 0.35 + depth * 0.85,
        swayPhase: Math.random() * Math.PI * 2,
        swayFreq: 0.007 + Math.random() * 0.011,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.003 + depth * 0.009),
        shimmerPhase: Math.random() * Math.PI * 2,
        baseOpacity: isReader ? 0.25 + depth * 0.28 : 0.42 + depth * 0.46,
      };
    });

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", onResize, { passive: true });

    let rafId = 0;
    let lastFrame = 0;
    // Snow doesn't need 60/120fps; capping to ~30fps halves main-thread and
    // compositing work while scrolling so Lenis stays frame-perfect.
    const FRAME_MS = 33;
    const draw = (time: number) => {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(draw);
        return;
      }
      if (time - lastFrame < FRAME_MS) {
        rafId = window.requestAnimationFrame(draw);
        return;
      }
      const step = lastFrame === 0 ? 1 : Math.min(2.5, (time - lastFrame) / 16.67);
      lastFrame = time;
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.speedY * step;
        f.swayPhase += f.swayFreq * step;
        f.x += Math.sin(f.swayPhase) * f.swayAmp * step;
        f.rotation += f.rotSpeed * step;
        f.shimmerPhase += 0.02 * step;

        if (f.y > height + f.size) {
          f.y = -f.size;
          f.x = Math.random() * width;
        }
        if (f.x > width + f.size) f.x = -f.size;
        if (f.x < -f.size) f.x = width + f.size;

        const twinkle = 0.82 + 0.18 * Math.sin(f.shimmerPhase);
        const half = f.size / 2;

        ctx.save();
        ctx.globalAlpha = Math.max(0.15, Math.min(0.95, f.baseOpacity * twinkle));
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rotation);
        ctx.drawImage(sprites[f.spriteIdx], -half, -half, f.size, f.size);
        ctx.restore();
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
    };
  }, [showSnow, isReader]);

  if (!isChristmas) return null;

  return (
    <>
      {/* Zero-blur GPU-friendly winter aurora glow behind UI */}
      <div
        aria-hidden="true"
        data-holiday-art="" className="pointer-events-none fixed inset-0 z-[1] overflow-hidden"
        style={{
          background:
            "radial-gradient(circle 340px at 8% 0%, rgba(5, 150, 105, 0.16), transparent 72%), radial-gradient(circle 380px at 92% 4%, rgba(225, 29, 72, 0.15), transparent 72%), radial-gradient(circle 420px at 46% 96%, rgba(56, 189, 248, 0.10), transparent 75%)",
          transform: "translateZ(0)",
        }}
      />

      {/* Delicate top twinkling fairy-light hairline garland */}
      {!isReader && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-4 overflow-hidden flex items-start justify-around"
        >
          <div className="absolute inset-x-0 top-[2px] h-px bg-gradient-to-r from-emerald-500/35 via-sky-300/45 to-rose-500/35" />
          {GARLAND_LIGHTS.map((light) => (
            <span
              key={light.id}
              className="christmas-garland-bulb relative top-[1px] block h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: light.color,
                boxShadow: `0 0 8px ${light.color}, 0 0 14px ${light.color}80`,
                animationDelay: light.delay,
                animationDuration: light.duration,
              }}
            />
          ))}
        </div>
      )}

      {/* 60fps faceted crystalline glacier snowflake fall */}
      {showSnow && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={{ transform: "translateZ(0)", willChange: "transform" }}
          data-holiday-art="" className="pointer-events-none fixed inset-0 z-[45] h-full w-full"
        />
      )}
    </>
  );
}
