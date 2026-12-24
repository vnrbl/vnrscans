// Run only on a disposable prestige24 clone with the two staging readers.
import assert from "node:assert/strict";
import fs from "node:fs";
import pg from "pg";
const config = {
  host: "127.0.0.1",
  port: 55432,
  database: "prestige24",
  user: "postgres",
  password: fs.readFileSync(process.env.LOCAL_PG_PASSWORD_FILE, "utf8").trim(),
};
const pool = new pg.Pool(config);
const query = async (sql, args) => (await pool.query(sql, args)).rows;
try {
  const [{ user_id: uid }] = await query(
    "select user_id from profiles where username='moonriver' and profile_visibility='private'",
  );
  const [start] = await query("select * from earned_progress where user_id=$1", [uid]);
  const chapters = await query(
    "select id from chapters where slug in ('rank-proof-100','rank-proof-101','rank-proof-102') order by slug",
  );
  assert.equal(chapters.length, 3);
  for (const { id } of chapters) {
    const step = async (s) =>
      (await query("select prestige_checkpoint($1,$2,$3,now(),true,null) state", [uid, id, s]))[0]
        .state;
    if ((await step("open")) === "recorded") continue;
    assert.equal(await step("finish"), "wait");
    await query(
      "update prestige_sessions set started=now()-interval '30 seconds' where user_id=$1",
      [uid],
    );
    assert.equal(await step("middle"), "middle");
    await query(
      "update prestige_sessions set middle=now()-interval '10 seconds' where user_id=$1",
      [uid],
    );
    const states = await Promise.all(Array.from({ length: 8 }, () => step("finish")));
    assert.equal(states.filter((x) => x.startsWith("credited")).length, 1);
    assert.equal(states.filter((x) => x === "recorded").length, 7);
    console.log(
      "Eight concurrent finishes, one credit",
      states.find((s) => s.startsWith("credited")),
    );
  }
  const [end] = await query(
    "select *,prestige_stats(user_id) stats,winter_progress(user_id) winter,cultivation_progress(user_id) path from earned_progress where user_id=$1",
    [uid],
  );
  assert.equal(end.chapters, 3);
  assert.equal(end.qi, 150);
  assert.equal(end.stats.uniqueChapters, end.chapters);
  assert.equal(end.path.chapters, end.chapters);
  assert.equal(end.winter.winterChapters, end.chapters);
  assert.equal(
    (await query("select progression_board(1,'readers',0,$1)->'mine' place", [uid]))[0].place,
    null,
  );
  console.log({
    before: start.chapters,
    after: end.chapters,
    qi: end.qi,
    days: end.days,
    awards: end.awards,
  });
} finally {
  await pool.end();
}
