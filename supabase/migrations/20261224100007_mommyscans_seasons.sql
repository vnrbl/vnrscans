-- One season lasts 60 UTC days. Preserve all-time snapshots, grants and equipped IDs.
begin;
update public.prestige_events set starts='2026-12-15 00:00+00', ends='2027-01-16 00:00+00', enabled=true
where id='winter';
update public.prestige_products set enabled=false where enabled;
update public.achievements set rule_version=4, is_active=true,
 description='50 new event chapters + 7 event days',
 eligibility_rules='{"event":"winter","eventChapters":50,"eventDays":7}'
where slug='quest-winter-wish' and rule_version<=3;
insert into public.prestige_versions(slug,version,rules)
select slug,rule_version,eligibility_rules from public.achievements where slug='quest-winter-wish'
on conflict do nothing;
update public.cosmetic_catalog set unlock_hint='50 new event chapters + 7 event days'
where required_achievement_slug='quest-winter-wish';
update public.cosmetic_catalog set collection='MommyScans Creator',
 name=replace(name,'VNRScans','MommyScans'), description='Monogram inlay · MommyScans Creator collection',
 display_label=case slot when 'tag' then 'MommyScans' when 'title' then 'MommyScans Creator' else display_label end
where metadata->>'edition'='vnrscans-creator';
update public.achievements set description=replace(description,'VNRScans','MommyScans')
where description like '%VNRScans%';
update public.cosmetic_catalog set unlock_hint='While ranked #'||(metadata->>'rank')||' on a current season leaderboard or a qualifying live board'
where eligibility_type='rank';

create table public.season_snapshots(season int primary key check(season>0), refreshed timestamptz not null);
create table public.season_scores(
 season int references public.season_snapshots, board text references public.prestige_boards,
 user_id uuid references public.prestige_accounts on delete cascade,
 score bigint not null, place integer not null,
 primary key(season,board,user_id), unique(season,board,place)
);
alter table public.season_snapshots enable row level security;
alter table public.season_scores enable row level security;
revoke all on public.season_snapshots,public.season_scores from public,anon,authenticated;
grant select,insert,update,delete on public.season_snapshots,public.season_scores to service_role;

create function public.current_season() returns integer language sql stable security invoker set search_path='' as $$
 select greatest(1,1+((now() at time zone 'UTC')::date-date '2026-12-15')/60)
$$;
create function public.refresh_season(num int) returns void language plpgsql security invoker set search_path='' as $$
declare
 start_at timestamptz := (date '2026-12-15'+60*(num-1))::timestamp at time zone 'UTC';
 end_at timestamptz := start_at + interval '1440 hours';
begin
 if num is null or num<1 or num>public.current_season() then raise exception 'Invalid season'; end if;
 if exists(select from public.season_snapshots where season=num and
    (refreshed>=end_at or refreshed>now()-interval '5 minutes' and now()<end_at)) then return; end if;
 perform pg_advisory_xact_lock(hashtext('season-scores'),num);
 if exists(select from public.season_snapshots where season=num and
    (refreshed>=end_at or refreshed>now()-interval '5 minutes' and now()<end_at)) then return; end if;
 insert into public.season_snapshots values(num,now()) on conflict(season) do update set refreshed=excluded.refreshed;
 delete from public.season_scores where season=num;
 insert into public.season_scores(season,board,user_id,score,place)
 with progress as (
   select r.user_id,c.series_id,count(*) ct from public.prestige_reads r
   join public.chapters c on c.id=r.chapter_id
   where c.status='published' and r.completed_at>=start_at and r.completed_at<end_at and r.completed_at<=now()
   group by r.user_id,c.series_id
 ), candidates as (
   select 'readers' board,user_id,sum(ct)::bigint score from progress group by user_id
   union all
   select 'completionists',user_id,count(*) from progress
   join (select series_id,count(*) total from public.chapters where status='published' group by series_id) sizes using(series_id)
   where ct=total group by user_id
   union all
   select 'achievements',user_id,count(distinct achievement_id) from public.user_achievements
   where unlocked_at>=start_at and unlocked_at<end_at and unlocked_at<=now() group by user_id
 )
 select num,board,user_id,score,row_number() over(partition by board order by score desc,joined,user_id)
 from candidates join public.prestige_visible using(user_id)
 where score>0 and case when board='achievements' then show_achievements else show_statistics end;
end $$;

create function public.season_board(num int,category text,offset_rows int,viewer uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
begin
 if num<1 or num>public.current_season() or category not in ('readers','achievements','completionists')
    or not exists(select from public.prestige_boards where id=category and enabled) then return null; end if;
 perform public.refresh_season(num);
 return (with visible as (
   select place,score,user_id,username,display_name,avatar_url
   from public.season_scores join public.prestige_visible using(user_id)
   where season=num and board=category and case when category='achievements' then show_achievements else show_statistics end
 ), page as (select * from visible order by place offset offset_rows limit 26)
 select jsonb_build_object('categories',(select jsonb_agg(id order by case id when 'readers' then 0 else 1 end,id)
   from public.prestige_boards where enabled and id in ('readers','achievements','completionists')),
   'updated',refreshed,'mine',(select place from visible where user_id=viewer),
   'rows',coalesce((select jsonb_agg(page order by place) from page),'[]'))
 from public.season_snapshots where season=num);
end $$;
revoke all on function public.current_season(),public.refresh_season(int),public.season_board(int,text,int,uuid) from public,anon,authenticated;
grant execute on function public.current_season(),public.refresh_season(int),public.season_board(int,text,int,uuid) to service_role;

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
      'labels', (select jsonb_object_agg(place, label) from ranks where user_id = u.uid)
    )
  ),
  '{}'
)
from unnest(ids) u(uid)
$$;

revoke all on function public.prestige_access(uuid[]) from public, anon, authenticated;
grant execute on function public.prestige_access(uuid[]) to service_role;
-- Both the tree and the public winter standings use the same verified event reads.
create view public.winter_reads with(security_invoker=true) as
 select r.user_id,c.series_id,(r.completed_at at time zone 'UTC')::date day_read
 from public.prestige_reads r join public.chapters c on c.id=r.chapter_id
 join public.prestige_events e on e.id='winter'
 where c.status='published' and r.completed_at>=e.starts and r.completed_at<e.ends and r.completed_at<=now();
revoke all on public.winter_reads from public,anon,authenticated;
grant select on public.winter_reads to service_role;

create function public.winter_progress(uid uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 with reads as materialized (select * from public.winter_reads where user_id=uid),
 per_series as (select series_id,count(*) ct from reads group by series_id)
 select jsonb_build_object('winterChapters',count(*),'winterDays',count(distinct day_read),
  'distinctGenres',(select count(distinct genre_id) from per_series join public.series_genres using(series_id)),
  'completedSeries',(select count(*) from per_series s where ct=(select count(*) from public.chapters c where c.series_id=s.series_id and c.status='published')),
  'totalVerifiedChapters',(select count(*) from public.prestige_reads where user_id=uid))
 from reads
$$;
create function public.winter_leaders() returns jsonb language sql stable security invoker set search_path='' as $$
 with totals as (select user_id,count(*) chapters from public.winter_reads group by user_id),
 ornaments as (select user_id,count(*) lit from public.christmas_event_claims where event_id='winter' group by user_id),
 leaders as (
 select row_number() over(order by chapters desc,coalesce(lit,0) desc,joined,user_id) place,
 user_id "userId",username,coalesce(nullif(display_name,''),username,'Reader') "displayName",
 avatar_url "avatarUrl",chapters "winterChapters",coalesce(lit,0) "ornamentsLit"
 from totals join public.prestige_visible using(user_id) left join ornaments using(user_id)
 where show_statistics order by place limit 20)
 select coalesce(jsonb_agg(leaders order by place),'[]') from leaders
$$;
revoke all on function public.winter_progress(uuid),public.winter_leaders() from public,anon,authenticated;
grant execute on function public.winter_progress(uuid),public.winter_leaders() to service_role;

notify pgrst,'reload schema';
commit;
