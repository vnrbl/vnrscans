"use client";

import React from "react";

interface ExternalTrackerLogosProps {
  title: string;
  compact?: boolean;
  className?: string;
}

/**
 * Pure brand SVG marks for external manga/manhwa trackers (AniList, MyAnimeList,
 * MangaUpdates, Kitsu) — zero text labels, accessible via aria-label & tooltip.
 */
export function ExternalTrackerLogos({
  title,
  compact = false,
  className = "",
}: ExternalTrackerLogosProps) {
  const q = encodeURIComponent(title);

  const trackers = [
    {
      id: "anilist",
      name: "AniList",
      href: `https://anilist.co/search/manga?search=${q}`,
      hoverBorder: "hover:border-[#02A9FF]/60 hover:bg-[#02A9FF]/10",
      logo: (
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
          {/* Right cyan AniList wing */}
          <path
            d="M14.84 3.2c-.66 0-1.03.37-1.03 1.03v1.02l2.18 6.23v4.92h6.06c.66 0 1.03.37 1.03 1.03v2.34c0 .66-.37 1.03-1.03 1.03h-9.4V4.23c0-.66.37-1.03 1.03-1.03h1.16Z"
            fill="#02A9FF"
          />
          {/* Left sculpted A mark */}
          <path
            d="M6.42 3.2 0.4 20.8h4.66l1.02-2.98h5.1l1 2.98h4.72L10.88 3.2H6.42Zm.8 10.68 1.41-4.36 1.43 4.36H7.22Z"
            fill="currentColor"
          />
        </svg>
      ),
    },
    {
      id: "mal",
      name: "MyAnimeList",
      href: `https://myanimelist.net/manga.php?q=${q}`,
      hoverBorder: "hover:border-[#2E51A2]/75 hover:bg-[#2E51A2]/15",
      logo: (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <rect x="1" y="3" width="22" height="18" rx="4.5" fill="#2E51A2" />
          {/* Official MAL monogram silhouette paths (curved-arch A between M and L) */}
          <path
            d="M3.6 15.6V8.4h1.55l1.45 3.35L8.05 8.4H9.6v7.2H8.15v-4.25l-1.2 2.7h-.7l-1.2-2.7v4.25H3.6Zm7.15 0c.12-3.95 1.42-7.2 3.18-7.2 1.76 0 3.06 3.25 3.18 7.2h-1.6c-.1-1.02-.28-1.88-.53-2.48h-2.1c-.25.6-.43 1.46-.53 2.48h-1.6Zm2.22-3.85h1.92c-.28-.96-.6-1.62-.96-1.62-.36 0-.68.66-.96 1.62Zm4.88-3.35h1.6v5.75h2.05v1.45h-3.65V8.4Z"
            fill="#FFFFFF"
          />
        </svg>
      ),
    },
    {
      id: "mangaupdates",
      name: "MangaUpdates",
      href: `https://www.mangaupdates.com/site/search/result?search=${q}`,
      hoverBorder: "hover:border-[#F47B20]/60 hover:bg-[#F47B20]/10",
      logo: (
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
          {/* Open manga folio + release beacon emblem */}
          <path
            d="M3 5.5A2.5 2.5 0 0 1 5.5 3c2.45 0 4.65.85 6.5 2.35V20c-1.85-1.35-4.05-2.1-6.5-2.1A2.5 2.5 0 0 1 3 15.4V5.5Z"
            fill="#F47B20"
          />
          <path
            d="M21 5.5A2.5 2.5 0 0 0 18.5 3c-2.45 0-4.65.85-6.5 2.35V20c1.85-1.35 4.05-2.1 6.5-2.1A2.5 2.5 0 0 0 21 15.4V5.5Z"
            fill="#38BDF8"
            fillOpacity="0.9"
          />
          <circle cx="17.5" cy="7.5" r="2" fill="#FFF7ED" />
        </svg>
      ),
    },
    {
      id: "kitsu",
      name: "Kitsu",
      href: `https://kitsu.io/manga?text=${q}`,
      hoverBorder: "hover:border-[#F75239]/60 hover:bg-[#F75239]/10",
      logo: (
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
          {/* Kitsu geometric kitsune fox-mask emblem */}
          <path
            d="M4.2 3.2 9.4 7.3c1.65-.45 3.55-.45 5.2 0l5.2-4.1-.95 7.45c.85 1.35 1.15 2.9.65 4.45-.8 2.4-3.75 4.5-7.5 5.7-3.75-1.2-6.7-3.3-7.5-5.7-.5-1.55-.2-3.1.65-4.45L4.2 3.2Z"
            fill="#F75239"
          />
          <path
            d="M7.6 12.4 10.4 13.8 8.3 15.1 7.6 12.4Zm8.8 0-2.8 1.4 2.1 1.3.7-2.7ZM12 17.2l-1.35 1.55L12 19.9l1.35-1.15L12 17.2Z"
            fill="#FFF5F2"
          />
        </svg>
      ),
    },
  ] as const;

  return (
    <div
      data-no-snow
      className={
        compact
          ? `flex items-center gap-1.5 ${className}`
          : `grid grid-cols-4 gap-2 ${className}`
      }
      role="group"
      aria-label="External series trackers"
    >
      {trackers.map((tr) => (
        <a
          key={tr.id}
          href={tr.href}
          target="_blank"
          rel="noopener noreferrer"
          title={`Track on ${tr.name}`}
          aria-label={`Search ${title} on ${tr.name}`}
          className={`inline-flex items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--surface-1)] text-foreground transition-all duration-150 hover:-translate-y-0.5 ${
            compact ? "h-8 w-8" : "h-11 w-full"
          } ${tr.hoverBorder}`}
        >
          {tr.logo}
        </a>
      ))}
    </div>
  );
}
