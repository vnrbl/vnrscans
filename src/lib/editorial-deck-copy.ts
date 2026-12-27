import type { HiveHeroSlide } from "@/components/home/HiveEditorialHero";
import { getCleanChapterSlug } from "@/lib/chapter-utils";

export const EDITORIAL_DECK_COPY: Record<
  string,
  { top: string; bottom: string; tag: string; accent: string }
> = {
  "solo-leveling": {
    top: "ARISE FROM",
    bottom: "SHADOWS",
    tag: "THE WEAKEST HUNTER RISES",
    accent: "#a855f7",
  },
  "omniscient-reader": {
    top: "SURVIVE",
    bottom: "THE STORY",
    tag: "ONLY ONE KNOWS THE END",
    accent: "#38bdf8",
  },
  "tower-of-god": {
    top: "CLIMB THE",
    bottom: "TOWER",
    tag: "EVERY FLOOR DEMANDS A PRICE",
    accent: "#f59e0b",
  },
  "return-of-the-blossoming-blade": {
    top: "MOUNT HUA",
    bottom: "REBORN",
    tag: "PETALS STRIKE LIKE STEEL",
    accent: "#e11d48",
  },
  "the-greatest-estate-developer": {
    top: "BUILD AN",
    bottom: "EMPIRE",
    tag: "CHAOS, COINS & BLUEPRINTS",
    accent: "#10b981",
  },
  "the-beginning-after-the-end": {
    top: "A KING",
    bottom: "REBORN",
    tag: "NEW WORLD, SAME IRON WILL",
    accent: "#f59e0b",
  },
  "nano-machine": {
    top: "FUTURE TECH",
    bottom: "DEMONIC BLADE",
    tag: "NANO PROTOCOL AWAKENS",
    accent: "#38bdf8",
  },
  eleceed: {
    top: "LIGHTNING",
    bottom: "AWAKENED",
    tag: "SPEED SHATTERS EVERY LIMIT",
    accent: "#38bdf8",
  },
  "pick-me-up": {
    top: "ONE-STAR",
    bottom: "SURVIVOR",
    tag: "CLEAR THE TOWER OR PERISH",
    accent: "#e11d48",
  },
  "sss-class-revival-hunter": {
    top: "DIE ONCE,",
    bottom: "RISE STRONGER",
    tag: "EVERY DEATH STEALS A SKILL",
    accent: "#a855f7",
  },
  "magic-emperor": {
    top: "DEMONIC",
    bottom: "SOVEREIGN",
    tag: "SCHEMES SHARPER THAN SWORDS",
    accent: "#e11d48",
  },
  "i-am-the-fated-villain": {
    top: "CROWN THE",
    bottom: "VILLAIN",
    tag: "DESTINY BENDS TO MY WILL",
    accent: "#a855f7",
  },
  "martial-peak": {
    top: "ASCEND THE",
    bottom: "MARTIAL PEAK",
    tag: "THREE THOUSAND WORLDS AWAIT",
    accent: "#f59e0b",
  },
  "top-tier-providence": {
    top: "CULTIVATE",
    bottom: "IN SILENCE",
    tag: "STRIKE ONLY WHEN INVINCIBLE",
    accent: "#10b981",
  },
  "tales-of-demons-and-gods": {
    top: "REWIND",
    bottom: "THE ERA",
    tag: "REWRITE FATE FROM ASHES",
    accent: "#38bdf8",
  },
  "chainsaw-man": {
    top: "REV THE",
    bottom: "ENGINE",
    tag: "DEVILS FEAR THE CHAINSAW",
    accent: "#e11d48",
  },
  "sakamoto-days": {
    top: "RETIRED",
    bottom: "LEGEND",
    tag: "NEVER MESS WITH HIS STORE",
    accent: "#10b981",
  },
  kagurabachi: {
    top: "FORGE",
    bottom: "WITH HATE",
    tag: "SEVEN ENCHANTED BLADES RISE",
    accent: "#e11d48",
  },
  dandadan: {
    top: "ALIENS",
    bottom: "& SPIRITS",
    tag: "TOTAL SUPERNATURAL CHAOS",
    accent: "#a855f7",
  },
  "frieren-beyond-journeys-end": {
    top: "BEYOND",
    bottom: "THE JOURNEY",
    tag: "MEMORIES OUTLIVE AN ERA",
    accent: "#38bdf8",
  },
};

/**
 * Verified high-resolution wide landscape banners (local self-hosted WebP + official AniList CDN)
 * used whenever a DB banner_url is missing, low-resolution (e.g. 500x281 thumbnail), or hotlink-blocked (403).
 */
export const CURATED_WIDE_HERO_BANNERS: Record<string, string> = {
  "solo-leveling": "/demo-catalog/banners/solo-leveling.webp",
  "omniscient-reader": "/demo-catalog/banners/omniscient-reader.webp",
  "tower-of-god": "/demo-catalog/banners/tower-of-god.webp",
  "return-of-the-blossoming-blade": "/demo-catalog/banners/return-of-the-blossoming-blade.webp",
  "the-greatest-estate-developer": "/demo-catalog/banners/the-greatest-estate-developer.webp",
  eleceed: "https://s4.anilist.co/file/anilistcdn/media/manga/banner/106929-jYmT1n3Z0m46.jpg",
  dandadan: "https://s4.anilist.co/file/anilistcdn/media/manga/banner/132029-V1x9JAh3G8QK.jpg",
  kagurabachi: "https://s4.anilist.co/file/anilistcdn/media/manga/banner/169355-MzURKZ3veXa7.jpg",
  "tales-of-demons-and-gods":
    "https://s4.anilist.co/file/anilistcdn/media/manga/banner/86707-3H7rwoNkGgBe.jpg",
  "top-tier-providence":
    "https://s4.anilist.co/file/anilistcdn/media/manga/banner/154258-PLPFdJclQCOo.jpg",
};

function resolveReliableWideBanner(
  slug: string,
  rawBannerUrl: string | null | undefined,
  coverUrl: string | null | undefined,
  fallbackBannerUrl: string
): string {
  const raw = (rawBannerUrl || "").trim();
  const curated = CURATED_WIDE_HERO_BANNERS[slug];
  // Replace hotlink-blocked (403) wallpaper hosts, low-res 500px Amazon crops, or portrait-cover fallbacks with verified wide banners
  const isBrokenOrLowRes =
    !raw ||
    raw === coverUrl ||
    /4kwallpapers\.com/i.test(raw) ||
    /wallpaper\.forfun\.com/i.test(raw) ||
    /media-amazon\.com/i.test(raw) ||
    /_UX500_/i.test(raw);
  if (isBrokenOrLowRes && curated) {
    return curated;
  }
  return raw || curated || coverUrl || fallbackBannerUrl;
}

export function mapRecordToHeroSlide(
  item: any,
  fallbackBannerUrl = "/brand/mommyscans-hero.jpg?v=manhwa2k"
): HiveHeroSlide {
  const slug = String(item.slug || "").trim();
  const copy = EDITORIAL_DECK_COPY[slug];
  const words = String(item.title || slug)
    .trim()
    .split(/\s+/);
  const mid = Math.ceil(words.length / 2);
  const genres =
    Array.isArray(item.genres) && item.genres.length > 0
      ? item.genres.map((g: any) => (typeof g === "string" ? g : g?.name)).filter(Boolean)
      : (item.genreSlugs || ["Action", "Fantasy"]).map(
          (g: string) => g.charAt(0).toUpperCase() + g.slice(1).replace(/-/g, " ")
        );

  const realFirstCh = item.first_chapter;
  const firstChapter = realFirstCh
    ? getCleanChapterSlug(realFirstCh)
    : Array.isArray(item.chapters) && item.chapters.length > 0
      ? item.chapters[0]?.slug
      : undefined;
  const firstChapterNumber =
    realFirstCh?.chapter_number != null ? Number(realFirstCh.chapter_number) : null;

  return {
    id: String(item.id || slug),
    slug,
    title: String(item.title || slug),
    headlineTop: item.headline_top || copy?.top || words.slice(0, mid).join(" "),
    headlineBottom:
      item.headline_bottom || copy?.bottom || words.slice(mid).join(" ") || "READ NOW",
    accentTagline: item.accent_tagline || copy?.tag || "CURATED ARCHIVE EDITION",
    bannerUrl: resolveReliableWideBanner(slug, item.banner_url, item.cover_url, fallbackBannerUrl),
    coverUrl: item.cover_url || fallbackBannerUrl,
    genres,
    chapterCount: Number(item.chapter_count ?? item.chapters?.length ?? 20),
    accentHex: copy?.accent || item.accentHex || "#a855f7",
    rating: Number(item.rating_average || 0),
    status: String(item.status || "ongoing"),
    synopsis: String(item.description || "").trim(),
    type: String(item.type || "manhwa"),
    firstChapterSlug: firstChapter,
    firstChapterNumber,
  };
}
