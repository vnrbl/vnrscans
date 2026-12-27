import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { createStagingDatabase, SYNTHETIC_IDS } from "../progression/staging-harness";

const PROGRESSION_MIGRATION = "20261227140426_reading_progression_reconciliation_and_integrity.sql";
const LIBRARY_MIGRATION = "20261227143309_unified_library_and_resume_sync.sql";

async function createLibraryStagingDb(): Promise<PGlite> {
  const pg = await createStagingDatabase({
    applyRemediationMigration: PROGRESSION_MIGRATION,
    seedSyntheticData: true,
  });
  const sqlPath = path.resolve(process.cwd(), "supabase", "migrations", LIBRARY_MIGRATION);
  const sql = fs.readFileSync(sqlPath, "utf8").replace(/^\uFEFF/, "");
  await pg.exec(sql);
  return pg;
}

async function runAsAuthenticated<T>(
  pg: PGlite,
  userId: string,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  return await pg.transaction(async (tx) => {
    await tx.exec(`
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT set_config('request.jwt.claim.sub', '${userId}', true);
    `);
    const res = await tx.query<T>(sql, params);
    return res.rows;
  });
}

test("1. All 5 shelves (including On Hold) persist atomically with zero duplicate records", async () => {
  const pg = await createLibraryStagingDb();
  const U = SYNTHETIC_IDS.users;
  const S = SYNTHETIC_IDS.series;

  const statuses = ["plan_to_read", "reading", "on_hold", "completed", "dropped"] as const;
  for (const shelf of statuses) {
    const rows = await runAsAuthenticated<{ res: any }>(
      pg,
      U.readerAlpha,
      `SELECT public.upsert_library_entry($1::uuid, $2::text, 'unread_only', 1) AS res`,
      [S.verifiedCompleted, shelf]
    );
    assert.equal(rows[0].res.readingStatus, shelf);
    assert.equal(rows[0].res.notifyMode, "unread_only");
  }

  // Re-update notify_mode alone without clobbering reading_status
  await runAsAuthenticated(
    pg,
    U.readerAlpha,
    `SELECT public.upsert_library_entry($1::uuid, 'on_hold', NULL, NULL)`,
    [S.verifiedCompleted]
  );
  const finalUpsert = await runAsAuthenticated<{ res: any }>(
    pg,
    U.readerAlpha,
    `SELECT public.upsert_library_entry($1::uuid, NULL, 'all', 2) AS res`,
    [S.verifiedCompleted]
  );
  assert.equal(finalUpsert[0].res.readingStatus, "on_hold");
  assert.equal(finalUpsert[0].res.notifyMode, "all");
  assert.equal(Number(finalUpsert[0].res.lastSeenChapterNumber), 2);

  // Confirm strictly 1 row exists for (user_id, series_id) and series_follows synced
  const countRes = await pg.query<{ lib_cnt: number; follow_cnt: number }>(
    `SELECT
       (SELECT count(*)::int FROM public.user_library WHERE user_id = $1 AND series_id = $2) AS lib_cnt,
       (SELECT count(*)::int FROM public.series_follows WHERE user_id = $1 AND series_id = $2) AS follow_cnt`,
    [U.readerAlpha, S.verifiedCompleted]
  );
  assert.equal(countRes.rows[0].lib_cnt, 1);
  assert.equal(countRes.rows[0].follow_cnt, 1);

  // Direct duplicate INSERT is blocked by unique constraint
  await assert.rejects(
    async () => {
      await runAsAuthenticated(
        pg,
        U.readerAlpha,
        `INSERT INTO public.user_library (user_id, series_id, reading_status) VALUES ($1::uuid, $2::uuid, 'reading')`,
        [U.readerAlpha, S.verifiedCompleted]
      );
    },
    /duplicate key|unique/i
  );

  // Invalid shelf or notify_mode is rejected cleanly
  await assert.rejects(
    async () => {
      await runAsAuthenticated(
        pg,
        U.readerAlpha,
        `SELECT public.upsert_library_entry($1::uuid, 'invalid_shelf', 'all', NULL)`,
        [S.verifiedCompleted]
      );
    },
    /Invalid reading_status/i
  );

  await pg.close();
});

test("2. Cross-device reading position syncs exact page/scroll without granting verified completion or Qi", async () => {
  const pg = await createLibraryStagingDb();
  const U = SYNTHETIC_IDS.users;
  const S = SYNTHETIC_IDS.series;
  const C = SYNTHETIC_IDS.chapters;

  // Device A: ReaderAlpha opens Ch. 1 (6 pages) and scrolls to Page 4 (0-indexed page_index = 3, 58% progress)
  const saveRes = await runAsAuthenticated<{ res: any }>(
    pg,
    U.readerAlpha,
    `SELECT public.upsert_reading_position($1::uuid, 3, 6, 0.5833, 58) AS res`,
    [C.verCh1]
  );
  assert.equal(saveRes[0].res.saved, true);
  assert.equal(saveRes[0].res.pageIndex, 3);
  assert.equal(saveRes[0].res.pageCount, 6);

  // Device B: Fetch unified personal library & verify 1-click resume cursor
  const libRows = await runAsAuthenticated<{ payload: any }>(
    pg,
    U.readerAlpha,
    `SELECT public.get_unified_personal_library() AS payload`
  );
  const items: any[] = libRows[0].payload.items;
  const blade = items.find((i) => i.seriesId === S.verifiedCompleted);
  assert.ok(blade, "Tracked series with reading history appears in unified personal library");
  assert.equal(blade.lastRead.chapterId, C.verCh1);
  assert.equal(blade.lastRead.pageIndex, 3);
  assert.equal(blade.lastRead.pageCount, 6);
  assert.equal(Number(blade.lastRead.scrollRatio), 0.5833);
  assert.equal(Number(blade.lastRead.progress), 58);
  assert.equal(blade.lastRead.isChapterAvailable, true);
  assert.equal(blade.resumeTarget.mode, "continue_chapter");
  assert.equal(blade.resumeTarget.chapterSlug, "chapter-1");
  assert.equal(blade.resumeTarget.pageIndex, 3);

  // CRITICAL: Saving reading position NEVER awards verified chapter credit, Qi, or xp_awarded
  assert.equal(blade.verifiedChaptersCount, 0);
  const creditCheck = await pg.query<{
    xp_awarded: boolean;
    verified_cnt: number;
    qi: number;
  }>(
    `SELECT
       (SELECT xp_awarded FROM public.reading_history WHERE user_id = $1 AND chapter_id = $2) AS xp_awarded,
       (SELECT count(*)::int FROM public.verified_reads WHERE user_id = $1) AS verified_cnt,
       COALESCE((SELECT qi FROM public.earned_progress WHERE user_id = $1), 0)::int AS qi`,
    [U.readerAlpha, C.verCh1]
  );
  assert.equal(creditCheck.rows[0].xp_awarded, false);
  assert.equal(creditCheck.rows[0].verified_cnt, 0);
  assert.equal(creditCheck.rows[0].qi, 0);

  // Now complete Ch. 1 legitimately via verified proof pipeline (prestige_checkpoint open -> middle -> finish)
  const pages = await pg.query<{ id: string }>(
    `SELECT id FROM public.chapter_pages WHERE chapter_id = $1 ORDER BY page_number ASC`,
    [C.verCh1]
  );
  await pg.query(
    `SELECT public.prestige_checkpoint($1::uuid, $2::uuid, 'open', now() - interval '120 days', true, $3::uuid)`,
    [U.readerAlpha, C.verCh1, pages.rows[0].id]
  );
  await pg.query(
    `UPDATE public.prestige_sessions SET started = now() - interval '25 seconds' WHERE user_id = $1 AND chapter_id = $2`,
    [U.readerAlpha, C.verCh1]
  );
  await pg.query(
    `SELECT public.prestige_checkpoint($1::uuid, $2::uuid, 'middle', now() - interval '120 days', true, $3::uuid)`,
    [U.readerAlpha, C.verCh1, pages.rows[3].id]
  );
  await pg.query(
    `UPDATE public.prestige_sessions SET middle = now() - interval '10 seconds' WHERE user_id = $1 AND chapter_id = $2`,
    [U.readerAlpha, C.verCh1]
  );
  const finRes = await pg.query<{ state: string }>(
    `SELECT public.prestige_checkpoint($1::uuid, $2::uuid, 'finish', now() - interval '120 days', true, $3::uuid) AS state`,
    [U.readerAlpha, C.verCh1, pages.rows[pages.rows.length - 1].id]
  );
  assert.ok(
    finRes.rows[0].state.startsWith("credited"),
    `Expected credited state, got ${finRes.rows[0].state}`
  );
  // Also sync position to 100% as the reader finishes the final panel
  await runAsAuthenticated(
    pg,
    U.readerAlpha,
    `SELECT public.upsert_reading_position($1::uuid, 5, 6, 1.0, 100)`,
    [C.verCh1]
  );

  // Re-check unified library: Ch. 1 is now at 100%, verifiedChaptersCount = 1, and resumeTarget advances to Ch. 2!
  const afterComplete = await runAsAuthenticated<{ payload: any }>(
    pg,
    U.readerAlpha,
    `SELECT public.get_unified_personal_library() AS payload`
  );
  const bladeAfter = afterComplete[0].payload.items.find(
    (i: any) => i.seriesId === S.verifiedCompleted
  );
  assert.equal(bladeAfter.verifiedChaptersCount, 1);
  assert.equal(bladeAfter.resumeTarget.mode, "next_chapter");
  assert.equal(bladeAfter.resumeTarget.chapterSlug, "chapter-2");
  assert.equal(bladeAfter.unreadChaptersCount, 2); // Ch. 2 and Ch. 3 unread

  // Re-opening Ch. 1 on Device B at Page 2 updates resume cursor without revoking xp_awarded or double-granting Qi
  await runAsAuthenticated(
    pg,
    U.readerAlpha,
    `SELECT public.upsert_reading_position($1::uuid, 1, 6, 0.25, 25)`,
    [C.verCh1]
  );
  const rereadCheck = await pg.query<{
    xp_awarded: boolean;
    page_index: number;
    verified_cnt: number;
    qi: number;
  }>(
    `SELECT
       (SELECT xp_awarded FROM public.reading_history WHERE user_id = $1 AND chapter_id = $2) AS xp_awarded,
       (SELECT page_index FROM public.reading_history WHERE user_id = $1 AND chapter_id = $2) AS page_index,
       (SELECT count(*)::int FROM public.verified_reads WHERE user_id = $1) AS verified_cnt,
       (SELECT qi::int FROM public.earned_progress WHERE user_id = $1) AS qi`,
    [U.readerAlpha, C.verCh1]
  );
  assert.equal(rereadCheck.rows[0].xp_awarded, true, "xp_awarded preserved across position updates");
  assert.equal(rereadCheck.rows[0].page_index, 1);
  assert.equal(rereadCheck.rows[0].verified_cnt, 1);
  assert.equal(rereadCheck.rows[0].qi, 50);

  await pg.close();
});

test("3. Unpublished, future-scheduled, and deleted chapters fall back safely instead of 404ing", async () => {
  const pg = await createLibraryStagingDb();
  const U = SYNTHETIC_IDS.users;
  const S = SYNTHETIC_IDS.series;
  const C = SYNTHETIC_IDS.chapters;

  await runAsAuthenticated(
    pg,
    U.readerBeta,
    `SELECT public.upsert_library_entry($1::uuid, 'reading', 'all', NULL)`,
    [S.verifiedCompleted]
  );
  await runAsAuthenticated(
    pg,
    U.readerBeta,
    `SELECT public.upsert_reading_position($1::uuid, 4, 8, 0.55, 55)`,
    [C.verCh2]
  );

  // 1) Admin unpublishes Ch. 2 (reverts to 'draft')
  await pg.query(`UPDATE public.chapters SET status = 'draft' WHERE id = $1`, [C.verCh2]);

  // Direct position writes to draft chapter are rejected safely
  const draftWrite = await runAsAuthenticated<{ res: any }>(
    pg,
    U.readerBeta,
    `SELECT public.upsert_reading_position($1::uuid, 5, 8, 0.70, 70) AS res`,
    [C.verCh2]
  );
  assert.equal(draftWrite[0].res.saved, false);
  assert.equal(draftWrite[0].res.reason, "chapter_unavailable");

  // Unified library detects unavailable last-read chapter and returns fallback_available to live published chapter
  const draftLib = await runAsAuthenticated<{ payload: any }>(
    pg,
    U.readerBeta,
    `SELECT public.get_unified_personal_library() AS payload`
  );
  const itemDraft = draftLib[0].payload.items.find(
    (i: any) => i.seriesId === S.verifiedCompleted
  );
  assert.equal(itemDraft.lastRead.isChapterAvailable, false);
  assert.equal(itemDraft.resumeTarget.mode, "fallback_available");
  assert.equal(Number(itemDraft.resumeTarget.fallbackFromChapter), 2);
  assert.notEqual(itemDraft.resumeTarget.chapterId, C.verCh2);
  assert.ok(
    ["chapter-1", "chapter-1-alt", "chapter-3"].includes(itemDraft.resumeTarget.chapterSlug),
    "Fallback points to an active live published chapter"
  );

  // Public reading history RPCs exclude unpublished chapters
  const histRows = await runAsAuthenticated<{ chapter_id: string }>(
    pg,
    U.readerBeta,
    `SELECT chapter_id FROM public.get_user_reading_history_chapters($1::uuid, NULL, 50)`,
    [U.readerBeta]
  );
  assert.equal(histRows.length, 0);

  // 2) Admin reschedules Ch. 2 into the future -> still safely treated as unavailable
  await pg.query(
    `UPDATE public.chapters SET status = 'scheduled', scheduled_at = now() + interval '6 hours' WHERE id = $1`,
    [C.verCh2]
  );
  const schedLib = await runAsAuthenticated<{ payload: any }>(
    pg,
    U.readerBeta,
    `SELECT public.get_unified_personal_library() AS payload`
  );
  const itemSched = schedLib[0].payload.items.find(
    (i: any) => i.seriesId === S.verifiedCompleted
  );
  assert.equal(itemSched.lastRead.isChapterAvailable, false);
  assert.equal(itemSched.resumeTarget.mode, "fallback_available");

  // 3) Admin hard-deletes Ch. 2 -> series remains on shelf and falls back to start_first (Ch. 1)
  await pg.query(`DELETE FROM public.chapters WHERE id = $1`, [C.verCh2]);
  const delLib = await runAsAuthenticated<{ payload: any }>(
    pg,
    U.readerBeta,
    `SELECT public.get_unified_personal_library() AS payload`
  );
  const itemDel = delLib[0].payload.items.find((i: any) => i.seriesId === S.verifiedCompleted);
  assert.ok(itemDel);
  assert.equal(itemDel.resumeTarget.mode, "start_first");
  assert.equal(Number(itemDel.resumeTarget.chapterNumber), 1);

  await pg.close();
});

test("4. Release notifications respect notify_mode (all, unread_only, none), dropped shelves, and favorites", async () => {
  const pg = await createLibraryStagingDb();
  const U = SYNTHETIC_IDS.users;
  const S = SYNTHETIC_IDS.series;
  const C = SYNTHETIC_IDS.chapters;

  // Clear baseline user_library rows on mixedOngoing so test matrix is isolated
  await pg.query(`DELETE FROM public.user_library WHERE series_id = $1`, [S.mixedOngoing]);
  await pg.query(`DELETE FROM public.user_notifications`);

  // Configure 5 distinct subscriber profiles on Synthetic Chronicle:
  // - readerAlpha: Reading + 'all'
  // - readerBeta: On Hold + 'unread_only' (smart: pause duplicate alerts while unread exists)
  // - readerPrivate: Reading + 'none' (muted)
  // - moderator: Dropped + 'all' (dropped shelves never ping)
  // - admin: Favorited in bookmarks only (no shelf row -> defaults to 'all')
  await runAsAuthenticated(
    pg,
    U.readerAlpha,
    `SELECT public.upsert_library_entry($1::uuid, 'reading', 'all', NULL)`,
    [S.mixedOngoing]
  );
  await runAsAuthenticated(
    pg,
    U.readerBeta,
    `SELECT public.upsert_library_entry($1::uuid, 'on_hold', 'unread_only', NULL)`,
    [S.mixedOngoing]
  );
  await runAsAuthenticated(
    pg,
    U.readerPrivate,
    `SELECT public.upsert_library_entry($1::uuid, 'reading', 'none', NULL)`,
    [S.mixedOngoing]
  );
  await runAsAuthenticated(
    pg,
    U.moderator,
    `SELECT public.upsert_library_entry($1::uuid, 'dropped', 'all', NULL)`,
    [S.mixedOngoing]
  );
  await runAsAuthenticated(
    pg,
    U.admin,
    `INSERT INTO public.bookmarks (user_id, series_id) VALUES ($1::uuid, $2::uuid)`,
    [U.admin, S.mixedOngoing]
  );

  // Release 1: Publish Chapter 6 -> Alpha, Beta, and Admin get notified; Private ('none') & Mod ('dropped') get 0
  await pg.query(
    `INSERT INTO public.chapters (series_id, chapter_number, title, slug, chapter_type, status)
     VALUES ($1, 6, 'Dawn of Ash', 'chapter-6', 'image', 'published')`,
    [S.mixedOngoing]
  );

  const countByUser = async () => {
    const r = await pg.query<{ user_id: string; cnt: number }>(
      `SELECT user_id, count(*)::int AS cnt FROM public.user_notifications GROUP BY user_id`
    );
    return new Map(r.rows.map((x) => [x.user_id, x.cnt]));
  };

  let counts = await countByUser();
  assert.equal(counts.get(U.readerAlpha) ?? 0, 1, "notify_mode='all' notified on Ch. 6");
  assert.equal(counts.get(U.readerBeta) ?? 0, 1, "notify_mode='unread_only' notified on first unread Ch. 6");
  assert.equal(counts.get(U.admin) ?? 0, 1, "Favorite-only user notified on Ch. 6");
  assert.equal(counts.get(U.readerPrivate) ?? 0, 0, "notify_mode='none' muted");
  assert.equal(counts.get(U.moderator) ?? 0, 0, "dropped shelf suppressed");

  // Release 2: Publish Chapter 7 while ReaderBeta still hasn't read the Chapter 6 notification
  await pg.query(
    `INSERT INTO public.chapters (series_id, chapter_number, title, slug, chapter_type, status)
     VALUES ($1, 7, 'Iron Gate', 'chapter-7', 'image', 'published')`,
    [S.mixedOngoing]
  );

  counts = await countByUser();
  assert.equal(counts.get(U.readerAlpha) ?? 0, 2, "notify_mode='all' receives Ch. 7 too");
  assert.equal(counts.get(U.admin) ?? 0, 2, "Favorite-only user receives Ch. 7 too");
  assert.equal(
    counts.get(U.readerBeta) ?? 0,
    1,
    "notify_mode='unread_only' suppresses spam while Ch. 6 alert remains unread"
  );

  // ReaderBeta reads/clears Ch. 6 alert; then draft Chapter 4 transitions from 'draft' -> 'published'
  await runAsAuthenticated(
    pg,
    U.readerBeta,
    `UPDATE public.user_notifications SET is_read = true WHERE user_id = $1::uuid`,
    [U.readerBeta]
  );
  await pg.query(`UPDATE public.chapters SET status = 'published' WHERE id = $1`, [
    C.draftUnpublished,
  ]);

  counts = await countByUser();
  assert.equal(counts.get(U.readerAlpha) ?? 0, 3);
  assert.equal(
    counts.get(U.readerBeta) ?? 0,
    2,
    "notify_mode='unread_only' resumes alerting once caught up"
  );

  // Future-scheduled chapter does NOT prematurely fire notifications
  await pg.query(
    `INSERT INTO public.chapters (series_id, chapter_number, title, slug, chapter_type, status, scheduled_at)
     VALUES ($1, 8, 'Future Lock', 'chapter-8', 'image', 'published', now() + interval '5 hours')`,
    [S.mixedOngoing]
  );
  const afterFuture = await countByUser();
  assert.equal(afterFuture.get(U.readerAlpha) ?? 0, 3, "Future scheduled_at does not leak alert");

  await pg.close();
});

test("5. Strict RLS and RPC privilege boundaries prevent cross-user leaks and anonymous mutations", async () => {
  const pg = await createLibraryStagingDb();
  const U = SYNTHETIC_IDS.users;
  const S = SYNTHETIC_IDS.series;
  const C = SYNTHETIC_IDS.chapters;

  await runAsAuthenticated(
    pg,
    U.readerAlpha,
    `SELECT public.upsert_library_entry($1::uuid, 'reading', 'all', NULL)`,
    [S.verifiedCompleted]
  );
  await runAsAuthenticated(
    pg,
    U.readerAlpha,
    `INSERT INTO public.bookmarks (user_id, series_id) VALUES ($1::uuid, $2::uuid)`,
    [U.readerAlpha, S.verifiedCompleted]
  );
  await runAsAuthenticated(
    pg,
    U.readerAlpha,
    `SELECT public.upsert_reading_position($1::uuid, 2, 6, 0.4, 40)`,
    [C.verCh1]
  );

  // ReaderBeta cannot read or mutate ReaderAlpha's private rows
  const betaSpy = await runAsAuthenticated<{
    lib: number;
    bm: number;
    rh: number;
    notif: number;
  }>(
    pg,
    U.readerBeta,
    `SELECT
       (SELECT count(*)::int FROM public.user_library WHERE user_id = $1::uuid) AS lib,
       (SELECT count(*)::int FROM public.bookmarks WHERE user_id = $1::uuid) AS bm,
       (SELECT count(*)::int FROM public.reading_history WHERE user_id = $1::uuid) AS rh,
       (SELECT count(*)::int FROM public.user_notifications WHERE user_id = $1::uuid) AS notif`,
    [U.readerAlpha]
  );
  assert.deepEqual(betaSpy[0], { lib: 0, bm: 0, rh: 0, notif: 0 });

  // Anonymous role is denied EXECUTE on library/position RPCs
  await assert.rejects(
    async () => {
      await pg.transaction(async (tx) => {
        await tx.exec(`SET LOCAL ROLE anon; SELECT public.get_unified_personal_library();`);
      });
    },
    /permission denied/i
  );
  await assert.rejects(
    async () => {
      await pg.transaction(async (tx) => {
        await tx.exec(
          `SET LOCAL ROLE anon; SELECT public.upsert_reading_position('${C.verCh1}'::uuid, 1, 6, 0.2, 20);`
        );
      });
    },
    /permission denied/i
  );

  await pg.close();
});
