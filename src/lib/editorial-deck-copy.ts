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
    bannerUrl: item.banner_url || item.cover_url || fallbackBannerUrl,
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
