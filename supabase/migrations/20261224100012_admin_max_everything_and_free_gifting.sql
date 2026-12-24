-- Restore full Admin Max Everything (Level 100 / Boundless ∞ UI, Tier 6, 100% of
-- paid, VIP, seasonal, event, podium, and realm cosmetics unlocked) AND allow
-- Admins to gift ANY single item, 8-piece collection, or full catalog to any
-- user for free in a single atomic transaction.
begin;

-- 1. Unrestricted single-item & batch Admin grant/revoke RPCs (audited)
create or replace function public.admin_manage_cosmetic_entitlement(
  _target_user_id uuid,
  _cosmetic_id text,
  _action text,
  _reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := (select auth.uid());
  v_role text := current_setting('role', true);
begin
  if v_role not in ('postgres', 'service_role', 'supabase_admin')
     and not public.has_role(v_actor, 'admin') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  if _reason is null or length(trim(_reason)) < 3 then
    raise exception 'A documented reason (min 3 chars) is required';
  end if;

  if not exists (select 1 from public.cosmetic_catalog where id = _cosmetic_id) then
    raise exception 'Unknown cosmetic_id: %', _cosmetic_id;
  end if;

  perform pg_advisory_xact_lock(hashtext('cosmetics:' || _target_user_id::text));

  if _action = 'grant' then
    insert into public.cosmetic_entitlements (user_id, cosmetic_id, grant_source, status, expires_at, acquired_at, updated_at)
    values (_target_user_id, _cosmetic_id, 'admin_grant', 'active', null, now(), now())
    on conflict (user_id, cosmetic_id) do update
      set status = 'active',
          grant_source = 'admin_grant',
          expires_at = null,
          updated_at = now();
  elsif _action = 'revoke' then
    insert into public.cosmetic_entitlements (user_id, cosmetic_id, grant_source, status, acquired_at, updated_at)
    values (_target_user_id, _cosmetic_id, 'admin_grant', 'revoked', now(), now())
    on conflict (user_id, cosmetic_id) do update
      set status = 'revoked',
          updated_at = now();
  else
    raise exception 'Unsupported action: %', _action;
  end if;

  insert into public.cosmetic_audit_log (actor_id, target_user_id, cosmetic_id, action, reason)
  values (v_actor, _target_user_id, _cosmetic_id, _action, trim(_reason));

  return jsonb_build_object('ok', true, 'action', _action, 'cosmetic_id', _cosmetic_id);
end;
$$;

revoke all on function public.admin_manage_cosmetic_entitlement(uuid, text, text, text) from public, anon;
grant execute on function public.admin_manage_cosmetic_entitlement(uuid, text, text, text) to authenticated, service_role;

create or replace function public.admin_manage_cosmetic_entitlements_batch(
  _target_user_id uuid,
  _cosmetic_ids text[],
  _action text,
  _reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := (select auth.uid());
  v_role text := current_setting('role', true);
  v_valid_ids text[];
  v_count int := 0;
begin
  if v_role not in ('postgres', 'service_role', 'supabase_admin')
     and not public.has_role(v_actor, 'admin') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  if _reason is null or length(trim(_reason)) < 3 then
    raise exception 'A documented reason (min 3 chars) is required';
  end if;

  if _action not in ('grant', 'revoke') then
    raise exception 'Unsupported action: %', _action;
  end if;

  select coalesce(array_agg(c.id), '{}')
  into v_valid_ids
  from public.cosmetic_catalog c
  where c.id = any(_cosmetic_ids)
    and c.eligibility_type <> 'default';

  v_count := coalesce(cardinality(v_valid_ids), 0);
  if v_count = 0 then
    return jsonb_build_object('ok', true, 'count', 0);
  end if;

  perform pg_advisory_xact_lock(hashtext('cosmetics:' || _target_user_id::text));

  if _action = 'grant' then
    insert into public.cosmetic_entitlements (user_id, cosmetic_id, grant_source, status, expires_at, acquired_at, updated_at)
    select _target_user_id, cid, 'admin_grant', 'active', null, now(), now()
    from unnest(v_valid_ids) as cid
    on conflict (user_id, cosmetic_id) do update
      set status = 'active',
          grant_source = 'admin_grant',
          expires_at = null,
          updated_at = now();
  else
    insert into public.cosmetic_entitlements (user_id, cosmetic_id, grant_source, status, acquired_at, updated_at)
    select _target_user_id, cid, 'admin_grant', 'revoked', now(), now()
    from unnest(v_valid_ids) as cid
    on conflict (user_id, cosmetic_id) do update
      set status = 'revoked',
          updated_at = now();
  end if;

  insert into public.cosmetic_audit_log (actor_id, target_user_id, cosmetic_id, action, reason)
  select v_actor, _target_user_id, cid, _action, trim(_reason)
  from unnest(v_valid_ids) as cid;

  return jsonb_build_object('ok', true, 'action', _action, 'count', v_count);
end;
$$;

revoke all on function public.admin_manage_cosmetic_entitlements_batch(uuid, text[], text, text) from public, anon;
grant execute on function public.admin_manage_cosmetic_entitlements_batch(uuid, text[], text, text) to authenticated, service_role;

-- 2. Unlock 100% of active prestige/paid/seasonal/event/podium/VIP editions for Admins,
--    and honor admin_grant for ANY gifted user on ANY edition (including paid, rank, creator, New Year).
create or replace function public.prestige_access(ids uuid[])
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $function$
select public.prestige_refresh_distinctions();
select public.refresh_season(public.current_season());
with places as (
  select s.user_id, s.place, case board when 'popular' then 'Top Popular' else 'Top Supporter' end label
  from public.prestige_scores s
  join public.prestige_boards b on b.id = s.board
  join public.prestige_visible v using (user_id)
  where v.show_statistics and s.qualified and b.enabled and board in ('popular', 'supporter') and user_id = any(ids) and place <= 3
  union all
  select s.user_id, s.place, 'S' || s.season || ' ' || initcap(s.board)
  from public.season_scores s
  join public.prestige_boards b on b.id = s.board
  join public.prestige_visible v using (user_id)
  where s.qualified and b.enabled and s.season = public.current_season() and user_id = any(ids) and place <= 3
    and case when board = 'achievements' then v.show_achievements else v.show_statistics end
),
ranks as materialized (
  select user_id, place, string_agg(label || ' #' || place, ' · ' order by label) label
  from places
  group by user_id, place
),
access_list as (
  select u.uid, c.id
  from unnest(ids) u(uid)
  left join public.prestige_accounts a on a.user_id = u.uid
  join public.profiles p on p.user_id = u.uid and not p.is_banned
  cross join public.cosmetic_catalog c
  left join public.cosmetic_entitlements e on e.user_id = u.uid and e.cosmetic_id = c.id
  where c.metadata ? 'edition'
    and c.is_active
    and (
      exists (select 1 from public.user_roles where user_id = u.uid and role = 'admin')
      or (
        e.status = 'active'
        and e.grant_source = 'admin_grant'
        and (e.expires_at is null or e.expires_at > now())
      )
      or (
        not coalesce(a.excluded, false)
        and e.status is distinct from 'revoked'
        and (c.metadata->>'edition' is distinct from 'first-dawn-2027' or exists (select from public.prestige_events where id = 'new_year' and starts <= now()))
        and (
          (c.metadata->>'path' in ('tier', 'realm') and exists (
            select from public.cultivation_claims cc where cc.user_id = u.uid and cc.edition = c.metadata->>'edition'
          ))
          or case c.eligibility_type
            when 'rank' then exists (select from ranks where user_id = u.uid and place = (c.metadata->>'rank')::int)
            when 'creator' then exists (select from public.user_roles where user_id = u.uid and role = 'admin')
            when 'vip' then exists (select from public.prestige_paid v where v.user_id = u.uid and array_position(array['supporter','empress','founder'], v.plan_id) >= array_position(array['supporter','empress','founder'], c.vip_min_tier))
            when 'purchase' then exists (select from public.prestige_orders o where o.user_id = u.uid and o.edition = c.metadata->>'edition' and o.status = 'paid')
            when 'achievement' then exists (select from public.user_achievements ua join public.achievements ach on ach.id = ua.achievement_id where ua.user_id = u.uid and ach.slug = c.required_achievement_slug and c.id = any(ach.reward_cosmetic_ids))
            else false
          end
        )
      )
    )
)
select coalesce(
  jsonb_object_agg(
    uid,
    jsonb_build_object(
      'previewSeason', public.current_season(),
      'editions', coalesce(
        (
          select jsonb_object_agg(edition, seasons)
          from (
            select edition, jsonb_agg(distinct season order by season) seasons
            from (
              select cc.edition, cc.season
              from public.cultivation_claims cc
              where cc.user_id = u.uid and cc.season > 0
              union
              select cs.edition, s_num
              from public.cultivation_steps cs
              cross join generate_series(1, public.current_season()) as s_num
              where cs.track = 'tier'
                and exists (select 1 from public.user_roles where user_id = u.uid and role = 'admin')
            ) all_seasons
            group by edition
          ) c
        ),
        '{}'
      ),
      'ids', coalesce((select jsonb_agg(id) from access_list x where x.uid = u.uid), '[]'),
      'labels',
        coalesce(
          case
            when exists (select 1 from public.user_roles where user_id = u.uid and role = 'admin') then
              jsonb_build_object(
                '1', coalesce((select label from ranks where user_id = u.uid and place = 1), 'S' || public.current_season() || ' · #1'),
                '2', coalesce((select label from ranks where user_id = u.uid and place = 2), 'S' || public.current_season() || ' · #2'),
                '3', coalesce((select label from ranks where user_id = u.uid and place = 3), 'S' || public.current_season() || ' · #3')
              )
            else (select jsonb_object_agg(place, label) from ranks where user_id = u.uid)
          end,
          '{}'
        )
        || coalesce(
          (
            select jsonb_object_agg(edition, label)
            from (
              select
                cs.edition,
                'S' || coalesce(
                  (select min(cc.season) from public.cultivation_claims cc where cc.user_id = u.uid and cc.edition = cs.edition and cc.displayed and cc.season > 0),
                  (select min(cc.season) from public.cultivation_claims cc where cc.user_id = u.uid and cc.edition = cs.edition and cc.season > 0),
                  public.current_season()
                ) || ' · Tier ' || cs.step as label
              from public.cultivation_steps cs
              where cs.track = 'tier'
                and (
                  exists (select 1 from public.user_roles where user_id = u.uid and role = 'admin')
                  or exists (select 1 from public.cultivation_claims cc where cc.user_id = u.uid and cc.edition = cs.edition and cc.season > 0)
                  or exists (
                    select 1
                    from public.cosmetic_entitlements e
                    join public.cosmetic_catalog cat on cat.id = e.cosmetic_id
                    where e.user_id = u.uid and e.status = 'active' and e.grant_source = 'admin_grant'
                      and (e.expires_at is null or e.expires_at > now())
                      and cat.metadata->>'edition' = cs.edition
                  )
                )
            ) earned
          ),
          '{}'
        )
    )
  ),
  '{}'
)
from unnest(ids) u(uid)
$function$;

revoke all on function public.prestige_access(uuid[]) from public, anon, authenticated;
grant execute on function public.prestige_access(uuid[]) to service_role;

-- 3. Allow Admins to equip ANY active item or badge, and allow gifted users to equip ANY admin_grant item
create or replace function public.save_atelier_equipment(_user_id uuid, _equipment jsonb, _earned text[])
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  _tier text;
  _is_admin boolean;
  _badge_ids text[];
  _title text;
  _access jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('cosmetics:' || _user_id::text));
  select case when is_vip and (vip_expires_at is null or vip_expires_at > now()) then vip_tier end
    into strict _tier from public.profiles where user_id = _user_id for update;
  select exists (
    select 1 from public.user_roles where user_id = _user_id and role = 'admin'
  ) into _is_admin;

  perform public.prestige_award(_user_id);
  _access := public.prestige_access(array[_user_id])->_user_id::text->'ids';
  if _equipment is null then
    return;
  end if;

  _badge_ids := array(select jsonb_array_elements_text(_equipment->'featuredBadgeIds'));
  if cardinality(_badge_ids) > 6 then raise exception 'Badge limit exceeded'; end if;

  if exists (
    with requested(slot, id) as (
      values ('avatar_decoration', _equipment->>'avatarDecorationId'), ('profile_frame', _equipment->>'profileFrameId'),
        ('nameplate', _equipment->>'nameplateId'), ('name_style', _equipment->>'nameStyleId'), ('tag', _equipment->>'tagId'),
        ('title', _equipment->>'titleId'), ('profile_effect', _equipment->>'profileEffectId')
      union all select 'achievement_badge', unnest(_badge_ids)
    ),
    earned as (
      select coalesce(a.slug, u.achievement_type) slug
      from public.user_achievements u
      left join public.achievements a on a.id = u.achievement_id
      where u.user_id = _user_id
    )
    select 1
    from requested r
    left join public.cosmetic_catalog c on c.id = r.id and c.slot = r.slot
    left join public.cosmetic_entitlements e on e.user_id = _user_id and e.cosmetic_id = c.id
    where r.id is not null and not coalesce(
      (r.slot = 'achievement_badge' and c.id is null and (
        _is_admin
        or r.id in (select slug from earned)
      ))
      or (c.is_active and _is_admin)
      or (c.is_active and e.status = 'active' and e.grant_source = 'admin_grant' and (e.expires_at is null or e.expires_at > now()))
      or (c.is_active and c.metadata ? 'edition' and _access ? c.id)
      or (c.is_active and not (c.metadata ? 'edition') and (
        e.status is distinct from 'revoked' and (
          c.eligibility_type = 'default'
          or (e.status = 'active' and e.grant_source <> 'vip' and (e.expires_at is null or e.expires_at > now()))
          or (c.eligibility_type = 'achievement' and c.required_achievement_slug in (select slug from earned))
          or (c.eligibility_type = 'vip' and array_position(array['supporter','empress','founder'], _tier) >=
                array_position(array['supporter','empress','founder'], c.vip_min_tier))
        )
      )), false)
  ) then
    raise exception 'Invalid slot or unavailable entitlement' using errcode = '42501';
  end if;

  insert into public.user_equipped_cosmetics (user_id, avatar_decoration_id, profile_frame_id, nameplate_id,
    name_style_id, tag_id, title_id, profile_effect_id, featured_badge_ids, hide_optional_badges)
  values (_user_id, _equipment->>'avatarDecorationId', _equipment->>'profileFrameId', _equipment->>'nameplateId',
    _equipment->>'nameStyleId', _equipment->>'tagId', _equipment->>'titleId', _equipment->>'profileEffectId',
    _badge_ids, coalesce((_equipment->>'hideOptionalBadges')::boolean, false))
  on conflict (user_id) do update set
    avatar_decoration_id = excluded.avatar_decoration_id,
    profile_frame_id = excluded.profile_frame_id,
    nameplate_id = excluded.nameplate_id,
    name_style_id = excluded.name_style_id,
    tag_id = excluded.tag_id,
    title_id = excluded.title_id,
    profile_effect_id = excluded.profile_effect_id,
    featured_badge_ids = excluded.featured_badge_ids,
    hide_optional_badges = excluded.hide_optional_badges,
    updated_at = now();

  select display_label into _title from public.cosmetic_catalog where id = _equipment->>'titleId';
  update public.profiles
  set reader_settings = coalesce(reader_settings, '{}'::jsonb) || jsonb_build_object('equippedCosmetics', _equipment),
      avatar_frame = _equipment->>'avatarDecorationId',
      reader_title = case
        when reader_title in ('Shadow Monarch','Binge Sovereign','Night Owl','Day-One Reader','Lore Keeper','Scanlation Patron') then reader_title
        else _title end,
      equipped_badge_ids = _badge_ids
  where user_id = _user_id;
end;
$function$;

revoke all on function public.save_atelier_equipment(uuid, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.save_atelier_equipment(uuid, jsonb, text[]) to service_role;

-- 4. Max Level (100 / ∞ UI), Max Tier (6), and All Tiers/Realms Claimed for Admin in cultivation_progress
create or replace function public.cultivation_progress(uid uuid, claim_id text default null, expected_season int default null)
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
  if claim_id is not null then perform pg_advisory_xact_lock(hashtext('cosmetics:' || uid)); end if;
  select * into p from public.earned_progress where user_id = uid;
  if not found then return null; end if;
  is_admin := exists (select from public.user_roles where user_id = uid and role = 'admin');
  qi := case when is_admin then greatest(p.qi, 5000000) else p.qi end;
  lvl := case when is_admin then 100 else public.progress_level(p, rules) end;

  select count(*), count(distinct day_read), count(distinct series_id)
    into ct, dy, series_seen
  from public.verified_reads
  where user_id = uid
    and day_read >= (rules->>'start')::date
    and day_read < (rules->>'end')::date;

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
    if is_admin then
      insert into public.cultivation_claims (user_id, edition, season)
      select uid, s.edition, case when s.track = 'tier' then num else 0 end
      from public.cultivation_steps s
      where s.edition = claim_id and s.track <> 'ancestor'
      on conflict do nothing;
    else
      select * into reward from public.cultivation_steps where edition = claim_id;
      if not found or reward.track = 'ancestor' or expected_season is distinct from num
         or not exists (select from public.prestige_accounts a where a.user_id = uid and not a.excluded and a.confirmed)
         or (select count(*) from public.cosmetic_catalog where metadata->>'edition' = claim_id and is_active) <> 8
         or exists (
           select from public.cosmetic_entitlements e
           join public.cosmetic_catalog c on c.id = e.cosmetic_id
           where e.user_id = uid and e.status = 'revoked' and c.metadata->>'edition' = claim_id
         )
      then return null; end if;
      claim_season := case when reward.track = 'tier' then num else 0 end;
      if reward.track = 'tier' then
        gate := rules->'tiers'->claim_id;
        if gate is null or reward.step <> tier_now + 1 or ct < (gate->>'chapters')::int or dy < (gate->>'days')::int or series_seen < (gate->>'series')::int then
          return null;
        end if;
        tier_now := reward.step;
      elsif lvl < reward.min_level or p.chapters < (rules->>'starterSet')::int then
        return null;
      end if;
      insert into public.cultivation_claims (user_id, edition, season)
      values (uid, claim_id, claim_season)
      on conflict do nothing;
      if not found then return null; end if;
      insert into public.progression_audit (user_id, kind, detail)
      values (uid, 'claim', jsonb_build_object('edition', claim_id, 'season', claim_season, 'version', case when claim_season = 0 then 2 else least(num, 2) end));
    end if;
  end if;

  return jsonb_build_object(
    'rules', rules,
    'total', to_jsonb(p) - 'user_id',
    'series', series_seen,
    'available', (
      select count(*) from public.readable_catalog c
      where not exists (
        select from public.verified_reads r
        where r.user_id = uid and (r.series_id, r.chapter_number) = (c.series_id, c.chapter_number)
      )
    ),
    'season', num,
    'admin', is_admin,
    'qi', qi,
    'level', lvl,
    'chapters', ct,
    'days', dy,
    'tier', tier_now,
    'claimed', case
      when is_admin then coalesce((select jsonb_agg(edition) from public.cultivation_steps), '[]')
      else coalesce((select jsonb_agg(edition) from public.cultivation_claims where user_id = uid and season in (0, num)), '[]')
    end
  );
end $$;

revoke all on function public.cultivation_progress(uuid, text, int) from public, anon, authenticated;
grant execute on function public.cultivation_progress(uuid, text, int) to service_role;

-- 5. Keep sync_progress_cache setting max level 100 & max Qi 5,000,000 on admin profile rows
create or replace function public.sync_progress_cache(uid uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  with derived as (
    select
      case when exists (select 1 from public.user_roles r where r.user_id = uid and r.role = 'admin')
        then greatest(e.qi, 5000000)
        else e.qi
      end as qi,
      case when exists (select 1 from public.user_roles r where r.user_id = uid and r.role = 'admin')
        then 100
        else public.progress_level(e, public.progression_rules(1))
      end as lvl
    from public.earned_progress e
    where e.user_id = uid
  )
  update public.profiles p
  set experience_points = d.qi,
      user_level = d.lvl
  from derived d
  where p.user_id = uid
    and (p.experience_points, p.user_level) is distinct from (d.qi, d.lvl)
$$;

revoke all on function public.sync_progress_cache(uuid) from public, anon, authenticated;
grant execute on function public.sync_progress_cache(uuid) to service_role;

select public.sync_progress_cache(user_id) from public.earned_progress;

-- 6. Allow Admins to claim any Winter ornament without threshold block
create or replace function public.claim_ornament(uid uuid, mission text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  pos int := array_position(array['advent-first-chapter','advent-three-genres','advent-three-day-streak','advent-ten-chapters','advent-series-complete','easter-egg-bell'], mission);
  rules jsonb := public.winter_contract();
  v jsonb;
  stamp timestamptz;
  amount int;
  is_admin boolean := exists (select 1 from public.user_roles where user_id = uid and role = 'admin');
begin
  perform pg_advisory_xact_lock(hashtext('cosmetics:' || uid));
  if pos is null or (not is_admin and (
    not exists (select from public.prestige_events where id = 'winter' and enabled and starts <= now() and ends > now())
    or not exists (select from public.prestige_accounts a join public.profiles p using (user_id) where a.user_id = uid and confirmed and not excluded and not p.is_banned)
  )) then
    return null;
  end if;
  select claimed_at into stamp from public.christmas_event_claims where user_id = uid and event_id = 'winter' and mission_slug = mission;
  if found then return jsonb_build_object('ok', true, 'alreadyClaimed', true, 'claimedAt', stamp); end if;
  if not is_admin then
    v := public.winter_progress(uid);
    amount := case pos
      when 2 then (v->>'distinctGenres')::int
      when 3 then (v->>'winterDays')::int
      when 6 then (select count(distinct mission_slug) from public.christmas_event_claims where user_id = uid and event_id = 'winter' and mission_slug like 'advent-%')
      else (v->>'winterChapters')::int
    end;
    if amount < (rules->'targets'->>(pos - 1))::int or (pos = 5 and (v->>'winterDays')::int < (rules->>'crownDays')::int) then
      return null;
    end if;
  end if;
  insert into public.christmas_event_claims (user_id, event_id, mission_slug, claimed_at)
  values (uid, 'winter', mission, now());
  insert into public.progression_audit (user_id, kind, detail)
  values (uid, 'winter', jsonb_build_object('mission', mission, 'version', rules->'version'));
  return jsonb_build_object('ok', true, 'claimedAt', now(), 'earned', public.prestige_award(uid));
end $$;

revoke all on function public.claim_ornament(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_ornament(uuid, text) to service_role;

notify pgrst, 'reload schema';
commit;
