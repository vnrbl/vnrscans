"use client";

import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";

interface TrailConfig {
  imageLifespan: number;
  inDuration: number;
  outDuration: number;
  staggerIn: number;
  staggerOut: number;
  slideDuration: number;
  slideEasing: string;
  easing: string;
}

export interface PixelatedImageTrailProps {
  className?: string;
  images?: string[];
  config?: Partial<TrailConfig>;
  slices?: number;
  spawnThreshold?: number;
  smoothing?: number;
  imageSize?: number;
  aspectRatio?: number;
}

const DEFAULT_CONFIG: TrailConfig = {
  imageLifespan: 1500,
  inDuration: 280,
  outDuration: 620,
  staggerIn: 12,
  staggerOut: 9,
  slideDuration: 1300,
  slideEasing: "cubic-bezier(0.16, 1, 0.3, 1)",
  easing: "cubic-bezier(0.16, 1, 0.3, 1)",
};

const DEFAULT_IMAGES = [
  "https://cdn.asurascans.com/asura-images/covers/i-am-the-fated-villain.e8d6b3-400.webp",
  "https://cdn.asurascans.com/asura-images/covers/nano-machine.e31bdb.webp",
  "https://meo.comick.pictures/5pon0n.jpg",
  "https://cdn.asurascans.com/asura-images/covers/got-dropped-into-a-ghost-story-still-gotta-work.6e77f5.webp",
  "https://meo.comick.pictures/mndLJN.jpg",
  "https://cdn.asurascans.com/asura-images/covers/reincarnation-of-the-fist-king.8fbafd.webp",
  "https://meo.comick.pictures/l6qxko.jpg",
  "https://meo.comick.pictures/7yO7jQ.jpg",
];
const MAX_ACTIVE_IMAGES = 14;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function PixelatedImageTrail({
  className,
  images,
  config: configOverride = {},
  slices = 5,
  spawnThreshold = 32,
  smoothing = 0.32,
  imageSize = 180,
  aspectRatio = 1.42,
}: PixelatedImageTrailProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const currentImageIndexRef = useRef(0);
  const validImagesRef = useRef<string[]>([]);
  const timeoutsRef = useRef<number[]>([]);
  const activeImagesRef = useRef<HTMLDivElement[]>([]);
  const pointerActiveRef = useRef(false);
  const pointerPosRef = useRef({ x: 0, y: 0 });
  const lastSpawnPosRef = useRef({ x: 0, y: 0 });
  const interpolatedPointerPosRef = useRef({ x: 0, y: 0 });

  const finalImages = useMemo(() => (images?.length ? images : DEFAULT_IMAGES), [images]);
  const finalImagesKey = finalImages.join("|");
  const config = useMemo(() => ({ ...DEFAULT_CONFIG, ...configOverride }), [configOverride]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;

    let isActive = true;
    let started = false;
    validImagesRef.current = [];

    // Preload only a small set, and only after the user moves the pointer or
    // the browser is idle. This keeps the landing page from fetching dozens of
    // covers during first load.
    const imagesToPreload = finalImages.slice(0, 8);
    const startPreload = () => {
      if (started || !isActive) return;
      started = true;
      imagesToPreload.forEach((src) => {
        const image = new Image();
        image.onload = () => {
          if (!isActive || validImagesRef.current.includes(src)) return;
          validImagesRef.current.push(src);
        };
        image.src = src;
      });
    };

    window.addEventListener("pointermove", startPreload, { once: true, passive: true });
    const win = window as typeof window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | undefined;
    if (typeof win.requestIdleCallback === "function") {
      idleId = win.requestIdleCallback(startPreload, { timeout: 2500 });
    } else {
      idleId = window.setTimeout(startPreload, 1500);
    }

    return () => {
      isActive = false;
      window.removeEventListener("pointermove", startPreload);
      if (idleId !== undefined) {
        if (typeof win.cancelIdleCallback === "function") win.cancelIdleCallback(idleId);
        else clearTimeout(idleId);
      }
    };
  }, [finalImagesKey, finalImages]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;
    }
    const container = containerRef.current;
    if (!container) return;

    const safeSlices = Math.max(1, Math.floor(slices));
    const safeSmoothing = clamp(smoothing, 0.01, 1);
    const safeSpawnThreshold = Math.max(1, spawnThreshold);
    const safeImageWidth = Math.max(40, imageSize);
    const safeImageHeight = Math.round(safeImageWidth * (aspectRatio || 1.42));
    const getSliceDelay = (index: number, stagger: number) =>
      Math.abs(index - (safeSlices - 1) / 2) * stagger;
    const getMaxSliceDelay = (stagger: number) => ((safeSlices - 1) / 2) * stagger;

    const schedule = (callback: () => void, delay: number) => {
      const timeout = window.setTimeout(() => {
        timeoutsRef.current = timeoutsRef.current.filter((id) => id !== timeout);
        callback();
      }, delay);

      timeoutsRef.current.push(timeout);
      return timeout;
    };

    const updatePointer = (event: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nextPosition = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };

      pointerPosRef.current = nextPosition;

      if (!pointerActiveRef.current) {
        pointerActiveRef.current = true;
        interpolatedPointerPosRef.current = nextPosition;
        lastSpawnPosRef.current = nextPosition;
      }
    };

    const handlePointerLeave = () => {
      pointerActiveRef.current = false;
    };

    const distanceFromLastSpawn = () => {
      const dx = interpolatedPointerPosRef.current.x - lastSpawnPosRef.current.x;
      const dy = interpolatedPointerPosRef.current.y - lastSpawnPosRef.current.y;

      return Math.hypot(dx, dy);
    };

    const createTrailImage = () => {
      if (!validImagesRef.current.length) return;

      const imageSource = validImagesRef.current[currentImageIndexRef.current % validImagesRef.current.length];
      currentImageIndexRef.current = (currentImageIndexRef.current + 1) % validImagesRef.current.length;

      const startX = interpolatedPointerPosRef.current.x - safeImageWidth / 2;
      const startY = interpolatedPointerPosRef.current.y - safeImageHeight / 2;
      const targetX = startX + (pointerPosRef.current.x - interpolatedPointerPosRef.current.x) * 0.45;
      const targetY = startY + (pointerPosRef.current.y - interpolatedPointerPosRef.current.y) * 0.45;
      const imageElement = document.createElement("div");
      const layerFragment = document.createDocumentFragment();

      Object.assign(imageElement.style, {
        position: "absolute",
        left: `${startX}px`,
        top: `${startY}px`,
        width: `${safeImageWidth}px`,
        height: `${safeImageHeight}px`,
        pointerEvents: "none",
        overflow: "hidden",
        borderRadius: "10px",
        opacity: "1",
        transform: "translate3d(0, 0, 0) scale(1)",
        transition: [
          `left ${config.slideDuration}ms ${config.slideEasing}`,
          `top ${config.slideDuration}ms ${config.slideEasing}`,
          `opacity ${config.outDuration}ms ${config.easing}`,
          `transform ${config.outDuration}ms ${config.easing}`,
        ].join(", "),
        willChange: "left, top, opacity, transform",
        zIndex: "1",
        filter: "drop-shadow(0 16px 28px rgba(0, 0, 0, 0.75))",
        contain: "layout style paint",
        backfaceVisibility: "hidden",
      });

      const layers: HTMLDivElement[] = [];

      for (let index = 0; index < safeSlices; index += 1) {
        const sliceSize = 100 / safeSlices;
        const startClipY = index * sliceSize;
        const endClipY = (index + 1) * sliceSize;
        const layer = document.createElement("div");
        const imageLayer = document.createElement("div");

        Object.assign(layer.style, {
          position: "absolute",
          inset: "0",
          overflow: "hidden",
          clipPath: `polygon(50% ${startClipY}%, 50% ${startClipY}%, 50% ${endClipY}%, 50% ${endClipY}%)`,
          transition: `clip-path ${config.inDuration}ms ${config.easing}`,
          transitionDelay: `${getSliceDelay(index, config.staggerIn)}ms`,
          transform: "translateZ(0)",
          backfaceVisibility: "hidden",
          willChange: "clip-path",
          contain: "layout style",
        });

        Object.assign(imageLayer.style, {
          position: "absolute",
          inset: "0",
          backgroundImage: `url("${imageSource}")`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          borderRadius: "10px",
          transform: "translateZ(0)",
          backfaceVisibility: "hidden",
          boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.15)",
        });

        layer.appendChild(imageLayer);
        layerFragment.appendChild(layer);
        layers.push(layer);
      }

      imageElement.appendChild(layerFragment);
      container.appendChild(imageElement);
      activeImagesRef.current.push(imageElement);

      while (activeImagesRef.current.length > MAX_ACTIVE_IMAGES) {
        activeImagesRef.current.shift()?.remove();
      }

      requestAnimationFrame(() => {
        if (imageElement.parentElement !== container) return;

        imageElement.style.left = `${targetX}px`;
        imageElement.style.top = `${targetY}px`;

        layers.forEach((layer, index) => {
          const sliceSize = 100 / safeSlices;
          const startClipY = index * sliceSize;
          const endClipY = (index + 1) * sliceSize;

          layer.style.clipPath = `polygon(0% ${startClipY}%, 100% ${startClipY}%, 100% ${endClipY}%, 0% ${endClipY}%)`;
        });
      });

      schedule(() => {
        layers.forEach((layer, index) => {
          const sliceSize = 100 / safeSlices;
          const startClipY = index * sliceSize;
          const endClipY = (index + 1) * sliceSize;

          layer.style.transition = `clip-path ${config.outDuration}ms ${config.easing}`;
          layer.style.transitionDelay = `${getSliceDelay(index, config.staggerOut)}ms`;
          layer.style.clipPath = `polygon(50% ${startClipY}%, 50% ${startClipY}%, 50% ${endClipY}%, 50% ${endClipY}%)`;
        });

        imageElement.style.opacity = "0";
        imageElement.style.transform = "translate3d(0, 0, 0) scale(0.96)";

        schedule(() => {
          imageElement.remove();
          activeImagesRef.current = activeImagesRef.current.filter((item) => item !== imageElement);
        }, config.outDuration + getMaxSliceDelay(config.staggerOut) + 60);
      }, config.imageLifespan + getMaxSliceDelay(config.staggerIn));
    };

    const render = () => {
      if (pointerActiveRef.current) {
        interpolatedPointerPosRef.current = {
          x: interpolatedPointerPosRef.current.x + (pointerPosRef.current.x - interpolatedPointerPosRef.current.x) * safeSmoothing,
          y: interpolatedPointerPosRef.current.y + (pointerPosRef.current.y - interpolatedPointerPosRef.current.y) * safeSmoothing,
        };

        if (distanceFromLastSpawn() > safeSpawnThreshold) {
          lastSpawnPosRef.current = { ...interpolatedPointerPosRef.current };
          createTrailImage();
        }
      }

      animationFrameRef.current = requestAnimationFrame(render);
    };

    const target = container.parentElement || container;
    target.addEventListener("pointerenter", updatePointer);
    target.addEventListener("pointermove", updatePointer);
    target.addEventListener("pointerleave", handlePointerLeave);
    animationFrameRef.current = requestAnimationFrame(render);

    return () => {
      target.removeEventListener("pointerenter", updatePointer);
      target.removeEventListener("pointermove", updatePointer);
      target.removeEventListener("pointerleave", handlePointerLeave);

      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      timeoutsRef.current.forEach((timeout) => clearTimeout(timeout));
      timeoutsRef.current = [];
      activeImagesRef.current = [];
      container.replaceChildren();
      pointerActiveRef.current = false;
    };
  }, [
    aspectRatio,
    config.easing,
    config.imageLifespan,
    config.inDuration,
    config.outDuration,
    config.slideDuration,
    config.slideEasing,
    config.staggerIn,
    config.staggerOut,
    imageSize,
    slices,
    smoothing,
    spawnThreshold,
  ]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn("absolute inset-0 overflow-hidden pointer-events-none touch-none", className)}
    />
  );
}

export default PixelatedImageTrail;
