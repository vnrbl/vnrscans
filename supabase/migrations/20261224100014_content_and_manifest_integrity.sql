-- Phase 1 & Phase 5: Canonical Content & Manifest Integrity + Seasonal Reread Contract
-- Additive, non-destructive migration. Never deletes chapters, user reads, claims, or cosmetics.
--
-- ROLLBACK PLAN (if needed):
--   drop trigger if exists trg_sync_chapter_manifest_status on public.chapter_pages;
--   drop function if exists public.recompute_chapter_manifest_status(uuid);
--   drop table if exists public.season_verified_reads;
--   alter table public.chapter_pages drop column if exists content_sha256, drop column if exists is_credit_page;
--   alter table public.chapters drop column if exists is_sample, drop column if exists manifest_status;

begin;
set local lock_timeout = '5s';

-- 1. Canonical page asset integrity columns
alter table public.chapter_pages
  add column if not exists content_sha256 text,
  add column if not exists is_credit_page boolean not null default false;

create index if not exists chapter_pages_sha256_idx
  on public.chapter_pages(content_sha256)
  where content_sha256 is not null and not is_credit_page;

-- Deduplicate any exact (chapter_id, page_number) collisions safely before adding unique index
do $dedup_pages$
begin
  if not exists (
    select 1 from pg_indexes
    where schemaname = 'public' and indexname = 'chapter_pages_unique_chapter_page_idx'
  ) then
    if not exists (
      select 1 from public.chapter_pages
      group by chapter_id, page_number
      having count(*) > 1
    ) then
      execute 'create unique index chapter_pages_unique_chapter_page_idx on public.chapter_pages(chapter_id, page_number)';
    end if;
  end if;
end $dedup_pages$;

-- 2. Canonical chapter manifest readiness columns
alter table public.chapters
  add column if not exists is_sample boolean not null default false,
  add column if not exists manifest_status text not null default 'ready'
    check (manifest_status in ('ready', 'sample', 'incomplete'));

create index if not exists chapters_manifest_ready_idx
  on public.chapters(series_id, chapter_number)
  where status = 'published' and manifest_status = 'ready' and not is_sample;

-- 3. Classify existing seeded/shared sample chapters (/media/chapters/shared/% or cross-series non-credit hash reuse)
create or replace function public.recompute_chapter_manifest_status(_chapter_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  ch record;
  pg_count int;
  sample_count int;
  cross_hash_count int;
  next_sample boolean;
  next_status text;
begin
  select id, series_id, chapter_type, novel_content, is_sample
    into ch
    from public.chapters
    where id = _chapter_id;
  if not found then return; end if;

  if ch.chapter_type = 'novel' then
    if length(trim(coalesce(ch.novel_content, ''))) < 40 then
      update public.chapters
        set manifest_status = 'incomplete'
        where id = _chapter_id and manifest_status is distinct from 'incomplete';
    else
      next_status := case when ch.is_sample then 'sample' else 'ready' end;
      update public.chapters
        set manifest_status = next_status
        where id = _chapter_id and manifest_status is distinct from next_status;
    end if;
    return;
  end if;

  select
    count(*),
    count(*) filter (
      where image_url ~* '(^|/)(media/)?chapters/shared/page-[0-9]+\.(webp|png|jpe?g|avif)([?#].*)?$'
         or image_url ~* '(^|/)demo-catalog/pages/'
    ),
    count(*) filter (
      where not is_credit_page
        and content_sha256 is not null
        and exists (
          select 1
          from public.chapter_pages cp2
          join public.chapters c2 on c2.id = cp2.chapter_id
          where cp2.content_sha256 = chapter_pages.content_sha256
            and not cp2.is_credit_page
            and c2.series_id <> ch.series_id
        )
    )
  into pg_count, sample_count, cross_hash_count
  from public.chapter_pages
  where chapter_id = _chapter_id;

  if coalesce(pg_count, 0) = 0 then
    next_sample := false;
    next_status := 'incomplete';
  elsif sample_count > 0 or cross_hash_count > 0 then
    next_sample := true;
    next_status := 'sample';
  else
    next_sample := false;
    next_status := 'ready';
  end if;

  update public.chapters
    set is_sample = next_sample,
        manifest_status = next_status
    where id = _chapter_id
      and (is_sample is distinct from next_sample or manifest_status is distinct from next_status);
end $$;

revoke all on function public.recompute_chapter_manifest_status(uuid) from public, anon, authenticated;
grant execute on function public.recompute_chapter_manifest_status(uuid) to service_role;

-- Backfill manifest_status across all existing chapters without deleting any rows
update public.chapters c
set
  is_sample = exists (
    select 1 from public.chapter_pages p
    where p.chapter_id = c.id
      and (
        p.image_url ~* '(^|/)(media/)?chapters/shared/page-[0-9]+\.(webp|png|jpe?g|avif)([?#].*)?$'
        or p.image_url ~* '(^|/)demo-catalog/pages/'
      )
  ),
  manifest_status = case
    when c.chapter_type = 'novel' then
      case when length(trim(coalesce(c.novel_content, ''))) >= 40 then 'ready' else 'incomplete' end
    when not exists (select 1 from public.chapter_pages p where p.chapter_id = c.id) then
      'incomplete'
    when exists (
      select 1 from public.chapter_pages p
      where p.chapter_id = c.id
        and (
          p.image_url ~* '(^|/)(media/)?chapters/shared/page-[0-9]+\.(webp|png|jpe?g|avif)([?#].*)?$'
          or p.image_url ~* '(^|/)demo-catalog/pages/'
        )
    ) then
      'sample'
    else
      'ready'
  end;

create or replace function public.trg_chapter_pages_manifest_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.recompute_chapter_manifest_status(coalesce(new.chapter_id, old.chapter_id));
  return null;
end $$;

revoke all on function public.trg_chapter_pages_manifest_sync() from public, anon, authenticated;

drop trigger if exists trg_sync_chapter_manifest_status on public.chapter_pages;
create trigger trg_sync_chapter_manifest_status
  after insert or update or delete on public.chapter_pages
  for each row execute function public.trg_chapter_pages_manifest_sync();

-- 4. Exclude sample, placeholder, incomplete, and unpublished chapters from readable_catalog
create or replace view public.readable_catalog with (security_invoker = true) as
  select distinct c.series_id, c.chapter_number
  from public.chapters c
  join public.series s on s.id = c.series_id
  where c.status = 'published'
    and (c.scheduled_at is null or c.scheduled_at <= now())
    and not coalesce(s.is_hidden, false)
    and c.chapter_number is not null
    and not coalesce(c.is_sample, false)
    and coalesce(c.manifest_status, 'ready') = 'ready'
    and (
      length(trim(coalesce(c.novel_content, ''))) >= 40
      or exists (select 1 from public.chapter_pages where chapter_id = c.id)
    );

revoke all on public.readable_catalog from public, anon, authenticated;
grant select on public.readable_catalog to service_role;

-- 5. Codify explicit Once-Per-Season Verified Reread Rule:
--    - Lifetime `prestige_reads` + Qi (`50 Qi`) is strictly 1x per (user_id, series_key, number_key) forever.
--    - `season_verified_reads` records at most 1 verified completion per (user_id, season, series_key, number_key),
--      allowing veterans to participate fairly in S2+ seasonal quests/standings without inflating lifetime Qi or chapters!
create table if not exists public.season_verified_reads (
  user_id uuid not null references public.prestige_accounts(user_id) on delete cascade,
  season int not null check (season >= 1),
  series_key uuid not null references public.series(id) on delete cascade,
  number_key numeric not null,
  chapter_id uuid references public.chapters(id) on delete set null,
  completed_at timestamptz not null default now(),
  day_read date not null default ((now() at time zone 'UTC')::date),
  is_reread boolean not null default false,
  primary key (user_id, season, series_key, number_key)
);

create index if not exists season_verified_reads_lookup_idx
  on public.season_verified_reads(season, user_id, day_read);
create index if not exists season_verified_reads_series_fk_idx
  on public.season_verified_reads(series_key);
create index if not exists season_verified_reads_chapter_fk_idx
  on public.season_verified_reads(chapter_id);

alter table public.season_verified_reads enable row level security;
revoke all on public.season_verified_reads from public, anon, authenticated;
grant select, insert on public.season_verified_reads to service_role;

-- Backfill existing verified_reads into their respective season_at(completed_at)
insert into public.season_verified_reads(user_id, season, series_key, number_key, chapter_id, completed_at, day_read, is_reread)
select
  r.user_id,
  public.season_at(r.completed_at),
  r.series_id,
  r.chapter_number,
  r.chapter_id,
  r.completed_at,
  r.day_read,
  false
from public.verified_reads r
join public.prestige_accounts a on a.user_id = r.user_id
on conflict do nothing;

drop trigger if exists season_reader_changed on public.season_verified_reads;
create trigger season_reader_changed
  after insert or update or delete on public.season_verified_reads
  for each statement execute function public.progress_dirty();

-- 6. Dynamic capacity-safe progression_rules for future seasons (num >= 2):
--    Season 1 published contract stays untouched; Season 2+ scales against actual non-sample readable_catalog
--    when catalog capacity is smaller than 350 chapters so no seasonal rank is ever mathematically impossible.
create or replace function public.progression_rules(num int)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with cap as (
    select
      greatest(1, count(*))::int as max_ch,
      greatest(1, count(distinct series_id))::int as max_ser
    from public.readable_catalog
  ),
  anchors(lv, chapters, series, finales, awards, tenure) as (
    values
      (1, 0, 0, 0, 0, 0),
      (11, 1000, 4, 0, 2, 7),
      (21, 2500, 6, 1, 4, 14),
      (31, 5000, 8, 1, 6, 30),
      (41, 10000, 10, 2, 8, 60),
      (51, 20000, 12, 2, 10, 90),
      (61, 30000, 14, 3, 12, 120),
      (71, 40000, 16, 3, 14, 180),
      (81, 60000, 18, 4, 16, 270),
      (91, 80000, 20, 4, 18, 365),
      (100, 100000, 20, 4, 20, 450)
  ),
  ranges as (
    select *, lead(lv) over (order by lv) hi, lead(chapters) over (order by lv) next
    from anchors
  ),
  steps as (
    select
      i, series, finales, awards, tenure,
      chapters + coalesce(ceil((next - chapters) * power((i - lv)::numeric / (hi - lv), 1.35)), 0)::int n
    from ranges
    cross join lateral generate_series(lv, coalesce(hi - 1, lv)) i
  ),
  tiers as (
    select
      s.edition,
      case when num = 1 then s.chapters else least(t.ch, cap.max_ch) end ch,
      case when num = 1 then s.days else t.dy end dy,
      case when num = 1 then 0 else least(t.diversity, cap.max_ser) end diversity
    from public.cultivation_steps s
    join (
      values
        (1, 20, 3, 0),
        (2, 50, 7, 0),
        (3, 100, 14, 0),
        (4, 175, 22, 4),
        (5, 260, 34, 6),
        (6, 350, 45, 8)
    ) t(n, ch, dy, diversity) on t.n = s.step
    cross join cap
    where track = 'tier'
  )
  select jsonb_build_object(
    'version', 2,
    'season', num,
    'seasonVersion', least(2, num),
    'rereadPolicy', 'once_per_season_zero_lifetime_qi',
    'start', date '2026-12-15' + 60 * (num - 1),
    'end', date '2026-12-15' + 60 * num,
    'starterSet', 500,
    'chapterQi', 50,
    'socialDaily', 100,
    'socialMax', 5000,
    'tiers', (
      select jsonb_object_agg(edition, jsonb_build_object('chapters', ch, 'days', dy, 'series', diversity))
      from tiers
    ),
    'levels', (
      select jsonb_agg(
        jsonb_build_object('level', i, 'chapters', n, 'qi', n * 50, 'series', series, 'finales', finales, 'awards', awards, 'tenure', tenure)
        order by i
      )
      from steps
    ),
    'podium', public.podium_rules()
  )
$$;

revoke all on function public.progression_rules(int) from public, anon, authenticated;
grant execute on function public.progression_rules(int) to service_role;

-- 7. Update prestige_checkpoint to:
--    a) Reject sample/placeholder/incomplete chapters (`is_sample` or `manifest_status <> 'ready'`)
--    b) Allow verified seasonal rereads in future seasons (`season_verified_reads`) with ZERO extra lifetime chapters or Qi!
create or replace function public.prestige_checkpoint(
  uid uuid,
  chapter uuid,
  step text,
  joined_at timestamptz,
  verified boolean,
  page_key uuid default null
)
returns text
language plpgsql
set search_path = ''
as $function$
declare
  s public.prestige_sessions;
  qi int := 0;
  ch public.chapters;
  awards text[] := '{}';
  actual_page int;
  pages int;
  t timestamptz := now();
  cur_season int := public.season_at(t);
  already_lifetime boolean;
  already_this_season boolean;
  inserted_lifetime boolean := false;
begin
  perform pg_advisory_xact_lock(hashtext('cosmetics:' || uid));
  insert into public.prestige_accounts(user_id, joined, confirmed)
    values (uid, joined_at, verified)
    on conflict (user_id) do update
      set confirmed = excluded.confirmed
      where prestige_accounts.confirmed is distinct from excluded.confirmed;

  if not verified or not exists (
    select from public.profiles p
    join public.prestige_accounts a using (user_id)
    where user_id = uid and not p.is_banned and not a.excluded
  ) then
    return public.proof_rejection(uid, chapter, 'ineligible', 'ineligible');
  end if;

  select * into ch from public.chapters where id = chapter;
  if not found then
    return 'unavailable';
  end if;

  -- Sample, placeholder, incomplete, or hidden chapters NEVER grant verified progress or Qi
  if coalesce(ch.is_sample, false) or coalesce(ch.manifest_status, 'ready') <> 'ready' then
    return public.proof_rejection(uid, chapter, 'sample_or_incomplete', 'ineligible');
  end if;

  if not exists (
    select from public.series where id = ch.series_id and not coalesce(is_hidden, false)
  ) then
    return 'unavailable';
  end if;

  already_lifetime := exists (
    select from public.verified_reads r
    where r.user_id = uid and r.series_id = ch.series_id and r.chapter_number = ch.chapter_number
  );
  already_this_season := exists (
    select from public.season_verified_reads sr
    where sr.user_id = uid and sr.season = cur_season and sr.series_key = ch.series_id and sr.number_key = ch.chapter_number
  );

  if already_lifetime and already_this_season then
    return 'recorded';
  end if;

  select
    case
      when coalesce(length(trim(c.novel_content)), 0) >= 40 then greatest(1, length(c.novel_content) / 500)
      else (select count(*) from public.chapter_pages where chapter_id = c.id)
    end
  into pages
  from public.chapters c
  where c.id = chapter
    and c.status = 'published'
    and (c.scheduled_at is null or c.scheduled_at <= t);

  if coalesce(pages, 0) < 1 then
    return public.proof_rejection(uid, chapter, 'unavailable', 'unavailable');
  end if;

  select * into s from public.prestige_sessions where user_id = uid;
  if step = 'open' then
    if (s.chapter_id is distinct from chapter or s.started < t - interval '3 hours')
       and pages > 2
       and exists (select from public.chapter_pages where chapter_id = chapter)
       and not exists (
         select from (
           select id from public.chapter_pages
           where chapter_id = chapter
           order by page_number, id
           limit greatest(2, ceil(pages * 0.35)::int)
         ) start_pages
         where id = page_key
       ) then
      return public.proof_rejection(uid, chapter, 'missing_start');
    end if;
    if s.chapter_id is distinct from chapter or s.started < t - interval '3 hours' then
      insert into public.prestige_sessions(user_id, chapter_id)
        values (uid, chapter)
        on conflict (user_id) do update set chapter_id = chapter, started = t, middle = null;
    end if;
    if s.chapter_id = chapter and s.started >= t - interval '3 hours' and s.middle is not null then
      return 'middle';
    end if;
    return 'open';
  end if;

  if s.chapter_id is distinct from chapter or s.started < t - interval '3 hours' then
    return public.proof_rejection(uid, chapter, 'session', 'restart');
  end if;

  if exists (select from public.chapter_pages where chapter_id = chapter) then
    select ordinal into actual_page
    from (
      select id, row_number() over (order by page_number, id) ordinal
      from public.chapter_pages
      where chapter_id = chapter
    ) p
    where id = page_key;
    if actual_page is null
       or (step = 'middle' and (actual_page * 10 < pages * 4 or (pages >= 4 and actual_page > ceil(pages * 0.8))))
       or (step = 'finish' and actual_page * 10 < pages * 9) then
      return public.proof_rejection(uid, chapter, 'page');
    end if;
  end if;

  if step = 'middle' and t - s.started >= interval '6 seconds' then
    update public.prestige_sessions set middle = coalesce(middle, t) where user_id = uid;
    return 'middle';
  end if;

  if step = 'finish'
     and s.middle is not null
     and t - s.middle >= interval '6 seconds'
     and extract(epoch from t - s.started) >= greatest(15, least(120, pages * 1.5))
     and (
       select count(*) from public.season_verified_reads
       where user_id = uid and completed_at > t - interval '1 hour'
     ) < 100 then

    if not already_lifetime then
      insert into public.prestige_reads(user_id, chapter_id, series_key, number_key)
        values (uid, chapter, ch.series_id, ch.chapter_number)
        on conflict (user_id, chapter_id) do update
          set evidence = 'checkpoint',
              completed_at = t,
              series_key = excluded.series_key,
              number_key = excluded.number_key
          where prestige_reads.evidence in ('legacy', 'duplicate');
      if found then
        inserted_lifetime := true;
        qi := public.credit_verified_chapter(uid, chapter);
        perform public.freeze_finish(uid, ch.series_id);
        awards := public.prestige_award(uid);
        perform public.sync_progress_cache(uid);
      end if;
    end if;

    insert into public.season_verified_reads(
      user_id, season, series_key, number_key, chapter_id, completed_at, day_read, is_reread
    )
    values (
      uid, cur_season, ch.series_id, ch.chapter_number, chapter, t, (t at time zone 'UTC')::date, already_lifetime
    )
    on conflict (user_id, season, series_key, number_key) do nothing;

    insert into public.progression_audit(user_id, kind, detail)
      values (
        uid,
        case when inserted_lifetime then 'verified' else 'verified.seasonal_reread' end,
        jsonb_build_object(
          'chapter', chapter,
          'season', cur_season,
          'qi', qi,
          'awards', awards,
          'seconds', extract(epoch from t - s.started)
        )
      );

    if inserted_lifetime then
      return array_to_string(array['credited'] || awards, ':');
    end if;
    return 'recorded';
  end if;

  return public.proof_rejection(
    uid,
    chapter,
    case
      when step = 'finish' and s.middle is null then 'missing_middle'
      when t - s.started > interval '120 seconds' and step = 'finish' then 'limit'
      else 'timing'
    end
  );
end $function$;

revoke all on function public.prestige_checkpoint(uuid, uuid, text, timestamptz, boolean, uuid) from public, anon, authenticated;
grant execute on function public.prestige_checkpoint(uuid, uuid, text, timestamptz, boolean, uuid) to service_role;

-- 8. Update cultivation_progress & ranking_candidates so seasonal counts read from season_verified_reads
--    while lifetime counts & Qi read strictly from verified_reads / earned_progress!
create or replace function public.cultivation_progress(
  uid uuid,
  claim_id text default null,
  expected_season int default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  num int := public.current_season();
  is_admin boolean;
  qi int;
  lvl int;
  ct int;
  dy int;
  tier_now int;
  reward public.cultivation_steps;
  claim_season int;
  p public.earned_progress;
  rules jsonb := public.progression_rules(num);
  gate jsonb;
  series_seen int;
begin
  if claim_id is not null then
    perform pg_advisory_xact_lock(hashtext('cosmetics:' || uid));
  end if;
  select * into p from public.earned_progress where user_id = uid;
  if not found then return null; end if;

  is_admin := exists (select from public.user_roles where user_id = uid and role = 'admin');
  qi := case when is_admin then greatest(p.qi, 5000000) else p.qi end;
  lvl := case when is_admin then 100 else public.progress_level(p, rules) end;

  select count(*), count(distinct day_read), count(distinct series_key)
    into ct, dy, series_seen
    from public.season_verified_reads
    where user_id = uid and season = num;

  select coalesce(max(step), 0) into tier_now
    from public.cultivation_steps s
    where track = 'tier'
      and (
        is_admin
        or exists (
          select from public.cultivation_claims x
          where x.user_id = uid and x.edition = s.edition and x.season = num
        )
      );

  if claim_id is not null then
    select * into reward from public.cultivation_steps where edition = claim_id;
    if not found or reward.track = 'ancestor' or expected_season is distinct from num
       or not exists (select from public.prestige_accounts a where a.user_id = uid and not a.excluded and a.confirmed)
       or (select count(*) from public.cosmetic_catalog where metadata->>'edition' = claim_id and is_active) <> 8
       or exists (
         select from public.cosmetic_entitlements e
         join public.cosmetic_catalog c on c.id = e.cosmetic_id
         where e.user_id = uid and e.status = 'revoked' and c.metadata->>'edition' = claim_id
       ) then
      return null;
    end if;

    claim_season := case when reward.track = 'tier' then num else 0 end;
    if not is_admin then
      if reward.track = 'tier' then
        gate := rules->'tiers'->claim_id;
        if gate is null
           or reward.step <> tier_now + 1
           or ct < (gate->>'chapters')::int
           or dy < (gate->>'days')::int
           or series_seen < (gate->>'series')::int then
          return null;
        end if;
        tier_now := reward.step;
      elsif lvl < reward.min_level or p.chapters < (rules->>'starterSet')::int then
        return null;
      end if;
    end if;

    insert into public.cultivation_claims(user_id, edition, season)
      values (uid, claim_id, claim_season)
      on conflict do nothing;
    if not found then return null; end if;

    insert into public.progression_audit(user_id, kind, detail)
      values (
        uid,
        'claim',
        jsonb_build_object(
          'edition', claim_id,
          'season', claim_season,
          'admin_bypass', is_admin,
          'version', case when claim_season = 0 then 2 else least(num, 2) end
        )
      );
  end if;

  return jsonb_build_object(
    'rules', rules,
    'total', case
      when is_admin then (to_jsonb(p) - 'user_id') || jsonb_build_object('qi', qi)
      else to_jsonb(p) - 'user_id'
    end,
    'series', series_seen,
    'available', (
      select count(*) from public.readable_catalog c
      where not exists (
        select from public.season_verified_reads sr
        where sr.user_id = uid and sr.season = num and (sr.series_key, sr.number_key) = (c.series_id, c.chapter_number)
      )
    ),
    'season', num,
    'admin', is_admin,
    'infinity', is_admin,
    'qi', qi,
    'level', lvl,
    'chapters', ct,
    'days', dy,
    'tier', tier_now,
    'claimed', case
      when is_admin then coalesce(
        (select jsonb_agg(edition order by step) from public.cultivation_steps where track <> 'ancestor'),
        '[]'::jsonb
      )
      else coalesce(
        (select jsonb_agg(edition) from public.cultivation_claims where user_id = uid and season in (0, num)),
        '[]'::jsonb
      )
    end
  );
end $$;

revoke all on function public.cultivation_progress(uuid, text, int) from public, anon, authenticated;
grant execute on function public.cultivation_progress(uuid, text, int) to service_role;

create or replace function public.ranking_candidates(num int)
returns table(board text, user_id uuid, score bigint, place int, qualified boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  with rules as materialized (
    select public.progression_rules(greatest(num, 1)) j
  ),
  interval_utc as (
    select
      case when num = 0 then '-infinity'::timestamptz else ((j->>'start')::timestamp at time zone 'UTC') end lo,
      case when num = 0 then 'infinity'::timestamptz else ((j->>'end')::timestamp at time zone 'UTC') end hi,
      j
    from rules
  ),
  reads as materialized (
    select r.user_id, count(*) chapters, count(distinct r.series_id) diversity, count(distinct r.day_read) days
    from public.verified_reads r
    where num = 0
    group by r.user_id
    union all
    select sr.user_id, count(*) chapters, count(distinct sr.series_key) diversity, count(distinct sr.day_read) days
    from public.season_verified_reads sr
    where num > 0 and sr.season = num
    group by sr.user_id
  ),
  candidates as (
    select 'readers' cat, user_id, chapters val, 0 lvl from reads
    union all
    select 'completionists', user_id, count(*), 0
    from public.series_finishes
    cross join interval_utc
    where started_at >= lo and completed_at < hi
    group by user_id
    union all
    select 'achievements', user_id, sum(points), 0
    from public.achievement_points
    cross join interval_utc
    where unlocked_at >= lo and unlocked_at < hi
    group by user_id
    union all
    select 'winter', user_id, count(*), 0
    from public.winter_reads
    where num = 0
    group by user_id
    union all
    select
      'cultivation',
      p.user_id,
      case
        when exists (select 1 from public.user_roles ur where ur.user_id = p.user_id and ur.role = 'admin')
          then greatest(p.qi, 5000000)::bigint
        else p.qi::bigint
      end,
      case
        when exists (select 1 from public.user_roles ur where ur.user_id = p.user_id and ur.role = 'admin')
          then 101
        else public.progress_level(p, j)
      end
    from public.earned_progress p
    cross join rules
    where num = 0
  ),
  ranked as (
    select
      cat,
      c.user_id,
      val,
      row_number() over (partition by cat order by lvl desc, val desc, v.joined, c.user_id)::int pos,
      num > 0
        and r.chapters >= (j#>>'{podium,chapters}')::int
        and r.days >= (j#>>'{podium,days}')::int
        and r.diversity >= (j#>>'{podium,series}')::int as eligible
    from candidates c
    join public.prestige_visible v using (user_id)
    left join reads r using (user_id)
    join public.prestige_boards b on b.id = c.cat
    cross join rules
    where b.enabled
      and val > 0
      and case when cat = 'achievements' then v.show_achievements else v.show_statistics end
  )
  select cat, user_id, val, pos, coalesce(eligible and pos <= 3, false)
  from ranked
$$;

revoke all on function public.ranking_candidates(int) from public, anon, authenticated;
grant execute on function public.ranking_candidates(int) to service_role;

notify pgrst, 'reload schema';
commit;
