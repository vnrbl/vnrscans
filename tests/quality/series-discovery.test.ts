import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createStagingDatabase, SYNTHETIC_IDS } from "../progression/staging-harness";
import {
  classifySeriesChapterIntegrity,
  computeRelatedSeries,
  executeServerSeriesDiscovery,
  parseDiscoveryUrlParams,
  serializeDiscoveryUrlParams,
  type RawChapterIntegrityRow,
} from "../../src/lib/series-discovery";

const ROOT = process.cwd();
const DISCOVERY_MIGRATION = "20261228094500_indexed_series_discovery_and_related.sql";

test("URL filter parser & serializer round-trip cleanly and sanitize malformed/hostile query inputs", () => {
  const hostileUrl =
    "?q=%00Solo%20Leveling%0A%0D&genres=Action..FANTASY,,action&excludeGenres=action,horror&types=MANHWA.invalid_type&status=cancelled.ongoing&minYear=2025&maxYear=2010&minChapters=100&maxChapters=10&verifiedOnly=1&hideBookmarked=true&page=-99&limit=99999&sortBy=top_rated";

  const parsed = parseDiscoveryUrlParams(hostileUrl);
  assert.equal(parsed.q, "Solo Leveling");
  assert.deepEqual(parsed.genres, ["action", "fantasy"]);
  assert.deepEqual(
    parsed.excludeGenres,
    ["horror"],
    "Included genre must not simultaneously remain in excludeGenres"
  );
  assert.deepEqual(parsed.types, ["manhwa"]);
  assert.deepEqual(parsed.statuses, ["canceled", "ongoing"]);
  assert.equal(parsed.minYear, 2025);
  assert.equal(parsed.maxYear, 2025, "Inverted maxYear must clamp >= minYear");
  assert.equal(parsed.minChapters, 100);
  assert.equal(parsed.maxChapters, 100, "Inverted maxChapters must clamp >= minChapters");
  assert.equal(parsed.verifiedOnly, true);
  assert.equal(parsed.hideBookmarked, true);
  assert.equal(parsed.page, 1, "Negative page must clamp to 1");
  assert.equal(parsed.limit, 48, "Excessive limit must clamp to MAX_DISCOVERY_PAGE_SIZE (48)");
  assert.equal(parsed.sortBy, "topRated");

  // Round-trip serialization survives reload identically
  const serialized = serializeDiscoveryUrlParams({ ...parsed, page: 3 }, { queryKeyName: "q" });
  const reloaded = parseDiscoveryUrlParams(serialized);
  assert.equal(reloaded.q, "Solo Leveling");
  assert.deepEqual(reloaded.genres, ["action", "fantasy"]);
  assert.deepEqual(reloaded.excludeGenres, ["horror"]);
  assert.deepEqual(reloaded.types, ["manhwa"]);
  assert.deepEqual(reloaded.statuses, ["canceled", "ongoing"]);
  assert.equal(reloaded.verifiedOnly, true);
  assert.equal(reloaded.hideBookmarked, true);
  assert.equal(reloaded.page, 3);
  assert.equal(reloaded.sortBy, "topRated");
});

test("Chapter content integrity strictly excludes sample_preview, demo, draft, and future-scheduled chapters from verified counts", () => {
  const now = Date.parse("2026-12-28T04:00:00Z");
  const chapters: RawChapterIntegrityRow[] = [
    { slug: "chapter-1", chapter_number: 1, status: "published", is_sample: true, manifest_status: "sample_preview" },
    { slug: "chapter-2", chapter_number: 2, status: "published", is_sample: false, manifest_status: "sample_preview" },
    { slug: "chapter-3", chapter_number: 3, status: "draft", is_sample: false, manifest_status: "verified_ready" },
    {
      slug: "chapter-4",
      chapter_number: 4,
      status: "published",
      scheduled_at: "2026-12-29T00:00:00Z",
      is_sample: false,
      manifest_status: "verified_ready",
    },
  ];

  const previewRollup = classifySeriesChapterIntegrity(chapters, now);
  assert.equal(previewRollup.verifiedChapterCount, 0);
  assert.equal(previewRollup.sampleChapterCount, 2);
  assert.equal(previewRollup.isPreviewOnly, true);
  assert.equal(previewRollup.firstVerifiedChapterSlug, null);

  // Add 2 genuinely verified chapters (plus a duplicate translation release of Ch. 5)
  const withVerified: RawChapterIntegrityRow[] = [
    ...chapters,
    { slug: "chapter-5", chapter_number: 5, status: "published", is_sample: false, manifest_status: "verified_ready" },
    { slug: "chapter-5-v2", chapter_number: 5.5, status: "published", is_sample: false, manifest_status: "verified_ready" },
    { slug: "chapter-6", chapter_number: 6, status: "published", is_sample: false, manifest_status: "verified_ready" },
  ];
  const verRollup = classifySeriesChapterIntegrity(withVerified, now);
  assert.equal(verRollup.verifiedChapterCount, 2, "Distinct canonical floor chapter numbers counted");
  assert.equal(verRollup.isPreviewOnly, false);
  assert.equal(verRollup.firstVerifiedChapterSlug, "chapter-5");
  assert.equal(verRollup.latestVerifiedChapterSlug, "chapter-6");
});

test("Synthetic empty, multilingual (Korean/Japanese/Chinese), typo, and 2,500-series large catalog pagination benchmark", async () => {
  // 1. Empty catalog case
  const emptyRes = await executeServerSeriesDiscovery(parseDiscoveryUrlParams("q=solo"), {
    syntheticCatalog: { series: [], chapters: [] },
  });
  assert.equal(emptyRes.totalCount, 0);
  assert.equal(emptyRes.items.length, 0);
  assert.equal(emptyRes.totalPages, 1);
  assert.equal(emptyRes.hasMore, false);

  // 2. Build 2,500 synthetic series (including multilingual CJK, malformed fields, NSFW, verified, and preview-only)
  const largeSeries: any[] = [];
  const largeChapters: RawChapterIntegrityRow[] = [];

  largeSeries.push(
    {
      id: "cjk-kr-1",
      slug: "omniscient-reader",
      title: "Omniscient Reader's Viewpoint",
      alternative_titles: "전지적 독자 시점 | 全知讀者視角",
      type: "manhwa",
      status: "ongoing",
      rating_average: 9.4,
      view_count: 95000,
      release_year: 2020,
      author: "Sing Shong",
      content_rating: "safe",
      series_genres: [{ genre: { name: "Action", slug: "action" } }, { genre: { name: "Fantasy", slug: "fantasy" } }],
      series_tags: [{ tag: { name: "System", slug: "system" } }, { tag: { name: "Apocalypse", slug: "apocalypse" } }],
    },
    {
      id: "cjk-jp-1",
      slug: "frieren-beyond-journeys-end",
      title: "Frieren: Beyond Journey's End",
      alternative_titles: "葬送のフリーレン | Sousou no Frieren",
      type: "manga",
      status: "ongoing",
      rating_average: 9.6,
      view_count: 88000,
      release_year: 2020,
      author: "Kanehito Yamada",
      content_rating: "safe",
      series_genres: [{ genre: { name: "Adventure", slug: "adventure" } }, { genre: { name: "Fantasy", slug: "fantasy" } }],
      series_tags: [{ tag: { name: "Magic", slug: "magic" } }],
    },
    {
      id: "malformed-1",
      slug: null,
      title: null,
      alternative_titles: undefined,
      type: null,
      status: null,
      rating_average: "not-a-number",
      view_count: -50,
      content_rating: null,
      series_genres: [null, { genre: null }],
      series_tags: undefined,
    }
  );

  largeChapters.push(
    { series_id: "cjk-kr-1", slug: "chapter-1", chapter_number: 1, status: "published", is_sample: false },
    { series_id: "cjk-kr-1", slug: "chapter-2", chapter_number: 2, status: "published", is_sample: false },
    { series_id: "cjk-jp-1", slug: "chapter-1", chapter_number: 1, status: "published", is_sample: true, manifest_status: "sample_preview" }
  );

  for (let i = 1; i <= 2497; i++) {
    const sid = `synth-${i}`;
    const isVerified = i % 3 === 0;
    largeSeries.push({
      id: sid,
      slug: `synthetic-chronicle-${i}`,
      title: `Synthetic Chronicle ${i}`,
      alternative_titles: i % 10 === 0 ? `환상 연대기 ${i}` : null,
      type: i % 4 === 0 ? "manga" : "manhwa",
      status: i % 5 === 0 ? "completed" : "ongoing",
      rating_average: 7 + (i % 25) / 10,
      view_count: i * 10,
      release_year: 2015 + (i % 11),
      content_rating: i % 40 === 0 ? "nsfw" : "safe",
      series_genres: [
        { genre: { name: i % 2 === 0 ? "Action" : "Romance", slug: i % 2 === 0 ? "action" : "romance" } },
        { genre: { name: "Fantasy", slug: "fantasy" } },
      ],
      series_tags: [{ tag: { name: "Dungeons", slug: "dungeons" } }],
    });
    largeChapters.push({
      series_id: sid,
      slug: "chapter-1",
      chapter_number: 1,
      status: "published",
      is_sample: !isVerified,
      manifest_status: isVerified ? "verified_ready" : "sample_preview",
    });
  }

  // Korean Hangul query matches Omniscient Reader
  const krRes = await executeServerSeriesDiscovery(parseDiscoveryUrlParams("q=전지적 독자"), {
    syntheticCatalog: { series: largeSeries, chapters: largeChapters },
  });
  assert.equal(krRes.items[0]?.id, "cjk-kr-1");
  assert.equal(krRes.items[0]?.verified_chapter_count, 2);
  assert.equal(krRes.items[0]?.is_preview_only, false);

  // Japanese Kanji/Katakana query matches Frieren and marks its sample chapter as Preview-only (0 verified!)
  const jpRes = await executeServerSeriesDiscovery(parseDiscoveryUrlParams("q=葬送のフリーレン"), {
    syntheticCatalog: { series: largeSeries, chapters: largeChapters },
  });
  assert.equal(jpRes.items[0]?.id, "cjk-jp-1");
  assert.equal(jpRes.items[0]?.verified_chapter_count, 0);
  assert.equal(jpRes.items[0]?.is_preview_only, true);

  // Single-typo search ("Omniscent" / "Viewpiont") finds Omniscient Reader
  const typoRes = await executeServerSeriesDiscovery(parseDiscoveryUrlParams("q=Viewpiont"), {
    syntheticCatalog: { series: largeSeries, chapters: largeChapters },
  });
  assert.equal(typoRes.items[0]?.id, "cjk-kr-1");

  // Paginated large catalog query (24 per page, no duplicates across pages 1 & 2, verifiedOnly enforced)
  const page1 = await executeServerSeriesDiscovery(
    parseDiscoveryUrlParams("genres=action.fantasy&verifiedOnly=true&page=1&limit=24"),
    { syntheticCatalog: { series: largeSeries, chapters: largeChapters } }
  );
  const page2 = await executeServerSeriesDiscovery(
    parseDiscoveryUrlParams("genres=action.fantasy&verifiedOnly=true&page=2&limit=24"),
    { syntheticCatalog: { series: largeSeries, chapters: largeChapters } }
  );
  assert.equal(page1.items.length, 24);
  assert.equal(page2.items.length, 24);
  assert.ok(page1.totalCount > 300, `Expected >300 verified Action+Fantasy matches, got ${page1.totalCount}`);
  assert.ok(page1.items.every((item) => item.verified_chapter_count > 0 && !item.is_preview_only));

  const p1Ids = new Set(page1.items.map((x) => x.id));
  for (const item of page2.items) {
    assert.ok(!p1Ids.has(item.id), `Duplicate series ${item.id} across page 1 and page 2`);
  }
});

test("Explainable Related Series excludes current title, blocks adult leaks, rejects 0-overlap padding, and states verified reasons", () => {
  const current = {
    id: "s-orv",
    slug: "omniscient-reader",
    title: "Omniscient Reader",
    type: "manhwa",
    author: "Sing Shong",
    artist: "Sleepy-C",
    universe: "Star Stream",
    content_rating: "safe",
    series_genres: [
      { genre: { name: "Action", slug: "action" } },
      { genre: { name: "Fantasy", slug: "fantasy" } },
      { genre: { name: "Psychological", slug: "psychological" } },
    ],
    series_tags: [
      { tag: { name: "System", slug: "system" } },
      { tag: { name: "Survival", slug: "survival" } },
    ],
  };

  const candidates = [
    // Duplicate of current title (must be excluded!)
    { ...current },
    // Same author + overlapping genres/tags (must rank #1 with explicit creator + genre/tag explanation)
    {
      id: "s-twaf",
      slug: "the-world-after-the-fall",
      title: "The World After the Fall",
      type: "manhwa",
      author: "Sing Shong",
      content_rating: "safe",
      series_genres: [{ genre: { name: "Action", slug: "action" } }, { genre: { name: "Fantasy", slug: "fantasy" } }],
      series_tags: [{ tag: { name: "System", slug: "system" } }],
    },
    // Overlapping genres + synonym tag (`level-system` <-> `system`)
    {
      id: "s-solo",
      slug: "solo-leveling",
      title: "Solo Leveling",
      type: "manhwa",
      author: "Chugong",
      content_rating: "safe",
      series_genres: [{ genre: { name: "Action", slug: "action" } }, { genre: { name: "Fantasy", slug: "fantasy" } }],
      series_tags: [{ tag: { name: "Level System", slug: "level-system" } }],
    },
    // Zero overlap (Romance + Slice of Life manga -> must NOT be padded into recommendations!)
    {
      id: "s-unrelated",
      slug: "quiet-bakery-diary",
      title: "Quiet Bakery Diary",
      type: "manga",
      author: "Someone Else",
      content_rating: "safe",
      series_genres: [{ genre: { name: "Romance", slug: "romance" } }],
      series_tags: [{ tag: { name: "Cooking", slug: "cooking" } }],
    },
    // NSFW candidate sharing Action (must NOT leak onto a safe title page!)
    {
      id: "s-nsfw",
      slug: "velvet-dungeon",
      title: "Velvet Dungeon",
      type: "manhwa",
      content_rating: "nsfw",
      series_genres: [{ genre: { name: "Action", slug: "action" } }],
      series_tags: [{ tag: { name: "System", slug: "system" } }],
    },
  ];

  const recs = computeRelatedSeries(current, candidates, undefined, 6);
  assert.deepEqual(
    recs.map((r) => r.id),
    ["s-twaf", "s-solo"]
  );
  assert.ok(recs[0].explanation.includes("Sing Shong"), `Expected creator reason in: ${recs[0].explanation}`);
  assert.ok(recs[0].explanation.includes("Action"), `Expected shared genre in: ${recs[0].explanation}`);
  assert.ok(recs[1].explanation.includes("Level System"), `Expected synonym tag match in: ${recs[1].explanation}`);
  assert.equal(recs[0].rating_average, null, "Unrated series must never fabricate a fake rating");
});

test("Postgres staging migration & rollback: search_discover_series RPC executes indexed pagination and verified-only filtering", async () => {
  const pg = await createStagingDatabase({
    applyRemediationMigration: "20261227140426_reading_progression_reconciliation_and_integrity.sql",
    seedSyntheticData: true,
  });

  const sqlPath = path.join(ROOT, "supabase", "migrations", DISCOVERY_MIGRATION);
  const sql = fs.readFileSync(sqlPath, "utf8").replace(/^\uFEFF/, "");
  await pg.exec(sql);

  const DEMO_ONLY_SERIES_ID = "11111111-1111-4111-8111-111111111199";
  const DEMO_ONLY_CHAPTER_ID = "33333333-3333-4333-8333-333333333399";

  // Seed a sample-only preview series + taxonomy links on synthetic staging series
  await pg.exec(`
    INSERT INTO public.series (id, slug, title, type, status, is_hidden, chapter_count)
    VALUES ('${DEMO_ONLY_SERIES_ID}', 'demo-preview-chronicle', 'Demo Preview Chronicle', 'manhwa', 'ongoing', false, 1)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.chapters (id, series_id, chapter_number, title, slug, status, is_sample, manifest_status)
    VALUES ('${DEMO_ONLY_CHAPTER_ID}', '${DEMO_ONLY_SERIES_ID}', 1, 'Preview Ch 1', 'chapter-1', 'published', true, 'sample')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.genres (id, name, slug) VALUES
      ('00000000-0000-4000-9000-000000000101', 'Action', 'action'),
      ('00000000-0000-4000-9000-000000000102', 'Fantasy', 'fantasy')
    ON CONFLICT (slug) DO NOTHING;
  `);
  await pg.query(
    `INSERT INTO public.series_genres (series_id, genre_id)
     SELECT $1::uuid, id FROM public.genres WHERE slug IN ('action', 'fantasy')
     ON CONFLICT DO NOTHING`,
    [SYNTHETIC_IDS.series.verifiedCompleted]
  );
  await pg.query(
    `INSERT INTO public.series_genres (series_id, genre_id)
     SELECT $1::uuid, id FROM public.genres WHERE slug IN ('action')
     ON CONFLICT DO NOTHING`,
    [DEMO_ONLY_SERIES_ID]
  );
  await pg.query(
    `INSERT INTO public.series_genres (series_id, genre_id)
     SELECT $1::uuid, id FROM public.genres WHERE slug IN ('action')
     ON CONFLICT DO NOTHING`,
    [SYNTHETIC_IDS.series.mixedOngoing]
  );

  // 1a) p_verified_only = false returns all 3 action series, flagging both sample-only and incomplete-manifest series with 0 verified
  const allActionRows = await pg.query<{
    id: string;
    verified_chapter_count: number;
    sample_chapter_count: number;
    total_count: string | number;
  }>(
    `SELECT id, verified_chapter_count, sample_chapter_count, total_count
     FROM public.search_discover_series(NULL, ARRAY['action'], NULL, NULL, NULL, NULL, NULL, false, NULL, NULL, NULL, NULL, false, NULL, 'popularity', 24, 0)`
  );
  const demoRow = allActionRows.rows.find((r) => r.id === DEMO_ONLY_SERIES_ID);
  assert.ok(demoRow, "Sample-only series should appear in general catalog with preview counts");
  assert.equal(Number(demoRow.verified_chapter_count), 0);
  assert.equal(Number(demoRow.sample_chapter_count), 1);

  const mixedRow = allActionRows.rows.find((r) => r.id === SYNTHETIC_IDS.series.mixedOngoing);
  assert.ok(mixedRow, "Mixed sample/incomplete/draft/scheduled series should appear with 0 verified chapters");
  assert.equal(Number(mixedRow.verified_chapter_count), 0);
  assert.equal(Number(mixedRow.sample_chapter_count), 3, "2 sample + 1 incomplete published chapter = 3 non-verified");

  // 1b) p_verified_only = true returns ONLY series with real verified chapters (excludes DEMO_ONLY_SERIES_ID & mixedOngoing!)
  const verifiedOnlyRows = await pg.query<{
    id: string;
    verified_chapter_count: number;
    sample_chapter_count: number;
    total_count: string | number;
  }>(
    `SELECT id, verified_chapter_count, sample_chapter_count, total_count
     FROM public.search_discover_series(NULL, ARRAY['action'], NULL, NULL, NULL, NULL, NULL, true, NULL, NULL, NULL, NULL, false, NULL, 'popularity', 24, 0)`
  );
  assert.ok(verifiedOnlyRows.rows.length >= 1);
  assert.ok(
    verifiedOnlyRows.rows.every(
      (r) =>
        r.verified_chapter_count > 0 &&
        r.id !== DEMO_ONLY_SERIES_ID &&
        r.id !== SYNTHETIC_IDS.series.mixedOngoing
    ),
    "Demo/sample/incomplete-only series must be excluded when p_verified_only = true"
  );

  // 2) Verify documented Rollback SQL executes cleanly without errors
  await pg.exec(`
    DROP FUNCTION IF EXISTS public.search_discover_series(
      text, text[], text[], text[], text[], text[], text[], boolean,
      integer, integer, integer, integer, boolean, uuid[], text, integer, integer
    );
    DROP INDEX IF EXISTS public.idx_chapters_published_by_series;
    DROP INDEX IF EXISTS public.idx_chapters_verified_by_series;
    DROP INDEX IF EXISTS public.idx_tags_slug_lower;
    DROP INDEX IF EXISTS public.idx_genres_slug_lower;
    DROP INDEX IF EXISTS public.idx_series_tags_series_tag;
    DROP INDEX IF EXISTS public.idx_series_tags_tag_series;
    DROP INDEX IF EXISTS public.idx_series_genres_series_genre;
    DROP INDEX IF EXISTS public.idx_series_genres_genre_series;
    DROP INDEX IF EXISTS public.idx_series_weighted_fts;
    DROP INDEX IF EXISTS public.idx_series_author_artist_trgm;
    DROP INDEX IF EXISTS public.idx_series_alt_titles_trgm;
    DROP INDEX IF EXISTS public.idx_series_title_trgm;
    DROP INDEX IF EXISTS public.idx_series_visible_title_prefix;
    DROP INDEX IF EXISTS public.idx_series_visible_updated_at;
    DROP INDEX IF EXISTS public.idx_series_visible_type_status_pop;
  `);

  await pg.close();
});
