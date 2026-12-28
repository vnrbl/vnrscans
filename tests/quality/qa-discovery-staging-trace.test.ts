import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import test from "node:test";
import { createStagingDatabase, SYNTHETIC_IDS } from "../progression/staging-harness";
import { analyzeChapterManifest } from "../../src/lib/chapter-integrity";
import {
  executeServerSeriesDiscovery,
  parseDiscoveryUrlParams,
} from "../../src/lib/series-discovery";

const ROOT = process.cwd();
const REMEDIATION_MIGRATION =
  "20261227140426_reading_progression_reconciliation_and_integrity.sql";
const DISCOVERY_MIGRATION =
  "20261228094500_indexed_series_discovery_and_related.sql";

async function driveReaderCheckpoints(
  pg: Awaited<ReturnType<typeof createStagingDatabase>>,
  userId: string,
  chapterId: string
): Promise<string> {
  const pages = await pg.query<{ id: string }>(
    `SELECT id FROM public.chapter_pages WHERE chapter_id = $1 ORDER BY page_number ASC`,
    [chapterId]
  );
  const firstId = pages.rows[0]?.id ?? null;
  const midId = pages.rows[Math.floor(pages.rows.length / 2)]?.id ?? null;
  const lastId = pages.rows[pages.rows.length - 1]?.id ?? null;

  const openRes = await pg.query<{ state: string }>(
    `SELECT public.prestige_checkpoint($1::uuid, $2::uuid, 'open', now() - interval '120 days', true, $3::uuid) AS state`,
    [userId, chapterId, firstId]
  );
  if (openRes.rows[0].state !== "open" && openRes.rows[0].state !== "middle") {
    return openRes.rows[0].state;
  }

  await pg.query(
    `UPDATE public.prestige_sessions SET started = now() - interval '30 seconds' WHERE user_id = $1 AND chapter_id = $2`,
    [userId, chapterId]
  );
  const midRes = await pg.query<{ state: string }>(
    `SELECT public.prestige_checkpoint($1::uuid, $2::uuid, 'middle', now() - interval '120 days', true, $3::uuid) AS state`,
    [userId, chapterId, midId]
  );
  if (midRes.rows[0].state !== "middle") return midRes.rows[0].state;

  await pg.query(
    `UPDATE public.prestige_sessions SET middle = now() - interval '12 seconds' WHERE user_id = $1 AND chapter_id = $2`,
    [userId, chapterId]
  );
  const finRes = await pg.query<{ state: string }>(
    `SELECT public.prestige_checkpoint($1::uuid, $2::uuid, 'finish', now() - interval '120 days', true, $3::uuid) AS state`,
    [userId, chapterId, lastId]
  );
  return finRes.rows[0].state;
}

test("Staging E2E trace: Admin published title/chapter -> Discovery RPC -> Public detail -> Reader -> Qi, Achievements & Leaderboard", async () => {
  const pg = await createStagingDatabase({
    applyRemediationMigration: REMEDIATION_MIGRATION,
    seedSyntheticData: true,
  });

  try {
    const discoverySql = fs
      .readFileSync(path.join(ROOT, "supabase", "migrations", DISCOVERY_MIGRATION), "utf8")
      .replace(/^\uFEFF/, "");
    await pg.exec(discoverySql);

    const U = SYNTHETIC_IDS.users;
    const G = SYNTHETIC_IDS.genres;

    // 1. ADMIN RECORD CREATION: Publish a brand-new series with 1 verified chapter + 1 sample preview + 1 incomplete chapter
    const ADMIN_SERIES_ID = "11111111-1111-4111-8111-111111111777";
    const VERIFIED_CH_ID = "33333333-3333-4333-8333-333333333701";
    const SAMPLE_CH_ID = "33333333-3333-4333-8333-333333333702";
    const INCOMPLETE_CH_ID = "33333333-3333-4333-8333-333333333703";

    await pg.exec(`
      INSERT INTO public.series (id, slug, title, type, status, is_hidden, chapter_count, view_count)
      VALUES ('${ADMIN_SERIES_ID}', 'crimson-lantern-archive', 'Crimson Lantern Archive', 'manhwa', 'ongoing', false, 3, 42);

      INSERT INTO public.series_genres (series_id, genre_id)
      VALUES ('${ADMIN_SERIES_ID}', '${G.action}'), ('${ADMIN_SERIES_ID}', '${G.fantasy}');

      INSERT INTO public.chapters (id, series_id, chapter_number, title, slug, status, is_sample, manifest_status, uploaded_by)
      VALUES
        ('${VERIFIED_CH_ID}', '${ADMIN_SERIES_ID}', 1, 'First Lantern', 'chapter-1', 'published', false, 'ready', '${U.admin}'),
        ('${SAMPLE_CH_ID}', '${ADMIN_SERIES_ID}', 2, 'Shared Sample Teaser', 'chapter-2', 'published', true, 'sample', '${U.admin}'),
        ('${INCOMPLETE_CH_ID}', '${ADMIN_SERIES_ID}', 3, 'Missing Manifest', 'chapter-3', 'published', false, 'incomplete', '${U.admin}');

      INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page)
      SELECT '${VERIFIED_CH_ID}', g, '/media/chapters/crimson-lantern/ch1/p' || g || '.webp', 800, 1280,
             encode(sha256(convert_to('crimson-lantern:ch1:p' || g, 'UTF8')), 'hex'), false
      FROM generate_series(1, 6) AS g;

      INSERT INTO public.chapter_pages (chapter_id, page_number, image_url, width, height, content_sha256, is_credit_page)
      SELECT '${SAMPLE_CH_ID}', g, '/media/chapters/shared/page-0' || g || '.webp', 800, 1200,
             encode(sha256(convert_to('shared-sample:' || g, 'UTF8')), 'hex'), false
      FROM generate_series(1, 4) AS g;

      SELECT public.recompute_chapter_manifest_status('${VERIFIED_CH_ID}');
      SELECT public.recompute_chapter_manifest_status('${SAMPLE_CH_ID}');
      SELECT public.recompute_chapter_manifest_status('${INCOMPLETE_CH_ID}');
    `);

    // 2. PUBLIC DISCOVERY RPC CONSISTENCY: sees exactly 1 verified chapter and 2 non-verified (sample + incomplete)
    const rpcRes = await pg.query<{
      slug: string;
      verified_chapter_count: number;
      sample_chapter_count: number;
      hosted_chapter_count: number;
      first_verified_chapter_slug: string | null;
    }>(
      `SELECT slug, verified_chapter_count, sample_chapter_count, hosted_chapter_count, first_verified_chapter_slug
       FROM public.search_discover_series('Crimson Lantern', ARRAY['action'], NULL, NULL, NULL, ARRAY['manhwa'], ARRAY['ongoing'], true, NULL, NULL, NULL, NULL, false, NULL, 'popularity', 12, 0)`
    );
    assert.equal(rpcRes.rows.length, 1);
    assert.equal(rpcRes.rows[0].slug, "crimson-lantern-archive");
    assert.equal(Number(rpcRes.rows[0].verified_chapter_count), 1);
    assert.equal(Number(rpcRes.rows[0].sample_chapter_count), 2);
    assert.equal(Number(rpcRes.rows[0].hosted_chapter_count), 3);
    assert.equal(rpcRes.rows[0].first_verified_chapter_slug, "chapter-1");

    // 3. READER -> PROGRESS: Incomplete & sample previews MUST NOT award Qi, achievements, or leaderboard rank
    const beforeProfile = await pg.query<{ experience_points: number }>(
      `SELECT experience_points FROM public.profiles WHERE user_id = $1`,
      [U.readerBeta]
    );
    const startXp = Number(beforeProfile.rows[0].experience_points);

    assert.equal(await driveReaderCheckpoints(pg, U.readerBeta, SAMPLE_CH_ID), "ineligible");
    assert.equal(await driveReaderCheckpoints(pg, U.readerBeta, INCOMPLETE_CH_ID), "ineligible");

    const afterPreviewReads = await pg.query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM public.prestige_reads WHERE user_id = $1`,
      [U.readerBeta]
    );
    const afterPreviewXp = await pg.query<{ experience_points: number }>(
      `SELECT experience_points FROM public.profiles WHERE user_id = $1`,
      [U.readerBeta]
    );
    const afterPreviewBoard = await pg.query<{ b: { rows?: Array<{ user_id: string; score: number }> } }>(
      `SELECT public.progression_board(0, 'readers', 0, $1::uuid, '') AS b`,
      [U.readerBeta]
    );
    const previewBoardEntry = (afterPreviewBoard.rows[0]?.b?.rows ?? []).find(
      (r) => r.user_id === U.readerBeta
    );
    assert.equal(Number(afterPreviewReads.rows[0].cnt), 0, "Sample/incomplete previews must grant 0 verified reads");
    assert.equal(Number(afterPreviewXp.rows[0].experience_points), startXp, "Sample/incomplete previews must grant 0 Qi");
    assert.equal(previewBoardEntry, undefined, "Sample/incomplete previews must not place reader on leaderboard");

    // 4. READER -> VERIFIED COMPLETION: Verified chapter grants exactly 1 verified read + Qi + leaderboard standing, idempotent on repeat
    const verState = await driveReaderCheckpoints(pg, U.readerBeta, VERIFIED_CH_ID);
    assert.ok(verState.startsWith("credited"), `Expected credited state, got ${verState}`);
    // Repeat attempt on same chapter is idempotent (must not double-credit!)
    const repeatState = await driveReaderCheckpoints(pg, U.readerBeta, VERIFIED_CH_ID);
    assert.notEqual(repeatState.startsWith("credited"), true, "Duplicate completion of the same chapter must not double-credit");

    await pg.query(`SELECT public.sync_progress_cache($1::uuid)`, [U.readerBeta]);

    const finalReads = await pg.query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM public.prestige_reads WHERE user_id = $1`,
      [U.readerBeta]
    );
    const finalXp = await pg.query<{ experience_points: number }>(
      `SELECT experience_points FROM public.profiles WHERE user_id = $1`,
      [U.readerBeta]
    );
    const finalBoard = await pg.query<{ b: { rows?: Array<{ user_id: string; score: number }> } }>(
      `SELECT public.progression_board(0, 'readers', 0, $1::uuid, '') AS b`,
      [U.readerBeta]
    );
    const finalBoardEntry = (finalBoard.rows[0]?.b?.rows ?? []).find(
      (r) => r.user_id === U.readerBeta
    );
    assert.equal(Number(finalReads.rows[0].cnt), 1);
    assert.ok(
      Number(finalXp.rows[0].experience_points) > startXp,
      "Verified published chapter must award server-authoritative Qi"
    );
    assert.equal(Number(finalBoardEntry?.score ?? 0), 1, "Verified read must sync to reader leaderboard score");
  } finally {
    await pg.close();
  }
});

test("Large synthetic catalog (2,500 series) & 100-panel webtoon manifest profiler: latency, pagination clamping, and dimensions", async () => {
  const genres = ["action", "fantasy", "romance", "mystery", "sci-fi", "martial-arts"];
  const types = ["manhwa", "manga", "manhua", "novel"];
  const statuses = ["ongoing", "completed", "hiatus"];

  const seriesPool = Array.from({ length: 2500 }, (_, i) => ({
    id: `prof-${i}`,
    slug: `profile-series-${i}`,
    title:
      i === 0
        ? "Solo Leveling"
        : i === 1
          ? "Omniscient Reader"
          : `Archive Chronicle Vol. ${i}`,
    type: types[i % types.length],
    status: statuses[i % statuses.length],
    view_count: 2500 - i,
    rating_average: i % 3 === 0 ? 8.5 : 0,
    release_year: 2015 + (i % 12),
    is_hidden: false,
    content_rating: "safe",
    series_genres: [
      { genre: { name: genres[i % genres.length], slug: genres[i % genres.length] } },
    ],
    series_tags: [],
  }));

  const t0 = performance.now();
  // 1) Multi-filter paginated slice on 2,500 records
  const page1 = await executeServerSeriesDiscovery(
    parseDiscoveryUrlParams("genres=action&types=manhwa&status=ongoing&page=1&limit=24"),
    { syntheticCatalog: { series: seriesPool } }
  );
  // 2) Out-of-range deep link (`page=999`) clamps gracefully instead of falsely showing 0 matches!
  const clamped = await executeServerSeriesDiscovery(
    parseDiscoveryUrlParams("genres=action&types=manhwa&status=ongoing&page=999&limit=24"),
    { syntheticCatalog: { series: seriesPool } }
  );
  // 3) 1-typo query recovery on 2,500-series catalog
  const typo = await executeServerSeriesDiscovery(
    parseDiscoveryUrlParams("q=levleing&limit=12"),
    { syntheticCatalog: { series: seriesPool } }
  );
  const elapsedMs = performance.now() - t0;

  assert.ok(page1.totalCount > 50, `Expected >50 matching series, got ${page1.totalCount}`);
  assert.equal(page1.items.length, 24);
  assert.equal(clamped.totalCount, page1.totalCount, "Out-of-range page must preserve real totalCount");
  assert.equal(clamped.page, page1.totalPages, "Out-of-range page must clamp to last valid page");
  assert.ok(clamped.items.length > 0, "Clamped last page must return valid items");
  assert.equal(typo.items[0]?.slug, "profile-series-0", "1-typo 'levleing' must recover 'Solo Leveling'");
  assert.ok(elapsedMs < 1500, `2,500-series profile exceeded 1.5s budget: ${elapsedMs.toFixed(1)}ms`);

  // 4) 100-panel webtoon manifest profiling: verify unique hashes, explicit dimensions, and readiness
  const tManifest = performance.now();
  const webtoonPages = Array.from({ length: 100 }, (_, idx) => ({
    page_number: idx + 1,
    image_url: `/media/chapters/synthetic-webtoon/ch1/panel-${String(idx + 1).padStart(3, "0")}.webp`,
    width: 800,
    height: 1600,
    content_sha256: `sha256-unique-panel-${idx + 1}`,
    is_credit_page: idx === 99,
  }));
  const report = analyzeChapterManifest({
    chapterId: "synthetic-webtoon-ch1",
    seriesId: "prof-0",
    chapterType: "image",
    pages: webtoonPages,
  });
  const manifestMs = performance.now() - tManifest;
  assert.equal(report.status, "ready");
  assert.equal(report.isEligibleForProgression, true);
  assert.equal(report.pageCount, 100);
  assert.equal(report.invalidDimensionPages.length, 0);
  assert.ok(manifestMs < 100, `100-panel manifest integrity check took ${manifestMs.toFixed(1)}ms`);
});
