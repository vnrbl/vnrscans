-- Apply after seasons, followed by cultivation-seed.sql. Only the server may read or claim.
begin;
create table public.cultivation_steps (
  edition text primary key, track text not null check(track in ('realm','tier','ancestor')),
  step int not null check(step>0), chapters int not null, days int not null, min_level int not null,
  unique(track,step)
);
create table public.cultivation_claims (
  user_id uuid references auth.users(id) on delete cascade,
  edition text references public.cultivation_steps, season int not null check(season>=0),
  claimed_at timestamptz not null default now(),
  primary key(user_id,edition,season)
);
alter table public.cultivation_steps enable row level security;
alter table public.cultivation_claims enable row level security;
revoke all on public.cultivation_steps, public.cultivation_claims from public,anon,authenticated;
grant select on public.cultivation_steps to service_role;
grant select,insert on public.cultivation_claims to service_role;

-- Restrict the raw Qi ledger writer to trusted trigger and award functions.
revoke execute on function public._grant_xp(uuid,integer,text,uuid,text,text) from public,anon,authenticated;

create function public.cultivation_progress(uid uuid, claim_id text default null, expected_season int default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  num int:=public.current_season(); is_admin boolean; qi int; lvl int; ct int; dy int;
  tier_now int; reward public.cultivation_steps; claim_season int;
begin
  if claim_id is not null then perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid)); end if;
  select coalesce(p.experience_points,0),exists(select from public.user_roles r where r.user_id=uid and role='admin')
    into qi,is_admin from public.profiles p where p.user_id=uid and not p.is_banned;
  if not found then return null; end if;
  lvl:=case when is_admin then 100 else least(100,1+floor(sqrt(greatest(qi,0))/2)::int) end;
  select count(*),count(distinct (completed_at at time zone 'UTC')::date)
    into ct,dy from public.prestige_reads r join public.chapters c on c.id=r.chapter_id
    where r.user_id=uid and c.status='published'
      and completed_at >= ((date '2026-12-15'+60*(num-1))::timestamp at time zone 'UTC') and completed_at<=now();
  select coalesce(max(step),0) into tier_now from public.cultivation_steps s
    where track='tier' and (is_admin or exists(select from public.cultivation_claims x
      where x.user_id=uid and x.edition=s.edition and x.season=num));
  if claim_id is not null then
    select * into reward from public.cultivation_steps where edition=claim_id;
    if not found or is_admin or reward.track='ancestor' or expected_season is distinct from num
       or exists(select from public.prestige_accounts a where a.user_id=uid and (a.excluded or not a.confirmed))
       or (select count(*) from public.cosmetic_catalog where metadata->>'edition'=claim_id and is_active)<>8
       or exists(select from public.cosmetic_entitlements e join public.cosmetic_catalog c on c.id=e.cosmetic_id
          where e.user_id=uid and e.status='revoked' and c.metadata->>'edition'=claim_id)
    then return null; end if;
    claim_season:=case when reward.track='tier' then num else 0 end;
    if reward.track='tier' then
      if reward.step<>tier_now+1 or ct<reward.chapters or dy<reward.days then return null; end if;
      tier_now:=reward.step;
    elsif lvl<reward.min_level then return null;
    end if;
    insert into public.cultivation_claims(user_id,edition,season) values(uid,claim_id,claim_season)
      on conflict do nothing;
    if not found then return null; end if;
  end if;
  return jsonb_build_object('season',num,'admin',is_admin,'qi',qi,'level',lvl,'chapters',ct,'days',dy,'tier',tier_now,
    'claimed',coalesce((select jsonb_agg(edition) from public.cultivation_claims where user_id=uid and season in (0,num)),'[]'));
end $$;
revoke all on function public.cultivation_progress(uuid,text,int) from public,anon,authenticated;
grant execute on function public.cultivation_progress(uuid,text,int) to service_role;

create or replace function public.prestige_access(ids uuid[]) returns jsonb language sql volatile security invoker set search_path='' as $$
select public.prestige_refresh_distinctions();
select public.refresh_season(public.current_season());
with places as (
  select s.user_id, s.place, case board when 'popular' then 'Top Popular' else 'Top Supporter' end label
  from public.prestige_scores s join public.prestige_boards b on b.id=s.board
  where b.enabled and board in ('popular','supporter') and user_id=any(ids) and place<=3
  union all
  select s.user_id,s.place,'S'||s.season||' '||initcap(s.board)
  from public.season_scores s join public.prestige_boards b on b.id=s.board
  join public.prestige_visible v using(user_id)
  where b.enabled and s.season=public.current_season() and user_id=any(ids) and place<=3
    and case when board='achievements' then v.show_achievements else v.show_statistics end
), ranks as materialized (
  select user_id,place,string_agg(label||' #'||place,' · ' order by label) label
  from places group by user_id,place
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
      exists(select 1 from public.user_roles where user_id = u.uid and role = 'admin')
      or (
        not coalesce(a.excluded, false)
        and e.status is distinct from 'revoked'
        and (
          (e.status = 'active' and e.grant_source = 'admin_grant' and (e.expires_at is null or e.expires_at > now()))
          or (c.metadata->>'path' in ('tier','realm') and exists(
             select from public.cultivation_claims cc where cc.user_id=u.uid and cc.edition=c.metadata->>'edition'
          ))
          or case c.eligibility_type
            when 'rank' then exists(select from ranks where user_id = u.uid and place = (c.metadata->>'rank')::int)
            when 'creator' then exists(select from public.user_roles where user_id = u.uid and role = 'admin')
            when 'vip' then exists(select from public.prestige_paid v where v.user_id = u.uid and array_position(array['supporter','empress','founder'], v.plan_id) >= array_position(array['supporter','empress','founder'], c.vip_min_tier))
            when 'purchase' then exists(select from public.prestige_orders o where o.user_id = u.uid and o.edition = c.metadata->>'edition' and o.status = 'paid')
            when 'achievement' then exists(select from public.user_achievements ua join public.achievements ach on ach.id = ua.achievement_id where ua.user_id = u.uid and ach.slug = c.required_achievement_slug and c.id = any(ach.reward_cosmetic_ids))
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
      'ids', coalesce((select jsonb_agg(id) from access_list x where x.uid = u.uid), '[]'),
      'labels', coalesce((select jsonb_object_agg(place, label) from ranks where user_id = u.uid),'{}')
        || coalesce((select jsonb_object_agg(edition, label) from (
          select cc.edition, 'S'||max(cc.season)||' · Tier '||s.step label
          from public.cultivation_claims cc join public.cultivation_steps s using(edition)
          join public.user_equipped_cosmetics eq on eq.user_id=cc.user_id
          where cc.user_id=u.uid and s.track='tier'
            and ('p-'||cc.edition||'-profile_frame'=eq.profile_frame_id
              or 'p-'||cc.edition||'-profile_effect'=eq.profile_effect_id)
          group by cc.edition,s.step
        ) earned),'{}')
    )
  ),
  '{}'
)
from unnest(ids) u(uid)
$$;

revoke all on function public.prestige_access(uuid[]) from public, anon, authenticated;
grant execute on function public.prestige_access(uuid[]) to service_role;

notify pgrst,'reload schema';
commit;
