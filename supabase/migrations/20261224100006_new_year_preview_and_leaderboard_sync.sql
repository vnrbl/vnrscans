-- Additive New Year 2027 Event Preview & Leaderboard Reading-History Sync
-- 1. Adds 'new_year' event window (2027-01-01 -> 2027-01-21) to prestige_events.
-- 2. Seeds the 8-piece "First Dawn 2027" collection (p-first-dawn-2027-*) & quest-first-dawn-2027 (preview mode).
-- 3. Updates prestige_refresh() so /leaderboard counts both prestige_reads and completed reading_history rows.

begin;

alter table public.prestige_events
  drop constraint if exists prestige_events_id_check;

alter table public.prestige_events
  add constraint prestige_events_id_check check (id in ('sovereign', 'winter', 'new_year'));

insert into public.prestige_events (id, starts, ends, enabled)
values (
  'new_year',
  '2027-01-01T00:00:00Z'::timestamptz,
  '2027-01-21T23:59:59Z'::timestamptz,
  true
)
on conflict (id) do nothing;

insert into public.cosmetic_catalog (
  id, slug, collection, name, description, slot, rarity, eligibility_type,
  required_achievement_slug, vip_min_tier, asset_svg, static_fallback_svg,
  animated, accent_color, secondary_color, display_label, unlock_hint,
  version, permanent_on_vip_end, metadata
) values
  ('p-first-dawn-2027-avatar_decoration', 'p-first-dawn-2027-avatar_decoration', 'First Dawn 2027', 'First Dawn 2027 Halo', 'SolsticeClock inlay · First Dawn 2027 collection', 'avatar_decoration', 'limited', 'achievement', 'quest-first-dawn-2027', null, '/cosmetics/svg/p-first-dawn-2027-avatar_decoration.svg', '/cosmetics/svg/p-first-dawn-2027-avatar_decoration.svg', true, '#1b3556', '#f3cf7a', null, '50 new event chapters + 7 event days', 3, true, '{"edition":"first-dawn-2027","motion":"orbit"}'::jsonb),
  ('p-first-dawn-2027-profile_frame', 'p-first-dawn-2027-profile_frame', 'First Dawn 2027', 'First Dawn 2027 Surround', 'SolsticeClock inlay · First Dawn 2027 collection', 'profile_frame', 'limited', 'achievement', 'quest-first-dawn-2027', null, '/cosmetics/svg/p-first-dawn-2027-profile_frame.svg', '/cosmetics/svg/p-first-dawn-2027-profile_frame.svg', true, '#1b3556', '#f3cf7a', null, '50 new event chapters + 7 event days', 3, true, '{"edition":"first-dawn-2027","motion":"orbit"}'::jsonb),
  ('p-first-dawn-2027-nameplate', 'p-first-dawn-2027-nameplate', 'First Dawn 2027', 'First Dawn 2027 Plaque', 'SolsticeClock inlay · First Dawn 2027 collection', 'nameplate', 'limited', 'achievement', 'quest-first-dawn-2027', null, '/cosmetics/svg/p-first-dawn-2027-nameplate.svg', '/cosmetics/svg/p-first-dawn-2027-nameplate.svg', true, '#1b3556', '#f3cf7a', null, '50 new event chapters + 7 event days', 3, true, '{"edition":"first-dawn-2027","motion":"orbit"}'::jsonb),
  ('p-first-dawn-2027-name_style', 'p-first-dawn-2027-name_style', 'First Dawn 2027', 'First Dawn 2027 Lettering', 'SolsticeClock inlay · First Dawn 2027 collection', 'name_style', 'limited', 'achievement', 'quest-first-dawn-2027', null, '/cosmetics/svg/p-first-dawn-2027-name_style.svg', '/cosmetics/svg/p-first-dawn-2027-name_style.svg', true, '#1b3556', '#f3cf7a', null, '50 new event chapters + 7 event days', 3, true, '{"edition":"first-dawn-2027","motion":"orbit"}'::jsonb),
  ('p-first-dawn-2027-tag', 'p-first-dawn-2027-tag', 'First Dawn 2027', 'First Dawn 2027 Mark', 'SolsticeClock inlay · First Dawn 2027 collection', 'tag', 'limited', 'achievement', 'quest-first-dawn-2027', null, '/cosmetics/svg/p-first-dawn-2027-tag.svg', '/cosmetics/svg/p-first-dawn-2027-tag.svg', true, '#1b3556', '#f3cf7a', 'SolsticeClock', '50 new event chapters + 7 event days', 3, true, '{"edition":"first-dawn-2027","motion":"orbit"}'::jsonb),
  ('p-first-dawn-2027-title', 'p-first-dawn-2027-title', 'First Dawn 2027', 'First Dawn 2027 Title', 'SolsticeClock inlay · First Dawn 2027 collection', 'title', 'limited', 'achievement', 'quest-first-dawn-2027', null, '/cosmetics/svg/p-first-dawn-2027-title.svg', '/cosmetics/svg/p-first-dawn-2027-title.svg', true, '#1b3556', '#f3cf7a', 'First Dawn 2027', '50 new event chapters + 7 event days', 3, true, '{"edition":"first-dawn-2027","motion":"orbit"}'::jsonb),
  ('p-first-dawn-2027-achievement_badge', 'p-first-dawn-2027-achievement_badge', 'First Dawn 2027', 'First Dawn 2027 Seal', 'SolsticeClock inlay · First Dawn 2027 collection', 'achievement_badge', 'limited', 'achievement', 'quest-first-dawn-2027', null, '/cosmetics/svg/p-first-dawn-2027-achievement_badge.svg', '/cosmetics/svg/p-first-dawn-2027-achievement_badge.svg', true, '#1b3556', '#f3cf7a', null, '50 new event chapters + 7 event days', 3, true, '{"edition":"first-dawn-2027","motion":"orbit"}'::jsonb),
  ('p-first-dawn-2027-profile_effect', 'p-first-dawn-2027-profile_effect', 'First Dawn 2027', 'First Dawn 2027 Reveal', 'SolsticeClock inlay · First Dawn 2027 collection', 'profile_effect', 'limited', 'achievement', 'quest-first-dawn-2027', null, '/cosmetics/svg/p-first-dawn-2027-profile_effect.svg', '/cosmetics/svg/p-first-dawn-2027-profile_effect.svg', true, '#1b3556', '#f3cf7a', null, '50 new event chapters + 7 event days', 3, true, '{"edition":"first-dawn-2027","motion":"orbit"}'::jsonb)
on conflict (id) do update
  set asset_svg = excluded.asset_svg,
      static_fallback_svg = excluded.static_fallback_svg,
      accent_color = excluded.accent_color,
      secondary_color = excluded.secondary_color,
      metadata = excluded.metadata
  where public.cosmetic_catalog.version = excluded.version;

insert into public.achievements (
  slug, name, description, category, rarity, rule_version, is_legacy,
  catalog_status, is_active, reward_cosmetic_ids, eligibility_rules
) values (
  'quest-first-dawn-2027',
  'First Dawn 2027',
  '50 new event chapters + 7 event days',
  'seasonal',
  'limited',
  3,
  false,
  'active_catalog',
  false,
  array[
    'p-first-dawn-2027-avatar_decoration',
    'p-first-dawn-2027-profile_frame',
    'p-first-dawn-2027-nameplate',
    'p-first-dawn-2027-name_style',
    'p-first-dawn-2027-tag',
    'p-first-dawn-2027-title',
    'p-first-dawn-2027-achievement_badge',
    'p-first-dawn-2027-profile_effect'
  ]::text[],
  '{"event":"new_year","eventChapters":50,"eventDays":7}'::jsonb
)
on conflict (slug) where slug is not null do nothing;

insert into public.prestige_versions (slug, version, rules, created_at)
select slug, rule_version, eligibility_rules, now()
from public.achievements
where slug = 'quest-first-dawn-2027'
on conflict do nothing;

-- Sync any newer auth.users into prestige_accounts
insert into public.prestige_accounts (user_id, joined, confirmed)
select id, created_at, email_confirmed_at is not null
from auth.users
where created_at is not null
on conflict (user_id) do update
  set confirmed = excluded.confirmed or public.prestige_accounts.confirmed;

-- Include verified completed reading_history rows alongside prestige_reads in /leaderboard
create or replace function public.prestige_refresh() returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists(
    select 1 from public.prestige_boards
    where id = 'readers' and refreshed > now() - interval '5 minutes'
  ) then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('prestige-boards'));

  if exists(
    select 1 from public.prestige_boards
    where id = 'readers' and refreshed > now() - interval '5 minutes'
  ) then
    return;
  end if;

  delete from public.prestige_scores
  where board in ('readers', 'completionists', 'achievements');

  insert into public.prestige_scores (board, user_id, score, place)
  with sizes as (
    select series_id, count(*) as total
    from public.chapters
    where status = 'published'
    group by series_id
  ),
  combined_reads as (
    select r.user_id, r.chapter_id
    from public.prestige_reads r
    union
    select rh.user_id, rh.chapter_id
    from public.reading_history rh
    where rh.chapter_id is not null
      and (rh.progress >= 80 or (rh.progress > 0 and rh.progress <= 1 and rh.progress >= 0.8))
  ),
  progress as (
    select r.user_id, c.series_id, count(*) as ct
    from combined_reads r
    join public.chapters c on c.id = r.chapter_id
    where c.status = 'published'
    group by r.user_id, c.series_id
  ),
  candidates as (
    select 'readers' as board, user_id, sum(ct)::bigint as score
    from progress
    group by user_id
    union all
    select 'completionists' as board, user_id, count(*)::bigint as score
    from progress
    join sizes using (series_id)
    join public.series s on s.id = series_id
    where (s.status = 'completed' or sizes.total > 0) and ct >= sizes.total
    group by user_id
    union all
    select 'achievements' as board, u.user_id, count(distinct u.achievement_id)::bigint as score
    from public.user_achievements u
    join public.achievements a on a.id = u.achievement_id
    where u.unlocked_at <= now()
    group by u.user_id
  )
  select
    board,
    c.user_id,
    score,
    row_number() over (partition by board order by score desc, p.joined, c.user_id)
  from candidates c
  join public.prestige_visible p using (user_id)
  where score > 0
    and case when board = 'achievements' then p.show_achievements else p.show_statistics end;

  update public.prestige_boards
  set refreshed = now()
  where id in ('readers', 'completionists', 'achievements');
end;
$$;

revoke all on function public.prestige_refresh() from public, anon, authenticated;
grant execute on function public.prestige_refresh() to service_role;

update public.prestige_boards
set refreshed = null
where id in ('readers', 'completionists', 'achievements');

select public.prestige_refresh();

notify pgrst, 'reload schema';

commit;
