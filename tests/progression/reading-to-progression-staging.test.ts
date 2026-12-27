import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { createStagingDatabase, SYNTHETIC_IDS } from "./staging-harness";
import { analyzeChapterManifest } from "../../src/lib/chapter-integrity";
import { currentSeason } from "../../src/lib/cosmetics/seasons";
import { SeasonInsignia, inscription } from "../../src/components/cosmetics/SeasonInsignia";
import { COSMETIC_MAP, evaluateCosmeticEligibility, isReservedStaffLabel } from "../../src/lib/cosmetics/catalog";
import { POST as checkpointPost } from "../../src/app/api/cosmetics/checkpoint/route";
import { POST as pathPost, PUT as pathPut } from "../../src/app/api/cosmetics/path/route";
import { PUT as equipPut } from "../../src/app/api/cosmetics/equip/route";
import { POST as winterPost } from "../../src/app/api/christmas/event/route";
import { POST as adminChaptersPost } from "../../src/app/api/admin/chapters/route";

const REMEDIATION_MIGRATION =
  "20261227140426_reading_progression_reconciliation_and_integrity.sql";

async function completeVerifiedChapterInStaging(
  pg: Awaited<ReturnType<typeof createStagingDatabase>>,
  userId: string,
  chapterId: string,
  opts?: { joinedAtSql?: string; verified?: boolean; completedAtOffsetSql?: string }
) {
  const joinedExpr = opts?.joinedAtSql ?? "now() - interval '120 days'";
  const isVerified = opts?.verified ?? true;

  const pages = await pg.query<{ id: string; page_number: number }>(
    `SELECT id, page_number FROM public.chapter_pages WHERE chapter_id = $1 ORDER BY page_number ASC`,
    [chapterId]
  );

  const firstPage = pages.rows[0]?.id ?? null;
  const midIdx = pages.rows.length > 0 ? Math.floor(pages.rows.length * 0.5) : 0;
  const midPage = pages.rows[midIdx]?.id ?? null;
  const lastPage = pages.rows[pages.rows.length - 1]?.id ?? null;

  const openRes = await pg.query<{ state: string }>(
    `SELECT public.prestige_checkpoint($1::uuid, $2::uuid, 'open', ${joinedExpr}, $3::boolean, $4::uuid) AS state`,
    [userId, chapterId, isVerified, firstPage]
  );
  if (openRes.rows[0].state !== "open" && openRes.rows[0].state !== "middle") {
    return openRes.rows[0].state;
  }

  await pg.query(
    `UPDATE public.prestige_sessions SET started = now() - interval '25 seconds' WHERE user_id = $1 AND chapter_id = $2`,
    [userId, chapterId]
  );

  const midRes = await pg.query<{ state: string }>(
    `SELECT public.prestige_checkpoint($1::uuid, $2::uuid, 'middle', ${joinedExpr}, $3::boolean, $4::uuid) AS state`,
    [userId, chapterId, isVerified, midPage]
  );
  if (midRes.rows[0].state !== "middle") {
    return midRes.rows[0].state;
  }

  await pg.query(
    `UPDATE public.prestige_sessions SET middle = now() - interval '10 seconds' WHERE user_id = $1 AND chapter_id = $2`,
    [userId, chapterId]
  );

  const finRes = await pg.query<{ state: string }>(
    `SELECT public.prestige_checkpoint($1::uuid, $2::uuid, 'finish', ${joinedExpr}, $3::boolean, $4::uuid) AS state`,
    [userId, chapterId, isVerified, lastPage]
  );

  if (opts?.completedAtOffsetSql) {
    await pg.query(
      `UPDATE public.prestige_reads SET completed_at = ${opts.completedAtOffsetSql} WHERE user_id = $1 AND chapter_id = $2`,
      [userId, chapterId]
    );
    await pg.query(
      `UPDATE public.season_verified_reads
       SET completed_at = ${opts.completedAtOffsetSql},
           day_read = ((${opts.completedAtOffsetSql}) AT TIME ZONE 'UTC')::date
       WHERE user_id = $1 AND chapter_id = $2`,
      [userId, chapterId]
    );
  }

  return finRes.rows[0].state;
}

test("Staging DB: Only legitimate completed reading on ready published chapters qualifies for progression", async () => {
  const pg = await createStagingDatabase({ applyRemediationMigration: REMEDIATION_MIGRATION });
  const U = SYNTHETIC_IDS.users;
  const C = SYNTHETIC_IDS.chapters;

  try {
    // 1. Shared-sample demo chapter is rejected
    const sampleState = await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.demoSharedSample);
    assert.equal(sampleState, "ineligible");

    // 2. Disguised cross-series SHA-256 hash collision chapter is flagged sample and rejected
    const hashCollisionRow = await pg.query<{ is_sample: boolean; manifest_status: string }>(
      `SELECT is_sample, manifest_status FROM public.chapters WHERE id = $1`,
      [C.crossHashCollision]
    );
    assert.equal(hashCollisionRow.rows[0].is_sample, true);
    assert.equal(hashCollisionRow.rows[0].manifest_status, "sample");
    const collisionState = await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.crossHashCollision);
    assert.equal(collisionState, "ineligible");

    // 3. Incomplete 0-page published chapter is rejected
    const incState = await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.incompleteEmpty);
    assert.equal(incState, "ineligible");

    // 4. Draft & future-scheduled & hidden-series chapters are unavailable
    assert.equal(await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.draftUnpublished), "unavailable");
    assert.equal(await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.scheduledFuture), "unavailable");
    assert.equal(await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.hiddenSeriesCh1), "unavailable");

    // 5. Unverified email account cannot earn verified reads
    assert.equal(
      await completeVerifiedChapterInStaging(pg, U.readerUnverified, C.verCh1, { verified: false }),
      "ineligible"
    );

    // 6. Interrupted / abandoned reading (open + middle, no finish) awards 0 chapters & 0 Qi
    const ch2Pages = await pg.query<{ id: string }>(
      `SELECT id FROM public.chapter_pages WHERE chapter_id = $1 ORDER BY page_number`,
      [C.verCh2]
    );
    await pg.query(
      `SELECT public.prestige_checkpoint($1, $2, 'open', now() - interval '120 days', true, $3)`,
      [U.readerAlpha, C.verCh2, ch2Pages.rows[0].id]
    );
    await pg.query(
      `UPDATE public.prestige_sessions SET started = now() - interval '10 seconds' WHERE user_id = $1 AND chapter_id = $2`,
      [U.readerAlpha, C.verCh2]
    );
    await pg.query(
      `SELECT public.prestige_checkpoint($1, $2, 'middle', now() - interval '120 days', true, $3)`,
      [U.readerAlpha, C.verCh2, ch2Pages.rows[4].id]
    );
    // Speed-scrolling finish immediately (< 6s after middle, < 15s total) is rejected with 'wait'
    const prematureFinish = await pg.query<{ state: string }>(
      `SELECT public.prestige_checkpoint($1, $2, 'finish', now() - interval '120 days', true, $3) AS state`,
      [U.readerAlpha, C.verCh2, ch2Pages.rows[7].id]
    );
    assert.equal(prematureFinish.rows[0].state, "wait");

    // Confirm 0 verified reads & 0 Qi so far
    const zeroCheck = await pg.query<{ chapters: number; qi: number }>(
      `SELECT chapters, qi FROM public.earned_progress WHERE user_id = $1`,
      [U.readerAlpha]
    );
    assert.equal(zeroCheck.rows[0].chapters, 0);
    assert.equal(zeroCheck.rows[0].qi, 0);

    // 7. Legitimate completion on verified chapter verCh1 awards +50 Qi & unlocks First Chapter + Inkbound rewards
    const ver1State = await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.verCh1);
    assert.ok(ver1State.startsWith("credited"), `Expected credited state, got ${ver1State}`);
    assert.ok(ver1State.includes("first-chapter"), `Expected first-chapter unlock in ${ver1State}`);

    const afterVer1 = await pg.query<{ chapters: number; qi: number; awards: number }>(
      `SELECT chapters, qi, awards FROM public.earned_progress WHERE user_id = $1`,
      [U.readerAlpha]
    );
    assert.equal(afterVer1.rows[0].chapters, 1);
    assert.equal(afterVer1.rows[0].qi, 50);
    assert.equal(afterVer1.rows[0].awards, 1);

    const grants = await pg.query<{ cosmetic_id: string }>(
      `SELECT cosmetic_id FROM public.cosmetic_entitlements WHERE user_id = $1 AND status = 'active' ORDER BY cosmetic_id`,
      [U.readerAlpha]
    );
    assert.deepEqual(
      grants.rows.map((r) => r.cosmetic_id),
      ["deco-inkbound", "nameplate-inkbound", "tag-inkbound"]
    );
  } finally {
    await pg.close();
  }
});

test("Staging DB: Refresh, smooth scroll, duplicate requests, concurrent tabs, interrupted resume, and variant deduplication credit once", async () => {
  const pg = await createStagingDatabase({ applyRemediationMigration: REMEDIATION_MIGRATION });
  const U = SYNTHETIC_IDS.users;
  const S = SYNTHETIC_IDS.series;
  const C = SYNTHETIC_IDS.chapters;

  try {
    const ch1Pages = await pg.query<{ id: string }>(
      `SELECT id FROM public.chapter_pages WHERE chapter_id = $1 ORDER BY page_number`,
      [C.verCh1]
    );
    const ch1AltPages = await pg.query<{ id: string }>(
      `SELECT id FROM public.chapter_pages WHERE chapter_id = $1 ORDER BY page_number`,
      [C.verCh1AltGroup]
    );
    const ch2Pages = await pg.query<{ id: string }>(
      `SELECT id FROM public.chapter_pages WHERE chapter_id = $1 ORDER BY page_number`,
      [C.verCh2]
    );
    const ch3Pages = await pg.query<{ id: string }>(
      `SELECT id FROM public.chapter_pages WHERE chapter_id = $1 ORDER BY page_number`,
      [C.verCh3]
    );

    // 1. Smooth scroll to bottom (page 6 of 6) no longer wedges at 'middle'
    const openCh1 = await pg.query<{ state: string }>(
      `SELECT public.prestige_checkpoint($1, $2, 'open', now() - interval '120 days', true, $3) AS state`,
      [U.readerAlpha, C.verCh1, ch1Pages.rows[0].id]
    );
    assert.equal(openCh1.rows[0].state, "open");

    await pg.query(
      `UPDATE public.prestige_sessions SET started = now() - interval '22 seconds' WHERE user_id = $1 AND chapter_id = $2`,
      [U.readerAlpha, C.verCh1]
    );

    const smoothMidAtLastPage = await pg.query<{ state: string }>(
      `SELECT public.prestige_checkpoint($1, $2, 'middle', now() - interval '120 days', true, $3) AS state`,
      [U.readerAlpha, C.verCh1, ch1Pages.rows[5].id]
    );
    assert.equal(smoothMidAtLastPage.rows[0].state, "middle");

    // 2. Mid-chapter browser refresh (re-sending 'open' while middle is already recorded) preserves session
    const refreshOpen = await pg.query<{ state: string }>(
      `SELECT public.prestige_checkpoint($1, $2, 'open', now() - interval '120 days', true, $3) AS state`,
      [U.readerAlpha, C.verCh1, ch1Pages.rows[5].id]
    );
    assert.equal(refreshOpen.rows[0].state, "middle");

    // 3. Concurrent Tab 2 opens verCh2 AND Tab 3 opens verCh1AltGroup without clobbering Tab 1's verCh1 session!
    await pg.query(
      `SELECT public.prestige_checkpoint($1, $2, 'open', now() - interval '120 days', true, $3)`,
      [U.readerAlpha, C.verCh2, ch2Pages.rows[0].id]
    );
    await pg.query(
      `SELECT public.prestige_checkpoint($1, $2, 'open', now() - interval '120 days', true, $3)`,
      [U.readerAlpha, C.verCh1AltGroup, ch1AltPages.rows[0].id]
    );
    await pg.query(
      `UPDATE public.prestige_sessions
       SET started = now() - interval '25 seconds', middle = now() - interval '9 seconds'
       WHERE user_id = $1 AND chapter_id IN ($2, $3, $4)`,
      [U.readerAlpha, C.verCh1, C.verCh1AltGroup, C.verCh2]
    );

    // 4. Fire simultaneous duplicate + alternate-variant finish requests across concurrent tabs
    const raceResults = await Promise.all([
      pg.query<{ state: string }>(
        `SELECT public.prestige_checkpoint($1, $2, 'finish', now() - interval '120 days', true, $3) AS state`,
        [U.readerAlpha, C.verCh1, ch1Pages.rows[5].id]
      ),
      pg.query<{ state: string }>(
        `SELECT public.prestige_checkpoint($1, $2, 'finish', now() - interval '120 days', true, $3) AS state`,
        [U.readerAlpha, C.verCh1, ch1Pages.rows[5].id]
      ),
      pg.query<{ state: string }>(
        `SELECT public.prestige_checkpoint($1, $2, 'finish', now() - interval '120 days', true, $3) AS state`,
        [U.readerAlpha, C.verCh1AltGroup, ch1AltPages.rows[5].id]
      ),
    ]);

    const creditedCount = raceResults.filter((r) => r.rows[0].state.startsWith("credited")).length;
    const recordedCount = raceResults.filter((r) => r.rows[0].state === "recorded").length;
    assert.equal(creditedCount, 1, "Exactly one concurrent request may credit Ch. 1");
    assert.equal(recordedCount, 2, "Remaining duplicate/variant requests must idempotently return recorded");

    // Tab 2 still finishes verCh2 cleanly because composite PK preserved its session!
    const tab2Finish = await pg.query<{ state: string }>(
      `SELECT public.prestige_checkpoint($1, $2, 'finish', now() - interval '120 days', true, $3) AS state`,
      [U.readerAlpha, C.verCh2, ch2Pages.rows[7].id]
    );
    assert.ok(tab2Finish.rows[0].state.startsWith("credited"));

    // 5. Interrupted reading >3h ago resumed from saved 60% reading_history position on verCh3
    await pg.query(
      `INSERT INTO public.reading_history (user_id, series_id, chapter_id, progress, updated_at)
       VALUES ($1, $2, $3, 60, now() - interval '5 hours')`,
      [U.readerAlpha, S.verifiedCompleted, C.verCh3]
    );
    // Reader resumes at page 3 of 5 (60%, >35% top limit) — allowed because of saved mid-chapter reading_history!
    const resumedOpen = await pg.query<{ state: string }>(
      `SELECT public.prestige_checkpoint($1, $2, 'open', now() - interval '120 days', true, $3) AS state`,
      [U.readerAlpha, C.verCh3, ch3Pages.rows[2].id]
    );
    assert.equal(resumedOpen.rows[0].state, "open");

    await pg.query(
      `UPDATE public.prestige_sessions SET started = now() - interval '22 seconds' WHERE user_id = $1 AND chapter_id = $2`,
      [U.readerAlpha, C.verCh3]
    );
    await pg.query(
      `SELECT public.prestige_checkpoint($1, $2, 'middle', now() - interval '120 days', true, $3)`,
      [U.readerAlpha, C.verCh3, ch3Pages.rows[3].id]
    );
    await pg.query(
      `UPDATE public.prestige_sessions SET middle = now() - interval '8 seconds' WHERE user_id = $1 AND chapter_id = $2`,
      [U.readerAlpha, C.verCh3]
    );
    const resumedFinish = await pg.query<{ state: string }>(
      `SELECT public.prestige_checkpoint($1, $2, 'finish', now() - interval '120 days', true, $3) AS state`,
      [U.readerAlpha, C.verCh3, ch3Pages.rows[4].id]
    );
    assert.ok(resumedFinish.rows[0].state.startsWith("credited"));

    // Repeated access to verCh1 afterwards grants 0 extra credit
    assert.equal(await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.verCh1), "recorded");

    // Verify canonical counts across EVERY surface (3 unique episodes, 150 Qi, 1 completed series)
    const [ep, pubStats, pStats, prof, xpRows, pathRes, boardReaders, boardComp, boardCult] =
      await Promise.all([
        pg.query(`SELECT * FROM public.earned_progress WHERE user_id = $1`, [U.readerAlpha]),
        pg.query(`SELECT * FROM public.get_public_profile_stats($1)`, [U.readerAlpha]),
        pg.query(`SELECT public.prestige_stats($1) AS s`, [U.readerAlpha]),
        pg.query(`SELECT experience_points, user_level FROM public.profiles WHERE user_id = $1`, [
          U.readerAlpha,
        ]),
        pg.query(
          `SELECT count(*)::int AS cnt, coalesce(sum(amount), 0)::int AS total FROM public.xp_transactions WHERE user_id = $1 AND source = 'chapter_complete'`,
          [U.readerAlpha]
        ),
        pg.query(`SELECT public.cultivation_progress($1) AS p`, [U.readerAlpha]),
        pg.query(`SELECT public.progression_board(0, 'readers', 0, $1, '') AS b`, [U.readerAlpha]),
        pg.query(`SELECT public.progression_board(0, 'completionists', 0, $1, '') AS b`, [
          U.readerAlpha,
        ]),
        pg.query(`SELECT public.progression_board(0, 'cultivation', 0, $1, '') AS b`, [
          U.readerAlpha,
        ]),
      ]);

    assert.equal(ep.rows[0].chapters, 3);
    assert.equal(ep.rows[0].qi, 150);
    assert.equal(Number(pubStats.rows[0].chapters_read), 3);
    assert.equal(pStats.rows[0].s.uniqueChapters, 3);
    assert.equal(pStats.rows[0].s.completedSeries, 1);
    assert.equal(prof.rows[0].experience_points, 150);
    assert.equal(xpRows.rows[0].cnt, 3);
    assert.equal(xpRows.rows[0].total, 150);
    assert.equal(pathRes.rows[0].p.total.chapters, 3);
    assert.equal(pathRes.rows[0].p.qi, 150);
    assert.equal(boardReaders.rows[0].b.rows[0].user_id, U.readerAlpha);
    assert.equal(boardReaders.rows[0].b.rows[0].score, 3);
    assert.equal(boardComp.rows[0].b.rows[0].user_id, U.readerAlpha);
    assert.equal(boardComp.rows[0].b.rows[0].score, 1);
    assert.equal(boardCult.rows[0].b.rows[0].user_id, U.readerAlpha);
    assert.equal(boardCult.rows[0].b.rows[0].score, 150);
  } finally {
    await pg.close();
  }
});

test("Staging DB: Staff crests & administrative accounts never distort reader rankings or claim fake podium labels", async () => {
  const pg = await createStagingDatabase({ applyRemediationMigration: REMEDIATION_MIGRATION });
  const U = SYNTHETIC_IDS.users;
  const S = SYNTHETIC_IDS.series;
  const C = SYNTHETIC_IDS.chapters;

  try {
    // Even if Admin reads a verified chapter alongside ReaderBeta, ReaderBeta ranks #1 and Admin never appears on boards!
    await completeVerifiedChapterInStaging(pg, U.admin, C.verCh1);
    await completeVerifiedChapterInStaging(pg, U.readerBeta, C.verCh1);

    const [allReaders, s1Readers, cultBoard, winterBoard, topCults, adminAcc, adminPath, adminProf] =
      await Promise.all([
        pg.query(`SELECT public.progression_board(0, 'readers', 0, $1, '') AS b`, [U.readerBeta]),
        pg.query(`SELECT public.progression_board(1, 'readers', 0, $1, '') AS b`, [U.readerBeta]),
        pg.query(`SELECT public.progression_board(0, 'cultivation', 0, $1, '') AS b`, [
          U.readerBeta,
        ]),
        pg.query(`SELECT public.winter_leaders() AS w`),
        pg.query(`SELECT * FROM public.get_series_top_cultivators($1, 10)`, [S.verifiedCompleted]),
        pg.query(`SELECT public.prestige_access(ARRAY[$1::uuid]) AS acc`, [U.admin]),
        pg.query(`SELECT public.cultivation_progress($1) AS p`, [U.admin]),
        pg.query(`SELECT experience_points, user_level FROM public.profiles WHERE user_id = $1`, [
          U.admin,
        ]),
      ]);

    for (const boardRes of [allReaders, s1Readers, cultBoard]) {
      const rows = boardRes.rows[0].b.rows as Array<{ user_id: string }>;
      assert.equal(
        rows.some((r) => r.user_id === U.admin),
        false,
        "Admin must never appear on competitive reader leaderboards"
      );
      assert.equal(rows[0]?.user_id, U.readerBeta, "ReaderBeta must hold #1 unhindered by Admin");
    }

    assert.equal(
      (winterBoard.rows[0].w as Array<{ userId: string }>).some((r) => r.userId === U.admin),
      false
    );
    assert.equal(
      topCults.rows.some((r: any) => r.user_id === U.admin),
      false
    );

    // Admin retains full Studio cosmetic access (including Primordial Dao Ancestor & Creator) without fake S1 · #1 labels!
    const accPayload = adminAcc.rows[0].acc[U.admin];
    assert.ok(accPayload.ids.includes("p-primordial-dao-ancestor-profile_frame"));
    assert.ok(accPayload.ids.includes("p-vnrscans-creator-achievement_badge"));
    assert.equal(accPayload.labels["1"], undefined);
    assert.equal(accPayload.labels["2"], undefined);
    assert.equal(accPayload.labels["3"], undefined);

    // Admin profile cache stores true derived Qi (45 social + 50 chapter = 95), not 5,000,000
    assert.equal(adminProf.rows[0].experience_points, 95);
    assert.equal(adminPath.rows[0].p.qi, 95);
    assert.equal(adminPath.rows[0].p.admin, true);
    assert.equal(adminPath.rows[0].p.staffStudioUnlocked, true);
  } finally {
    await pg.close();
  }
});

test("Staging DB: Season boundaries, S1/S2 frame inscriptions, tier order gates, and non-revocation on rollover", async () => {
  const pg = await createStagingDatabase({ applyRemediationMigration: REMEDIATION_MIGRATION });
  const U = SYNTHETIC_IDS.users;
  const C = SYNTHETIC_IDS.chapters;

  try {
    // 1. Half-open UTC season boundary alignment between Postgres season_at() and TypeScript currentSeason()
    const boundaryChecks: Array<[string, number]> = [
      ["2026-12-15T00:00:00Z", 1],
      ["2027-02-12T23:59:59Z", 1],
      ["2027-02-13T00:00:00Z", 2],
      ["2027-04-13T23:59:59Z", 2],
      ["2027-04-14T00:00:00Z", 3],
    ];
    for (const [iso, expectedSeason] of boundaryChecks) {
      const sqlSeason = await pg.query<{ s: number }>(
        `SELECT public.season_at($1::timestamptz) AS s`,
        [iso]
      );
      assert.equal(sqlSeason.rows[0].s, expectedSeason, `SQL season_at mismatch at ${iso}`);
      assert.equal(currentSeason(Date.parse(iso)), expectedSeason, `TS currentSeason mismatch at ${iso}`);
    }

    // 2. Tier unlock order & threshold enforcement (S1 Bronze Sparrow requires 3 chapters / 1 day)
    await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.verCh1);
    await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.verCh2);

    // At 2 chapters, claiming bronze-sparrow fails (returns null)
    const prematureClaim = await pg.query<{ res: any }>(
      `SELECT public.cultivation_progress($1, 'bronze-sparrow', public.current_season()) AS res`,
      [U.readerAlpha]
    );
    assert.equal(prematureClaim.rows[0].res, null);

    // Complete 3rd verified chapter -> now eligible for Tier 1 (Bronze Sparrow), but cannot skip to Tier 2 (Silver Crane)
    await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.verCh3);
    const skipTierClaim = await pg.query<{ res: any }>(
      `SELECT public.cultivation_progress($1, 'silver-crane', public.current_season()) AS res`,
      [U.readerAlpha]
    );
    assert.equal(skipTierClaim.rows[0].res, null);

    const validTier1Claim = await pg.query<{ res: any }>(
      `SELECT public.cultivation_progress($1, 'bronze-sparrow', public.current_season()) AS res`,
      [U.readerAlpha]
    );
    assert.equal(validTier1Claim.rows[0].res.tier, 1);
    assert.ok(validTier1Claim.rows[0].res.claimed.includes("bronze-sparrow"));

    // 3. S1/S2 frame inscription preservation & choose_inscription switching (zero silent revocation)
    // Simulate ReaderAlpha having earned bronze-sparrow in S1 AND S2:
    await pg.query(
      `INSERT INTO public.cultivation_claims (user_id, edition, season)
       VALUES ($1, 'bronze-sparrow', 1), ($1, 'bronze-sparrow', 2)
       ON CONFLICT DO NOTHING`,
      [U.readerAlpha]
    );

    const accDefaultS1 = await pg.query<{ acc: any }>(
      `SELECT public.prestige_access(ARRAY[$1::uuid]) AS acc`,
      [U.readerAlpha]
    );
    assert.equal(accDefaultS1.rows[0].acc[U.readerAlpha].labels["bronze-sparrow"], "S1 · Tier 1");
    assert.deepEqual(accDefaultS1.rows[0].acc[U.readerAlpha].editions["bronze-sparrow"], [1, 2]);

    const frameItem = COSMETIC_MAP.get("p-bronze-sparrow-profile_frame");
    assert.equal(
      inscription(frameItem, accDefaultS1.rows[0].acc[U.readerAlpha].labels),
      "S1"
    );

    // Switch displayed inscription to Season 2
    const switchS2 = await pg.query<{ ok: boolean }>(
      `SELECT public.choose_inscription($1, 'bronze-sparrow', 2) AS ok`,
      [U.readerAlpha]
    );
    assert.equal(switchS2.rows[0].ok, true);

    const accSwitchedS2 = await pg.query<{ acc: any }>(
      `SELECT public.prestige_access(ARRAY[$1::uuid]) AS acc`,
      [U.readerAlpha]
    );
    assert.equal(accSwitchedS2.rows[0].acc[U.readerAlpha].labels["bronze-sparrow"], "S2 · Tier 1");
    assert.equal(
      inscription(frameItem, accSwitchedS2.rows[0].acc[U.readerAlpha].labels),
      "S2"
    );

    // Cannot switch inscription to an unearned season (S3)
    const switchInvalid = await pg.query<{ ok: boolean }>(
      `SELECT public.choose_inscription($1, 'bronze-sparrow', 3) AS ok`,
      [U.readerAlpha]
    );
    assert.equal(switchInvalid.rows[0].ok, false);

    // 4. Admin-granted S1 tier frame freezes S1 season_at(acquired_at) instead of mutating to current_season()
    await pg.query(
      `INSERT INTO public.cosmetic_entitlements (user_id, cosmetic_id, grant_source, status, acquired_at)
       VALUES ($1, 'p-silver-crane-profile_frame', 'admin_grant', 'active', '2026-12-25T12:00:00Z'::timestamptz)`,
      [U.readerBeta]
    );
    const betaAcc = await pg.query<{ acc: any }>(
      `SELECT public.prestige_access(ARRAY[$1::uuid]) AS acc`,
      [U.readerBeta]
    );
    assert.equal(betaAcc.rows[0].acc[U.readerBeta].labels["silver-crane"], "S1 · Tier 2");
    assert.ok(betaAcc.rows[0].acc[U.readerBeta].ids.includes("p-silver-crane-profile_frame"));
    assert.ok(SeasonInsignia);
  } finally {
    await pg.close();
  }
});

test("Staging DB: Unauthorized reward claims, RLS ownership boundaries, and direct API requests fail closed", async () => {
  const pg = await createStagingDatabase({ applyRemediationMigration: REMEDIATION_MIGRATION });
  const U = SYNTHETIC_IDS.users;
  const C = SYNTHETIC_IDS.chapters;

  try {
    // 1. Anonymous role cannot execute privileged progression RPCs or mutate ledgers
    await assert.rejects(
      async () => {
        await pg.exec(`
          BEGIN;
          SET LOCAL ROLE anon;
          SELECT public.prestige_checkpoint('${U.readerAlpha}', '${C.verCh1}', 'finish', now(), true, NULL);
          COMMIT;
        `);
      },
      /permission denied/i
    );
    await pg.exec(`ROLLBACK;`).catch(() => null);

    // 2. Authenticated reader cannot directly call _grant_xp, credit_verified_chapter, save_atelier_equipment, or reconcile
    for (const forbiddenSql of [
      `SELECT public._grant_xp('${U.readerAlpha}', 5000, 'chapter_complete', '${C.verCh1}', 'chapter', 'forge');`,
      `SELECT public.credit_verified_chapter('${U.readerAlpha}', '${C.verCh1}');`,
      `SELECT public.cultivation_progress('${U.readerAlpha}', 'bronze-sparrow', 1);`,
      `SELECT public.reconcile_progression_integrity(false);`,
      `INSERT INTO public.prestige_reads (user_id, chapter_id, series_key, number_key) VALUES ('${U.readerAlpha}', '${C.verCh1}', '${SYNTHETIC_IDS.series.verifiedCompleted}', 1);`,
      `INSERT INTO public.cosmetic_entitlements (user_id, cosmetic_id, grant_source, status) VALUES ('${U.readerAlpha}', 'p-empyrean-dragon-profile_frame', 'admin_grant', 'active');`,
      `INSERT INTO public.xp_transactions (user_id, amount, source) VALUES ('${U.readerAlpha}', 99999, 'forged');`,
    ]) {
      await assert.rejects(
        async () => {
          await pg.exec(`
            BEGIN;
            SET LOCAL ROLE authenticated;
            SELECT set_config('request.jwt.claim.sub', '${U.readerAlpha}', true);
            ${forbiddenSql}
            COMMIT;
          `);
        },
        /permission denied/i
      );
      await pg.exec(`ROLLBACK;`).catch(() => null);
    }

    // 3. Authenticated reader cannot self-escalate profiles.experience_points, user_level, or is_vip
    await assert.rejects(
      async () => {
        await pg.exec(`
          BEGIN;
          SET LOCAL ROLE authenticated;
          SELECT set_config('request.jwt.claim.sub', '${U.readerAlpha}', true);
          UPDATE public.profiles SET experience_points = 999999, user_level = 100 WHERE user_id = '${U.readerAlpha}';
          COMMIT;
        `);
      },
      /Not allowed to modify experience_points/i
    );
    await pg.exec(`ROLLBACK;`).catch(() => null);

    // 4. Cross-user ownership boundary: ReaderAlpha cannot update ReaderBeta's profile under RLS
    await pg.exec(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${U.readerAlpha}', true);
      UPDATE public.profiles SET display_name = 'Hijacked' WHERE user_id = '${U.readerBeta}';
      COMMIT;
    `);
    const betaName = await pg.query<{ display_name: string }>(
      `SELECT display_name FROM public.profiles WHERE user_id = $1`,
      [U.readerBeta]
    );
    assert.equal(betaName.rows[0].display_name, "Reader Beta");

    // 5. Non-admin calling admin_manage_cosmetic_entitlement fails with 42501 Forbidden
    await assert.rejects(
      async () => {
        await pg.exec(`
          BEGIN;
          SET LOCAL ROLE authenticated;
          SELECT set_config('request.jwt.claim.sub', '${U.readerAlpha}', true);
          SELECT public.admin_manage_cosmetic_entitlement('${U.readerAlpha}', 'deco-inkbound', 'grant', 'self grant attempt');
          COMMIT;
        `);
      },
      /Forbidden/i
    );
    await pg.exec(`ROLLBACK;`).catch(() => null);

    // 6. Unearned equipment & reserved staff label rejection
    await assert.rejects(
      async () => {
        await pg.query(
          `SELECT public.save_atelier_equipment($1::uuid, $2::jsonb, ARRAY[]::text[])`,
          [
            U.readerAlpha,
            JSON.stringify({
              avatarDecorationId: "deco-none",
              profileFrameId: "p-empyrean-dragon-profile_frame",
              nameplateId: "nameplate-none",
              nameStyleId: "namestyle-default",
              tagId: null,
              titleId: null,
              profileEffectId: "effect-none",
              featuredBadgeIds: [],
              hideOptionalBadges: false,
            }),
          ]
        );
      },
      /Invalid slot or unavailable entitlement/i
    );
    assert.equal(isReservedStaffLabel("Administrator"), true);
    assert.equal(isReservedStaffLabel("Official Staff"), true);
    assert.equal(
      evaluateCosmeticEligibility(COSMETIC_MAP.get("p-empyrean-dragon-profile_frame")!, {
        unlockedAchievementSlugs: new Set(),
        explicitEntitlementIds: new Set(),
        activeVipTier: null,
        isAdmin: false,
      }).eligible,
      false
    );

    // 7. Direct API route requests without valid Bearer credentials fail closed (401/403)
    const mkReq = (url: string, method: string, body?: unknown) =>
      new NextRequest(url, {
        method,
        headers: {
          "content-type": "application/json",
          origin: "https://vnrscans.com",
        },
        body: body ? JSON.stringify(body) : undefined,
      });

    const r1 = await checkpointPost(
      mkReq("https://vnrscans.com/api/cosmetics/checkpoint", "POST", {
        chapter: C.verCh1,
        page_key: null,
        step: "finish",
      })
    );
    assert.equal(r1.status, 401);

    const r2 = await pathPost(
      mkReq("https://vnrscans.com/api/cosmetics/path", "POST", {
        edition: "bronze-sparrow",
        season: 1,
      })
    );
    assert.equal(r2.status, 401);

    const r3 = await pathPut(
      mkReq("https://vnrscans.com/api/cosmetics/path", "PUT", {
        edition: "bronze-sparrow",
        season: 1,
      })
    );
    assert.equal(r3.status, 401);

    const r4 = await equipPut(
      mkReq("https://vnrscans.com/api/cosmetics/equip", "PUT", {
        profileFrameId: "p-empyrean-dragon-profile_frame",
      })
    );
    assert.equal(r4.status, 401);

    const r5 = await winterPost(
      mkReq("https://vnrscans.com/api/christmas/event", "POST", {
        missionSlug: "advent-first-chapter",
      })
    );
    assert.equal(r5.status, 401);

    const r6 = await adminChaptersPost(
      mkReq("https://admin.vnrscans.com/api/admin/chapters", "POST", {
        seriesId: SYNTHETIC_IDS.series.verifiedCompleted,
        chapterNumber: 99,
      })
    );
    assert.ok(r6.status === 401 || r6.status === 403 || r6.status === 503);
  } finally {
    await pg.close();
  }
});

test("Staging DB: Trigger sync, migration recovery, and reconcile_progression_integrity heal drift without revoking rewards", async () => {
  const pg = await createStagingDatabase({ applyRemediationMigration: REMEDIATION_MIGRATION });
  const U = SYNTHETIC_IDS.users;
  const S = SYNTHETIC_IDS.series;
  const C = SYNTHETIC_IDS.chapters;

  try {
    // 1. Unlocking scheduled chapter automatically updates series.chapter_count via DB trigger
    await pg.query(
      `UPDATE public.chapters SET status = 'published', scheduled_at = NULL WHERE id = $1`,
      [C.scheduledFuture]
    );
    const syncedView = await pg.query<{
      stored_chapter_count: number;
      actual_published_count: number;
      has_count_discrepancy: boolean;
    }>(
      `SELECT stored_chapter_count, actual_published_count, has_count_discrepancy
       FROM public.v_series_chapter_integrity WHERE series_id = $1`,
      [S.mixedOngoing]
    );
    assert.equal(Number(syncedView.rows[0].stored_chapter_count), 4);
    assert.equal(Number(syncedView.rows[0].actual_published_count), 4);
    assert.equal(syncedView.rows[0].has_count_discrepancy, false);

    // 2. Earn a real verified chapter + achievement first, plus an admin_grant cosmetic (authenticated as U.admin)
    await completeVerifiedChapterInStaging(pg, U.readerAlpha, C.verCh1);
    await pg.exec(`
      BEGIN;
      SELECT set_config('request.jwt.claim.sub', '${U.admin}', true);
      SELECT public.admin_manage_cosmetic_entitlement('${U.readerAlpha}', 'p-winter-wish-profile_frame', 'grant', 'Seasonal appreciation gift');
      COMMIT;
    `);

    // 3. Inject synthetic drift to test recovery:
    //    - Tamper series.chapter_count directly
    //    - Tamper profiles.experience_points directly
    //    - Insert a contaminated verified checkpoint read pointing to demoSharedSample
    //    - Remove one earned achievement cosmetic grant row
    await pg.exec(`
      UPDATE public.series SET chapter_count = 999 WHERE id = '${S.verifiedCompleted}';
      UPDATE public.profiles SET experience_points = 777777 WHERE user_id = '${U.readerAlpha}';
      INSERT INTO public.prestige_reads (user_id, chapter_id, series_key, number_key, evidence)
        VALUES ('${U.readerAlpha}', '${C.demoSharedSample}', '${S.mixedOngoing}', 1, 'checkpoint');
      DELETE FROM public.cosmetic_entitlements
        WHERE user_id = '${U.readerAlpha}' AND cosmetic_id = 'deco-inkbound';
    `);

    const dryRunRes = await pg.query<{ rep: any }>(
      `SELECT public.reconcile_progression_integrity(true) AS rep`
    );
    assert.equal(dryRunRes.rows[0].rep.invariantsPassed, false);
    assert.equal(dryRunRes.rows[0].rep.found.seriesCountDrift, 1);
    assert.equal(dryRunRes.rows[0].rep.found.contaminatedVerifiedReads, 1);
    assert.ok(dryRunRes.rows[0].rep.found.profileCacheDrift >= 1);
    assert.ok(dryRunRes.rows[0].rep.found.missingAchievementGrants >= 1);

    // Execute repair pass (_dry_run = false)
    await pg.query(`SELECT public.reconcile_progression_integrity(false)`);

    // Verify clean post-recovery dry-run
    const cleanCheck = await pg.query<{ rep: any }>(
      `SELECT public.reconcile_progression_integrity(true) AS rep`
    );
    assert.equal(cleanCheck.rows[0].rep.invariantsPassed, true);

    // Verify legitimate rewards & admin gifts were 100% preserved while missing grant was restored
    const finalGrants = await pg.query<{ cosmetic_id: string }>(
      `SELECT cosmetic_id FROM public.cosmetic_entitlements WHERE user_id = $1 AND status = 'active' ORDER BY cosmetic_id`,
      [U.readerAlpha]
    );
    const grantIds = finalGrants.rows.map((r) => r.cosmetic_id);
    assert.ok(grantIds.includes("deco-inkbound"), "Missing achievement reward must be restored");
    assert.ok(grantIds.includes("p-winter-wish-profile_frame"), "Admin-granted reward must be preserved");

    // Verify contaminated sample read was quarantined to 'legacy' (never silently deleted from audit trail)
    const quarantined = await pg.query<{ evidence: string }>(
      `SELECT evidence FROM public.prestige_reads WHERE user_id = $1 AND chapter_id = $2`,
      [U.readerAlpha, C.demoSharedSample]
    );
    assert.equal(quarantined.rows[0].evidence, "legacy");

    // Verify analyzeChapterManifest agrees with SQL manifest status
    const readyReport = analyzeChapterManifest({
      chapterType: "image",
      chapterStatus: "published",
      isSampleFlag: false,
      manifestStatus: "ready",
      pages: [
        { page_number: 1, image_url: "/media/chapters/s/c1/p1.webp", width: 800, height: 1280 },
        { page_number: 2, image_url: "/media/chapters/s/c1/p2.webp", width: 800, height: 1280 },
      ],
    });
    assert.equal(readyReport.isEligibleForProgression, true);
  } finally {
    await pg.close();
  }
});
