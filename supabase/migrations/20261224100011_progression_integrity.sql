-- Staging first. No deletion of claims, history, equipment or earned items.
begin;
set local lock_timeout='5s';
create table public.progression_audit(
 id bigint generated always as identity primary key,
 user_id uuid references auth.users on delete set null, kind text not null,
 detail jsonb not null, occurred_at timestamptz not null default now());
create index progression_audit_user on public.progression_audit(user_id,occurred_at desc);
alter table public.progression_audit enable row level security;
revoke all on public.progression_audit from public,anon,authenticated;
grant select,insert on public.progression_audit to service_role;

-- Canonical identity is independent of scan group or translation. Persist at credit.
alter table public.prestige_reads add column series_key uuid references public.series,
 add column number_key numeric, add column evidence text not null default 'checkpoint'
 check(evidence in ('checkpoint','review','legacy','duplicate'));
with old as (
 select r.user_id,r.chapter_id,r.completed_at,c.series_id,c.chapter_number,
 exists(select from public.reading_history h where h.user_id=r.user_id and h.chapter_id=r.chapter_id
    and h.updated_at=r.completed_at) as copied
 from public.prestige_reads r join public.chapters c on c.id=r.chapter_id
), classified as (
 select *,row_number() over(partition by user_id,series_id,chapter_number order by copied,completed_at,chapter_id) n from old
)
update public.prestige_reads r set series_key=v.series_id,number_key=v.chapter_number,
 evidence=case when v.copied then 'legacy' when v.n>1 then 'duplicate' else 'checkpoint' end
from classified v where v.user_id=r.user_id and v.chapter_id=r.chapter_id;
insert into public.progression_audit(user_id,kind,detail)
 select user_id,'review.'||evidence,to_jsonb(r)-'user_id' from public.prestige_reads r where evidence<>'checkpoint';
alter table public.prestige_reads alter column series_key set not null,alter column number_key set not null;
create unique index verified_chapter_once on public.prestige_reads(user_id,series_key,number_key)
 where evidence in ('checkpoint','review');
create index progression_period on public.prestige_reads(completed_at,user_id) include(series_key,number_key);
create index if not exists progression_achievements on public.user_achievements(unlocked_at,user_id);
create index if not exists progression_xp on public.xp_transactions(user_id,created_at);
create or replace view public.verified_reads with (security_invoker=true) as
 select r.user_id,r.chapter_id,r.series_key series_id,r.number_key chapter_number,r.completed_at,
 (r.completed_at at time zone 'UTC')::date day_read
 from public.prestige_reads r where evidence in ('checkpoint','review') and completed_at<=now();

create view public.readable_catalog with(security_invoker=true) as
 select distinct c.series_id,c.chapter_number from public.chapters c join public.series s on s.id=c.series_id
 where c.status='published' and (c.scheduled_at is null or c.scheduled_at<=now()) and not coalesce(s.is_hidden,false) and c.chapter_number is not null
 and (length(trim(coalesce(c.novel_content,'')))>0 or exists(select from public.chapter_pages where chapter_id=c.id));
-- Freeze which episodes constituted a completed series at first qualification.
create table public.series_finishes(
 user_id uuid references public.prestige_accounts on delete cascade,series_id uuid references public.series,
 version int not null default 1,episodes numeric[] not null,completed_at timestamptz not null,
 started_at timestamptz not null, primary key(user_id,series_id));
create index if not exists prestige_reads_series_fk_idx on public.prestige_reads(series_key);
create index if not exists series_finishes_series_fk_idx on public.series_finishes(series_id);
alter table public.series_finishes enable row level security;
revoke all on public.series_finishes from public,anon,authenticated;
grant select,insert on public.series_finishes to service_role;
create function public.freeze_finish(uid uuid,sid uuid) returns void language sql security invoker set search_path='' as $$
 insert into public.series_finishes(user_id,series_id,episodes,completed_at,started_at)
 select uid,sid,array_agg(c.chapter_number order by c.chapter_number),max(r.completed_at),min(r.completed_at)
 from public.readable_catalog c join public.series s on s.id=c.series_id
 left join public.verified_reads r on r.series_id=c.series_id and r.chapter_number=c.chapter_number and r.user_id=uid
 where c.series_id=sid and s.status='completed' group by c.series_id having count(*)=count(r.chapter_id)
 on conflict do nothing
$$;
select public.freeze_finish(user_id,series_id) from (select distinct user_id,series_id from public.verified_reads) x;

-- Version 2 is forward-only. No edit to S1 or current event contracts.
create function public.podium_rules() returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('chapters',100,'days',14,'series',4,'supporter',30,'popular',25)
$$;
create function public.progression_rules(num int) returns jsonb language sql stable security invoker set search_path='' as $$
 with anchors(lv,chapters,series,finales,awards,tenure) as (values
 (1,0,0,0,0,0),(11,1000,4,0,2,7),(21,2500,6,1,4,14),(31,5000,8,1,6,30),
 (41,10000,10,2,8,60),(51,20000,12,2,10,90),(61,30000,14,3,12,120),
 (71,40000,16,3,14,180),(81,60000,18,4,16,270),(91,80000,20,4,18,365),
 (100,100000,20,4,20,450)),
 ranges as (select *,lead(lv) over(order by lv) hi,lead(chapters) over(order by lv) next from anchors),
 steps as (select i,series,finales,awards,tenure,chapters+coalesce(ceil((next-chapters)*power((i-lv)::numeric/(hi-lv),1.35)),0)::int n
 from ranges cross join lateral generate_series(lv,coalesce(hi-1,lv)) i),
 tiers as (select s.edition,case when num=1 then s.chapters else t.ch end ch,
 case when num=1 then s.days else t.dy end dy,case when num=1 then 0 else t.diversity end diversity
 from public.cultivation_steps s join (values (1,20,3,0),(2,50,7,0),(3,100,14,0),(4,175,22,4),(5,260,34,6),(6,350,45,8)) t(n,ch,dy,diversity)
 on t.n=s.step where track='tier')
 select jsonb_build_object('version',2,'season',num,'seasonVersion',least(2,num),
 'start',date '2026-12-15'+60*(num-1),'end',date '2026-12-15'+60*num,
 'starterSet',500,'chapterQi',50,'socialDaily',100,'socialMax',5000,
 'tiers',(select jsonb_object_agg(edition,jsonb_build_object('chapters',ch,'days',dy,'series',diversity)) from tiers),
 'levels',(select jsonb_agg(jsonb_build_object('level',i,'chapters',n,'qi',n*50,'series',series,'finales',finales,'awards',awards,'tenure',tenure) order by i) from steps),
 'podium',public.podium_rules())
$$;

-- Social payments require a surviving source. Deletion/moderation reverses its value.
-- Use only the first reference per user and action regardless of later toggles.
create view public.social_qi with(security_invoker=true) as
 with eligible as (
 select x.user_id,(x.created_at at time zone 'UTC')::date d,
 case x.source when 'follow_series' then 15 when 'rate_series' then 50 else 25 end amount
 from public.xp_transactions x where x.created_at<=now() and x.reference_id is not null and (
 (x.source='follow_series' and exists(select from public.user_library l where l.user_id=x.user_id and l.series_id=x.reference_id))
 or (x.source='rate_series' and exists(select from public.ratings t join public.verified_reads r using(user_id,series_id)
    where t.user_id=x.user_id and t.series_id=x.reference_id))
 or (x.source='comment' and exists(select from public.comments c where c.user_id=x.user_id and not c.is_hidden
    and coalesce(c.chapter_id,c.series_id)=x.reference_id and length(trim(c.content))>=40
    and exists(select from public.verified_reads r where r.user_id=c.user_id and r.series_id=c.series_id)
    and not exists(select from public.comments z where z.user_id=c.user_id and lower(trim(z.content))=lower(trim(c.content)) and z.created_at<c.created_at)))
 )), daily as (select user_id,d,least(100,sum(amount)) earned from eligible group by user_id,d)
 select user_id,least(5000,sum(earned))::int qi from daily group by user_id;

create view public.achievement_points with(security_invoker=true) as
 select u.user_id,u.unlocked_at,u.achievement_id,case a.rarity when 'limited' then 12 when 'divine' then 30 when 'mythic' then 20 when 'legendary' then 12
 when 'epic' then 8 when 'rare' then 5 when 'uncommon' then 3 else 1 end points
 from public.user_achievements u join public.achievements a on a.id=u.achievement_id
 where not a.is_legacy and a.catalog_status='active_catalog' and a.eligibility_rules<>'{}'::jsonb and u.unlocked_at<=now()
 and not exists(select from public.progression_audit d where d.user_id=u.user_id and d.kind='review.award' and d.detail->>'achievement'=a.slug);

create view public.earned_progress with(security_invoker=true) as
 with r as (select user_id,count(*) chapters,count(distinct series_id) diversity,count(distinct day_read) days from public.verified_reads group by user_id),
 a as (select user_id,count(distinct achievement_id) awards from public.achievement_points group by user_id),
 f as (select user_id,count(*) finales from public.series_finishes where cardinality(episodes)>=20 group by user_id)
 select p.user_id,coalesce(r.chapters,0)::int chapters,coalesce(r.days,0)::int days,
 coalesce(r.diversity,0)::int diversity,coalesce(f.finales,0)::int finales,coalesce(a.awards,0)::int awards,
 greatest(0,(now() at time zone 'UTC')::date-(p.created_at at time zone 'UTC')::date) tenure,
 (coalesce(r.chapters,0)*50+coalesce(s.qi,0))::int qi
 from public.profiles p left join r using(user_id) left join a using(user_id) left join f using(user_id) left join public.social_qi s using(user_id)
 where not p.is_banned;
create function public.progress_level(p public.earned_progress,rules jsonb) returns int language sql immutable as $$
 select max(level) from jsonb_to_recordset(rules->'levels') l(level int,qi int,chapters int,series int,awards int,finales int,tenure int)
 where p.qi>=l.qi and p.chapters>=l.chapters and p.diversity>=l.series and p.awards>=l.awards and p.finales>=l.finales and p.tenure>=l.tenure
$$;
create or replace view public.winter_reads with(security_invoker=true) as
 select r.user_id,r.series_id,r.day_read from public.verified_reads r join public.prestige_events e on e.id='winter'
 where r.completed_at>=e.starts and r.completed_at<e.ends;


-- Use the same half-open season boundary in the reader and in settlement tests.
create function public.season_at(instant timestamptz) returns int language sql immutable set search_path='' as $$
 select greatest(1,1+((instant at time zone 'UTC')::date-date '2026-12-15')/60)
$$;
create or replace function public.current_season() returns int language sql stable set search_path='' as $$
 select public.season_at(now())
$$;
revoke all on function public.season_at(timestamptz) from public,anon,authenticated;
grant execute on function public.season_at(timestamptz) to service_role;

-- Existing public RPC retains its shape. Hidden statistics must not be returned.
create or replace function public.get_public_profile_stats(_profile_user_id uuid)
returns table(chapters_read bigint,series_followed bigint,achievements_unlocked bigint,
 show_reading_history boolean,show_achievements boolean,show_statistics boolean)
language sql stable security definer set search_path='' as $$
 select case when p.show_statistics or p.user_id=(select auth.uid()) then
  (select count(*) from public.verified_reads r where r.user_id=p.user_id) end,
 case when p.show_reading_history or p.user_id=(select auth.uid()) then
  (select count(distinct l.series_id) from public.user_library l where l.user_id=p.user_id) end,
 case when p.show_achievements or p.user_id=(select auth.uid()) then
  (select count(*) from public.achievement_points a where a.user_id=p.user_id) end,
 p.show_reading_history,p.show_achievements,p.show_statistics
 from public.profiles p where p.user_id=_profile_user_id and not p.is_banned and
 (p.profile_visibility='public' or p.user_id=(select auth.uid()))
$$;
create or replace function public.prestige_stats(uid uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 with reads as materialized (
  select chapter_id,series_id,completed_at from public.verified_reads where user_id=uid
 ), series_seen as materialized (select series_id,count(*) ct from reads group by series_id),
 totals as (select count(*) chapters,count(distinct series_id) series,count(distinct (completed_at at time zone 'UTC')::date) days from reads)
 select jsonb_build_object('eligibleAwards',(select count(*) from public.achievement_points where user_id=uid),'achievementScore',(select coalesce(sum(points),0) from public.achievement_points where user_id=uid),'uniqueChapters',chapters,'uniqueSeries',series,'distinctActiveDays',days,
  'accountAgeDays',coalesce((select greatest(0,floor(extract(epoch from now()-joined)/86400)) from public.prestige_accounts where user_id=uid),0),
  'distinctGenres',(select count(distinct genre_id) from public.series_genres join series_seen using(series_id)),
  'completedSeries',(select count(*) from public.series_finishes where user_id=uid),
  'contributions',(select count(distinct lower(trim(q.title))) from public.series_requests q join public.prestige_review v on v.source_id=q.id and v.kind='contribution'
    where v.approved and q.requested_by=uid and q.reviewed_by<>uid and q.status='approved' and q.reviewed_at is not null and v.reviewer<>uid),
  'events',(select jsonb_object_agg(id,jsonb_build_object('eventChapters',ct,'eventDays',days_read,'active',enabled and now()>=starts and now()<ends))
   from public.prestige_events cross join lateral (select count(*) ct,count(distinct (completed_at at time zone 'UTC')::date) days_read from reads where enabled and completed_at>=starts and completed_at<ends) a),
  'capacity',jsonb_build_object('uniqueChapters',(select count(*) from public.readable_catalog),
    'completedSeries',(select count(distinct c.series_id) from public.readable_catalog c join public.series s on s.id=c.series_id where s.status='completed'),'distinctGenres',(select count(distinct g.genre_id) from public.series_genres g join public.readable_catalog c using(series_id))),
  'dataAvailable',true,'snapshotAt',now(),'uniqueRatingsGiven',(select count(distinct t.series_id) from public.ratings t join series_seen using(series_id) where t.user_id=uid),'momentsWithLikes',(select count(distinct m.id) from public.moments m join public.moment_likes l on m.id=l.moment_id
    join public.prestige_review v on v.kind='engagement' and v.source_id=l.id and v.approved
    join public.prestige_accounts e on e.user_id=l.user_id and e.confirmed and not e.excluded
    where m.visibility='public' and m.user_id=uid and l.user_id<>uid and v.reviewer not in (uid,l.user_id)),'legacyStreakDays',0)
 from totals
$$;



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
  where u.user_id = uid and c.is_active and not exists(select from public.progression_audit d where d.kind='review.award' and d.user_id=uid and d.detail->>'achievement'=a.slug)
  on conflict do nothing;

  if cardinality(earned)>0 then perform public.sync_progress_cache(uid);end if;
  return earned;
end $$;

revoke all on function public.prestige_award(uuid) from public, anon, authenticated;
grant execute on function public.prestige_award(uuid) to service_role;



create or replace function public.winter_progress(uid uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 with reads as materialized (select * from public.winter_reads where user_id=uid),
 per_series as (select series_id,count(*) ct from reads group by series_id)
 select jsonb_build_object('winterChapters',count(*),'winterDays',count(distinct day_read),
  'distinctGenres',(select count(distinct genre_id) from per_series join public.series_genres using(series_id)),
  'completedSeries',(select count(*) from public.series_finishes f join public.prestige_events e on e.id='winter' where f.user_id=uid and f.started_at>=e.starts and f.completed_at<e.ends),
  'totalVerifiedChapters',(select count(*) from public.verified_reads where user_id=uid))
 from reads
$$;
create or replace function public.winter_leaders() returns jsonb language sql stable security invoker set search_path='' as $$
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


create or replace function public.cultivation_progress(uid uuid, claim_id text default null, expected_season int default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  num int:=public.current_season(); is_admin boolean; qi int; lvl int; ct int; dy int;
  tier_now int; reward public.cultivation_steps; claim_season int; p public.earned_progress; rules jsonb:=public.progression_rules(num); gate jsonb; series_seen int;
begin
  if claim_id is not null then perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid)); end if;
  select * into p from public.earned_progress where user_id=uid;
  if not found then return null; end if;
  is_admin:=exists(select from public.user_roles where user_id=uid and role='admin');
  qi:=p.qi;
  lvl:=public.progress_level(p,rules);
  select count(*),count(distinct day_read),count(distinct series_id)
    into ct,dy,series_seen from public.verified_reads where user_id=uid and day_read>=(rules->>'start')::date and day_read<(rules->>'end')::date;
  select coalesce(max(step),0) into tier_now from public.cultivation_steps s
    where track='tier' and (exists(select from public.cultivation_claims x
      where x.user_id=uid and x.edition=s.edition and x.season=num));
  if claim_id is not null then
    select * into reward from public.cultivation_steps where edition=claim_id;
    if not found or reward.track='ancestor' or expected_season is distinct from num
       or not exists(select from public.prestige_accounts a where a.user_id=uid and not a.excluded and a.confirmed)
       or (select count(*) from public.cosmetic_catalog where metadata->>'edition'=claim_id and is_active)<>8
       or exists(select from public.cosmetic_entitlements e join public.cosmetic_catalog c on c.id=e.cosmetic_id
          where e.user_id=uid and e.status='revoked' and c.metadata->>'edition'=claim_id)
    then return null; end if;
    claim_season:=case when reward.track='tier' then num else 0 end;
    if reward.track='tier' then
      gate:=rules->'tiers'->claim_id;
      if gate is null or reward.step<>tier_now+1 or ct<(gate->>'chapters')::int or dy<(gate->>'days')::int or series_seen<(gate->>'series')::int then return null; end if;
      tier_now:=reward.step;
    elsif lvl<reward.min_level or p.chapters<(rules->>'starterSet')::int then return null;
    end if;
    insert into public.cultivation_claims(user_id,edition,season) values(uid,claim_id,claim_season)
      on conflict do nothing;
    if not found then return null; end if;
    insert into public.progression_audit(user_id,kind,detail) values(uid,'claim',jsonb_build_object('edition',claim_id,'season',claim_season,'version',case when claim_season=0 then 2 else least(num,2) end));
  end if;
  return jsonb_build_object('rules',rules,'total',to_jsonb(p)-'user_id','series',series_seen,'available',(select count(*) from public.readable_catalog c where not exists(select from public.verified_reads r where r.user_id=uid and (r.series_id,r.chapter_number)=(c.series_id,c.chapter_number))),'season',num,'admin',is_admin,'qi',qi,'level',lvl,'chapters',ct,'days',dy,'tier',tier_now,
    'claimed',coalesce((select jsonb_agg(edition) from public.cultivation_claims where user_id=uid and season in (0,num)),'[]'));
end $$;


-- Use existing snapshots and retain one prior position, avoiding duplicate rank ledgers.
insert into public.prestige_boards(id,enabled) values('cultivation',true),('winter',true)
 on conflict(id) do update set enabled=excluded.enabled;
update public.prestige_boards set enabled=true,valid_until=null where id in ('popular','supporter');
alter table public.prestige_scores add column previous_place int,add column qualified boolean not null default false;
alter table public.season_scores add column previous_place int,add column qualified boolean not null default false;


-- Flag only awards dependent on disputed evidence. Retain ownership for human review.
insert into public.progression_audit(user_id,kind,detail)
 select u.user_id,'review.award',jsonb_build_object('achievement',a.slug,'at',u.unlocked_at)
 from public.user_achievements u join public.achievements a on a.id=u.achievement_id
 where exists(select from public.prestige_reads r where r.user_id=u.user_id and r.evidence='legacy')
 and exists(select from jsonb_each_text(a.eligibility_rules-'event') k
 where k.key in ('uniqueChapters','uniqueSeries','distinctGenres','distinctActiveDays','completedSeries')
 and (public.prestige_stats(u.user_id)->>k.key)::int<k.value::int);

create function public.ranking_candidates(num int) returns table(board text,user_id uuid,score bigint,place int,qualified boolean)
language sql stable security invoker set search_path='' as $$
 with rules as materialized (select public.progression_rules(greatest(num,1)) j),
 interval_utc as (select case when num=0 then '-infinity'::timestamptz else ((j->>'start')::timestamp at time zone 'UTC') end lo,
 case when num=0 then 'infinity'::timestamptz else ((j->>'end')::timestamp at time zone 'UTC') end hi,j from rules),
 reads as materialized (select r.user_id,count(*) chapters,count(distinct r.series_id) diversity,count(distinct r.day_read) days
 from public.verified_reads r cross join interval_utc where r.completed_at>=lo and r.completed_at<hi group by r.user_id),
 candidates as (
 select 'readers' cat,user_id,chapters val,0 lvl from reads
 union all select 'completionists',user_id,count(*),0 from public.series_finishes cross join interval_utc
 where started_at>=lo and completed_at<hi group by user_id
 union all select 'achievements',user_id,sum(points),0 from public.achievement_points cross join interval_utc
 where unlocked_at>=lo and unlocked_at<hi group by user_id
 union all select 'winter',user_id,count(*),0 from public.winter_reads where num=0 group by user_id
 union all select 'cultivation',p.user_id,p.qi,public.progress_level(p,j) from public.earned_progress p cross join rules where num=0),
 ranked as (
 select cat,c.user_id,val,row_number() over(partition by cat order by lvl desc,val desc,v.joined,c.user_id)::int pos,
 num>0 and r.chapters>=(j#>>'{podium,chapters}')::int and r.days>=(j#>>'{podium,days}')::int and r.diversity>=(j#>>'{podium,series}')::int eligible
 from candidates c join public.prestige_visible v using(user_id) left join reads r using(user_id)
 join public.prestige_boards b on b.id=c.cat cross join rules
 where b.enabled and val>0 and case when cat='achievements' then v.show_achievements else v.show_statistics end)
 select cat,user_id,val,pos,coalesce(eligible and pos<=3,false) from ranked
$$;

create or replace function public.refresh_season(num int) returns void language plpgsql security invoker set search_path='' as $$
declare stamp timestamptz; ends timestamptz:=(date '2026-12-15'+60*num)::timestamp at time zone 'UTC';
begin
 if num is null or num<1 or num>public.current_season() then raise exception 'Invalid season'; end if;
 select refreshed into stamp from public.season_snapshots where season=num;
 if stamp>=ends or (now()<ends and stamp>now()-interval '2 minutes') then return; end if;
 perform pg_advisory_xact_lock(hashtext('season-scores'),num);
 select refreshed into stamp from public.season_snapshots where season=num;
 if stamp>=ends or (now()<ends and stamp>now()-interval '2 minutes') then return; end if;
 insert into public.season_snapshots values(num,now()) on conflict(season) do update set refreshed=excluded.refreshed;
 with prior as (delete from public.season_scores where season=num returning board,user_id,place)
 insert into public.season_scores(season,board,user_id,score,place,qualified,previous_place)
 select num,r.board,r.user_id,r.score,r.place,r.qualified,p.place from public.ranking_candidates(num) r left join prior p using(board,user_id);
end $$;

create or replace function public.prestige_refresh() returns void language plpgsql security invoker set search_path='' as $$
begin
 if exists(select from public.prestige_boards where id='readers' and refreshed>now()-interval '2 minutes') then return;end if;
 perform pg_advisory_xact_lock(hashtext('season-scores'),0);
 if exists(select from public.prestige_boards where id='readers' and refreshed>now()-interval '2 minutes') then return;end if;
 with prior as (delete from public.prestige_scores where board not in ('supporter','popular') returning board,user_id,place)
 insert into public.prestige_scores(board,user_id,score,place,qualified,previous_place)
 select r.board,r.user_id,r.score,r.place,r.qualified,p.place from public.ranking_candidates(0) r left join prior p using(board,user_id);
 update public.prestige_boards set refreshed=now() where id not in ('supporter','popular');
end $$;

create or replace view public.prestige_distinctions with(security_invoker=true) as
 with votes as (
 select distinct m.user_id,l.user_id voter
 from public.prestige_review v join public.moment_likes l on l.id=v.source_id join public.moments m on m.id=l.moment_id
 join public.prestige_accounts a on a.user_id=l.user_id join public.profiles p on p.user_id=a.user_id
 where v.kind='engagement' and v.approved and v.reviewer not in (m.user_id,l.user_id)
 and m.user_id<>l.user_id and m.visibility='public' and not a.excluded and a.confirmed and not p.is_banned
 and a.joined<=v.reviewed_at-interval '90 days' and
 (select count(distinct (completed_at at time zone 'UTC')::date) from public.verified_reads where user_id=a.user_id and completed_at<=v.reviewed_at)>=15
 ), scores as (
 select 'popular' board,user_id,count(*) score from votes group by user_id
 union all select 'supporter',user_id,greatest(1,floor(extract(epoch from now()-min(paid_at))/86400)::bigint+1) from public.prestige_paid where paid_at<=now() group by user_id
 )
 select s.*,row_number() over(partition by s.board order by s.score desc,p.joined,s.user_id) place
 from scores s join public.prestige_visible p using(user_id) join public.prestige_boards b on b.id=s.board
 where b.enabled and p.show_statistics;


create or replace function public.prestige_refresh_distinctions() returns void language plpgsql security invoker set search_path='' as $$
declare deadline timestamptz;
begin
 if not exists(select from public.prestige_boards where id in ('popular','supporter') and enabled and (valid_until is null or valid_until<=now())) then return; end if;
 perform 1 from public.prestige_boards where id in ('supporter','popular') order by id for update;
 if not exists(select from public.prestige_boards where id in ('popular','supporter') and enabled and (valid_until is null or valid_until<=now())) then return; end if;
 select least(now()+interval '5 minutes',min(v.expires_at),min(p.vip_expires_at),
   min(v.paid_at+(floor(extract(epoch from now()-v.paid_at)/86400)+1)*interval '24 hours'))
 into deadline from public.prestige_paid v join public.profiles p using(user_id);
 with prior as (delete from public.prestige_scores where board in ('popular','supporter') returning board,user_id,place)
 insert into public.prestige_scores(board,user_id,score,place,qualified,previous_place)
 select r.board,r.user_id,r.score,r.place,r.place<=3 and r.score>=(public.podium_rules()->>r.board)::int,p.place
 from public.prestige_distinctions r left join prior p using(board,user_id);
 update public.prestige_boards set refreshed=now(),valid_until=deadline where id in ('popular','supporter') and enabled;
end $$;



CREATE OR REPLACE FUNCTION public._grant_xp(_user_id uuid, _amount integer, _source text, _reference_id uuid DEFAULT NULL::uuid, _reference_type text DEFAULT NULL::text, _description text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_inserted boolean;
begin
  if _reference_id is null or _amount<=0 then return 0; end if;
  -- Insert into ledger using partial unique index conflict target (NOT ON CONSTRAINT)
  insert into public.xp_transactions (user_id, amount, source, reference_id, reference_type, description)
  values (_user_id, _amount, _source, _reference_id, _reference_type, _description)
  on conflict (user_id, source, reference_id) where reference_id is not null do nothing
  returning true into v_inserted;

  if not coalesce(v_inserted, false) then
    return 0;
  end if;

  return _amount;
end;
$function$;

CREATE OR REPLACE FUNCTION public.credit_verified_chapter(uid uuid, chapter uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare ch public.chapters; delta int:=0;
begin
  select * into strict ch from public.chapters where id=chapter;
  if ch.status<>'published' or not exists(select from public.verified_reads where user_id=uid and chapter_id=chapter) then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid));
  if not exists (
    select from public.xp_transactions x join public.chapters c on c.id=x.reference_id
    where x.user_id=uid and x.source='chapter_complete'
      and c.series_id=ch.series_id and c.chapter_number=ch.chapter_number
  ) then
    delta:=public._grant_xp(uid,50,'chapter_complete',chapter,'chapter',
      'Finished chapter '||ch.chapter_number||' of '||(select title from public.series where id=ch.series_id));
  end if;
  update public.reading_history h set xp_awarded=true from public.chapters c
  where h.user_id=uid and h.chapter_id=c.id and c.series_id=ch.series_id and c.chapter_number=ch.chapter_number and not h.xp_awarded;
  return delta;
end $function$;

CREATE OR REPLACE FUNCTION public.award_chapter_completion_xp(_chapter_id uuid)
 RETURNS TABLE(xp_gained integer, source text, description text, total_xp integer, new_level integer, leveled_up boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare uid uuid:=auth.uid(); ch public.chapters;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  select * into strict ch from public.chapters where id=_chapter_id and status='published';
  insert into public.reading_history(user_id,series_id,chapter_id,progress,xp_awarded,updated_at)
  select uid,ch.series_id,c.id,100,
    exists(select from public.verified_reads where user_id=uid and chapter_id=_chapter_id),now()
  from public.chapters c where c.series_id=ch.series_id and c.chapter_number=ch.chapter_number and c.status='published'
  on conflict(user_id,chapter_id) do update set progress=100,updated_at=now(),
    xp_awarded=public.reading_history.xp_awarded or excluded.xp_awarded;
  return;
end $function$;


-- A preference selects one immutable claim for each edition, across all eight slots.
alter table public.cultivation_claims add column displayed boolean not null default false;
create unique index displayed_season_per_edition on public.cultivation_claims(user_id,edition) where displayed;
grant update(displayed) on public.cultivation_claims to service_role;
create function public.choose_inscription(uid uuid,design text,earned_season int) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid));
 if earned_season<1 or not exists(select from public.cultivation_claims where user_id=uid and edition=design and season=earned_season) then return false;end if;
 update public.cultivation_claims set displayed=false where user_id=uid and edition=design and displayed;
 update public.cultivation_claims set displayed=true where user_id=uid and edition=design and season=earned_season;
 insert into public.progression_audit(user_id,kind,detail) values(uid,'inscription',jsonb_build_object('edition',design,'season',earned_season));
 return true;
end $$;
revoke all on function public.choose_inscription(uuid,text,int) from public,anon,authenticated;
grant execute on function public.choose_inscription(uuid,text,int) to service_role;
CREATE OR REPLACE FUNCTION public.prestige_access(ids uuid[])
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
select public.prestige_refresh_distinctions();
select public.refresh_season(public.current_season());
with places as (
  select s.user_id, s.place, case board when 'popular' then 'Top Popular' else 'Top Supporter' end label
  from public.prestige_scores s join public.prestige_boards b on b.id=s.board
  join public.prestige_visible v using(user_id) where v.show_statistics and s.qualified and b.enabled and board in ('popular','supporter') and user_id=any(ids) and place<=3
  union all
  select s.user_id,s.place,'S'||s.season||' '||initcap(s.board)
  from public.season_scores s join public.prestige_boards b on b.id=s.board
  join public.prestige_visible v using(user_id)
  where s.qualified and b.enabled and s.season=public.current_season() and user_id=any(ids) and place<=3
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
    and (c.metadata->>'edition' is distinct from 'first-dawn-2027' or exists(select from public.prestige_events where id='new_year' and starts<=now()))
    and (
      (
        not coalesce(a.excluded, false)
        and e.status is distinct from 'revoked'
        and (
          (e.status = 'active' and c.eligibility_type not in ('rank','creator') and e.grant_source = 'admin_grant' and (e.expires_at is null or e.expires_at > now()))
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
      'previewSeason',public.current_season(),'editions',coalesce((select jsonb_object_agg(edition,seasons) from (select edition,jsonb_agg(season order by season) seasons from public.cultivation_claims where user_id=u.uid and season>0 group by edition) c),'{}'),
      'ids', coalesce((select jsonb_agg(id) from access_list x where x.uid = u.uid), '[]'),
      'labels', coalesce((select jsonb_object_agg(place, label) from ranks where user_id = u.uid),'{}')
        || coalesce((select jsonb_object_agg(edition, label) from (
          select cc.edition, 'S'||coalesce(min(cc.season) filter(where cc.displayed),min(cc.season))||' · Tier '||s.step label
          from public.cultivation_claims cc join public.cultivation_steps s using(edition)
          where cc.user_id=u.uid and s.track='tier' group by cc.edition,s.step
        ) earned),'{}')
    )
  ),
  '{}'
)
from unnest(ids) u(uid)
$function$;

CREATE OR REPLACE FUNCTION public.save_atelier_equipment(_user_id uuid, _equipment jsonb, _earned text[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  _tier text;

  _badge_ids text[];
  _title text;
  _access jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('cosmetics:' || _user_id::text));
  select case when is_vip and (vip_expires_at is null or vip_expires_at > now()) then vip_tier end
    into strict _tier from public.profiles where user_id = _user_id for update;


  perform public.prestige_award(_user_id);
  _access := public.prestige_access(array[_user_id])->_user_id::text->'ids';
  -- Never trust caller-supplied achievement names.
  if _equipment is null then
    return;
  end if;

  _badge_ids := array(select jsonb_array_elements_text(_equipment->'featuredBadgeIds'));
  if cardinality(_badge_ids) > 6 then raise exception 'Badge limit exceeded'; end if;

  if exists(
    with requested(slot, id) as (
      values ('avatar_decoration', _equipment->>'avatarDecorationId'), ('profile_frame', _equipment->>'profileFrameId'),
        ('nameplate', _equipment->>'nameplateId'), ('name_style', _equipment->>'nameStyleId'), ('tag', _equipment->>'tagId'),
        ('title', _equipment->>'titleId'), ('profile_effect', _equipment->>'profileEffectId')
      union all select 'achievement_badge', unnest(_badge_ids)
    ), earned as (
      select coalesce(a.slug, u.achievement_type) slug from public.user_achievements u
      left join public.achievements a on a.id = u.achievement_id where u.user_id = _user_id
    )
    select 1 from requested r left join public.cosmetic_catalog c on c.id = r.id and c.slot = r.slot
    left join public.cosmetic_entitlements e on e.user_id = _user_id and e.cosmetic_id = c.id
    where r.id is not null and not coalesce(
      (r.slot = 'achievement_badge' and c.id is null and (
        r.id in (select slug from earned)

      ))

      or (c.is_active and c.metadata ? 'edition' and _access ? c.id)
      or (c.is_active and not(c.metadata ? 'edition') and (
        e.status is distinct from 'revoked' and (
          c.eligibility_type = 'default'
          or (e.status = 'active' and e.grant_source <> 'vip' and (e.expires_at is null or e.expires_at > now()))
          or (c.eligibility_type = 'achievement' and c.required_achievement_slug in (select slug from earned))
          or (c.eligibility_type = 'vip' and array_position(array['supporter','empress','founder'], _tier) >=
                array_position(array['supporter','empress','founder'], c.vip_min_tier))
        )
      )), false)
  ) then raise exception 'Invalid slot or unavailable entitlement' using errcode = '42501'; end if;

  insert into public.user_equipped_cosmetics(user_id, avatar_decoration_id, profile_frame_id, nameplate_id,
    name_style_id, tag_id, title_id, profile_effect_id, featured_badge_ids, hide_optional_badges)
  values (_user_id, _equipment->>'avatarDecorationId', _equipment->>'profileFrameId', _equipment->>'nameplateId',
    _equipment->>'nameStyleId', _equipment->>'tagId', _equipment->>'titleId', _equipment->>'profileEffectId',
    _badge_ids, coalesce((_equipment->>'hideOptionalBadges')::boolean, false))
  on conflict(user_id) do update set avatar_decoration_id = excluded.avatar_decoration_id,
    profile_frame_id = excluded.profile_frame_id, nameplate_id = excluded.nameplate_id, name_style_id = excluded.name_style_id,
    tag_id = excluded.tag_id, title_id = excluded.title_id, profile_effect_id = excluded.profile_effect_id,
    featured_badge_ids = excluded.featured_badge_ids, hide_optional_badges = excluded.hide_optional_badges, updated_at = now();

  select display_label into _title from public.cosmetic_catalog where id = _equipment->>'titleId';
  update public.profiles set reader_settings = coalesce(reader_settings, '{}'::jsonb) || jsonb_build_object('equippedCosmetics', _equipment),
    avatar_frame = _equipment->>'avatarDecorationId', reader_title = case
      when reader_title in ('Shadow Monarch','Binge Sovereign','Night Owl','Day-One Reader','Lore Keeper','Scanlation Patron') then reader_title
      else _title end,
    equipped_badge_ids = _badge_ids where user_id = _user_id;
end;
$function$;

-- Invalidate shared snapshots only for changes that affect standings.
create function public.progress_dirty() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.prestige_boards set refreshed=null where id not in ('supporter','popular') and refreshed is not null;
 update public.season_snapshots set refreshed='-infinity' where season=public.current_season() and refreshed<>'-infinity';
 return null;
end $$;
create trigger reader_changed after insert or update or delete on public.prestige_reads for each statement execute function public.progress_dirty();
create trigger award_changed after insert or update or delete on public.user_achievements for each row execute function public.progress_dirty();
create trigger visibility_changed after update of profile_visibility,show_statistics,show_achievements,is_banned or delete on public.profiles for each statement execute function public.progress_dirty();
create trigger eligibility_changed after update of confirmed,excluded or delete on public.prestige_accounts for each row execute function public.progress_dirty();

create function public.sync_progress_cache(uid uuid) returns void language sql security invoker set search_path='' as $$
 with derived as (select e.qi,public.progress_level(e,public.progression_rules(1)) lvl from public.earned_progress e where e.user_id=uid)
 update public.profiles p set experience_points=d.qi,user_level=d.lvl from derived d
 where p.user_id=uid and (p.experience_points,p.user_level) is distinct from (d.qi,d.lvl)
$$;
create function public.social_changed() returns trigger language plpgsql security definer set search_path='' as $$
declare uid uuid:=coalesce(new.user_id,old.user_id);
begin
 perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid));
 perform public.sync_progress_cache(uid);
 update public.prestige_boards set refreshed=null where id='readers' and refreshed is not null;
 return null;
end $$;
create trigger zz_follow_change after insert or delete or update of series_id on public.user_library for each row execute function public.social_changed();
create trigger zz_rating_change after insert or delete or update of series_id on public.ratings for each row execute function public.social_changed();
create trigger zz_comment_change after insert or delete or update of content,is_hidden on public.comments for each row execute function public.social_changed();

create function public.proof_rejection(uid uuid, chapter uuid, reason text, state text default 'wait') returns text
language plpgsql security invoker set search_path='' as $$
begin
 insert into public.progression_audit(user_id,kind,detail)
 select uid,'proof.'||reason,jsonb_build_object('chapter',chapter)
 where not exists(select from public.progression_audit where user_id=uid and kind='proof.'||reason and occurred_at>now()-interval '1 minute');
 return state;
end $$;

-- Retire the older five argument endpoint, which skipped page checks.
drop function if exists public.prestige_checkpoint(uuid,uuid,text,timestamptz,boolean);
CREATE OR REPLACE FUNCTION public.prestige_checkpoint(uid uuid, chapter uuid, step text, joined_at timestamp with time zone, verified boolean,page_key uuid default null)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s public.prestige_sessions; qi int; ch public.chapters; awards text[]; actual_page int; pages int; t timestamptz:=now();
begin
 perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid));
 insert into public.prestige_accounts(user_id,joined,confirmed) values(uid,joined_at,verified) on conflict(user_id) do update set confirmed=excluded.confirmed where prestige_accounts.confirmed is distinct from excluded.confirmed;
 if not verified or not exists(select from public.profiles p join public.prestige_accounts a using(user_id) where user_id=uid and not p.is_banned and not a.excluded) then return public.proof_rejection(uid,chapter,'ineligible','ineligible'); end if;
 select * into ch from public.chapters where id=chapter;
 if exists(select from public.verified_reads r where r.user_id=uid and r.series_id=ch.series_id and r.chapter_number=ch.chapter_number) then return 'recorded'; end if;
 if not exists(select from public.series where id=ch.series_id and not coalesce(is_hidden,false)) then return 'unavailable';end if;
 select case when coalesce(length(trim(c.novel_content)),0)>0 then greatest(1,length(c.novel_content)/500) else (select count(*) from public.chapter_pages where chapter_id=c.id) end
 into pages from public.chapters c where c.id=chapter and c.status='published' and (c.scheduled_at is null or c.scheduled_at<=now());
 if coalesce(pages,0)<1 then return public.proof_rejection(uid,chapter,'unavailable','unavailable'); end if;
 select * into s from public.prestige_sessions where user_id=uid;
 if step='open' then
  if (s.chapter_id is distinct from chapter or s.started<t-interval '3 hours') and pages>2 and exists(select from public.chapter_pages where chapter_id=chapter) and not exists(
    select from (select id from public.chapter_pages where chapter_id=chapter order by page_number,id limit greatest(2,ceil(pages*.35)::int)) start_pages where id=page_key)
   then return public.proof_rejection(uid,chapter,'missing_start');end if;
  if s.chapter_id is distinct from chapter or s.started<t-interval '3 hours' then
   insert into public.prestige_sessions(user_id,chapter_id) values(uid,chapter) on conflict(user_id) do update set chapter_id=chapter,started=t,middle=null;
  end if;
  if s.chapter_id=chapter and s.started>=t-interval '3 hours' and s.middle is not null then return 'middle';end if;
  return 'open';
 end if;
 if s.chapter_id is distinct from chapter or s.started<t-interval '3 hours' then return public.proof_rejection(uid,chapter,'session','restart'); end if;
 -- The stage label alone cannot stand in for a real published page.
 if exists(select from public.chapter_pages where chapter_id=chapter) then
  select ordinal into actual_page from (
    select id,row_number() over(order by page_number,id) ordinal from public.chapter_pages where chapter_id=chapter
  ) p where id=page_key;
  if actual_page is null or (step='middle' and (actual_page*10<pages*4 or (pages>=4 and actual_page>ceil(pages*.8)))) or (step='finish' and actual_page*10<pages*9) then return public.proof_rejection(uid,chapter,'page'); end if;
 end if;
 if step='middle' and t-s.started>=interval '6 seconds' then
  update public.prestige_sessions set middle=coalesce(middle,t) where user_id=uid;return 'middle';
 end if;
 if step='finish' and s.middle is not null and t-s.middle>=interval '6 seconds' and extract(epoch from t-s.started)>=greatest(15,least(120,pages*1.5))
 and (select count(*) from public.verified_reads where user_id=uid and completed_at>t-interval '1 hour')<100 then
  insert into public.prestige_reads(user_id,chapter_id,series_key,number_key)
  values(uid,chapter,ch.series_id,ch.chapter_number)
  on conflict(user_id,chapter_id) do update set evidence='checkpoint',completed_at=t,series_key=excluded.series_key,number_key=excluded.number_key
    where prestige_reads.evidence in ('legacy','duplicate');
  if not found then return 'recorded';end if;
  qi:=public.credit_verified_chapter(uid,chapter);
  perform public.freeze_finish(uid,ch.series_id);
  awards:=public.prestige_award(uid);
  perform public.sync_progress_cache(uid);
  insert into public.progression_audit(user_id,kind,detail) values(uid,'verified',jsonb_build_object('chapter',chapter,'awards',awards,'seconds',extract(epoch from t-s.started)));
  return array_to_string(array['credited']||awards,':');
 end if;
 return public.proof_rejection(uid,chapter,case when step='finish' and s.middle is null then 'missing_middle' when t-s.started>interval '120 seconds' and step='finish' then 'limit' else 'timing' end);
end $function$;

create function public.progression_board(num int,category text,offset_rows int,viewer uuid,term text default '')
returns jsonb language plpgsql security invoker set search_path='' as $$
declare stamp timestamptz;
begin
 if num is null or num<0 or num>public.current_season() or offset_rows<0 or length(term)>64
 or not exists(select from public.prestige_boards where enabled and id=category)
 or (num>0 and category not in ('readers','completionists','achievements')) then return null; end if;
 if num>0 then
   perform public.refresh_season(num);
   select refreshed into stamp from public.season_snapshots where season=num;
 else
   if category in ('popular','supporter') then perform public.prestige_refresh_distinctions();
   else perform public.prestige_refresh();end if;
   select refreshed into stamp from public.prestige_boards where id=category;
 end if;
 return (with scores as not materialized (
 select user_id,place,score,previous_place,qualified from public.prestige_scores where num=0 and board=category
 union all select user_id,place,score,previous_place,qualified from public.season_scores where num>0 and board=category and season=num
 ), visible as not materialized (
 select place,score,previous_place-place movement,qualified,user_id,username,display_name,avatar_url
 from scores join public.prestige_visible using(user_id)
 where case when category='achievements' then show_achievements else show_statistics end
 ), page as (select * from visible where term='' or strpos(lower(concat_ws(' ',username,display_name)),lower(term))>0
 order by place limit 26 offset offset_rows),
 enriched as (select page.*,case when category='cultivation' then (select public.progress_level(p,public.progression_rules(1))
 from public.earned_progress p where p.user_id=page.user_id) end as level from page),
 mine as (select * from visible where user_id=viewer)
 select jsonb_build_object('categories',(select jsonb_agg(id order by case id when 'readers' then 0 else 1 end,id)
 from public.prestige_boards where enabled and (num=0 or id in ('readers','achievements','completionists'))),
 'updated',stamp,'season',num,'mine',(select place from mine),
 'distance',(select greatest(0,v.score-m.score+1) from mine m join visible v on v.place=m.place-1 where category<>'cultivation'),
 'podium',public.podium_rules(),
 'rows',coalesce((select jsonb_agg(enriched order by place) from enriched),'[]')));
end $$;
create or replace function public.season_board(num int,category text,offset_rows int,viewer uuid) returns jsonb language sql security invoker set search_path='' as $$
 select public.progression_board(num,category,offset_rows,viewer,'')
$$;
create or replace function public.prestige_board(category text,offset_rows int,viewer uuid default null) returns jsonb language sql security invoker set search_path='' as $$
 select public.progression_board(0,category,offset_rows,viewer,'')
$$;
-- Keep ownership untouched. Return both sides of the proposed change only.
create function public.progression_review(after_id uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$
 with page as materialized (select * from public.profiles where after_id is null or user_id>after_id order by user_id limit 50),
 expected as materialized (select * from public.ranking_candidates(public.current_season())),
 comparison as (
 select p.user_id,p.username,p.profile_visibility,p.show_statistics,p.show_achievements,
 p.experience_points stored_qi,e.qi expected_qi,p.user_level stored_level,public.progress_level(e,public.progression_rules(1)) expected_level,
 (select sum(amount) from public.xp_transactions where user_id=p.user_id) raw_qi,
 (select count(*) from public.reading_history where user_id=p.user_id) history,
 e.chapters verified,e.days,e.diversity,e.awards,e.finales,
 (select count(*) from public.prestige_reads where user_id=p.user_id and evidence='legacy') legacy,
 (select count(*) from public.prestige_reads where user_id=p.user_id and evidence='duplicate') duplicates,
 public.winter_progress(p.user_id) winter,
 (select count(*) from public.christmas_event_claims where user_id=p.user_id) ornaments,
 (select jsonb_agg(jsonb_build_object('edition',edition,'season',season)) from public.cultivation_claims where user_id=p.user_id) claims,
 (select jsonb_object_agg(board,jsonb_build_object('place',place,'score',score,'podium',qualified)) from expected where user_id=p.user_id) positions,
 (select count(*) from (select * from expected where user_id=p.user_id) a full join
 (select * from public.season_scores where season=public.current_season() and user_id=p.user_id) b using(board)
 where (a.place,a.score,a.qualified) is distinct from (b.place,b.score,b.qualified)) invalid_ranks,
 (select count(*) from public.cosmetic_entitlements g left join public.cosmetic_catalog c on c.id=g.cosmetic_id
 where g.user_id=p.user_id and (c.id is null or (g.status='active' and g.grant_source='achievement' and not exists(
 select from public.user_achievements u join public.achievements a on a.id=u.achievement_id where u.user_id=p.user_id and g.cosmetic_id=any(a.reward_cosmetic_ids))))) orphaned,
 (select count(*) from public.user_achievements u join public.achievements a on a.id=u.achievement_id
 cross join lateral unnest(a.reward_cosmetic_ids) item where u.user_id=p.user_id and not exists(
 select from public.cosmetic_entitlements g where g.user_id=p.user_id and g.cosmetic_id=item)) missing_grants,
 (select jsonb_agg(distinct c.id) from public.user_equipped_cosmetics eq
 cross join lateral unnest(array[eq.profile_frame_id,eq.avatar_decoration_id,eq.nameplate_id,eq.name_style_id,eq.title_id,eq.tag_id,eq.profile_effect_id]||eq.featured_badge_ids) item
 join public.cosmetic_catalog c on c.id=item where eq.user_id=p.user_id and
 (not c.is_active or (c.eligibility_type='rank' and not exists(select from expected a where a.user_id=p.user_id and a.qualified and a.place=(c.metadata->>'rank')::int)
 and not exists(select from public.prestige_distinctions d where d.user_id=p.user_id and d.place=(c.metadata->>'rank')::int and d.score>=(public.podium_rules()->>d.board)::int))
 or exists(select from public.cosmetic_entitlements g where g.user_id=p.user_id and g.cosmetic_id=c.id and g.status='revoked'))) stale_equipment
 from page p left join public.earned_progress e using(user_id))
 select jsonb_build_object('readers',coalesce((select jsonb_agg(comparison order by user_id) from comparison),'[]'),
 'snapshots',(select jsonb_agg(jsonb_build_object('board',id,'at',refreshed,'stale',refreshed is null or coalesce(valid_until,refreshed+interval '2 minutes')<=now())) from public.prestige_boards where enabled),
 'seasonAt',(select refreshed from public.season_snapshots where season=public.current_season()),
 'audit',(select jsonb_agg(h) from (select * from public.progression_audit order by id desc limit 50) h))
$$;

create function public.winter_contract() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('version',1,'targets',array[6,5,4,30,60,5],'crownDays',8,
 'proposal',jsonb_build_object('version',2,'targets',array[20,8,8,80,150,5],'crownDays',15))
$$;
create function public.claim_ornament(uid uuid,mission text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare pos int:=array_position(array['advent-first-chapter','advent-three-genres','advent-three-day-streak','advent-ten-chapters','advent-series-complete','easter-egg-bell'],mission);
 rules jsonb:=public.winter_contract(); v jsonb; stamp timestamptz; amount int;
begin
 perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid));
 if pos is null or not exists(select from public.prestige_events where id='winter' and enabled and starts<=now() and ends>now())
 or not exists(select from public.prestige_accounts a join public.profiles p using(user_id) where a.user_id=uid and confirmed and not excluded and not p.is_banned)
 then return null;end if;
 select claimed_at into stamp from public.christmas_event_claims where user_id=uid and event_id='winter' and mission_slug=mission;
 if found then return jsonb_build_object('ok',true,'alreadyClaimed',true,'claimedAt',stamp);end if;
 v:=public.winter_progress(uid);
 amount:=case pos when 2 then (v->>'distinctGenres')::int when 3 then (v->>'winterDays')::int when 6 then
 (select count(distinct mission_slug) from public.christmas_event_claims where user_id=uid and event_id='winter' and mission_slug like 'advent-%')
 else (v->>'winterChapters')::int end;
 if amount<(rules->'targets'->>(pos-1))::int or (pos=5 and (v->>'winterDays')::int<(rules->>'crownDays')::int) then return null;end if;
 insert into public.christmas_event_claims(user_id,event_id,mission_slug,claimed_at) values(uid,'winter',mission,now());
 insert into public.progression_audit(user_id,kind,detail) values(uid,'winter',jsonb_build_object('mission',mission,'version',rules->'version'));
 return jsonb_build_object('ok',true,'claimedAt',now(),'earned',public.prestige_award(uid));
end $$;
-- Review-only history stays in the audit trail even after a genuine re-read.
create function public.record_progression() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.progression_audit(user_id,kind,detail) values(new.user_id,tg_table_name,to_jsonb(new)-'user_id');
 return new;
end $$;
create trigger award_log after insert on public.user_achievements for each row execute function public.record_progression();
create trigger grant_log after insert or update of status on public.cosmetic_entitlements for each row execute function public.record_progression();
revoke all on public.verified_reads,public.readable_catalog,public.earned_progress,public.social_qi,public.achievement_points,public.winter_reads from public,anon,authenticated;
grant select on public.verified_reads,public.readable_catalog,public.earned_progress,public.social_qi,public.achievement_points,public.winter_reads to service_role;
grant usage on sequence public.progression_audit_id_seq to service_role;
do $access$
declare f regprocedure;
begin
 for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in (
 'podium_rules','progression_rules','progress_level','progression_board','progression_review','ranking_candidates','freeze_finish',
 'record_progression','claim_ornament','winter_contract','proof_rejection','social_changed','progress_dirty','sync_progress_cache',
 'prestige_checkpoint','prestige_access','prestige_award','save_atelier_equipment','cultivation_progress','prestige_stats',
 'season_board','prestige_board','prestige_refresh','refresh_season','prestige_refresh_distinctions','winter_progress','winter_leaders')
 loop
 execute format('revoke all on function %s from public,anon,authenticated',f);
 execute format('grant execute on function %s to service_role',f);
 end loop;
end $access$;
update public.prestige_boards set refreshed=null where enabled;
update public.season_snapshots set refreshed='-infinity' where season=public.current_season();

-- Keep the installed cleanup job's unrelated retention policies unchanged.
-- Do not invoke cleanup or prune idempotency keys used by the social ledger.
do $retention$
declare original text:=pg_get_functiondef('public.cleanup_old_data()'::regprocedure);
 old_clause text:=$q$DELETE FROM xp_transactions WHERE created_at < now() - interval '90 days';$q$;
begin
 if strpos(original,old_clause)=0 then raise exception 'Inspect updated XP retention policy before migrating';end if;
 execute replace(replace(original,old_clause,'PERFORM 1 WHERE false; -- Preserve XP audit keys'),
 'XP transactions > 90 days (totals are on profiles, safe to delete history)','XP ledger retained for eligibility and idempotency');
end $retention$;
revoke insert,update,delete,truncate on public.xp_transactions,public.christmas_event_claims from anon,authenticated,public;
drop function if exists public.get_series_top_cultivators(uuid,integer);
create or replace function public.get_series_top_cultivators(_series_id uuid,_limit integer default 5)
returns table(user_id uuid,username text,avatar_url text,avatar_frame text,accent_color text,user_level integer,total_user_qi bigint,series_qi_collected bigint,chapters_read bigint)
language sql stable security definer set search_path='' as $$
 with leaders as (select v.user_id,count(*) n from public.verified_reads v
 join public.prestige_visible p on p.user_id=v.user_id and p.show_statistics
 join public.series s on s.id=v.series_id and not coalesce(s.is_hidden,false)
 where v.series_id=_series_id group by v.user_id,p.joined order by count(*) desc,p.joined,v.user_id
 limit least(25,greatest(1,_limit)))
 select l.user_id,v.username::text,v.avatar_url::text,null::text,p.accent_color::text,
 public.progress_level(e,public.progression_rules(1)),e.qi::bigint,(l.n*50)::bigint,l.n from leaders l
 join public.prestige_visible v using(user_id) join public.profiles p using(user_id) join public.earned_progress e using(user_id)
 order by l.n desc,v.joined,l.user_id
$$;
revoke all on function public.get_series_top_cultivators(uuid,integer) from public;
grant execute on function public.get_series_top_cultivators(uuid,integer) to anon,authenticated,service_role;
create index verified_series_lookup on public.prestige_reads(series_key,user_id) where evidence in ('checkpoint','review');
-- Invalidate both families when an administrator requests a refresh.
create function public.invalidate_season_snapshot() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.season_snapshots set refreshed='-infinity' where season=public.current_season() and refreshed<>'-infinity';
 return null;
end $$;
revoke all on function public.invalidate_season_snapshot() from public,anon,authenticated;
create trigger board_reset after update of refreshed,enabled on public.prestige_boards for each row
 when (new.id='readers' and new.refreshed is null) execute function public.invalidate_season_snapshot();
CREATE OR REPLACE FUNCTION public.get_my_profile_statistics()
 RETURNS TABLE(series_read bigint, chapters_read bigint, chapters_logged bigint, books_read bigint, comments_posted bigint, replies_received bigint, moments_captured bigint, library_total bigint, library_reading bigint, library_completed bigint, library_plan_to_read bigint, library_dropped bigint, ratings_given bigint, average_rating numeric, days_active bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH me AS (
    SELECT auth.uid() AS uid
  ),
  my_library AS (
    SELECT ul.*
    FROM public.user_library ul, me
    WHERE ul.user_id = me.uid
  ),
  my_history AS (
    SELECT rh.*
    FROM public.verified_reads rh, me
    WHERE rh.user_id = me.uid
  ),
  my_ratings AS (
    SELECT r.*
    FROM public.ratings r, me
    WHERE r.user_id = me.uid
  ),
  my_comments AS (
    SELECT c.*
    FROM public.comments c, me
    WHERE c.user_id = me.uid
  ),
  my_replies AS (
    SELECT c.id
    FROM public.comments c
    JOIN my_comments mc ON c.parent_id = mc.id
  )
  SELECT
    (SELECT COUNT(DISTINCT series_id) FROM my_history) AS series_read,
    (SELECT COUNT(*) FROM my_history) AS chapters_read,
    (SELECT COUNT(*) FROM public.reading_history h,me where h.user_id=me.uid) AS chapters_logged,
    (SELECT COUNT(DISTINCT series_id) FROM my_history) AS books_read,
    (SELECT COUNT(*) FROM my_comments) AS comments_posted,
    (SELECT COUNT(*) FROM my_replies) AS replies_received,
    (SELECT COUNT(*) FROM public.moments m, me WHERE m.user_id = me.uid) AS moments_captured,
    (SELECT COUNT(*) FROM my_library) AS library_total,
    (SELECT COUNT(*) FROM my_library WHERE reading_status = 'reading') AS library_reading,
    (SELECT COUNT(*) FROM my_library WHERE reading_status = 'completed') AS library_completed,
    (SELECT COUNT(*) FROM my_library WHERE reading_status = 'plan_to_read') AS library_plan_to_read,
    (SELECT COUNT(*) FROM my_library WHERE reading_status = 'dropped') AS library_dropped,
    (SELECT COUNT(*) FROM my_ratings) AS ratings_given,
    (SELECT ROUND(AVG(rating)::numeric, 2) FROM my_ratings) AS average_rating,
    (SELECT COUNT(DISTINCT day_read) FROM my_history) AS days_active;
$function$;
create function public.my_verified_days() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(day_read,n),'{}'::jsonb) from (
 select day_read,count(*) n from public.verified_reads where user_id=(select auth.uid())
 and day_read>=(now() at time zone 'UTC')::date-364 group by day_read) d
$$;
revoke all on function public._grant_xp(uuid,integer,text,uuid,text,text) from public,anon,authenticated;
revoke all on function public.credit_verified_chapter(uuid,uuid) from public,anon,authenticated;
grant execute on function public.credit_verified_chapter(uuid,uuid) to service_role;
revoke execute on function public.award_chapter_completion_xp(uuid) from public,anon;
grant execute on function public.award_chapter_completion_xp(uuid) to authenticated,service_role;
revoke all on function public.get_my_profile_statistics() from public,anon;
grant execute on function public.get_my_profile_statistics() to authenticated,service_role;
revoke all on function public.my_verified_days() from public,anon;
grant execute on function public.my_verified_days() to authenticated;

-- Synchronize Dr. Doomsday (Avengers: Doomsday) collection labels & titanium/emerald palette
update public.cosmetic_catalog set
  collection = 'Dr. Doomsday',
  name = replace(name, 'Iron Oath', 'Dr. Doomsday'),
  description = 'Doomsday iron mask & emerald hood · Dr. Doomsday collection',
  accent_color = '#108548',
  secondary_color = '#b8c4d0',
  display_label = case slot when 'tag' then 'Doomsday' when 'title' then 'Dr. Doomsday' else display_label end
where metadata->>'edition' = 'iron-oath';

update public.cosmetic_catalog set
  collection = 'Doomsday Mantle',
  name = replace(name, 'Emerald Dominion', 'Doomsday Mantle'),
  description = 'Emerald sovereign cloak & brass clasps · Doomsday Mantle collection',
  accent_color = '#0d753e',
  secondary_color = '#e5bc72',
  display_label = case slot when 'tag' then 'Mantle' when 'title' then 'Doomsday Mantle' else display_label end
where metadata->>'edition' = 'emerald-dominion';

update public.cosmetic_catalog set
  collection = 'Throne of Doomsday',
  name = replace(name, 'Throne of Doom', 'Throne of Doomsday'),
  description = 'Armored citadel throne & viridian runes · Throne of Doomsday collection',
  accent_color = '#18a85c',
  secondary_color = '#cfd9e2',
  display_label = case slot when 'tag' then 'Bastion' when 'title' then 'Throne of Doomsday' else display_label end
where metadata->>'edition' = 'throne-of-doom';

update public.achievements set name = 'Dr. Doomsday' where slug = 'quest-iron-oath';

-- Record and synchronize cached profile Qi & level from authoritative earned_progress.
insert into public.progression_audit(user_id,kind,detail)
 select p.user_id,'reconcile.profile_cache',jsonb_build_object(
   'before_qi',p.experience_points,'after_qi',e.qi,
   'before_level',p.user_level,'after_level',public.progress_level(e,public.progression_rules(1)))
 from public.profiles p join public.earned_progress e using(user_id)
 where (p.experience_points,p.user_level) is distinct from (e.qi,public.progress_level(e,public.progression_rules(1)));
select public.sync_progress_cache(user_id) from public.earned_progress;

notify pgrst,'reload schema';
commit;
