// Runs only against a fresh in-memory Postgres cluster. Node 24, @electric-sql/pglite.
const { PGlite } = require("@electric-sql/pglite"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const {
  COSMETIC_CATALOG,
  DEFAULT_EQUIPPED_COSMETICS: base,
  SLOT_FIELD,
} = require("../src/lib/cosmetics/catalog.ts");
const { ACHIEVEMENT_CATALOG } = require("../src/lib/achievements/catalog.ts");
async function run() {
  const db = new PGlite();
  const a = "00000000-0000-4000-8000-000000000001",
    b = "00000000-0000-4000-8000-000000000002";
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid',true)::uuid $$;
 create function public.has_role(uuid,text) returns boolean language sql as $$select $1='${a}'::uuid and $2='admin'$$;
 create table profiles(user_id uuid primary key,profile_visibility text default 'private',reading_streak int default 0,reader_settings jsonb default '{"zoom":2}',reader_title text,avatar_frame text,equipped_badge_ids text[],is_vip boolean default false,vip_tier text,vip_expires_at timestamptz);
 create table achievements(id uuid primary key default gen_random_uuid(),name text,rarity text,is_active boolean default true);
 create table user_achievements(user_id uuid,achievement_id uuid,achievement_type varchar(50),unlocked_at timestamptz default now(),unique(user_id,achievement_type));
 create table reading_history(id int,user_id uuid,series_id int,chapter_id int,progress int,updated_at timestamptz);
 create table chapters(id int,series_id int,chapter_number numeric,status text);
 create table series(id int,status text);create table series_genres(series_id int,genre_id int);
 create table ratings(user_id uuid,series_id int);create table moments(id int,user_id uuid);create table moment_likes(moment_id int);
 insert into auth.users values('${a}'),('${b}'); insert into profiles(user_id) select id from auth.users;
 grant all on user_achievements to authenticated;`);
    for (const file of [
      "supabase/migrations/20261224100000_collectible_cosmetics_and_achievements.sql",
      "supabase/migrations/20261224100001_atelier_equipment.sql",
      "supabase/atelier-catalog.sql",
      "supabase/atelier-catalog.sql",
    ])
      await db.exec(fs.readFileSync(file, "utf8"));
    for (const d of ACHIEVEMENT_CATALOG)
      await db.query(
        "insert into achievements(slug,name,rarity,is_legacy,catalog_status,rule_version,reward_cosmetic_ids) values($1,$2,$3,$4,$5,$6,$7)",
        [d.slug, d.name, d.rarity, d.isLegacy, d.catalogStatus, d.ruleVersion, d.rewardCosmeticIds],
      );
    await db.exec(`grant all on all tables in schema public to service_role;grant select on all tables in schema public to authenticated;grant usage on schema auth to authenticated;
 set role service_role;`);
    const read = async (sql) => (await db.query(sql)).rows[0];
    const save = (equipment, earned = [], id = a) =>
      db.query("select save_atelier_equipment($1,$2,$3)", [
        id,
        equipment ? JSON.stringify(equipment) : null,
        earned,
      ]);
    assert.equal(
      (await read("select count(*) n from cosmetic_catalog")).n,
      COSMETIC_CATALOG.length,
    );
    const set = (tier) => {
      const o = { ...base, featuredBadgeIds: [] };
      for (const i of COSMETIC_CATALOG.filter((i) => i.vipMinTier === tier)) {
        if (i.slot === "achievement_badge") o.featuredBadgeIds.push(i.id);
        else o[SLOT_FIELD[i.slot]] = i.id;
      }
      return o;
    };
    await db.exec(`update profiles set reader_title='Night Owl' where user_id='${a}'`);
    await save(base);
    await assert.rejects(save(set("supporter")), /Invalid slot/);
    await assert.rejects(save({ ...base, featuredBadgeIds: ["fake"] }), /Invalid slot/);
    await assert.rejects(save({ ...base, titleId: "frame-none" }), /Invalid slot/);
    for (const tier of ["supporter", "empress", "founder"]) {
      await db.exec(`update profiles set is_vip=true,vip_tier='${tier}' where user_id='${a}'`);
      await save(set(tier));
      const p = await read(`select * from profiles where user_id='${a}'`);
      assert.equal(p.reader_settings.zoom, 2);
      assert.equal(p.reader_title, "Night Owl");
      assert.deepEqual(p.reader_settings.equippedCosmetics, set(tier));
      if (tier !== "founder") await assert.rejects(save(set("founder")), /Invalid slot/);
    }
    await db.exec(`update profiles set vip_expires_at=now()-interval '1 day' where user_id='${a}'`);
    await assert.rejects(save(set("founder")), /Invalid slot/);
    await save(null, ["first-chapter", "legacy-bookworm", "living-archive"]);
    const first = await read("select * from user_achievements");
    assert.equal(first.achievement_type, "first-chapter");
    await save(
      { ...base, avatarDecorationId: "deco-inkbound", featuredBadgeIds: ["first-chapter"] },
      ["first-chapter"],
    );
    assert.equal((await read("select count(*) n from user_achievements")).n, 1);
    assert.deepEqual(
      (await read("select * from user_achievements")).unlocked_at,
      first.unlocked_at,
    );
    await db.exec(
      "update cosmetic_entitlements set status='revoked' where cosmetic_id='deco-inkbound'",
    );
    await assert.rejects(
      save({ ...base, avatarDecorationId: "deco-inkbound" }, ["first-chapter"]),
      /Invalid slot/,
    );
    assert.equal(
      (await read("select status from cosmetic_entitlements where cosmetic_id='deco-inkbound'"))
        .status,
      "revoked",
    );
    await assert.rejects(
      save({ ...base, tagId: "tag-vip-founder" }, ["archive-initiate"], b),
      /Invalid slot/,
    );
    assert.equal(
      (await read(`select count(*) n from user_achievements where user_id='${b}'`)).n,
      0,
    );
    await db.exec(`reset role;set test.uid='${b}';set role authenticated;`);
    const manual = (action) =>
      db.query("select admin_manage_cosmetic_entitlement($1,$2,$3,$4)", [
        b,
        "deco-inkbound",
        action,
        "Fixture grant",
      ]);
    await assert.rejects(manual("grant"), /Forbidden/);
    await db.exec(`set test.uid='${a}'`);
    await manual("grant");
    await manual("revoke");
    await db.exec(`reset role; set role service_role`);
    assert.equal(
      (
        await read(
          `select count(*) n from cosmetic_audit_log where actor_id='${a}' and target_user_id='${b}'`,
        )
      ).n,
      2,
    );
    assert.equal(
      (await read(`select status from cosmetic_entitlements where user_id='${b}'`)).status,
      "revoked",
    );
    await db.exec(`reset role;set test.uid='${b}';set role authenticated;`);
    await assert.rejects(save(base), /permission denied/);
    await assert.rejects(
      db.exec("insert into user_achievements(achievement_type) values('first-chapter')"),
      /permission denied/,
    );
    await assert.rejects(db.exec("delete from user_equipped_cosmetics"), /permission denied/);
    assert.equal((await read("select count(*) n from user_equipped_cosmetics")).n, 0);
    assert.equal((await read("select count(*) n from cosmetic_entitlements")).n, 1);
    console.log(
      "PASS · migration order, idempotent mapping, two accounts, all tiers, expiry, invalid slots, badges, progress, grant dates, revocation, rollback, admin audit, RLS",
    );
  } finally {
    await db.close();
  }
}
run().catch((e) => {
  console.error(e.message, e.detail, e.where);
  process.exitCode = 1;
});
