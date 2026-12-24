-- Sync Season 1 leaderboards, Winter Event standings, Cultivation progress,
-- and active-catalog achievement unlocks with verified completed reading_history
-- (progress >= 80%, or normalized 0.8..1.0), deduplicated per
-- (user_id, series_id, chapter_number), and refresh Season 1 & All-Time immediately.
begin;

-- 1. Ensure every active, non-banned profile with email confirmation or reading history
--    has a confirmed prestige_accounts row so they appear in prestige_visible.
insert into public.prestige_accounts (user_id, joined, confirmed)
select
  p.user_id,
  coalesce(u.created_at, p.created_at, now()),
  coalesce(u.email_confirmed_at is not null, true)
from public.profiles p
left join auth.users u on u.id = p.user_id
where not coalesce(p.is_banned, false)
on conflict (user_id) do update
set confirmed = public.prestige_accounts.confirmed or excluded.confirmed;

-- 2. Backfill prestige_reads from completed reading_history (progress >= 80%),
--    keeping one canonical chapter_id per (user_id, series_id, chapter_number).
insert into public.prestige_reads (user_id, chapter_id, completed_at)
select distinct on (rh.user_id, c.series_id, c.chapter_number)
  rh.user_id,
  rh.chapter_id,
  coalesce(rh.updated_at, now())
from public.reading_history rh
join public.chapters c on c.id = rh.chapter_id
where rh.chapter_id is not null
  and (rh.progress >= 80 or (rh.progress > 0 and rh.progress <= 1 and rh.progress >= 0.8))
  and c.status = 'published'
  and not exists (
    select 1
    from public.prestige_reads pr
    join public.chapters old_c on old_c.id = pr.chapter_id
    where pr.user_id = rh.user_id
      and old_c.series_id = c.series_id
      and old_c.chapter_number = c.chapter_number
  )
order by rh.user_id, c.series_id, c.chapter_number, rh.updated_at asc
on conflict do nothing;

-- 3. Keep winter_reads unified across both prestige_reads and completed reading_history
create or replace view public.winter_reads with (security_invoker = true) as
with unified as (
  select
    r.user_id,
    c.series_id,
    c.chapter_number,
    r.completed_at as done_at
  from public.prestige_reads r
  join public.chapters c on c.id = r.chapter_id
  where c.status = 'published'
  union all
  select
    rh.user_id,
    c.series_id,
    c.chapter_number,
    rh.updated_at as done_at
  from public.reading_history rh
  join public.chapters c on c.id = rh.chapter_id
  where rh.chapter_id is not null
    and (rh.progress >= 80 or (rh.progress > 0 and rh.progress <= 1 and rh.progress >= 0.8))
    and c.status = 'published'
),
deduped as (
  select
    user_id,
    series_id,
    chapter_number,
    min(done_at) as completed_at
  from unified
  group by user_id, series_id, chapter_number
)
select
  d.user_id,
  d.series_id,
  (d.completed_at at time zone 'UTC')::date as day_read
from deduped d
join public.prestige_events e on e.id = 'winter'
where d.completed_at >= e.starts
  and d.completed_at < e.ends
  and d.completed_at <= now();

revoke all on public.winter_reads from public, anon, authenticated;
grant select on public.winter_reads to service_role;

-- 4. Keep prestige_stats unified across prestige_reads and completed reading_history
create or replace function public.prestige_stats(uid uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with unified as (
    select c.series_id, c.chapter_number, r.completed_at as done_at
    from public.prestige_reads r
    join public.chapters c on c.id = r.chapter_id
    where r.user_id = uid and c.status = 'published'
    union all
    select c.series_id, c.chapter_number, rh.updated_at as done_at
    from public.reading_history rh
    join public.chapters c on c.id = rh.chapter_id
    where rh.user_id = uid
      and rh.chapter_id is not null
      and (rh.progress >= 80 or (rh.progress > 0 and rh.progress <= 1 and rh.progress >= 0.8))
      and c.status = 'published'
  ),
  reads as materialized (
    select series_id, chapter_number, min(done_at) as completed_at
    from unified
    group by series_id, chapter_number
  ),
  series_seen as materialized (
    select series_id, count(*) as ct
    from reads
    group by series_id
  ),
  totals as (
    select
      count(*) as chapters,
      count(distinct series_id) as series,
      count(distinct (completed_at at time zone 'UTC')::date) as days
    from reads
  )
  select jsonb_build_object(
    'uniqueChapters', chapters,
    'uniqueSeries', series,
    'distinctActiveDays', days,
    'accountAgeDays', coalesce((select greatest(0, floor(extract(epoch from now() - joined) / 86400)) from public.prestige_accounts where user_id = uid), 0),
    'distinctGenres', (select count(distinct genre_id) from public.series_genres join series_seen using (series_id)),
    'completedSeries', (
      select count(*)
      from series_seen x
      join public.series s on x.series_id = s.id
      join (
        select series_id, count(distinct chapter_number) as total
        from public.chapters
        where status = 'published'
        group by series_id
      ) sizes on sizes.series_id = x.series_id
      where s.status = 'completed' and sizes.total > 0 and x.ct >= sizes.total
    ),
    'contributions', (
      select count(distinct lower(trim(q.title)))
      from public.series_requests q
      join public.prestige_review v on v.source_id = q.id and v.kind = 'contribution'
      where v.approved
        and q.requested_by = uid
        and q.reviewed_by <> uid
        and q.status = 'approved'
        and q.reviewed_at is not null
        and v.reviewer <> uid
    ),
    'events', (
      select jsonb_object_agg(
        id,
        jsonb_build_object(
          'eventChapters', ct,
          'eventDays', days_read,
          'active', enabled and now() >= starts and now() < ends
        )
      )
      from public.prestige_events
      cross join lateral (
        select
          count(*) as ct,
          count(distinct (completed_at at time zone 'UTC')::date) as days_read
        from reads
        where enabled and completed_at >= starts and completed_at < ends
      ) a
    ),
    'capacity', jsonb_build_object(
      'uniqueChapters', (select count(*) from public.chapters where status = 'published'),
      'completedSeries', (select count(*) from public.series where status = 'completed'),
      'distinctGenres', (select count(*) from public.genres)
    ),
    'dataAvailable', true,
    'snapshotAt', now(),
    'uniqueRatingsGiven', 0,
    'momentsWithLikes', 0,
    'legacyStreakDays', 0
  )
  from totals
$$;

revoke all on function public.prestige_stats(uuid) from public, anon, authenticated;
grant execute on function public.prestige_stats(uuid) to service_role;

-- 5. Award all active_catalog achievements (both standard v2+ and quest v3+) automatically
create or replace function public.prestige_award(uid uuid) returns text[]
language plpgsql security invoker set search_path = '' as $$
declare
  stats jsonb;
  earned text[];
begin
  perform pg_advisory_xact_lock(hashtext('cosmetics:' || uid));
  if not exists (
    select from public.prestige_accounts a
    join public.profiles p using (user_id)
    where a.user_id = uid and a.confirmed and not a.excluded and not p.is_banned
  ) then
    return '{}';
  end if;

  stats := public.prestige_stats(uid);

  with qualified as (
    select a.*
    from public.achievements a
    where a.is_active
      and not a.is_legacy
      and a.catalog_status = 'active_catalog'
      and a.eligibility_rules is not null
      and a.eligibility_rules - 'event' <> '{}'::jsonb
      and (
        not (a.eligibility_rules ? 'event')
        or coalesce((stats->'events'->(a.eligibility_rules->>'event')->>'active')::boolean, false)
      )
      and (
        a.slug not like 'quest-%'
        or (
          a.rule_version >= 3
          and exists (
            select from public.cosmetic_catalog c
            where c.required_achievement_slug = a.slug and c.is_active
          )
        )
      )
      and not exists (
        select 1
        from jsonb_each_text(a.eligibility_rules - 'event') r
        where coalesce(
          (stats->>r.key)::bigint,
          (stats->'events'->(a.eligibility_rules->>'event')->>r.key)::bigint,
          -1
        ) < r.value::bigint
        or r.value::bigint <= 0
      )
  ),
  awards as (
    insert into public.user_achievements (user_id, achievement_type, achievement_id, rule_version)
    select uid, q.slug, q.id, q.rule_version
    from qualified q
    where not exists (
      select 1
      from public.user_achievements ua
      where ua.user_id = uid
        and (ua.achievement_id = q.id or ua.achievement_type = q.slug)
    )
    on conflict do nothing
    returning achievement_type
  )
  select coalesce(array_agg(achievement_type), '{}') into earned from awards;

  insert into public.cosmetic_entitlements (user_id, cosmetic_id, grant_source, source_record_id, status)
  select uid, c.id, 'achievement', a.slug, 'active'
  from public.user_achievements u
  join public.achievements a on a.id = u.achievement_id
  join public.cosmetic_catalog c on c.required_achievement_slug = a.slug and c.id = any(a.reward_cosmetic_ids)
  where u.user_id = uid and c.is_active
  on conflict do nothing;

  return earned;
end $$;

revoke all on function public.prestige_award(uuid) from public, anon, authenticated;
grant execute on function public.prestige_award(uuid) to service_role;

-- 6. Keep cultivation_progress seasonal chapter & active-day counts unified too
create or replace function public.cultivation_progress(
  uid uuid,
  claim_id text default null,
  expected_season int default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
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
begin
  if claim_id is not null then
    perform pg_advisory_xact_lock(hashtext('cosmetics:' || uid));
  end if;

  select
    coalesce(p.experience_points, 0),
    exists(select from public.user_roles r where r.user_id = uid and role = 'admin')
  into qi, is_admin
  from public.profiles p
  where p.user_id = uid and not p.is_banned;

  if not found then
    return null;
  end if;

  lvl := case when is_admin then 100 else least(100, 1 + floor(sqrt(greatest(qi, 0)) / 2)::int) end;

  with unified as (
    select c.series_id, c.chapter_number, r.completed_at as done_at
    from public.prestige_reads r
    join public.chapters c on c.id = r.chapter_id
    where r.user_id = uid and c.status = 'published'
    union all
    select c.series_id, c.chapter_number, rh.updated_at as done_at
    from public.reading_history rh
    join public.chapters c on c.id = rh.chapter_id
    where rh.user_id = uid
      and rh.chapter_id is not null
      and (rh.progress >= 80 or (rh.progress > 0 and rh.progress <= 1 and rh.progress >= 0.8))
      and c.status = 'published'
  ),
  deduped as (
    select series_id, chapter_number, min(done_at) as completed_at
    from unified
    group by series_id, chapter_number
  )
  select count(*), count(distinct (completed_at at time zone 'UTC')::date)
  into ct, dy
  from deduped
  where completed_at >= ((date '2026-12-15' + 60 * (num - 1))::timestamp at time zone 'UTC')
    and completed_at <= now();

  select coalesce(max(step), 0)
  into tier_now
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
    if not found
       or is_admin
       or reward.track = 'ancestor'
       or expected_season is distinct from num
       or exists (select from public.prestige_accounts a where a.user_id = uid and (a.excluded or not a.confirmed))
       or (select count(*) from public.cosmetic_catalog where metadata->>'edition' = claim_id and is_active) <> 8
       or exists (
         select from public.cosmetic_entitlements e
         join public.cosmetic_catalog c on c.id = e.cosmetic_id
         where e.user_id = uid and e.status = 'revoked' and c.metadata->>'edition' = claim_id
       )
    then
      return null;
    end if;

    claim_season := case when reward.track = 'tier' then num else 0 end;
    if reward.track = 'tier' then
      if reward.step <> tier_now + 1 or ct < reward.chapters or dy < reward.days then
        return null;
      end if;
      tier_now := reward.step;
    elsif lvl < reward.min_level then
      return null;
    end if;

    insert into public.cultivation_claims (user_id, edition, season)
    values (uid, claim_id, claim_season)
    on conflict do nothing;

    if not found then
      return null;
    end if;
  end if;

  return jsonb_build_object(
    'season', num,
    'admin', is_admin,
    'qi', qi,
    'level', lvl,
    'chapters', ct,
    'days', dy,
    'tier', tier_now,
    'claimed', coalesce((select jsonb_agg(edition) from public.cultivation_claims where user_id = uid and season in (0, num)), '[]')
  );
end $$;

revoke all on function public.cultivation_progress(uuid, text, int) from public, anon, authenticated;
grant execute on function public.cultivation_progress(uuid, text, int) to service_role;

-- 7. Update refresh_season(num) so any reading_history completion (>= 80%)
--    within the season window immediately qualifies on Season 1+ leaderboards.
create or replace function public.refresh_season(num int) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  start_at timestamptz := (date '2026-12-15' + 60 * (num - 1))::timestamp at time zone 'UTC';
  end_at   timestamptz := start_at + interval '1440 hours';
begin
  if num is null or num < 1 or num > public.current_season() then
    raise exception 'Invalid season';
  end if;
  if exists (
    select from public.season_snapshots
    where season = num
      and (refreshed >= end_at or (refreshed > now() - interval '2 minutes' and now() < end_at))
  ) then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('season-scores'), num);

  if exists (
    select from public.season_snapshots
    where season = num
      and (refreshed >= end_at or (refreshed > now() - interval '2 minutes' and now() < end_at))
  ) then
    return;
  end if;

  -- Ensure any newly active public readers have a prestige_accounts entry
  insert into public.prestige_accounts (user_id, joined, confirmed)
  select
    p.user_id,
    coalesce(p.created_at, now()),
    true
  from public.profiles p
  where not coalesce(p.is_banned, false)
    and exists (
      select 1 from public.reading_history rh
      where rh.user_id = p.user_id
        and rh.chapter_id is not null
        and (rh.progress >= 80 or (rh.progress > 0 and rh.progress <= 1 and rh.progress >= 0.8))
    )
  on conflict (user_id) do nothing;

  insert into public.season_snapshots values (num, now())
  on conflict (season) do update set refreshed = excluded.refreshed;

  delete from public.season_scores where season = num;

  insert into public.season_scores (season, board, user_id, score, place)
  with unified_reads as (
    select
      r.user_id,
      c.series_id,
      c.chapter_number,
      r.completed_at as done_at
    from public.prestige_reads r
    join public.chapters c on c.id = r.chapter_id
    where c.status = 'published'
    union all
    select
      rh.user_id,
      c.series_id,
      c.chapter_number,
      rh.updated_at as done_at
    from public.reading_history rh
    join public.chapters c on c.id = rh.chapter_id
    where rh.chapter_id is not null
      and (rh.progress >= 80 or (rh.progress > 0 and rh.progress <= 1 and rh.progress >= 0.8))
      and c.status = 'published'
  ),
  season_deduped as (
    select
      user_id,
      series_id,
      chapter_number,
      min(done_at) as first_completed_at
    from unified_reads
    group by user_id, series_id, chapter_number
  ),
  progress as (
    select
      user_id,
      series_id,
      count(*) as ct
    from season_deduped
    where first_completed_at >= start_at
      and first_completed_at < end_at
      and first_completed_at <= now()
    group by user_id, series_id
  ),
  series_sizes as (
    select
      series_id,
      count(distinct chapter_number) as total
    from public.chapters
    where status = 'published'
    group by series_id
  ),
  candidates as (
    select 'readers'::text as board, user_id, sum(ct)::bigint as score
    from progress
    group by user_id
    union all
    select 'completionists'::text as board, user_id, count(*)::bigint as score
    from progress
    join series_sizes using (series_id)
    where ct >= total and total > 0
    group by user_id
    union all
    select 'achievements'::text as board, user_id, count(distinct achievement_id)::bigint as score
    from public.user_achievements
    where unlocked_at >= start_at
      and unlocked_at < end_at
      and unlocked_at <= now()
    group by user_id
  )
  select
    num,
    board,
    user_id,
    score,
    row_number() over (partition by board order by score desc, joined asc, user_id asc)
  from candidates
  join public.prestige_visible using (user_id)
  where score > 0
    and case when board = 'achievements' then show_achievements else show_statistics end;
end $$;

revoke all on function public.refresh_season(int) from public, anon, authenticated;
grant execute on function public.refresh_season(int) to service_role;

-- 8. Evaluate active achievements for all readers with verified reads, then
--    force immediate refresh of Season 1 & All-Time leaderboard snapshots.
do $$
declare
  u record;
begin
  for u in select distinct user_id from public.prestige_reads loop
    perform public.prestige_award(u.user_id);
  end loop;
end $$;

delete from public.season_snapshots;
select public.refresh_season(public.current_season());

update public.prestige_boards
set refreshed = null
where id in ('readers', 'completionists', 'achievements');
select public.prestige_refresh();

notify pgrst, 'reload schema';
commit;
