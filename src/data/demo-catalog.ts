/**
 * Bundled Preview Catalog — 5 Real Official Manhwa Covers & Banners (5 Chapters Each)
 *
 * Covers and wide banners are sourced from AniList's public CDN and saved locally under
 * `public/demo-catalog/covers/` and `public/demo-catalog/banners/`.
 *
 * Commercial Template Reminder:
 * Before deploying a public/commercial buyer site, run `npm run seed:demo:clear` and
 * replace these sample preview entries with your group's own licensed/translated works.
 */

export interface DemoGenre {
  id: string;
  name: string;
  slug: string;
}

export interface DemoTag {
  id: string;
  name: string;
  slug: string;
  color: string;
  icon: string | null;
}

export interface DemoChapterPage {
  id: string;
  page_number: number;
  image_url: string;
  width: number;
  height: number;
}

export interface DemoChapter {
  id: string;
  series_id: string;
  slug: string;
  chapter_number: number;
  title: string;
  chapter_type: "normal";
  created_at: string;
  updated_at: string;
  scheduled_at: string | null;
  status: "published";
  uploaded_by: string | null;
  scanlation_group: string;
  source_url: string | null;
  pages: DemoChapterPage[];
}

export interface DemoSeriesRecord {
  id: string;
  slug: string;
  title: string;
  alternative_titles: string;
  description: string;
  cover_url: string;
  banner_url: string;
  type: "manhwa";
  status: "ongoing" | "completed" | "hiatus";
  rating_average: number;
  view_count: number;
  author: string;
  artist: string;
  release_year: number;
  content_rating: "safe";
  chapter_count: number;
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
  genreSlugs: string[];
  tagSlugs: string[];
  accentHex: string;
  chapters: DemoChapter[];
}

const DEMO_GROUP = "Preview Translation Team";

export const DEMO_GENRES: DemoGenre[] = [
  { id: "demo-genre-action", name: "Action", slug: "action" },
  { id: "demo-genre-adventure", name: "Adventure", slug: "adventure" },
  { id: "demo-genre-comedy", name: "Comedy", slug: "comedy" },
  { id: "demo-genre-drama", name: "Drama", slug: "drama" },
  { id: "demo-genre-fantasy", name: "Fantasy", slug: "fantasy" },
  { id: "demo-genre-martial-arts", name: "Martial Arts", slug: "martial-arts" },
  { id: "demo-genre-mystery", name: "Mystery", slug: "mystery" },
  { id: "demo-genre-reincarnation", name: "Reincarnation", slug: "reincarnation" },
  { id: "demo-genre-supernatural", name: "Supernatural", slug: "supernatural" },
];

export const DEMO_TAGS: DemoTag[] = [
  { id: "demo-tag-dungeon", name: "Dungeon", slug: "dungeon", color: "#a855f7", icon: null },
  { id: "demo-tag-system", name: "System", slug: "system", color: "#8b5cf6", icon: null },
  { id: "demo-tag-survival", name: "Survival", slug: "survival", color: "#38bdf8", icon: null },
  { id: "demo-tag-tower", name: "Tower", slug: "tower", color: "#f59e0b", icon: null },
  { id: "demo-tag-isekai", name: "Isekai", slug: "isekai", color: "#eab308", icon: null },
  { id: "demo-tag-murim", name: "Murim", slug: "murim", color: "#ec4899", icon: null },
  { id: "demo-tag-overpowered", name: "Overpowered MC", slug: "overpowered-mc", color: "#f43f5e", icon: null },
  { id: "demo-tag-swordsmanship", name: "Swordsmanship", slug: "swordsmanship", color: "#10b981", icon: null },
];

function buildChapters(
  seriesId: string,
  seriesSlug: string,
  baseDateIso: string,
  chapterTitles: string[]
): DemoChapter[] {
  const baseMs = new Date(baseDateIso).getTime();
  return chapterTitles.map((title, idx) => {
    const num = idx + 1;
    const createdAt = new Date(baseMs + idx * 1000 * 60 * 60 * 24 * 3).toISOString();
    const chId = `${seriesId}-ch-${num}`;
    return {
      id: chId,
      series_id: seriesId,
      slug: `chapter-${num}`,
      chapter_number: num,
      title,
      chapter_type: "normal",
      created_at: createdAt,
      updated_at: createdAt,
      scheduled_at: null,
      status: "published",
      uploaded_by: null,
      scanlation_group: DEMO_GROUP,
      source_url: null,
      pages: [
        {
          id: `${chId}-p1`,
          page_number: 1,
          image_url: `/demo-catalog/pages/${seriesSlug}-ch${num}-banner.webp`,
          width: 800,
          height: 1180,
        },
        {
          id: `${chId}-p2`,
          page_number: 2,
          image_url: `/demo-catalog/pages/${seriesSlug}-panel-1.webp`,
          width: 800,
          height: 1200,
        },
        {
          id: `${chId}-p3`,
          page_number: 3,
          image_url: `/demo-catalog/pages/${seriesSlug}-panel-2.webp`,
          width: 800,
          height: 1220,
        },
        {
          id: `${chId}-p4`,
          page_number: 4,
          image_url: `/demo-catalog/pages/${seriesSlug}-ch${num}-outro.webp`,
          width: 800,
          height: 900,
        },
      ],
    };
  });
}

export const DEMO_SERIES: DemoSeriesRecord[] = [
  {
    id: "demo-series-solo-leveling",
    slug: "solo-leveling",
    title: "Solo Leveling",
    alternative_titles: "Na Honjaman Level Up, Only I Level Up",
    description:
      "In a world where hunters—humans who possess magical abilities—must battle deadly monsters to protect humanity from certain annihilation, a notoriously weak hunter named Sung Jinwoo finds himself in a seemingly endless struggle for survival. After barely surviving a hidden double dungeon, a mysterious System selects him as its sole Player, unlocking the rare ability to level up without limit.",
    cover_url: "/demo-catalog/covers/solo-leveling.webp",
    banner_url: "/demo-catalog/banners/solo-leveling.webp",
    type: "manhwa",
    status: "completed",
    rating_average: 9.6,
    view_count: 284500,
    author: "Chugong",
    artist: "DUBU (REDICE Studio)",
    release_year: 2018,
    content_rating: "safe",
    chapter_count: 5,
    is_hidden: false,
    created_at: "2026-11-01T10:00:00.000Z",
    updated_at: "2026-12-20T09:30:00.000Z",
    genreSlugs: ["action", "fantasy", "adventure"],
    tagSlugs: ["dungeon", "system", "overpowered-mc"],
    accentHex: "#a855f7",
    chapters: buildChapters("demo-series-solo-leveling", "solo-leveling", "2026-12-08T10:00:00.000Z", [
      "The Weakest Hunter",
      "The Double Dungeon",
      "Commandments of the Altar",
      "The Secret Quest",
      "First Awakening",
    ]),
  },
  {
    id: "demo-series-omniscient-reader",
    slug: "omniscient-reader",
    title: "Omniscient Reader",
    alternative_titles: "Omniscient Reader's Viewpoint, Jeonjijeok Dokja Sijeom",
    description:
      "Kim Dokja is an ordinary office worker whose sole hobby is reading his favorite web novel, 'Three Ways to Survive the Apocalypse.' When the final chapter finishes, the real world suddenly collapses into the exact deadly scenarios of the novel. As the only person who knows how the story ends, Dokja sets out to rewrite the fate of humanity.",
    cover_url: "/demo-catalog/covers/omniscient-reader.webp",
    banner_url: "/demo-catalog/banners/omniscient-reader.webp",
    type: "manhwa",
    status: "ongoing",
    rating_average: 9.7,
    view_count: 249120,
    author: "Sing Shong",
    artist: "Sleepy-C (REDICE Studio)",
    release_year: 2020,
    content_rating: "safe",
    chapter_count: 5,
    is_hidden: false,
    created_at: "2026-11-03T10:00:00.000Z",
    updated_at: "2026-12-19T18:15:00.000Z",
    genreSlugs: ["action", "adventure", "fantasy", "drama"],
    tagSlugs: ["survival", "system"],
    accentHex: "#38bdf8",
    chapters: buildChapters("demo-series-omniscient-reader", "omniscient-reader", "2026-12-07T12:00:00.000Z", [
      "Three Ways to Survive",
      "The Prologue Begins",
      "Main Scenario #1",
      "The Fourth Wall",
      "Han River Crossing",
    ]),
  },
  {
    id: "demo-series-tower-of-god",
    slug: "tower-of-god",
    title: "Tower of God",
    alternative_titles: "Sinui Tap",
    description:
      "What do you desire? Money and wealth? Honor and pride? Authority and power? Revenge? Or something that transcends them all? Whatever you desire—it's here at the top of the Tower. Twenty-Fifth Bam enters the mysterious labyrinth chasing Rachel, facing fierce tests, enigmatic guardians, and shifting alliances across every floor.",
    cover_url: "/demo-catalog/covers/tower-of-god.webp",
    banner_url: "/demo-catalog/banners/tower-of-god.webp",
    type: "manhwa",
    status: "ongoing",
    rating_average: 9.3,
    view_count: 198740,
    author: "SIU",
    artist: "SIU",
    release_year: 2010,
    content_rating: "safe",
    chapter_count: 5,
    is_hidden: false,
    created_at: "2026-10-20T10:00:00.000Z",
    updated_at: "2026-12-18T11:45:00.000Z",
    genreSlugs: ["action", "adventure", "mystery", "drama"],
    tagSlugs: ["tower", "survival"],
    accentHex: "#f59e0b",
    chapters: buildChapters("demo-series-tower-of-god", "tower-of-god", "2026-12-06T09:00:00.000Z", [
      "Headon's Floor",
      "The Black March",
      "Evankhell's Hell",
      "The Crown Game",
      "The Door Opens",
    ]),
  },
  {
    id: "demo-series-the-greatest-estate-developer",
    slug: "the-greatest-estate-developer",
    title: "The Greatest Estate Developer",
    alternative_titles: "Yeokdaegeum Yeongji Seolgyesa, The World's Best Engineer",
    description:
      "When civil engineering student Kim Suho wakes up inside a fantasy novel as Lloyd Frontera—a lazy noble drowning in crippling debt—he refuses to accept ruin. Armed with modern engineering blueprints, shameless negotiation tactics, and his loyal knight Javier, Lloyd transforms a failing estate into the realm's most outrageous economic powerhouse.",
    cover_url: "/demo-catalog/covers/the-greatest-estate-developer.webp",
    banner_url: "/demo-catalog/banners/the-greatest-estate-developer.webp",
    type: "manhwa",
    status: "ongoing",
    rating_average: 9.8,
    view_count: 231800,
    author: "BK_Moon",
    artist: "Kim Hyunsoo",
    release_year: 2021,
    content_rating: "safe",
    chapter_count: 5,
    is_hidden: false,
    created_at: "2026-10-28T10:00:00.000Z",
    updated_at: "2026-12-17T20:00:00.000Z",
    genreSlugs: ["comedy", "fantasy", "adventure", "reincarnation"],
    tagSlugs: ["isekai", "system"],
    accentHex: "#eab308",
    chapters: buildChapters(
      "demo-series-the-greatest-estate-developer",
      "the-greatest-estate-developer",
      "2026-12-05T15:00:00.000Z",
      [
        "Civil Engineering in Another World",
        "Blueprint for Survival",
        "The Knight's Objection",
        "Contract Terms",
        "Frontera's First Boom",
      ]
    ),
  },
  {
    id: "demo-series-return-of-the-blossoming-blade",
    slug: "return-of-the-blossoming-blade",
    title: "Return of the Blossoming Blade",
    alternative_titles: "Return of the Mount Hua Sect, Hwasangwihwan",
    description:
      "One hundred years after sacrificing himself to defeat the Heavenly Demon, Chung Myung—the legendary Plum Blossom Sword Saint of Mount Hua—awakens in the body of a young boy. Shocked to discover his proud sect fallen into ruin and buried in debt, he marches back up the mountain with an unbeatable sword and an unhinged temper to restore its glory.",
    cover_url: "/demo-catalog/covers/return-of-the-blossoming-blade.webp",
    banner_url: "/demo-catalog/banners/return-of-the-blossoming-blade.webp",
    type: "manhwa",
    status: "ongoing",
    rating_average: 9.5,
    view_count: 214390,
    author: "Biga",
    artist: "LICO",
    release_year: 2021,
    content_rating: "safe",
    chapter_count: 5,
    is_hidden: false,
    created_at: "2026-11-08T10:00:00.000Z",
    updated_at: "2026-12-20T08:00:00.000Z",
    genreSlugs: ["action", "martial-arts", "comedy", "reincarnation"],
    tagSlugs: ["murim", "swordsmanship", "overpowered-mc"],
    accentHex: "#ec4899",
    chapters: buildChapters(
      "demo-series-return-of-the-blossoming-blade",
      "return-of-the-blossoming-blade",
      "2026-12-09T08:00:00.000Z",
      [
        "A Hundred Years Later",
        "The Ruined Sect",
        "Rebuilding the Foundation",
        "Plum Blossom Wind",
        "Name of Mount Hua",
      ]
    ),
  },
];

// Backward-compatible redirects for earlier demo slugs
const LEGACY_SLUG_ALIAS: Record<string, string> = {
  "abyssal-sovereign": "solo-leveling",
  "starlight-readers-protocol": "omniscient-reader",
  "spire-of-the-azure-sky": "tower-of-god",
  "ashen-blade-reborn": "the-greatest-estate-developer",
  "return-of-the-plum-blossom-sword": "return-of-the-blossoming-blade",
};

function resolveCanonicalSlug(slug: string): string {
  const lower = slug.toLowerCase();
  return LEGACY_SLUG_ALIAS[lower] || lower;
}

export const DEMO_SERIES_SLUGS = DEMO_SERIES.map((s) => s.slug);

const genreMap = new Map(DEMO_GENRES.map((g) => [g.slug, g]));
const tagMap = new Map(DEMO_TAGS.map((t) => [t.slug, t]));

export function isDemoSeriesId(id: string | null | undefined): boolean {
  if (!id) return false;
  return id.startsWith("demo-series-") || DEMO_SERIES.some((s) => s.id === id);
}

export function isDemoSeriesSlug(slug: string | null | undefined): boolean {
  if (!slug) return false;
  const resolved = resolveCanonicalSlug(slug);
  return DEMO_SERIES.some((s) => s.slug === resolved);
}

function hydrateSeriesRelations(s: DemoSeriesRecord) {
  return {
    id: s.id,
    slug: s.slug,
    title: s.title,
    alternative_titles: s.alternative_titles,
    description: s.description,
    cover_url: s.cover_url,
    banner_url: s.banner_url,
    type: s.type,
    rating_average: s.rating_average,
    status: s.status,
    author: s.author,
    artist: s.artist,
    release_year: s.release_year,
    created_at: s.created_at,
    updated_at: s.updated_at,
    view_count: s.view_count,
    content_rating: s.content_rating,
    chapter_count: s.chapters.length,
    is_hidden: s.is_hidden,
    series_genres: s.genreSlugs
      .map((slug) => genreMap.get(slug))
      .filter(Boolean)
      .map((genre) => ({ genre: genre! })),
    series_tags: s.tagSlugs
      .map((slug) => tagMap.get(slug))
      .filter(Boolean)
      .map((tag) => ({ tag: tag! })),
  };
}

export function getDemoShowcaseSeries() {
  return [...DEMO_SERIES]
    .sort((a, b) => b.view_count - a.view_count)
    .map((s) => ({
      id: s.id,
      slug: s.slug,
      title: s.title,
      description: s.description,
      cover_url: s.cover_url,
      type: s.type,
      status: s.status,
      view_count: s.view_count,
    }));
}

export function getDemoTrailCovers(): string[] {
  return DEMO_SERIES.map((s) => s.cover_url);
}

export function getDemoStats() {
  return {
    chapters: DEMO_SERIES.reduce((sum, s) => sum + s.chapters.length, 0),
    series: DEMO_SERIES.length,
    readers: 4820,
  };
}

export function getDemoHomeInitialData() {
  const sortedByLatest = [...DEMO_SERIES].sort(
    (a, b) =>
      new Date(b.chapters[b.chapters.length - 1]?.created_at || b.updated_at).getTime() -
      new Date(a.chapters[a.chapters.length - 1]?.created_at || a.updated_at).getTime()
  );

  const carouselItems = DEMO_SERIES.map((s, idx) => ({
    id: `demo-carousel-${idx + 1}`,
    series: {
      id: s.id,
      title: s.title,
      slug: s.slug,
      cover_url: s.cover_url,
      description: s.description,
      type: s.type,
    },
  }));

  const latestUpdates = sortedByLatest.map((s) => ({
    id: s.id,
    slug: s.slug,
    title: s.title,
    cover_url: s.cover_url,
    type: s.type,
    recent_chapters: [...s.chapters]
      .sort((a, b) => b.chapter_number - a.chapter_number)
      .slice(0, 3)
      .map((ch) => ({
        id: ch.id,
        slug: ch.slug,
        chapter_number: ch.chapter_number,
        title: ch.title,
        created_at: ch.created_at,
        scheduled_at: ch.scheduled_at,
        status: ch.status,
      })),
  }));

  const popular = [...DEMO_SERIES]
    .sort((a, b) => b.view_count - a.view_count)
    .map((s) => ({
      id: s.id,
      slug: s.slug,
      title: s.title,
      cover_url: s.cover_url,
      type: s.type,
      rating_average: s.rating_average,
      status: s.status,
      view_count: s.view_count,
    }));

  const highScore = [...DEMO_SERIES]
    .sort((a, b) => b.rating_average - a.rating_average)
    .map((s) => ({
      id: s.id,
      slug: s.slug,
      title: s.title,
      cover_url: s.cover_url,
      type: s.type,
      rating_average: s.rating_average,
      status: s.status,
      view_count: s.view_count,
    }));

  return {
    carouselItems,
    latestUpdates,
    popular,
    highScore,
  };
}

export function getDemoBrowseInitialData() {
  return {
    genres: [...DEMO_GENRES].sort((a, b) => a.name.localeCompare(b.name)),
    tags: [...DEMO_TAGS],
    defaultManhwa: DEMO_SERIES.map(hydrateSeriesRelations).sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    ),
  };
}

export function getDemoRecentChapters() {
  return DEMO_SERIES.flatMap((s) =>
    s.chapters.map((ch) => ({
      id: ch.id,
      slug: ch.slug,
      title: ch.title,
      chapter_number: ch.chapter_number,
      created_at: ch.created_at,
      scheduled_at: ch.scheduled_at,
      series: {
        id: s.id,
        slug: s.slug,
        title: s.title,
        cover_url: s.cover_url,
        type: s.type,
      },
    }))
  )
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 18);
}

export function getDemoSeriesBySlug(rawSlug: string) {
  if (!rawSlug) return null;
  let decoded = rawSlug;
  try {
    decoded = decodeURIComponent(rawSlug);
  } catch {}
  const lower = resolveCanonicalSlug(decoded);
  const normalized = lower.replace(/[^a-z0-9]/g, "");

  const found =
    DEMO_SERIES.find((s) => s.slug.toLowerCase() === lower) ||
    DEMO_SERIES.find((s) => s.slug.replace(/[^a-z0-9]/g, "") === normalized);

  return found ? hydrateSeriesRelations(found) : null;
}

export function getDemoChaptersForSeries(seriesId: string) {
  const found = DEMO_SERIES.find((s) => s.id === seriesId);
  if (!found) return [];
  return [...found.chapters]
    .sort((a, b) => b.chapter_number - a.chapter_number)
    .map(({ pages: _pages, ...meta }) => meta);
}

export function getDemoChapterFullData(seriesSlug: string, chapterSlug: string) {
  const target = resolveCanonicalSlug(seriesSlug);
  const rawSeries = DEMO_SERIES.find(
    (s) =>
      s.slug === target ||
      s.slug.replace(/[^a-z0-9]/g, "") === target.replace(/[^a-z0-9]/g, "")
  );
  if (!rawSeries) return null;

  let ch =
    rawSeries.chapters.find((c) => c.slug === chapterSlug.toLowerCase()) ||
    rawSeries.chapters.find((c) => chapterSlug.toLowerCase().includes(c.slug));

  if (!ch) {
    const match =
      chapterSlug.match(/chapter[_-]?([0-9]+(?:\.[0-9]+)?)/i) ||
      chapterSlug.match(/^([0-9]+(?:\.[0-9]+)?)$/);
    if (match) {
      const num = parseFloat(match[1]);
      ch = rawSeries.chapters.find((c) => c.chapter_number === num);
    }
  }

  if (!ch) return null;

  const { pages, ...chapterMeta } = ch;
  return {
    chapter: {
      ...chapterMeta,
      series: {
        id: rawSeries.id,
        slug: rawSeries.slug,
        title: rawSeries.title,
        cover_url: rawSeries.cover_url,
        type: rawSeries.type,
        description: rawSeries.description,
      },
    },
    pages,
    siblings: rawSeries.chapters.map((c) => ({
      id: c.id,
      slug: c.slug,
      chapter_number: c.chapter_number,
      title: c.title,
      scanlation_group: c.scanlation_group,
    })),
  };
}

export function searchDemoSeries(query: string, category: string = "all") {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  if (category === "users" || category === "novel") return [];
  if (category === "groups") {
    return DEMO_GROUP.toLowerCase().includes(q) ? [DEMO_GROUP] : [];
  }
  return DEMO_SERIES.filter((s) => {
    if (category !== "all" && s.type !== category) return false;
    return (
      s.title.toLowerCase().includes(q) ||
      s.alternative_titles.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.genreSlugs.some((g) => g.includes(q))
    );
  }).map((s) => ({
    id: s.id,
    slug: s.slug,
    title: s.title,
    cover_url: s.cover_url,
    type: s.type,
    status: s.status,
    rating_average: s.rating_average,
    view_count: s.view_count,
  }));
}
