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

export const TRACKER_OFFICIAL_LOGO_PATHS: Record<TrackerProviderId, string> = {
  anilist: "/trackers/anilist.svg",
  mal: "/trackers/mal.svg",
  kuroiru: "/trackers/kuroiru.png",
  mangaupdates: "/trackers/mangaupdates.svg",
  mangabaka: "/trackers/mangabaka.png",
  kenmei: "/trackers/kenmei.png",
  animeplanet: "/trackers/animeplanet.svg",
  kitsu: "/trackers/kitsu.svg",
  ann: "/trackers/ann.svg",
  comick: "/trackers/comick.png",
  toraka: "/trackers/toraka.svg",
  source: "/trackers/source.svg",
};

export interface ResolvedSeriesTracker {
  id: TrackerProviderId;
  name: string;
  tooltip: string;
  href: string;
  logoSrc: string;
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
  mangabakaId: number | null;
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
  const rawMangabaka = Number(cms?.mangabaka_id ?? seriesRecord?.mangabaka_id ?? 0);
  const comickKeyRaw = String(
    cms?.comick_slug || cms?.comick_hid || seriesRecord?.comick_slug || ""
  ).trim();

  return {
    links,
    anilistId: Number.isInteger(rawAnilist) && rawAnilist > 0 ? rawAnilist : null,
    malId: Number.isInteger(rawMal) && rawMal > 0 ? rawMal : null,
    mangabakaId: Number.isInteger(rawMangabaka) && rawMangabaka > 0 ? rawMangabaka : null,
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
      defaultHref: extracted.mangabakaId
        ? `https://mangabaka.org/${isNovel ? "novel" : "manga"}/${extracted.mangabakaId}`
        : `https://mangabaka.org/search?q=${q}`,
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
      logoSrc: TRACKER_OFFICIAL_LOGO_PATHS[id],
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
      logoSrc: TRACKER_OFFICIAL_LOGO_PATHS.source,
      hoverClass: "hover:border-slate-400/65 hover:bg-slate-400/12",
    });
  }

  return out;
}

/**
 * Self-hosted official original brand logos for all 11+1 external trackers
 * (zero third-party hotlinking, crisp vector SVG / 2x-4x retina PNG on every theme).
 */
export function TrackerBrandLogo({
  providerId,
  className = "h-[34px] w-[34px]",
  alt = "",
}: {
  providerId: TrackerProviderId;
  className?: string;
  alt?: string;
}) {
  const src = TRACKER_OFFICIAL_LOGO_PATHS[providerId] || TRACKER_OFFICIAL_LOGO_PATHS.source;
  return (
    <img
      src={src}
      alt={alt}
      width={36}
      height={36}
      decoding="async"
      draggable={false}
      aria-hidden={alt ? undefined : true}
      className={`block select-none pointer-events-none object-contain ${className}`}
    />
  );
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
          className={`inline-flex items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--surface-1)] text-foreground transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
            compact ? "h-8 w-8 rounded-lg" : "h-[47px] w-full"
          } ${tr.hoverClass}`}
        >
          <TrackerBrandLogo
            providerId={tr.id}
            className={compact ? "h-5 w-5" : "h-[34px] w-[34px]"}
          />
        </a>
      ))}
    </div>
  );
}
