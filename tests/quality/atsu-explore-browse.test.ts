import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  ATSU_CANONICAL_GENRES,
  ATSU_SORT_OPTIONS,
  ATSU_TAG_CATEGORIES,
  EXPLORE_MAX_YEAR,
  EXPLORE_MIN_YEAR,
  filterAndSortExploreSeries,
  type AtsuTaxonomyDataset,
  type ExploreFilterState,
} from "../../src/lib/atsu-explore-taxonomy";

const ROOT = process.cwd();

function baseState(overrides: Partial<ExploreFilterState> = {}): ExploreFilterState {
  return {
    search: "",
    includeGenres: [],
    excludeGenres: [],
    includeTags: [],
    excludeTags: [],
    types: [],
    mediums: [],
    statuses: [],
    minYear: EXPLORE_MIN_YEAR,
    maxYear: EXPLORE_MAX_YEAR,
    minChapters: null,
    maxChapters: null,
    showAdult: false,
    hideBookmarked: false,
    usePreferences: false,
    sortBy: "popularity",
    timeframe: "all",
    randomSeed: 424242,
    groupFilter: "",
    ...overrides,
  };
}

test("Compiled atsu.moe Explore dataset contains all 21 Genres and 6,249 Tags across 20 Categories", () => {
  const filePath = path.join(ROOT, "public", "data", "atsu-explore-taxonomy.json");
  assert.ok(fs.existsSync(filePath), "Missing public/data/atsu-explore-taxonomy.json");

  const data = JSON.parse(fs.readFileSync(filePath, "utf8")) as AtsuTaxonomyDataset;
  assert.equal(ATSU_CANONICAL_GENRES.length, 21);
  assert.equal(data.totalGenres, 21);
  assert.equal(data.totalCategories, 20);
  assert.equal(data.totalTags, 6249);
  assert.equal(ATSU_SORT_OPTIONS.length, 17);

  assert.deepEqual(
    data.categories.map((c) => c.group),
    [...ATSU_TAG_CATEGORIES]
  );

  let sumTotal = 0;
  let sumSafe = 0;
  for (const cat of data.categories) {
    sumTotal += cat.tags.length;
    sumSafe += cat.tags.filter((t) => t[4] > 0).length;
  }
  assert.equal(sumTotal, 6249);
  assert.equal(sumSafe, 5990, "Expected 5,990 safe-visible tags and 259 adult-only tags");
});

test("filterAndSortExploreSeries enforces tri-state include/exclude intersection, year/chapter ranges, adult gating, bookmarks, and seeded random sort", () => {
  const sample = [
    {
      id: "s1",
      slug: "solo-leveling",
      title: "Solo Leveling",
      type: "manhwa",
      status: "completed",
      release_year: 2018,
      chapter_count: 200,
      view_count: 50000,
      rating_average: 9.1,
      content_rating: "safe",
      series_genres: [{ genre: { slug: "action" } }, { genre: { slug: "fantasy" } }],
      series_tags: [{ tag: { slug: "dungeons" } }, { tag: { slug: "necromancer" } }],
    },
    {
      id: "s2",
      slug: "kagurabachi",
      title: "Kagurabachi",
      type: "manga",
      status: "ongoing",
      release_year: 2023,
      chapter_count: 65,
      view_count: 18000,
      rating_average: 8.7,
      content_rating: "safe",
      series_genres: [{ genre: { slug: "action" } }, { genre: { slug: "drama" } }],
      series_tags: [{ tag: { slug: "swordsmanship" } }, { tag: { slug: "revenge" } }],
    },
    {
      id: "s3",
      slug: "adult-sample",
      title: "Velvet Nocturne",
      type: "manhwa",
      status: "ongoing",
      release_year: 2024,
      chapter_count: 40,
      view_count: 9000,
      rating_average: 7.5,
      content_rating: "nsfw",
      series_genres: [{ genre: { slug: "romance" } }, { genre: { slug: "smut" } }],
      series_tags: [],
    },
  ];

  // Adult content gated off by default
  const safeDefault = filterAndSortExploreSeries(sample, baseState());
  assert.deepEqual(
    safeDefault.map((s) => s.id),
    ["s1", "s2"]
  );

  // Adult content unlocked when showAdult=true
  const withAdult = filterAndSortExploreSeries(sample, baseState({ showAdult: true }));
  assert.equal(withAdult.length, 3);

  // Tri-state: include `action` AND exclude `fantasy` -> only Kagurabachi
  const triGenre = filterAndSortExploreSeries(
    sample,
    baseState({ includeGenres: ["action"], excludeGenres: ["fantasy"] })
  );
  assert.deepEqual(
    triGenre.map((s) => s.id),
    ["s2"]
  );

  // Synonym mapping: atsu.moe `swordplay` matches MommyScans `swordsmanship`, `necromancy` matches `necromancer`
  const swordMatch = filterAndSortExploreSeries(
    sample,
    baseState({ includeTags: ["swordplay"] })
  );
  assert.deepEqual(
    swordMatch.map((s) => s.id),
    ["s2"]
  );

  // Year & Chapter bounds
  const yearAndCh = filterAndSortExploreSeries(
    sample,
    baseState({ minYear: 2017, maxYear: 2020, minChapters: 100 })
  );
  assert.deepEqual(
    yearAndCh.map((s) => s.id),
    ["s1"]
  );

  // Hide Bookmarked
  const hideBm = filterAndSortExploreSeries(sample, baseState({ hideBookmarked: true }), {
    bookmarkedSeriesIds: new Set(["s1"]),
  });
  assert.deepEqual(
    hideBm.map((s) => s.id),
    ["s2"]
  );

  // Deterministic seeded Random sort
  const r1 = filterAndSortExploreSeries(sample, baseState({ showAdult: true, sortBy: "random", randomSeed: 991122 }));
  const r2 = filterAndSortExploreSeries(sample, baseState({ showAdult: true, sortBy: "random", randomSeed: 991122 }));
  assert.deepEqual(
    r1.map((s) => s.id),
    r2.map((s) => s.id)
  );
});

test("BrowseClient enforces single-line PC filter bar, progressive tag caps, mobile bottom sheets, and non-stale SSR caching", () => {
  const browseClient = fs.readFileSync(
    path.join(ROOT, "src", "app", "browse", "BrowseClient.tsx"),
    "utf8"
  );
  const browsePage = fs.readFileSync(
    path.join(ROOT, "src", "app", "browse", "page.tsx"),
    "utf8"
  );
  const middlewareSrc = fs.readFileSync(
    path.join(ROOT, "src", "middleware.ts"),
    "utf8"
  );

  const adminServiceSrc = fs.readFileSync(
    path.join(ROOT, "src", "lib", "admin", "server-service.ts"),
    "utf8"
  );

  assert.ok(
    browseClient.includes(
      "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end"
    ),
    "Expected full-width top Search bar with single-line PC filter row below on lg+ screens"
  );
  assert.ok(
    browseClient.includes("INITIAL_TAGS_PER_CATEGORY = 6"),
    "Expected progressive 6-tags-per-category cap so all tags never render at once"
  );
  assert.ok(
    browseClient.includes("explore-mobile-tags-trigger") &&
      browseClient.includes("explore-mobile-genres-trigger"),
    "Expected dedicated mobile Genres and nested Tags bottom sheets"
  );
  assert.ok(
    browsePage.includes("export const revalidate = 120;") &&
      browsePage.includes("runWithServerCache"),
    "Expected bounded 120s ISR + tagged server cache on /browse for sub-100ms Vercel regional edge HITs"
  );
  assert.ok(
    adminServiceSrc.includes('revalidateTag("catalog")') &&
      adminServiceSrc.includes('revalidatePath("/browse")') &&
      middlewareSrc.includes('req.headers.has("authorization")'),
    "Expected on-demand Studio CMS invalidation for /browse and private no-store protection on authenticated headers"
  );
});
