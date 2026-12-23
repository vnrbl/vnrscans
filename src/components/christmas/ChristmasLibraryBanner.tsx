"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Volume2, VolumeX, X, Gift, Sparkles } from "lucide-react";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import { migrateThemeKey } from "@/config/themes";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { emitFestiveSnowBurst } from "@/lib/festive-snow-burst";
import { toast } from "sonner";

const WELCOME_DISMISSED_KEY = "vnr_xmas_2026_welcome_dismissed";

/**
 * Synthesizes an ultra-soft, zero-download procedural Winter Hearth crackle + warm ambient drone
 * via Web Audio API. Strictly OFF by default and torn down immediately on toggle-off/unmount.
 */
function startWinterHearthAudio(): () => void {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => {};

  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.value = 0.045;
  master.connect(ctx.destination);

  // Warm low hearth resonance (C3 + G3 fifth)
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const padGain = ctx.createGain();
  osc1.type = "sine";
  osc2.type = "triangle";
  osc1.frequency.value = 130.81;
  osc2.frequency.value = 196.0;
  padGain.gain.value = 0.22;
  osc1.connect(padGain);
  osc2.connect(padGain);
  padGain.connect(master);
  osc1.start();
  osc2.start();

  // Soft filtered fireplace crackle buffer
  const bufferSize = ctx.sampleRate * 3;
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const burst = Math.random() > 0.9965 ? (Math.random() * 2 - 1) * 0.85 : (Math.random() * 2 - 1) * 0.04;
    data[i] = burst;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1150;
  filter.Q.value = 0.9;

  noise.connect(filter);
  filter.connect(master);
  noise.start();

  return () => {
    try {
      noise.stop();
      osc1.stop();
      osc2.stop();
      void ctx.close();
    } catch {
      // Context already closed
    }
  };
}

export function ChristmasLibraryBanner() {
  const { settings, updateSettings } = useReaderSettings();
  const { user } = useAuth();
  const effectiveTheme = migrateThemeKey(settings.colorTheme);
  const isChristmas =
    settings.themeMode !== "system" && effectiveTheme.startsWith("christmas-");
  const isIvory = effectiveTheme === "christmas-ivory";

  const [welcomeDismissed, setWelcomeDismissed] = useState(true);
  const [ambienceOn, setAmbienceOn] = useState(false);
  const [bellFound, setBellFound] = useState(false);
  const stopAudioRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      setWelcomeDismissed(window.localStorage.getItem(WELCOME_DISMISSED_KEY) === "1");
    } catch {
      setWelcomeDismissed(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (stopAudioRef.current) {
        stopAudioRef.current();
        stopAudioRef.current = null;
      }
    };
  }, []);

  const toggleAmbience = (btn: HTMLButtonElement) => {
    if (ambienceOn) {
      stopAudioRef.current?.();
      stopAudioRef.current = null;
      setAmbienceOn(false);
    } else {
      stopAudioRef.current = startWinterHearthAudio();
      setAmbienceOn(true);
      emitFestiveSnowBurst(btn, 7);
    }
  };

  const dismissWelcome = () => {
    setWelcomeDismissed(true);
    try {
      window.localStorage.setItem(WELCOME_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage error
    }
  };

  const handleHiddenBellClick = async (btn: HTMLButtonElement) => {
    emitFestiveSnowBurst(btn, 12);
    setBellFound(true);
    if (!user) {
      toast("You found the Archive Keeper’s Golden Bell! Sign in on the Winter Event page to record this secret reward.");
      return;
    }
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      const res = await fetch("/api/christmas/event", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ missionSlug: "easter-egg-bell" }),
      });
      if (res.ok) {
        const payload = (await res.json()) as { alreadyClaimed?: boolean };
        toast.success(
          payload.alreadyClaimed
            ? "The Golden Library Bell chimes softly — secret ornament already lit on your tree."
            : "Secret Easter Egg unlocked! A golden bell ornament has been lit on your Winter Event tree."
        );
      } else {
        toast("The Golden Bell chimes across the reading hall.");
      }
    } catch {
      toast("The Golden Bell chimes across the reading hall.");
    }
  };

  // On non-Christmas themes, keep a subtle, single-line seasonal invitation linking to /christmas
  // without forcing Christmas visuals onto other themes.
  if (!isChristmas) {
    return (
      <div className="container mx-auto px-4 sm:px-6 lg:px-10 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
            <Gift className="h-3.5 w-3.5 text-[var(--accent-text)] shrink-0" />
            <span>
              <strong className="font-semibold text-foreground">Winter Solstice Archive Event</strong>{" "}
              is open — seasonal reading milestones, advent gift boxes &amp; limited collectibles.
            </span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  themeMode: "custom",
                  colorTheme: "christmas-noir",
                  customAccentHex: "",
                  customSecondaryHex: "",
                  customHighlightHex: "",
                })
              }
              className="rounded-md px-2.5 py-1 text-[11px] font-medium text-[var(--muted-foreground)] hover:text-foreground hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
            >
              Try Christmas Theme
            </button>
            <Link
              href="/christmas"
              className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              Event Hub
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Winter Solstice Manga Library"
      className="container mx-auto px-4 sm:px-6 lg:px-10 pt-4 pb-1"
    >
      {/* Dismissible first-visit seasonal welcome ribbon */}
      {!welcomeDismissed && (
        <div
          className="mb-2.5 flex items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-xs"
          style={{
            backgroundColor: isIvory ? "#EFE6D4" : "#0E2820",
            border: isIvory
              ? "1px solid rgba(16, 60, 47, 0.10)"
              : "1px solid rgba(217, 182, 116, 0.10)",
          }}
        >
          <p className="text-[var(--text-secondary)]">
            <span className="font-semibold text-foreground">Welcome to the Winter Reading Room.</span>{" "}
            Seasonal effects can be toggled anytime in Appearance, and a secret golden bell is hidden in the window arch below.
          </p>
          <button
            type="button"
            onClick={dismissWelcome}
            aria-label="Dismiss seasonal welcome note"
            className="rounded p-1 text-[var(--muted-foreground)] hover:text-foreground cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Cinematic Illustrated Christmas Manga Library Banner */}
      <div
        className="relative overflow-hidden rounded-2xl px-5 py-5 sm:px-7 sm:py-6"
        style={{
          backgroundColor: isIvory ? "#F2E9D8" : "#0D261E",
          border: isIvory
            ? "1px solid rgba(16, 60, 47, 0.10)"
            : "1px solid rgba(217, 182, 116, 0.09)",
        }}
      >
        {/* Right-side illustrated frosted library windows, manga shelves, flickering candle & hidden Easter egg bell */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-full sm:w-[58%] opacity-35 sm:opacity-95">
          <svg
            viewBox="0 0 540 210"
            preserveAspectRatio="xMaxYMid slice"
            className="h-full w-full"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="xmasPaneNight" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isIvory ? "#264E5C" : "#07161C"} />
                <stop offset="100%" stopColor={isIvory ? "#3C6E7D" : "#102D35"} />
              </linearGradient>
              <radialGradient id="xmasCandleHalo" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FFE9A3" stopOpacity="0.6" />
                <stop offset="55%" stopColor="#D9B674" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#D9B674" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Left Oak Manga Bookshelf */}
            <g transform="translate(40 26)" opacity={isIvory ? "0.78" : "0.9"}>
              <rect x="0" y="0" width="118" height="164" rx="4" fill={isIvory ? "#D6C5A9" : "#091B15"} stroke="#D9B674" strokeOpacity="0.18" />
              {/* Shelf 1 manga volumes */}
              <line x1="6" y1="52" x2="112" y2="52" stroke="#8E6C3A" strokeWidth="2.5" />
              {[
                [10, 18, 34, "#A52639"],
                [23, 14, 38, "#103C2F"],
                [36, 20, 32, "#6E4A2E"],
                [49, 16, 36, "#1E4D3E"],
                [64, 19, 33, "#8A2433"],
                [77, 15, 37, "#2E4F5E"],
                [91, 18, 34, "#103C2F"],
              ].map(([x, y, h, col], idx) => (
                <g key={idx}>
                  <rect x={Number(x)} y={Number(y)} width="11" height={Number(h)} rx="1.2" fill={String(col)} />
                  <line x1={Number(x) + 2} y1={Number(y) + 5} x2={Number(x) + 9} y2={Number(y) + 5} stroke="#D9B674" strokeWidth="1" opacity="0.7" />
                </g>
              ))}
              {/* Shelf 2 manga volumes */}
              <line x1="6" y1="106" x2="112" y2="106" stroke="#8E6C3A" strokeWidth="2.5" />
              {[
                [12, 70, 35, "#1E4D3E"],
                [26, 74, 31, "#A52639"],
                [39, 68, 37, "#345249"],
                [53, 72, 33, "#7C562B"],
                [67, 69, 36, "#103C2F"],
                [81, 73, 32, "#A52639"],
              ].map(([x, y, h, col], idx) => (
                <g key={idx}>
                  <rect x={Number(x)} y={Number(y)} width="12" height={Number(h)} rx="1.2" fill={String(col)} />
                  <line x1={Number(x) + 2} y1={Number(y) + 6} x2={Number(x) + 10} y2={Number(y) + 6} stroke="#F7F0E2" strokeWidth="0.9" opacity="0.6" />
                </g>
              ))}
            </g>

            {/* Twin Arched Frosted Library Windows with Snowfall Outside */}
            {[196, 334].map((wx, idx) => (
              <g key={wx} transform={`translate(${wx} 18)`}>
                <path
                  d="M0 162 V54 A54 54 0 0 1 108 54 V162 Z"
                  fill="url(#xmasPaneNight)"
                  stroke="#D9B674"
                  strokeOpacity="0.35"
                  strokeWidth="2"
                />
                {/* Outside pine silhouette */}
                <polygon points="34,92 14,154 54,154" fill="#0B2920" opacity="0.7" />
                <polygon points="78,78 52,154 104,154" fill="#0E3429" opacity="0.75" />
                {/* Falling snow motes outside frosted glass */}
                <g className="xmas-window-snow">
                  <circle cx="26" cy="48" r="2" fill="#F7F0E2" opacity="0.85" />
                  <circle cx="64" cy="36" r="1.6" fill="#F7F0E2" opacity="0.7" />
                  <circle cx="84" cy="68" r="2.2" fill="#F7F0E2" opacity="0.8" />
                  <circle cx="42" cy="96" r="1.8" fill="#F7F0E2" opacity="0.75" />
                  <circle cx="72" cy="118" r="2" fill="#F7F0E2" opacity="0.85" />
                  <circle cx="24" cy="132" r="1.5" fill="#F7F0E2" opacity="0.65" />
                </g>
                {/* Frosted corner shimmer & Gothic window mullions */}
                <path
                  d="M0 162 L32 132 L108 162 Z"
                  fill="#F7F0E2"
                  opacity="0.11"
                />
                <line x1="54" y1="2" x2="54" y2="162" stroke="#D9B674" strokeOpacity="0.34" strokeWidth="2" />
                <line x1="2" y1="78" x2="106" y2="78" stroke="#D9B674" strokeOpacity="0.3" strokeWidth="1.8" />
                <line x1="2" y1="122" x2="106" y2="122" stroke="#D9B674" strokeOpacity="0.3" strokeWidth="1.8" />
                <rect x="-4" y="160" width="116" height="6" rx="2" fill={isIvory ? "#E5D9C3" : "#153A2E"} />

                {/* Evergreen wreath on first arch */}
                {idx === 0 && (
                  <g transform="translate(54 54)">
                    <circle cx="0" cy="0" r="14" stroke="#1F6E56" strokeWidth="4.2" fill="none" />
                    <circle cx="0" cy="-14" r="2.5" fill="#A52639" />
                    <circle cx="-11" cy="7" r="2" fill="#D9B674" />
                    <circle cx="11" cy="7" r="2" fill="#A52639" />
                  </g>
                )}
              </g>
            ))}

            {/* Warm Brass Reading Table Candle */}
            <g transform="translate(476 112)">
              <circle cx="18" cy="24" r="38" fill="url(#xmasCandleHalo)" />
              <ellipse cx="18" cy="68" rx="16" ry="4" fill="#D9B674" opacity="0.7" />
              <rect x="11" y="34" width="14" height="33" rx="2" fill="#F7F0E2" stroke="#D9B674" strokeWidth="0.9" />
              <path
                d="M18 15 C13 22, 14 29, 18 32 C22 29, 23 22, 18 15 Z"
                fill="#FFE48F"
                className="xmas-candle-flame"
              />
              <circle cx="18" cy="26" r="2.2" fill="#FFFFFF" />
            </g>
          </svg>

          {/* Hidden Festive Easter Egg: Clickable Golden Bell inside the right window arch */}
          <button
            type="button"
            onClick={(e) => void handleHiddenBellClick(e.currentTarget)}
            title={bellFound ? "Archive Keeper's Golden Bell" : "Something glints in the arch…"}
            aria-label="Ring the hidden golden library bell"
            data-no-snow=""
            className="pointer-events-auto absolute right-[18%] top-[18%] hidden sm:grid h-8 w-8 place-items-center rounded-full transition-transform duration-200 hover:scale-125 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[#D9B674] cursor-pointer"
            style={{ opacity: bellFound ? 1 : 0.78 }}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
              <path
                d="M12 4 C9 4, 7.5 6.4, 7.2 10.2 C6.9 12.6, 5.5 14, 5 15 H19 C18.5 14, 17.1 12.6, 16.8 10.2 C16.5 6.4, 15 4, 12 4 Z"
                fill="#D9B674"
                stroke="#6E4F1D"
                strokeWidth="1"
              />
              <circle cx="12" cy="3.3" r="1.5" fill="#A52639" />
              <circle cx="12" cy="16.4" r="1.9" fill="#FFF3C4" />
            </svg>
          </button>
        </div>

        {/* Left Editorial Copy & Actions */}
        <div className="relative z-10 max-w-xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: isIvory ? "rgba(16, 60, 47, 0.08)" : "rgba(217, 182, 116, 0.12)",
              color: isIvory ? "#103C2F" : "#D9B674",
            }}
          >
            <Sparkles className="h-3 w-3" />
            <span>Winter Solstice Library Event</span>
          </div>

          <h2
            className="text-xl sm:text-2xl md:text-[26px] font-bold tracking-tight text-foreground leading-snug"
            style={{ fontFamily: "var(--font-novel-lora), Georgia, serif" }}
          >
            Candlelit shelves, frosted arches &amp; seasonal collectibles
          </h2>

          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed max-w-lg">
            Complete verified winter reading missions to unwrap advent gift boxes, light ornaments on your library tree, and preview the four limited winter cosmetic collections.
          </p>

          <div className="pt-1.5 flex flex-wrap items-center gap-3">
            <Link
              href="/christmas"
              data-christmas-cta="true"
              className="christmas-special-btn inline-flex items-center gap-2 rounded-lg bg-[#A52639] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#F7F0E2] hover:bg-[#B82B40]"
            >
              <Gift className="h-4 w-4" />
              Open Winter Event Hub
            </Link>

            <Link
              href="/collections#winter-wish"
              data-no-snow=""
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: isIvory ? "#103C2F" : "rgba(16, 60, 47, 0.72)",
                color: "#F7F0E2",
                border: "1px solid rgba(217, 182, 116, 0.16)",
              }}
            >
              Christmas Sets Gallery
            </Link>

            {/* Optional Christmas Hearth Ambience toggle — strictly OFF by default */}
            <button
              type="button"
              data-no-snow=""
              onClick={(e) => toggleAmbience(e.currentTarget)}
              aria-pressed={ambienceOn}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors cursor-pointer"
              style={{
                backgroundColor: isIvory ? "rgba(16, 60, 47, 0.06)" : "rgba(255, 255, 255, 0.04)",
                border: isIvory
                  ? "1px solid rgba(16, 60, 47, 0.10)"
                  : "1px solid rgba(217, 182, 116, 0.10)",
              }}
            >
              {ambienceOn ? (
                <Volume2 className="h-3.5 w-3.5 text-[#D9B674]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
              )}
              <span>Hearth Ambience {ambienceOn ? "On" : "Off"}</span>
            </button>
          </div>
        </div>
      </div>

      <style jsx>{`
        @media (prefers-reduced-motion: no-preference) {
          :global(html:not([data-reduced-motion="true"])) .xmas-candle-flame {
            transform-origin: 18px 30px;
            animation: xmasFlameFlicker 2.6s ease-in-out infinite alternate;
          }
          :global(html:not([data-reduced-motion="true"])) .xmas-window-snow {
            animation: xmasPaneDrift 7.5s linear infinite;
          }
        }
        @keyframes xmasFlameFlicker {
          0% {
            opacity: 0.86;
            transform: scale(0.95) rotate(-2deg);
          }
          50% {
            opacity: 1;
            transform: scale(1.04) rotate(2deg);
          }
          100% {
            opacity: 0.9;
            transform: scale(0.98) rotate(-1deg);
          }
        }
        @keyframes xmasPaneDrift {
          0% {
            opacity: 0.35;
            transform: translateY(-10px);
          }
          50% {
            opacity: 0.95;
          }
          100% {
            opacity: 0.35;
            transform: translateY(14px);
          }
        }
      `}</style>
    </section>
  );
}
