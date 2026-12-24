"use client";

import React from "react";

export type TrackerProviderId =
  | "anilist"
  | "mal"
  | "kuroiru"
  | "mangaupdates"
  | "mangabaka"
  | "kenmei"
  | "animeplanet"
  | "kitsu"
  | "ann"
  | "comick"
  | "toraka"
  | "source";

export type TrackerLinksMap = Partial<Record<TrackerProviderId, string>>;

/**
 * Exact ordered list of the 11 external series trackers displayed on atsu.moe
 * (plus optional 12th custom `source` globe slot when a series defines an external source URL).
 */
export const ATSU_TRACKER_ORDER: readonly Exclude<TrackerProviderId, "source">[] = [
  "anilist",
  "mal",
  "kuroiru",
  "mangaupdates",
  "mangabaka",
  "kenmei",
  "animeplanet",
  "kitsu",
  "ann",
  "comick",
  "toraka",
] as const;

const NOVEL_DEFAULT_TRACKERS = new Set<TrackerProviderId>([
  "mal",
  "kuroiru",
  "mangaupdates",
  "mangabaka",
  "animeplanet",
  "kitsu",
  "ann",
]);

export interface ResolvedSeriesTracker {
  id: TrackerProviderId;
  name: string;
  tooltip: string;
  href: string;
  hoverClass: string;
}

function sanitizeHttpsUrl(candidate: unknown): string | null {
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function toKebabSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function extractSeriesTrackerLinks(seriesRecord?: any): {
  links: TrackerLinksMap;
  anilistId: number | null;
  malId: number | null;
  comickKey: string | null;
  sourceLabel: string | null;
} {
  const cms =
    seriesRecord && typeof seriesRecord.cms_metadata === "object" && seriesRecord.cms_metadata
      ? seriesRecord.cms_metadata
      : {};
  const rawLinks =
    (cms && typeof cms.tracker_links === "object" && cms.tracker_links) ||
    (seriesRecord && typeof seriesRecord.tracker_links === "object" && seriesRecord.tracker_links) ||
    {};

  const links: TrackerLinksMap = {};
  for (const key of [...ATSU_TRACKER_ORDER, "source"] as TrackerProviderId[]) {
    const safe = sanitizeHttpsUrl((rawLinks as Record<string, unknown>)[key]);
    if (safe) links[key] = safe;
  }

  const directSource =
    links.source || sanitizeHttpsUrl(cms?.source_url) || sanitizeHttpsUrl(seriesRecord?.source_url);
  if (directSource) links.source = directSource;

  const rawAnilist = Number(cms?.anilist_id ?? seriesRecord?.anilist_id ?? 0);
  const rawMal = Number(cms?.mal_id ?? seriesRecord?.mal_id ?? 0);
  const comickKeyRaw = String(
    cms?.comick_slug || cms?.comick_hid || seriesRecord?.comick_slug || ""
  ).trim();

  return {
    links,
    anilistId: Number.isInteger(rawAnilist) && rawAnilist > 0 ? rawAnilist : null,
    malId: Number.isInteger(rawMal) && rawMal > 0 ? rawMal : null,
    comickKey: /^[A-Za-z0-9_-]{2,140}$/.test(comickKeyRaw) ? comickKeyRaw : null,
    sourceLabel:
      typeof cms?.source_name === "string" && cms.source_name.trim()
        ? cms.source_name.trim()
        : null,
  };
}

/**
 * Resolves the ordered list of external trackers for a series, matching atsu.moe's
 * 11-tracker Manga/Manhwa/Manhua grid and Novel subset while honoring stored deep links.
 */
export function resolveSeriesTrackers({
  title,
  slug,
  seriesType,
  seriesRecord,
  trackerLinks,
}: {
  title: string;
  slug?: string | null;
  seriesType?: string | null;
  seriesRecord?: any;
  trackerLinks?: TrackerLinksMap;
}): ResolvedSeriesTracker[] {
  const cleanTitle = (title || slug || "manga").trim();
  const q = encodeURIComponent(cleanTitle);
  const cleanSlug = toKebabSlug(slug || cleanTitle) || "manga";
  const isNovel = String(seriesType || seriesRecord?.type || "").toLowerCase() === "novel";

  const extracted = extractSeriesTrackerLinks(seriesRecord);
  const mergedLinks: TrackerLinksMap = { ...extracted.links };
  if (trackerLinks) {
    for (const [k, v] of Object.entries(trackerLinks)) {
      const safe = sanitizeHttpsUrl(v);
      if (safe) mergedLinks[k as TrackerProviderId] = safe;
    }
  }

  const catalog: Record<
    Exclude<TrackerProviderId, "source">,
    { name: string; tooltip: string; defaultHref: string; hoverClass: string }
  > = {
    anilist: {
      name: "AniList",
      tooltip: "AniList",
      defaultHref: extracted.anilistId
        ? `https://anilist.co/manga/${extracted.anilistId}`
        : `https://anilist.co/search/manga?search=${q}`,
      hoverClass: "hover:border-[#02A9FF]/65 hover:bg-[#02A9FF]/12",
    },
    mal: {
      name: "MyAnimeList",
      tooltip: "MyAnimeList",
      defaultHref: extracted.malId
        ? `https://myanimelist.net/manga/${extracted.malId}`
        : `https://myanimelist.net/manga.php?q=${q}`,
      hoverClass: "hover:border-[#2E51A2]/75 hover:bg-[#2E51A2]/14",
    },
    kuroiru: {
      name: "Kuroiru",
      tooltip: "Kuroiru",
      defaultHref: extracted.malId
        ? `https://kuroiru.co/manga/${extracted.malId}`
        : `https://kuroiru.co/app/manga?q=${q}`,
      hoverClass: "hover:border-[#F43F5E]/60 hover:bg-[#F43F5E]/12",
    },
    mangaupdates: {
      name: "MangaUpdates",
      tooltip: "MangaUpdates",
      defaultHref: `https://www.mangaupdates.com/site/search/result?search=${q}`,
      hoverClass: "hover:border-[#F58220]/65 hover:bg-[#F58220]/12",
    },
    mangabaka: {
      name: "MangaBaka",
      tooltip: "MangaBaka - Manga & Light Novel database",
      defaultHref: `https://mangabaka.org/search?q=${q}`,
      hoverClass: "hover:border-[#2DD4BF]/65 hover:bg-[#2DD4BF]/12",
    },
    kenmei: {
      name: "Kenmei",
      tooltip: "Kenmei",
      defaultHref: `https://www.kenmei.co/discovery?search=${q}`,
      hoverClass: "hover:border-[#FBBF24]/65 hover:bg-[#FBBF24]/12",
    },
    animeplanet: {
      name: "Anime-Planet",
      tooltip: "Anime-Planet",
      defaultHref: `https://www.anime-planet.com/manga/all?name=${q}`,
      hoverClass: "hover:border-[#F05537]/65 hover:bg-[#F05537]/12",
    },
    kitsu: {
      name: "Kitsu",
      tooltip: "Kitsu",
      defaultHref: `https://kitsu.io/manga?text=${q}`,
      hoverClass: "hover:border-[#FC755B]/65 hover:bg-[#FC755B]/12",
    },
    ann: {
      name: "Anime News Network",
      tooltip: "Anime News Network",
      defaultHref: `https://www.animenewsnetwork.com/encyclopedia/search/name?only=manga&q=${q}`,
      hoverClass: "hover:border-[#38BDF8]/65 hover:bg-[#38BDF8]/12",
    },
    comick: {
      name: "Comick",
      tooltip: "Comick",
      defaultHref: extracted.comickKey
        ? `https://comick.dev/comic/${encodeURIComponent(extracted.comickKey)}`
        : `https://comick.dev/search?q=${q}`,
      hoverClass: "hover:border-[#A78BFA]/65 hover:bg-[#A78BFA]/12",
    },
    toraka: {
      name: "Toraka",
      tooltip: "Toraka",
      defaultHref: `https://toraka.com/comics/${encodeURIComponent(cleanSlug)}`,
      hoverClass: "hover:border-[#0EA5E9]/65 hover:bg-[#0EA5E9]/12",
    },
  };

  const out: ResolvedSeriesTracker[] = [];
  for (const id of ATSU_TRACKER_ORDER) {
    const explicitHref = mergedLinks[id];
    if (isNovel && !NOVEL_DEFAULT_TRACKERS.has(id) && !explicitHref) {
      continue;
    }
    const meta = catalog[id];
    out.push({
      id,
      name: meta.name,
      tooltip: meta.tooltip,
      href: explicitHref || meta.defaultHref,
      hoverClass: meta.hoverClass,
    });
  }

  if (mergedLinks.source) {
    const srcName = extracted.sourceLabel || "External Source";
    out.push({
      id: "source",
      name: srcName,
      tooltip: srcName,
      href: mergedLinks.source,
      hoverClass: "hover:border-slate-400/65 hover:bg-slate-400/12",
    });
  }

  return out;
}

/**
 * Handcrafted brand SVG marks for all 11+1 atsu.moe trackers (crisp at every DPI,
 * zero external image dependencies, high contrast on dark, light, and Knit themes).
 */
export function TrackerBrandLogo({
  providerId,
  className = "h-7 w-7",
}: {
  providerId: TrackerProviderId;
  className?: string;
}) {
  switch (providerId) {
    case "anilist":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Right cyan AniList "L" wing */}
          <path
            d="M14.85 3.4c-.64 0-1 .36-1 1v1l2.14 6.12v4.84h5.96c.64 0 1 .36 1 1v2.26c0 .64-.36 1-1 1h-9.22V4.4c0-.64.36-1 1-1h1.12Z"
            fill="#02A9FF"
          />
          {/* Left bold "A" monogram */}
          <path
            d="M6.45 3.4 0.55 20.62h4.56l1-2.92h4.98l.98 2.92h4.62L10.8 3.4H6.45Zm.78 10.48 1.38-4.28 1.4 4.28H7.23Z"
            fill="currentColor"
          />
        </svg>
      );

    case "mal":
      return (
        <svg viewBox="0 0 28 24" className={className} aria-hidden="true">
          {/* Clean bold MAL monogram matching atsu.moe's MAL tile */}
          <path
            d="M1.4 17.2V6.8h2.35l2.1 4.95L7.95 6.8H10.3v10.4H8.15v-6.1L6.4 15.05h-1.1L3.55 11.1v6.1H1.4Zm10.25 0c.22-5.75 2.08-10.4 4.65-10.4 2.57 0 4.43 4.65 4.65 10.4h-2.32c-.14-1.46-.4-2.7-.77-3.58h-3.12c-.37.88-.63 2.12-.77 3.58h-2.32Zm3.25-5.58h2.8c-.4-1.38-.88-2.34-1.4-2.34-.52 0-1 .96-1.4 2.34Zm7.2-4.82h2.32v8.28h2.98v2.12H22.1V6.8Z"
            fill="currentColor"
          />
        </svg>
      );

    case "kuroiru":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Circular dark-haired anime mascot medallion with glowing crimson eyes */}
          <circle cx="12" cy="12" r="10.5" fill="#1C1A27" stroke="#4B4463" strokeWidth="1.2" />
          {/* Cat-ear dark silhouette & hair crown */}
          <path
            d="M5.2 9.4 6.6 4.7l3.2 2.2c1.4-.35 3-.35 4.4 0l3.2-2.2 1.4 4.7c.7 1.8.6 4.5-.5 6.8H5.7c-1.1-2.3-1.2-5-.5-6.8Z"
            fill="#2B273B"
          />
          {/* Face */}
          <path
            d="M7.5 11.4c0-2.2 2-3.7 4.5-3.7s4.5 1.5 4.5 3.7c0 2.9-1.9 5.3-4.5 5.3s-4.5-2.4-4.5-5.3Z"
            fill="#F6E6DC"
          />
          {/* Jagged front bangs */}
          <path
            d="M7.1 11.6c.2-2.7 2.1-4.5 4.9-4.5s4.7 1.8 4.9 4.5l-1.5-1.3-.9 1.7-1.2-1.6-1.3 1.8-1.3-1.8-1.2 1.6-.9-1.7-1.5 1.3Z"
            fill="#171522"
          />
          {/* Glowing ruby eyes + catchlights */}
          <ellipse cx="9.8" cy="13.1" rx="1.15" ry="1.3" fill="#F43F5E" />
          <ellipse cx="14.2" cy="13.1" rx="1.15" ry="1.3" fill="#F43F5E" />
          <circle cx="9.45" cy="12.65" r="0.4" fill="#FFFFFF" />
          <circle cx="13.85" cy="12.65" r="0.4" fill="#FFFFFF" />
        </svg>
      );

    case "mangaupdates":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Bold stylized slanted orange "M" monogram (atsu.moe mu.svg silhouette) */}
          <path
            d="M4.6 19.6c-.95 0-1.55-.72-1.35-1.66L6.05 5.3c.18-.82.88-1.38 1.72-1.38h1.55c.76 0 1.38.48 1.6 1.2l1.62 5.42 3.12-5.46c.38-.66 1.04-1.16 1.8-1.16h1.54c.96 0 1.56.74 1.36 1.68l-2.8 12.64c-.18.82-.88 1.36-1.72 1.36h-1.18c-.92 0-1.52-.7-1.33-1.62l1.58-7.42-2.66 4.65c-.36.62-.98.98-1.68.98-.7 0-1.26-.42-1.46-1.1l-1.35-4.53-1.56 7.42c-.18.84-.86 1.62-1.6 1.62Z"
            fill="#F58220"
          />
        </svg>
      );

    case "mangabaka":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Rounded-square teal-haired anime character bust emblem */}
          <rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="#1A2630" stroke="#2DD4BF" strokeOpacity="0.45" strokeWidth="1.1" />
          {/* Collar / shoulders */}
          <path d="M5.2 21.5c.8-2.6 3.3-4.1 6.8-4.1s6 1.5 6.8 4.1H5.2Z" fill="#0F172A" />
          <path d="M9.6 17.5 12 20.4l2.4-2.9" fill="#38BDF8" />
          {/* Face */}
          <path
            d="M7.7 11.6c0-2.3 1.9-3.9 4.3-3.9s4.3 1.6 4.3 3.9c0 2.7-1.8 5-4.3 5s-4.3-2.3-4.3-5Z"
            fill="#FCE5D4"
          />
          {/* Spiky teal/emerald anime hair & bangs */}
          <path
            d="M5.4 11.2c-.2-3.8 2.6-6.9 6.6-6.9 1.7 0 3.2.5 4.4 1.5l1.7-.7-.8 2c.9 1.1 1.3 2.5 1.2 4.1l-1.7-1.2-.8 1.9-1.4-1.8-1.2 2-1.4-2-1.3 2-1.1-1.9-1 1.7-1.6-1.2-.6.5Z"
            fill="#2DD4BF"
          />
          {/* Eyes */}
          <circle cx="9.9" cy="12.9" r="1.05" fill="#0F766E" />
          <circle cx="14.1" cy="12.9" r="1.05" fill="#0F766E" />
          <circle cx="9.6" cy="12.55" r="0.35" fill="#FFFFFF" />
          <circle cx="13.8" cy="12.55" r="0.35" fill="#FFFFFF" />
        </svg>
      );

    case "kenmei":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Gold stylized "明" (Kenmei) emblem */}
          {/* Left "日" sun radical */}
          <path
            d="M3.4 5.2h6.4v12.2H3.4V5.2Zm2 2v3.1h2.4V7.2H5.4Zm0 5.1v3.1h2.4v-3.1H5.4Z"
            fill="#FBBF24"
          />
          {/* Right "月" moon radical + dynamic sweeping brushstroke */}
          <path
            d="M11.6 4.4h6.9l2.1 14.4c.12.85-.46 1.55-1.32 1.55-.68 0-1.24-.45-1.42-1.1l-.78-3.05h-3.48c-.32 1.62-.98 3.04-2.05 4.15l-1.45-1.38c1.12-1.16 1.68-2.75 1.68-4.82V4.4Zm2 2v2.7h3.32l-.38-2.7H13.6Zm0 4.6v3.15h3.95l-.44-3.15H13.6Z"
            fill="#F59E0B"
          />
        </svg>
      );

    case "animeplanet":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Back arc of tilted Saturn ring */}
          <path
            d="M2.4 14.7c-.5-1.2 3.2-3.7 8.7-5.7 5.5-2 10.1-2.5 10.6-1.3"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          {/* Coral-vermilion planet sphere */}
          <circle cx="12" cy="12" r="6.4" fill="#F05537" />
          {/* Highlight crescent */}
          <path
            d="M8.3 8.5A5.2 5.2 0 0 1 14.8 7"
            fill="none"
            stroke="#FED7AA"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.75"
          />
          {/* Cute mascot eyes */}
          <circle cx="10.2" cy="11.2" r="0.85" fill="#2A120D" />
          <circle cx="13.8" cy="10.6" r="0.85" fill="#2A120D" />
          {/* Front arc of tilted Saturn ring */}
          <path
            d="M21.7 7.7c.5 1.2-3.2 3.8-8.7 5.8-5.5 2-10.1 2.6-10.6 1.2"
            fill="none"
            stroke="#FBBF24"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );

    case "kitsu":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Coral-orange (#FC755B) kitsune fox silhouette */}
          <path
            d="M4.3 3.4 9.3 7.3c1.65-.45 3.75-.45 5.4 0l5-3.9-.9 7.25c.85 1.32 1.15 2.85.65 4.38-.82 2.42-3.75 4.52-7.45 5.67-3.7-1.15-6.63-3.25-7.45-5.67-.5-1.53-.2-3.06.65-4.38L4.3 3.4Z"
            fill="#FC755B"
          />
          <path
            d="M7.6 12.3 10.4 13.7 8.3 15 7.6 12.3Zm8.8 0-2.8 1.4 2.1 1.3.7-2.7ZM12 17.1l-1.3 1.5L12 19.7l1.3-1.1L12 17.1Z"
            fill="#FFF5F2"
          />
        </svg>
      );

    case "ann":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Three overlapping glossy teal / cyan / cobalt circles (Anime News Network) */}
          <circle cx="8.6" cy="8.6" r="5.3" fill="#10B981" fillOpacity="0.92" />
          <circle cx="12" cy="12" r="5.4" fill="#38BDF8" fillOpacity="0.88" />
          <circle cx="15.2" cy="15.2" r="5.3" fill="#2563EB" fillOpacity="0.9" />
          <circle
            cx="12"
            cy="12"
            r="5.4"
            fill="none"
            stroke="#E0F2FE"
            strokeOpacity="0.45"
            strokeWidth="0.9"
          />
        </svg>
      );

    case "comick":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Cute chibi white unicorn-hoodie mascot (Comick) */}
          {/* Ears */}
          <path d="M5.2 9.2 4.6 4.8l4.1 2.1Z" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="0.9" />
          <path d="M18.8 9.2 19.4 4.8l-4.1 2.1Z" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="0.9" />
          {/* Pastel mane tufts */}
          <circle cx="9.2" cy="6.4" r="1.8" fill="#F472B6" />
          <circle cx="14.8" cy="6.4" r="1.8" fill="#38BDF8" />
          {/* White hoodie head */}
          <ellipse
            cx="12"
            cy="13.2"
            rx="7.4"
            ry="6.8"
            fill="#F8FAFC"
            stroke="#CBD5E1"
            strokeWidth="1"
          />
          {/* Golden unicorn horn */}
          <path d="M12 1.8 10.1 7.6h3.8L12 1.8Z" fill="#FBBF24" stroke="#D97706" strokeWidth="0.7" />
          {/* Kawaii eyes & blush */}
          <circle cx="9.3" cy="13.2" r="1.15" fill="#1E293B" />
          <circle cx="14.7" cy="13.2" r="1.15" fill="#1E293B" />
          <circle cx="9" cy="12.8" r="0.38" fill="#FFFFFF" />
          <circle cx="14.4" cy="12.8" r="0.38" fill="#FFFFFF" />
          <ellipse cx="7.4" cy="14.8" rx="1.1" ry="0.65" fill="#FDA4AF" />
          <ellipse cx="16.6" cy="14.8" rx="1.1" ry="0.65" fill="#FDA4AF" />
          <path
            d="M10.7 15.2q1.3 1.1 2.6 0"
            fill="none"
            stroke="#334155"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </svg>
      );

    case "toraka":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* 2×2 grid of four rounded blue/cyan/emerald petals (Toraka) */}
          <path
            d="M3 6.5A3.5 3.5 0 0 1 6.5 3h4.5v8H6.5A3.5 3.5 0 0 1 3 7.5v-1Z"
            fill="#10B981"
          />
          <rect x="13" y="3" width="8" height="8" rx="3.2" fill="#38BDF8" />
          <rect x="3" y="13" width="8" height="8" rx="3.2" fill="#06B6D4" />
          <path
            d="M13 13h4.5A3.5 3.5 0 0 1 21 16.5v1A3.5 3.5 0 0 1 17.5 21H13v-8Z"
            fill="#2563EB"
          />
        </svg>
      );

    case "source":
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3.5 9h17M3.5 15h17" />
          <ellipse cx="12" cy="12" rx="4.2" ry="9" />
        </svg>
      );
  }
}

interface ExternalTrackerLogosProps {
  title: string;
  slug?: string | null;
  seriesType?: string | null;
  seriesRecord?: any;
  trackerLinks?: TrackerLinksMap;
  compact?: boolean;
  className?: string;
}

/**
 * Complete atsu.moe external series trackers grid (AniList, MyAnimeList, Kuroiru,
 * MangaUpdates, MangaBaka, Kenmei, Anime-Planet, Kitsu, Anime News Network, Comick,
 * Toraka, plus optional External Source globe) — pure brand SVG marks, zero text clutter.
 */
export function ExternalTrackerLogos({
  title,
  slug,
  seriesType,
  seriesRecord,
  trackerLinks,
  compact = false,
  className = "",
}: ExternalTrackerLogosProps) {
  const trackers = React.useMemo(
    () =>
      resolveSeriesTrackers({
        title,
        slug,
        seriesType,
        seriesRecord,
        trackerLinks,
      }),
    [title, slug, seriesType, seriesRecord, trackerLinks]
  );

  if (trackers.length === 0) return null;

  return (
    <div
      data-no-snow
      data-testid="external-tracker-logos"
      className={
        compact
          ? `flex flex-wrap items-center gap-1.5 empty:hidden ${className}`
          : `grid grid-cols-4 gap-2 empty:hidden ${className}`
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
          title={tr.tooltip}
          aria-label={`Track ${title} on ${tr.name}`}
          data-tracker-id={tr.id}
          className={`inline-flex items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--surface-1)] text-foreground transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
            compact ? "h-8 w-8 rounded-lg" : "h-[46px] w-full"
          } ${tr.hoverClass}`}
        >
          <TrackerBrandLogo
            providerId={tr.id}
            className={compact ? "h-[18px] w-[18px]" : "h-7 w-7"}
          />
        </a>
      ))}
    </div>
  );
}
