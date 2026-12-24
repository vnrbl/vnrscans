"use client";

import React from "react";
import { useReaderSettings } from "@/contexts/ReaderSettingsContext";
import {
  getThemeStyleFamily,
  migrateThemeKey,
  type ThemeStyleFamily,
} from "@/config/template";
import {
  FestiveAchievementIcon,
  FestiveBellIcon,
  FestiveBookmarkIcon,
  FestiveProfileIcon,
  FestiveShopCrownIcon,
  FestiveWinterEventIcon,
} from "@/components/christmas/SeasonalIcons";

export type ThemeIconName =
  | "home"
  | "browse"
  | "rankings"
  | "leaderboard"
  | "event"
  | "catalog"
  | "community"
  | "tags"
  | "notifications"
  | "theme"
  | "vip"
  | "support"
  | "settings"
  | "search"
  | "library"
  | "comments"
  | "articles"
  | "profile";

export function useActiveThemeStyle(): ThemeStyleFamily {
  const { settings } = useReaderSettings();
  if (settings.themeMode === "system" && typeof window !== "undefined") {
    const prefersDark =
      window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? true;
    return prefersDark ? "sovereign" : "literary";
  }
  return getThemeStyleFamily(migrateThemeKey(settings.colorTheme, "obsidian"));
}

interface ThemeIconProps {
  name: ThemeIconName;
  className?: string;
  familyOverride?: ThemeStyleFamily;
}

/**
 * Theme-Adaptive Vector SVG Icon System.
 * Shifts silhouette, ornament, and dual-tone stroke/accent craft across all 5
 * MommyScans theme style families:
 *  - winter    (Christmas Noir, Christmas Ivory)
 *  - literary  (Paper Light, Manga Sepia, Catppuccin Latte)
 *  - murim     (Murim Jade, Gruvbox, Solar Amber)
 *  - cyber     (Tokyo Night, Dracula, Nord Frost, Midnight Cyan, Catppuccin Mocha)
 *  - sovereign (Obsidian, Midnight OLED, Crimson Noir, Obsidian Violet, Mommy's Default, Monochrome Studio)
 */
export function ThemeIcon({
  name,
  className = "h-[18px] w-[18px] shrink-0",
  familyOverride,
}: ThemeIconProps) {
  const activeFamily = useActiveThemeStyle();
  const family = familyOverride ?? activeFamily;
  const accent = "var(--accent-primary)";
  const accentSoft = "var(--accent-soft)";

  /* ── 1. WINTER (Festive Library) ─────────────────────────────────────── */
  if (family === "winter") {
    switch (name) {
      case "rankings":
        return <FestiveAchievementIcon className={className} />;
      case "leaderboard":
      case "vip":
        return <FestiveShopCrownIcon className={className} />;
      case "event":
        return <FestiveWinterEventIcon className={className} />;
      case "catalog":
      case "library":
        return <FestiveBookmarkIcon className={className} />;
      case "notifications":
        return <FestiveBellIcon className={className} />;
      case "profile":
        return <FestiveProfileIcon className={className} />;
      case "home":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path
              d="M3.5 11.2 L12 4 L20.5 11.2"
              stroke="#D9B674"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M6 9.8 V19.5 C6 20.1 6.4 20.5 7 20.5 H17 C17.6 20.5 18 20.1 18 19.5 V9.8"
              stroke="currentColor"
              strokeWidth="1.65"
              fill="rgba(217,182,116,0.1)"
            />
            <circle cx="12" cy="11.6" r="2" stroke="#1F6E56" strokeWidth="1.5" />
            <circle cx="12" cy="9.6" r="0.9" fill="#A52639" />
            <path d="M10.2 20.5 V15.8 H13.8 V20.5" stroke="#D9B674" strokeWidth="1.45" />
          </svg>
        );
      case "browse":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="12" cy="12" r="8.8" stroke="#D9B674" strokeWidth="1.6" />
            <path
              d="M12 5.2 L13.4 10.6 L18.8 12 L13.4 13.4 L12 18.8 L10.6 13.4 L5.2 12 L10.6 10.6 Z"
              fill="rgba(217,182,116,0.22)"
              stroke="#D9B674"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="12" r="1.4" fill="#A52639" />
          </svg>
        );
      case "community":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="8" cy="8" r="3.2" stroke="#D9B674" strokeWidth="1.5" fill="rgba(31,110,86,0.22)" />
            <circle cx="16" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="8" cy="16" r="3.2" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="16" cy="16" r="3.2" stroke="#A52639" strokeWidth="1.5" fill="rgba(165,38,57,0.16)" />
          </svg>
        );
      case "tags":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path
              d="M4 11.5 V5.2 C4 4.5 4.5 4 5.2 4 H11.5 L20 12.5 L12.5 20 L4 11.5 Z"
              stroke="#D9B674"
              strokeWidth="1.6"
              fill="rgba(165,38,57,0.15)"
              strokeLinejoin="round"
            />
            <circle cx="8.2" cy="8.2" r="1.4" fill="#D9B674" />
          </svg>
        );
      case "theme":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="9.5" y="2.8" width="5" height="2.4" rx="1" stroke="#D9B674" strokeWidth="1.4" />
            <circle cx="12" cy="13.2" r="7.5" stroke="#D9B674" strokeWidth="1.65" fill="rgba(165,38,57,0.16)" />
            <path d="M6.2 12.8 Q9 10.6 12 12.8 T17.8 12.8" stroke="#F7F0E2" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        );
      case "search":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="10.8" cy="10.8" r="6.5" stroke="#D9B674" strokeWidth="1.7" />
            <path d="M10.8 7.5 V14.1 M7.5 10.8 H14.1" stroke="#1F6E56" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="15.6" y1="15.6" x2="20.2" y2="20.2" stroke="#D9B674" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        );
      case "comments":
      case "articles":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="4" y="4.5" width="16" height="14" rx="3" stroke="#D9B674" strokeWidth="1.6" fill="rgba(31,110,86,0.15)" />
            <line x1="8" y1="9.2" x2="16" y2="9.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="8" y1="13.2" x2="13.5" y2="13.2" stroke="#A52639" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case "support":
      case "settings":
      default:
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="12" cy="12" r="3.2" stroke="#D9B674" strokeWidth="1.6" />
            <path
              d="M12 3.2 V6 M12 18 V20.8 M3.2 12 H6 M18 12 H20.8 M5.8 5.8 L7.8 7.8 M16.2 16.2 L18.2 18.2 M18.2 5.8 L16.2 7.8 M7.8 16.2 L5.8 18.2"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        );
    }
  }

  /* ── 1b. WINTER KNIT (Handcrafted Wool, Yarn Stitch & Cozy Cabin Emblems) ── */
  if (family === "knit") {
    const seam = "var(--knit-seam, currentColor)";
    switch (name) {
      case "home":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M3.5 11 L12 4 L20.5 11" stroke={seam} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M5.8 9.8 V19.5 H18.2 V9.8" stroke="currentColor" strokeWidth="1.65" fill={accentSoft} strokeLinejoin="round" />
            <path d="M9.5 19.5 V14.5 H14.5 V19.5" stroke={seam} strokeWidth="1.45" strokeDasharray="2 1.5" />
            <path d="M10.4 10.5 L12 12.1 L13.6 10.5" stroke={accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case "browse":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="12" cy="12" r="8.6" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2" />
            <path d="M12 4.8 L13.6 10.4 L19.2 12 L13.6 13.6 L12 19.2 L10.4 13.6 L4.8 12 L10.4 10.4 Z" fill={accentSoft} stroke={seam} strokeWidth="1.45" strokeLinejoin="round" />
          </svg>
        );
      case "rankings":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M7 4.5 H17 V10.2 C17 13 14.8 15.2 12 15.2 C9.2 15.2 7 13 7 10.2 V4.5 Z" fill={accentSoft} stroke="currentColor" strokeWidth="1.6" />
            <path d="M9.5 8.5 L12 11 L14.5 8.5" stroke={seam} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M12 15.2 V19.5 M8.5 19.5 H15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case "leaderboard":
      case "vip":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M4.5 17.5 L6.2 8.8 L10 12.2 L12 6.2 L14 12.2 L17.8 8.8 L19.5 17.5 Z" fill={accentSoft} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <line x1="5" y1="20" x2="19" y2="20" stroke={seam} strokeWidth="1.6" strokeDasharray="2.5 2" strokeLinecap="round" />
          </svg>
        );
      case "event":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M12 3 V21 M3 12 H21 M5.6 5.6 L18.4 18.4 M18.4 5.6 L5.6 18.4" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" />
            <polygon points="12,8.5 15.5,12 12,15.5 8.5,12" fill={accentSoft} stroke={seam} strokeWidth="1.35" />
          </svg>
        );
      case "catalog":
      case "library":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="5" y="3.8" width="14" height="16.4" rx="2.5" fill={accentSoft} stroke="currentColor" strokeWidth="1.6" />
            <path d="M9 3.8 V12.5 L11.5 10.6 L14 12.5 V3.8" stroke={seam} strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
        );
      case "community":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="4" y="4" width="7" height="7" rx="1.8" fill={accentSoft} stroke="currentColor" strokeWidth="1.55" />
            <rect x="13" y="4" width="7" height="7" rx="1.8" stroke={seam} strokeWidth="1.55" strokeDasharray="2.5 1.8" />
            <rect x="4" y="13" width="7" height="7" rx="1.8" stroke={seam} strokeWidth="1.55" strokeDasharray="2.5 1.8" />
            <rect x="13" y="13" width="7" height="7" rx="1.8" fill={accentSoft} stroke="currentColor" strokeWidth="1.55" />
          </svg>
        );
      case "tags":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M4 11.4 V5.2 C4 4.5 4.5 4 5.2 4 H11.4 L20 12.6 L12.6 20 L4 11.4 Z" fill={accentSoft} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <circle cx="8.2" cy="8.2" r="1.4" fill={seam} />
          </svg>
        );
      case "notifications":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M6.5 16.5 V10.5 C6.5 7.4 8.9 5 12 5 C15.1 5 17.5 7.4 17.5 10.5 V16.5 L19.2 18 H4.8 L6.5 16.5 Z" fill={accentSoft} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M10.2 18.5 C10.5 19.7 11.2 20.4 12 20.4 C12.8 20.4 13.5 19.7 13.8 18.5" stroke={seam} strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case "theme":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            {/* Yarn Ball & Knitting Needle Icon */}
            <circle cx="11.5" cy="13" r="6.8" fill={accentSoft} stroke="currentColor" strokeWidth="1.6" />
            <path d="M6.5 10.8 Q11.5 8.5 16.5 11.5 M6.2 14.5 Q11.5 12.2 16.8 15.2" stroke={seam} strokeWidth="1.35" strokeLinecap="round" />
            <line x1="5" y1="19.5" x2="19.5" y2="4.5" stroke={seam} strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="19.8" cy="4.2" r="1.4" fill={accent} />
          </svg>
        );
      case "profile":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            {/* Winter Knit Beanie Profile Icon */}
            <circle cx="12" cy="4.5" r="2" fill={seam} />
            <path d="M6 14 C6 9 18 9 18 14 Z" fill={accentSoft} stroke="currentColor" strokeWidth="1.6" />
            <rect x="5" y="13.8" width="14" height="4.2" rx="1.8" stroke={seam} strokeWidth="1.5" />
          </svg>
        );
      case "search":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="10.8" cy="10.8" r="6.4" stroke="currentColor" strokeWidth="1.7" />
            <line x1="15.5" y1="15.5" x2="20.2" y2="20.2" stroke={seam} strokeWidth="2" strokeLinecap="round" />
          </svg>
        );
      case "comments":
      case "articles":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="4" y="4.5" width="16" height="14" rx="3" fill={accentSoft} stroke="currentColor" strokeWidth="1.6" />
            <line x1="8" y1="9.5" x2="16" y2="9.5" stroke={seam} strokeWidth="1.5" strokeDasharray="2.5 2" strokeLinecap="round" />
            <line x1="8" y1="13.5" x2="13.5" y2="13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case "support":
      case "settings":
      default:
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="12" cy="12" r="3.4" fill={accentSoft} stroke={seam} strokeWidth="1.55" strokeDasharray="2.2 1.6" />
            <path d="M12 3.2 V6 M12 18 V20.8 M3.2 12 H6 M18 12 H20.8 M5.8 5.8 L7.8 7.8 M16.2 16.2 L18.2 18.2 M18.2 5.8 L16.2 7.8 M7.8 16.2 L5.8 18.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
    }
  }

  /* ── 2. LITERARY (Print Folio, Tankobon Parchment & Fountain Nib) ─────── */
  if (family === "literary") {
    switch (name) {
      case "home":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M4 10.5 L12 4 L20 10.5 V19.5 H4 V10.5 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M9.5 19.5 V14 C9.5 12.6 10.6 11.5 12 11.5 C13.4 11.5 14.5 12.6 14.5 14 V19.5" stroke={accent} strokeWidth="1.6" />
          </svg>
        );
      case "browse":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.55" />
            <path d="M15.8 8.2 L13.6 13.6 L8.2 15.8 L10.4 10.4 Z" fill={accentSoft} stroke={accent} strokeWidth="1.5" strokeLinejoin="round" />
            <circle cx="12" cy="12" r="1.1" fill={accent} />
          </svg>
        );
      case "rankings":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M7 4.5 H17 V10 C17 12.8 14.8 15 12 15 C9.2 15 7 12.8 7 10 V4.5 Z" stroke="currentColor" strokeWidth="1.6" fill={accentSoft} />
            <path d="M7 6.5 H4.5 C4.5 9.2 5.5 10.8 7 11.2 M17 6.5 H19.5 C19.5 9.2 18.5 10.8 17 11.2" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
            <path d="M12 15 V19.5 M8.5 19.5 H15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case "leaderboard":
      case "vip":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M4.5 17.5 L6 8.5 L10 12 L12 6 L14 12 L18 8.5 L19.5 17.5 H4.5 Z" stroke="currentColor" strokeWidth="1.6" fill={accentSoft} strokeLinejoin="round" />
            <circle cx="12" cy="13.5" r="1.2" fill={accent} />
            <line x1="5" y1="20" x2="19" y2="20" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case "event":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M12 3.5 L14 9.2 L19.8 11.2 L14 13.2 L12 19 L10 13.2 L4.2 11.2 L10 9.2 Z" stroke={accent} strokeWidth="1.55" fill={accentSoft} strokeLinejoin="round" />
          </svg>
        );
      case "catalog":
      case "library":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M3.5 6 C6.5 5.2 9.5 5.8 12 7.4 C14.5 5.8 17.5 5.2 20.5 6 V18.5 C17.5 17.8 14.5 18.4 12 19.8 C9.5 18.4 6.5 17.8 3.5 18.5 V6 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M12 7.4 V19.8" stroke={accent} strokeWidth="1.5" />
          </svg>
        );
      case "community":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="4" y="4" width="6.8" height="6.8" rx="1.5" stroke="currentColor" strokeWidth="1.55" />
            <rect x="13.2" y="4" width="6.8" height="6.8" rx="1.5" stroke={accent} strokeWidth="1.55" fill={accentSoft} />
            <rect x="4" y="13.2" width="6.8" height="6.8" rx="1.5" stroke="currentColor" strokeWidth="1.55" />
            <rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.5" stroke="currentColor" strokeWidth="1.55" />
          </svg>
        );
      case "tags":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M4.5 11.2 V5.2 H10.5 L19.5 14.2 L13.5 20.2 L4.5 11.2 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <circle cx="8.2" cy="8.2" r="1.3" fill={accent} />
          </svg>
        );
      case "notifications":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M12 4.5 C8.8 4.5 6.8 7 6.5 11 L5 16.5 H19 L17.5 11 C17.2 7 15.2 4.5 12 4.5 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M9.8 17 C10.2 18.8 11 19.6 12 19.6 C13 19.6 13.8 18.8 14.2 17" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case "theme":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M12 3.5 L18.5 15 L14.5 20.5 H9.5 L5.5 15 L12 3.5 Z" stroke="currentColor" strokeWidth="1.6" fill={accentSoft} strokeLinejoin="round" />
            <line x1="12" y1="3.8" x2="12" y2="13.5" stroke={accent} strokeWidth="1.5" />
            <circle cx="12" cy="14" r="1.4" fill={accent} />
          </svg>
        );
      case "search":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="10.8" cy="10.8" r="6.3" stroke="currentColor" strokeWidth="1.65" />
            <line x1="15.5" y1="15.5" x2="20" y2="20" stroke={accent} strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        );
      case "comments":
      case "articles":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="4.5" y="4" width="15" height="16" rx="2" stroke="currentColor" strokeWidth="1.55" />
            <line x1="8" y1="8.5" x2="16" y2="8.5" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
            <line x1="8" y1="12" x2="16" y2="12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="8" y1="15.5" x2="13" y2="15.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        );
      case "support":
      case "settings":
      default:
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="12" cy="12" r="7.8" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="12" cy="12" r="2.8" stroke={accent} strokeWidth="1.55" />
            <path d="M12 4.2 V6.8 M12 17.2 V19.8 M4.2 12 H6.8 M17.2 12 H19.8" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        );
    }
  }

  /* ── 3. MURIM (Eastern Pagoda, Jade Bagua & Scroll Relic) ─────────────── */
  if (family === "murim") {
    switch (name) {
      case "home":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M2.8 11 C6.2 9.8 9.2 7.2 12 4 C14.8 7.2 17.8 9.8 21.2 11" stroke={accent} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M6 10.6 V19.5 H18 V10.6" stroke="currentColor" strokeWidth="1.6" />
            <rect x="10.2" y="14.2" width="3.6" height="5.3" stroke={accent} strokeWidth="1.45" />
          </svg>
        );
      case "browse":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="12,3.2 18.2,5.8 20.8,12 18.2,18.2 12,20.8 5.8,18.2 3.2,12 5.8,5.8" stroke="currentColor" strokeWidth="1.55" />
            <polygon points="12,7 14.2,10.8 17,12 14.2,13.2 12,17 9.8,13.2 7,12 9.8,10.8" fill={accentSoft} stroke={accent} strokeWidth="1.45" strokeLinejoin="round" />
          </svg>
        );
      case "rankings":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M12 3.2 L16.5 8.5 L14.8 16.5 H9.2 L7.5 8.5 L12 3.2 Z" stroke={accent} strokeWidth="1.6" fill={accentSoft} strokeLinejoin="round" />
            <line x1="12" y1="6.5" x2="12" y2="19.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="8" y1="19.8" x2="16" y2="19.8" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case "leaderboard":
      case "vip":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M4 17 L6.5 9 L10 12.5 L12 5.2 L14 12.5 L17.5 9 L20 17 Z" stroke={accent} strokeWidth="1.6" fill={accentSoft} strokeLinejoin="round" />
            <path d="M5.5 19.8 H18.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case "event":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="7" y="5.5" width="10" height="12.5" rx="3" stroke={accent} strokeWidth="1.6" fill={accentSoft} />
            <line x1="9.5" y1="3.5" x2="14.5" y2="3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="12" y1="18" x2="12" y2="21" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case "catalog":
      case "library":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="4.5" y="5" width="15" height="14" rx="2" stroke="currentColor" strokeWidth="1.6" />
            <line x1="8.5" y1="5" x2="8.5" y2="19" stroke={accent} strokeWidth="1.5" />
            <line x1="11.5" y1="9.5" x2="16.2" y2="9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="11.5" y1="13.5" x2="15" y2="13.5" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        );
      case "community":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="12,3.5 16.5,8 12,12.5 7.5,8" stroke={accent} strokeWidth="1.55" fill={accentSoft} />
            <polygon points="7.5,12 11.5,16 7.5,20 3.5,16" stroke="currentColor" strokeWidth="1.5" />
            <polygon points="16.5,12 20.5,16 16.5,20 12.5,16" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        );
      case "tags":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M7.5 3.8 H16.5 L18 7.5 V20.2 L12 17.4 L6 20.2 V7.5 L7.5 3.8 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <circle cx="12" cy="8.2" r="1.4" fill={accent} />
          </svg>
        );
      case "notifications":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M7 6.5 H17 L18.5 16.5 H5.5 L7 6.5 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <line x1="9.5" y1="4" x2="14.5" y2="4" stroke={accent} strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="12" cy="19.2" r="1.5" fill={accent} />
          </svg>
        );
      case "theme":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="1.6" />
            <path d="M12 3.8 A4.1 4.1 0 0 1 12 12 A4.1 4.1 0 0 0 12 20.2" stroke={accent} strokeWidth="1.6" />
            <circle cx="12" cy="8" r="1.2" fill={accent} />
            <circle cx="12" cy="16" r="1.2" fill="currentColor" />
          </svg>
        );
      case "search":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="10.8,4.2 15.5,6.1 17.4,10.8 15.5,15.5 10.8,17.4 6.1,15.5 4.2,10.8 6.1,6.1" stroke="currentColor" strokeWidth="1.6" />
            <line x1="15.6" y1="15.6" x2="20.2" y2="20.2" stroke={accent} strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        );
      case "comments":
      case "articles":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M5 5.5 H19 V16.5 H9.5 L5 19.8 V5.5 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <line x1="8.5" y1="9.8" x2="15.5" y2="9.8" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
            <line x1="8.5" y1="13" x2="13.5" y2="13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        );
      case "support":
      case "settings":
      default:
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="12,3.5 18,6 20.5,12 18,18 12,20.5 6,18 3.5,12 6,6" stroke="currentColor" strokeWidth="1.55" />
            <circle cx="12" cy="12" r="2.8" stroke={accent} strokeWidth="1.6" />
          </svg>
        );
    }
  }

  /* ── 4. CYBER (Astral Code, Tactical Reticle & Hex Nodes) ─────────────── */
  if (family === "cyber") {
    switch (name) {
      case "home":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="12,3.5 20,8.5 20,19.5 4,19.5 4,8.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <polyline points="9,19.5 9,13.5 15,13.5 15,19.5" stroke={accent} strokeWidth="1.6" />
            <circle cx="12" cy="8.8" r="1.3" fill={accent} />
          </svg>
        );
      case "browse":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.55" strokeDasharray="4 2" />
            <polygon points="12,6.5 17.5,12 12,17.5 6.5,12" stroke={accent} strokeWidth="1.55" fill={accentSoft} />
            <circle cx="12" cy="12" r="1.3" fill={accent} />
          </svg>
        );
      case "rankings":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="4" y="13.5" width="4" height="6.5" stroke="currentColor" strokeWidth="1.55" />
            <rect x="10" y="5.5" width="4" height="14.5" stroke={accent} strokeWidth="1.6" fill={accentSoft} />
            <rect x="16" y="9.5" width="4" height="10.5" stroke="currentColor" strokeWidth="1.55" />
          </svg>
        );
      case "leaderboard":
      case "vip":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="12,4 16.5,11 20.5,8 19,18 5,18 3.5,8 7.5,11" stroke={accent} strokeWidth="1.6" fill={accentSoft} strokeLinejoin="round" />
            <line x1="6" y1="20.5" x2="18" y2="20.5" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        );
      case "event":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="12,3 14.4,9.6 21,12 14.4,14.4 12,21 9.6,14.4 3,12 9.6,9.6" stroke={accent} strokeWidth="1.55" fill={accentSoft} />
          </svg>
        );
      case "catalog":
      case "library":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="12,4 20,8 12,12 4,8" stroke={accent} strokeWidth="1.6" fill={accentSoft} strokeLinejoin="round" />
            <polyline points="4,12.5 12,16.5 20,12.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <polyline points="4,16.5 12,20.5 20,16.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
        );
      case "community":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="6.5" cy="7" r="2.5" stroke={accent} strokeWidth="1.6" />
            <circle cx="17.5" cy="7" r="2.5" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="12" cy="17.5" r="2.7" stroke={accent} strokeWidth="1.6" fill={accentSoft} />
            <path d="M8.8 8.2 L15.2 8.2 M7.8 9.2 L10.8 15.2 M16.2 9.2 L13.2 15.2" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        );
      case "tags":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="4.5,5 12.5,5 20,12.5 12.5,20 4.5,12" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <rect x="7.4" y="7.8" width="2.4" height="2.4" fill={accent} />
          </svg>
        );
      case "notifications":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <path d="M7 10 C7 7.2 9.2 5 12 5 C14.8 5 17 7.2 17 10 V15.5 L19 17.5 H5 L7 15.5 V10 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <line x1="10" y1="20" x2="14" y2="20" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        );
      case "theme":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="12,3.5 19.8,8 19.8,16 12,20.5 4.2,16 4.2,8" stroke="currentColor" strokeWidth="1.6" />
            <polygon points="12,7.5 16,14.5 8,14.5" stroke={accent} strokeWidth="1.55" fill={accentSoft} />
          </svg>
        );
      case "search":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <circle cx="10.5" cy="10.5" r="6" stroke="currentColor" strokeWidth="1.65" />
            <path d="M10.5 6.8 V8.4 M10.5 12.6 V14.2 M6.8 10.5 H8.4 M12.6 10.5 H14.2" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
            <line x1="15.2" y1="15.2" x2="20" y2="20" stroke={accent} strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        );
      case "comments":
      case "articles":
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <rect x="3.8" y="4.8" width="16.4" height="14.4" rx="2" stroke="currentColor" strokeWidth="1.6" />
            <polyline points="7.5,9.5 10.2,12 7.5,14.5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="12.2" y1="14.5" x2="16.5" y2="14.5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case "support":
      case "settings":
      default:
        return (
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
            <polygon points="12,3.5 19.4,7.8 19.4,16.2 12,20.5 4.6,16.2 4.6,7.8" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="12" cy="12" r="3" stroke={accent} strokeWidth="1.6" />
          </svg>
        );
    }
  }

  /* ── 5. SOVEREIGN (Dark Editorial Architectural Vectors) ──────────────── */
  switch (name) {
    case "home":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M3.8 10.6 L12 3.8 L20.2 10.6 V19.8 H3.8 V10.6 Z" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
          <path d="M9.6 19.8 V13.8 H14.4 V19.8" stroke={accent} strokeWidth="1.65" strokeLinejoin="round" />
        </svg>
      );
    case "browse":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
          <polygon points="16.2,7.8 13.8,13.8 7.8,16.2 10.2,10.2" fill={accentSoft} stroke={accent} strokeWidth="1.55" strokeLinejoin="round" />
        </svg>
      );
    case "rankings":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M7 4.5 H17 V9.5 C17 12.5 14.8 14.8 12 14.8 C9.2 14.8 7 12.5 7 9.5 V4.5 Z" stroke="currentColor" strokeWidth="1.65" />
          <path d="M7 6.5 H4.5 V8.5 C4.5 10.2 5.6 11.2 7 11.5 M17 6.5 H19.5 V8.5 C19.5 10.2 18.4 11.2 17 11.5" stroke={accent} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M12 14.8 V19.5 M8.5 19.5 H15.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
        </svg>
      );
    case "leaderboard":
    case "vip":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M3.8 17.2 L5.6 8.2 L9.8 12 L12 5.2 L14.2 12 L18.4 8.2 L20.2 17.2 Z" stroke="currentColor" strokeWidth="1.65" fill={accentSoft} strokeLinejoin="round" />
          <line x1="4.5" y1="20" x2="19.5" y2="20" stroke={accent} strokeWidth="1.65" strokeLinecap="round" />
        </svg>
      );
    case "event":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M12 3.2 L14.1 9.4 L20.3 11.5 L14.1 13.6 L12 19.8 L9.9 13.6 L3.7 11.5 L9.9 9.4 Z" stroke={accent} strokeWidth="1.6" fill={accentSoft} strokeLinejoin="round" />
        </svg>
      );
    case "catalog":
    case "library":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M4 5.5 H10.5 C11.4 5.5 12 6.1 12 7 V19.2 C12 18.4 11.3 17.8 10.5 17.8 H4 V5.5 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M20 5.5 H13.5 C12.6 5.5 12 6.1 12 7 V19.2 C12 18.4 12.7 17.8 13.5 17.8 H20 V5.5 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="12" y1="6.8" x2="12" y2="19.2" stroke={accent} strokeWidth="1.6" />
        </svg>
      );
    case "community":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <rect x="3.8" y="3.8" width="7" height="7" rx="1.8" stroke="currentColor" strokeWidth="1.6" />
          <rect x="13.2" y="3.8" width="7" height="7" rx="1.8" stroke={accent} strokeWidth="1.6" fill={accentSoft} />
          <rect x="3.8" y="13.2" width="7" height="7" rx="1.8" stroke="currentColor" strokeWidth="1.6" />
          <rect x="13.2" y="13.2" width="7" height="7" rx="1.8" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    case "tags":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M4.2 11.2 V4.8 H10.6 L19.8 14 L13.4 20.4 L4.2 11.2 Z" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
          <circle cx="8" cy="8" r="1.35" fill={accent} />
        </svg>
      );
    case "notifications":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M12 4.5 C8.8 4.5 6.8 6.8 6.5 10.8 L4.8 16.5 H19.2 L17.5 10.8 C17.2 6.8 15.2 4.5 12 4.5 Z" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
          <path d="M10 17.2 C10.4 18.8 11.1 19.6 12 19.6 C12.9 19.6 13.6 18.8 14 17.2" stroke={accent} strokeWidth="1.65" strokeLinecap="round" />
        </svg>
      );
    case "theme":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M12 3.8 C7.5 3.8 3.8 7.5 3.8 12 C3.8 16.5 7.5 20.2 12 20.2 C13.4 20.2 14.3 19.2 14.3 18 C14.3 17.3 14 16.8 14 16.2 C14 15.2 14.8 14.5 15.8 14.5 H17.2 C19.1 14.5 20.4 13.1 20.2 11.1 C19.8 6.9 16.2 3.8 12 3.8 Z" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="8.5" cy="10.5" r="1.2" fill={accent} />
          <circle cx="12" cy="8" r="1.2" fill="currentColor" />
          <circle cx="15.5" cy="10.2" r="1.2" fill={accent} />
        </svg>
      );
    case "search":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="10.8" cy="10.8" r="6.4" stroke="currentColor" strokeWidth="1.7" />
          <line x1="15.5" y1="15.5" x2="20.2" y2="20.2" stroke={accent} strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case "comments":
    case "articles":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <path d="M4.5 5.2 H19.5 V16.2 H9.2 L4.5 19.6 V5.2 Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="8.2" y1="9.5" x2="15.8" y2="9.5" stroke={accent} strokeWidth="1.55" strokeLinecap="round" />
          <line x1="8.2" y1="12.8" x2="13.4" y2="12.8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
        </svg>
      );
    case "support":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="3.4" stroke={accent} strokeWidth="1.6" />
          <path d="M6.2 6.2 L9.5 9.5 M14.5 14.5 L17.8 17.8 M17.8 6.2 L14.5 9.5 M9.5 14.5 L6.2 17.8" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case "settings":
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="3" stroke={accent} strokeWidth="1.65" />
          <path d="M12 3.6 V6.2 M12 17.8 V20.4 M3.6 12 H6.2 M17.8 12 H20.4 M6.1 6.1 L7.9 7.9 M16.1 16.1 L17.9 17.9 M17.9 6.1 L16.1 7.9 M7.9 16.1 L6.1 17.9" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
        </svg>
      );
  }
}
