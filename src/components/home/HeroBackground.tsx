"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  getHero3DProfileForTheme,
  type Hero3DEngineMode,
  type HeroThemeScene,
} from "@/config/hero-scenes";

const LivingArchiveThreeScene = dynamic(
  () =>
    import("./LivingArchiveThreeScene").then((m) => m.LivingArchiveThreeScene),
  { ssr: false }
);

export interface HeroBackgroundProps {
  scene: HeroThemeScene;
  /** 3D/motion rendering engine: Three.js WebGL (default), Spline.design scene, or silent video loop */
  engineMode?: Hero3DEngineMode;
  /** Optional validated Spline.design .splinecode or embed URL */
  splineSceneUrl?: string | null;
  /** Active featured series index (0..4) — drives orbital step in the 3D scene */
  activeSeriesIndex?: number;
  /** Whether the user allows animated background playback (`readerSettings.animatedBackgrounds`) */
  animatedEnabled: boolean;
  /** Explicit reduced-motion preference from `readerSettings.reducedMotion` */
  userReducedMotion: boolean;
  /** Reports live playback state back to the hero control bar */
  onPlaybackStateChange?: (state: {
    isPlaying: boolean;
    canAnimate: boolean;
    activeEngine: "threejs" | "spline" | "video" | "poster";
    reason:
      | "playing"
      | "paused-user"
      | "reduced-motion"
      | "save-data"
      | "loading"
      | "fallback";
  }) => void;
}

/**
 * Dedicated Theme-Adaptive 3D WebGL + Cinematic Background Controller ("The Living Archive")
 *
 * Architecture & Performance Guarantees:
 *  - Renders responsive `<picture>` WebP poster immediately on frame 0 as the SSR LCP candidate (`fetchPriority="high"`).
 *  - Code-splits Three.js (`LivingArchiveThreeScene`) via `next/dynamic(..., { ssr: false })` so `/home`, `/browse`, and chapter reader bundles stay lean.
 *  - Morphs 3D materials, lighting, and particle physics smoothly across all 19 themes without recreating the WebGL context.
 *  - Pauses `requestAnimationFrame` / video playback immediately when offscreen (`IntersectionObserver` + `contentvisibilityautostatechange`), when the browser tab is hidden (`visibilitychange`), under `prefers-reduced-motion: reduce` / `Save-Data`, or when paused by the user.
 *  - Degrades gracefully from Spline -> Three.js WebGL -> silent loop video -> static illustrated poster.
 */
export function HeroBackground({
  scene,
  engineMode = "threejs",
  splineSceneUrl = null,
  activeSeriesIndex = 0,
  animatedEnabled,
  userReducedMotion,
  onPlaybackStateChange,
}: HeroBackgroundProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Track previous scene purely for a smooth 360ms poster crossfade on theme change
  const [prevScene, setPrevScene] = useState<HeroThemeScene | null>(null);
  const [fadePrevOut, setFadePrevOut] = useState(false);
  const activeSceneRef = useRef<HeroThemeScene>(scene);

  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [isInViewport, setIsInViewport] = useState(true);
  const [isContentSkipped, setIsContentSkipped] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [osReducedMotion, setOsReducedMotion] = useState(false);
  const [isSaveData, setIsSaveData] = useState(false);

  // 3D WebGL state
  const [threeReady, setThreeReady] = useState(false);
  const [threeFailed, setThreeFailed] = useState(false);

  // Settled video fallback / video-mode state (debounced on rapid theme switching)
  const [attachedScene, setAttachedScene] = useState<HeroThemeScene | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);

  const threeProfile = useMemo(
    () => getHero3DProfileForTheme(scene.themeId),
    [scene.themeId]
  );

  // 1. Detect viewport crop bucket, OS reduced-motion, and Network Save-Data
  useEffect(() => {
    if (typeof window === "undefined") return;

    const mqMobile = window.matchMedia("(max-width: 767px)");
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    const syncEnv = () => {
      setIsMobileViewport(mqMobile.matches);
      setOsReducedMotion(mqReduced.matches);
      const conn = (navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }).connection;
      const slowNet =
        Boolean(conn?.saveData) ||
        conn?.effectiveType === "slow-2g" ||
        conn?.effectiveType === "2g";
      setIsSaveData(slowNet);
    };

    syncEnv();
    mqMobile.addEventListener("change", syncEnv);
    mqReduced.addEventListener("change", syncEnv);
    return () => {
      mqMobile.removeEventListener("change", syncEnv);
      mqReduced.removeEventListener("change", syncEnv);
    };
  }, []);

  // 2. Smooth 360ms crossfade between outgoing theme poster and incoming theme poster
  useEffect(() => {
    if (activeSceneRef.current.sceneId === scene.sceneId) return;
    const outgoing = activeSceneRef.current;
    activeSceneRef.current = scene;

    // Reset video state when switching themes (Three.js morphs colors in-place without unmounting!)
    setVideoReady(false);
    setVideoFailed(false);
    setIsVideoPlaying(false);
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {}
    }

    setPrevScene(outgoing);
    setFadePrevOut(false);
    const raf = window.requestAnimationFrame(() => {
      setFadePrevOut(true);
    });
    const cleanup = window.setTimeout(() => {
      setPrevScene(null);
      setFadePrevOut(false);
    }, 380);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(cleanup);
    };
  }, [scene]);

  // 3. IntersectionObserver + contentvisibilityautostatechange + Document Visibility lifecycle
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof window === "undefined") return;

    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsInViewport(entry.isIntersecting);
      },
      { threshold: 0.05, rootMargin: "120px" }
    );
    obs.observe(el);

    const onContentVis = (event: Event) => {
      const skipped = Boolean((event as Event & { skipped?: boolean }).skipped);
      setIsContentSkipped(skipped);
    };
    el.addEventListener("contentvisibilityautostatechange", onContentVis);

    const onVis = () => {
      setIsTabVisible(document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      obs.disconnect();
      el.removeEventListener("contentvisibilityautostatechange", onContentVis);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const reducedMotionActive = Boolean(userReducedMotion || osReducedMotion);
  const canAnimate = !reducedMotionActive && !isSaveData;
  const isVisibleOnScreen = isInViewport && !isContentSkipped && isTabVisible;

  const use3DStage =
    (engineMode === "threejs" || engineMode === "spline") && !threeFailed;
  const shouldMount3D = use3DStage && canAnimate && animatedEnabled;
  const shouldPlay3D = shouldMount3D && isVisibleOnScreen;

  // Video loop is only used when admin explicitly chooses "video" mode OR if WebGL fails
  const useVideoStage = !use3DStage;
  const shouldPlayVideo =
    useVideoStage &&
    canAnimate &&
    animatedEnabled &&
    isVisibleOnScreen &&
    !videoFailed;

  // 4. Deferred & debounced video source attachment (only when in video mode or WebGL fallback)
  useEffect(() => {
    if (!useVideoStage || !canAnimate || !animatedEnabled) {
      setAttachedScene(null);
      setVideoReady(false);
      setIsVideoPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setAttachedScene(scene);
    }, 180);

    return () => {
      window.clearTimeout(timer);
    };
  }, [useVideoStage, scene, canAnimate, animatedEnabled]);

  // 5. Imperative video play/pause synchronization
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !attachedScene || !useVideoStage) return;

    if (!shouldPlayVideo) {
      try {
        vid.pause();
      } catch {}
      setIsVideoPlaying(false);
      return;
    }

    const playPromise = vid.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          setIsVideoPlaying(true);
        })
        .catch(() => {
          setIsVideoPlaying(false);
        });
    }
  }, [useVideoStage, shouldPlayVideo, attachedScene, isMobileViewport, videoReady]);

  // 6. Report playback telemetry to accessible motion control pill
  useEffect(() => {
    if (!onPlaybackStateChange) return;
    const resolvedEngine: "threejs" | "spline" | "video" | "poster" = !canAnimate || !animatedEnabled
      ? "poster"
      : use3DStage
      ? engineMode === "spline" && Boolean(splineSceneUrl)
        ? "spline"
        : "threejs"
      : !videoFailed
      ? "video"
      : "poster";

    if (reducedMotionActive) {
      onPlaybackStateChange({
        isPlaying: false,
        canAnimate: false,
        activeEngine: "poster",
        reason: "reduced-motion",
      });
    } else if (isSaveData) {
      onPlaybackStateChange({
        isPlaying: false,
        canAnimate: false,
        activeEngine: "poster",
        reason: "save-data",
      });
    } else if (!animatedEnabled) {
      onPlaybackStateChange({
        isPlaying: false,
        canAnimate: true,
        activeEngine: "poster",
        reason: "paused-user",
      });
    } else if (use3DStage) {
      onPlaybackStateChange({
        isPlaying: shouldPlay3D && threeReady,
        canAnimate: true,
        activeEngine: resolvedEngine,
        reason: threeReady ? "playing" : "loading",
      });
    } else if (videoFailed) {
      onPlaybackStateChange({
        isPlaying: false,
        canAnimate: false,
        activeEngine: "poster",
        reason: "fallback",
      });
    } else if (isVideoPlaying && videoReady) {
      onPlaybackStateChange({
        isPlaying: true,
        canAnimate: true,
        activeEngine: "video",
        reason: "playing",
      });
    } else {
      onPlaybackStateChange({
        isPlaying: false,
        canAnimate: true,
        activeEngine: resolvedEngine,
        reason: "loading",
      });
    }
  }, [
    onPlaybackStateChange,
    canAnimate,
    animatedEnabled,
    use3DStage,
    engineMode,
    splineSceneUrl,
    reducedMotionActive,
    isSaveData,
    shouldPlay3D,
    threeReady,
    videoFailed,
    isVideoPlaying,
    videoReady,
  ]);

  const activeVariant = isMobileViewport ? scene.mobile : scene.desktop;
  const attachedVariant = attachedScene
    ? isMobileViewport
      ? attachedScene.mobile
      : attachedScene.desktop
    : null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="hero-background"
      data-scene-id={scene.sceneId}
      data-theme-id={scene.themeId}
      data-engine-mode={use3DStage ? engineMode : "video"}
      className="pointer-events-none select-none absolute inset-0 overflow-hidden bg-[var(--bg-canvas)]"
    >
      {/* Active Theme Responsive WebP Poster (LCP candidate — eager + high fetchPriority) */}
      <picture className="absolute inset-0 block h-full w-full">
        <source
          media="(max-width: 767px)"
          srcSet={scene.mobile.posterWebp}
          type="image/webp"
          width={scene.mobile.width}
          height={scene.mobile.height}
        />
        <img
          src={scene.desktop.posterWebp}
          alt=""
          aria-hidden="true"
          width={scene.desktop.width}
          height={scene.desktop.height}
          decoding="async"
          fetchPriority="high"
          className={`h-full w-full object-cover transition-opacity duration-500 ${
            shouldMount3D && threeReady ? "opacity-45" : "opacity-100"
          }`}
          style={{
            objectPosition: isMobileViewport
              ? scene.focalPointMobile
              : scene.focalPointDesktop,
          }}
        />
      </picture>

      {/* Outgoing Theme Poster Crossfade Layer (360ms compositor-only opacity fade, zero flash) */}
      {prevScene && !reducedMotionActive && (
        <picture
          className={`absolute inset-0 block h-full w-full transition-opacity duration-[360ms] ease-out ${
            fadePrevOut ? "opacity-0" : "opacity-100"
          }`}
        >
          <source
            media="(max-width: 767px)"
            srcSet={prevScene.mobile.posterWebp}
            type="image/webp"
            width={prevScene.mobile.width}
            height={prevScene.mobile.height}
          />
          <img
            src={prevScene.desktop.posterWebp}
            alt=""
            aria-hidden="true"
            width={prevScene.desktop.width}
            height={prevScene.desktop.height}
            decoding="async"
            className="h-full w-full object-cover"
            style={{
              objectPosition: isMobileViewport
                ? prevScene.focalPointMobile
                : prevScene.focalPointDesktop,
            }}
          />
        </picture>
      )}

      {/* Interactive Three.js WebGL 3D Orrery & Floating Folio Stage (+ optional Spline.design scene) */}
      {shouldMount3D && (
        <div
          className={`absolute inset-0 h-full w-full transition-opacity duration-[420ms] ease-out ${
            threeReady ? "opacity-100" : "opacity-0"
          }`}
        >
          <LivingArchiveThreeScene
            profile={threeProfile}
            engine={engineMode}
            splineUrl={splineSceneUrl}
            playing={shouldPlay3D}
            activeSeriesIndex={activeSeriesIndex}
            onReady={() => setThreeReady(true)}
            onFallback={() => {
              setThreeFailed(true);
              setThreeReady(false);
            }}
          />
        </div>
      )}

      {/* Deferred Silent Seamless 6.0s Loop Video (used in "video" mode or WebGL fallback) */}
      {useVideoStage && attachedScene && attachedVariant && shouldPlayVideo && (
        <video
          key={`${attachedScene.sceneId}-${isMobileViewport ? "m" : "d"}`}
          ref={videoRef}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          width={activeVariant.width}
          height={activeVariant.height}
          poster={activeVariant.posterWebp}
          aria-hidden="true"
          tabIndex={-1}
          disablePictureInPicture
          disableRemotePlayback
          onCanPlay={() => {
            if (attachedScene.sceneId === scene.sceneId) {
              setVideoReady(true);
            }
          }}
          onPlaying={() => setIsVideoPlaying(true)}
          onPause={() => setIsVideoPlaying(false)}
          onError={() => {
            setVideoFailed(true);
            setVideoReady(false);
            setIsVideoPlaying(false);
          }}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[380ms] ease-out ${
            videoReady && attachedScene.sceneId === scene.sceneId
              ? "opacity-100"
              : "opacity-0"
          }`}
          style={{
            objectPosition: isMobileViewport
              ? scene.focalPointMobile
              : scene.focalPointDesktop,
          }}
        >
          <source src={attachedVariant.videoWebm} type="video/webm" />
          <source src={attachedVariant.videoMp4} type="video/mp4" />
        </video>
      )}

      {/* Theme-Adaptive Readability Scrims (guarantees >= 7:1 WCAG contrast on left copy while keeping right 3D stage crystal-clear) */}
      <div
        className="hidden md:block absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, var(--bg-canvas) 0%, color-mix(in srgb, var(--bg-canvas) 93%, transparent) 38%, color-mix(in srgb, var(--bg-canvas) 52%, transparent) 56%, transparent 80%)",
        }}
      />
      <div
        className="md:hidden absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, color-mix(in srgb, var(--bg-canvas) 84%, transparent) 0%, color-mix(in srgb, var(--bg-canvas) 62%, transparent) 48%, var(--bg-canvas) 100%)",
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-24"
        style={{
          background:
            "linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--bg-canvas) 72%, transparent) 64%, var(--bg-canvas) 100%)",
        }}
      />
    </div>
  );
}
