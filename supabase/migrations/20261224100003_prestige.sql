-- Apply after the three atelier migrations. All new data is server only.
begin;
alter table public.cosmetic_catalog drop constraint cosmetic_catalog_rarity_check,
 add constraint cosmetic_catalog_rarity_check check(rarity in ('common','uncommon','rare','epic','legendary','mythic','divine','god_emperor','creator','limited')),
 drop constraint cosmetic_catalog_eligibility_type_check,
 add constraint cosmetic_catalog_eligibility_type_check check(eligibility_type in ('default','achievement','admin_grant','vip','rank','creator','purchase'));
alter table public.achievements drop constraint achievements_rarity_check,
 add constraint achievements_rarity_check check(rarity in ('common','uncommon','rare','epic','legendary','mythic','divine','limited'));

create table public.prestige_accounts(
 user_id uuid primary key references auth.users on delete cascade, joined timestamptz not null,
 confirmed boolean not null, excluded boolean not null default false
);
insert into public.prestige_accounts(user_id,joined,confirmed)
select id,created_at,email_confirmed_at is not null from auth.users where created_at is not null;
create table public.prestige_reads(
 user_id uuid references public.prestige_accounts on delete cascade,
 chapter_id uuid references public.chapters on delete cascade,
 completed_at timestamptz default now() not null,primary key(user_id,chapter_id)
);
create index prestige_reads_time on public.prestige_reads(user_id,completed_at);
create index prestige_chapter_idx on public.prestige_reads(chapter_id);
create table public.prestige_sessions(
 user_id uuid primary key references public.prestige_accounts on delete cascade,
 chapter_id uuid not null references public.chapters on delete cascade,
 started timestamptz not null default now(),middle timestamptz
);
create table public.prestige_events(
 id text primary key check(id in ('sovereign','winter')),starts timestamptz,ends timestamptz,
 enabled boolean default false not null,
 check(not enabled or (starts is not null and ends is not null and ends>starts))
);
insert into public.prestige_events(id) values('sovereign'),('winter');
create table public.prestige_products(
 edition text primary key,event text not null references public.prestige_events,
 cents integer check(cents=1000) not null default 1000,currency text check(currency='usd') not null default 'usd',
 test_price text unique check(test_price ~ '^price_[a-zA-Z0-9]+$'),enabled boolean not null default false,
 check(edition in ('emerald-dominion','throne-of-doom') and event='sovereign')
);
insert into public.prestige_products(edition,event) values ('emerald-dominion','sovereign'),('throne-of-doom','sovereign');
create table public.prestige_orders(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
 edition text not null references public.prestige_products, price text not null, created_at timestamptz not null default now(),
 session_id text unique, intent text unique, status text not null default 'pending' check(status in ('pending','paid','failed','expired','reversed')),
 updated_at timestamptz not null default now()
);
create unique index prestige_purchase_once on public.prestige_orders(user_id,edition) where status in ('pending','paid');
create table public.prestige_webhooks(id text primary key,reference text not null,kind text not null,received timestamptz not null default now());
create index prestige_reversals on public.prestige_webhooks(reference,kind);
create table public.prestige_settlements(
 subscription uuid primary key references public.vip_subscriptions on delete cascade,
 reference text unique not null,paid_at timestamptz not null,reversed boolean not null default false
);
create table public.prestige_review(
 kind text check(kind in ('contribution','engagement')),source_id uuid,approved boolean not null,
 reviewer uuid not null references auth.users,reviewed_at timestamptz not null default now(),
 primary key(kind,source_id)
);
create table public.prestige_boards(
 id text primary key,enabled boolean not null,refreshed timestamptz
);
insert into public.prestige_boards values ('readers',true,null),('completionists',true,null),('achievements',true,null),('supporter',false,null),('popular',false,null);
create table public.prestige_scores(
 board text references public.prestige_boards,user_id uuid references public.prestige_accounts on delete cascade,
 place integer not null, score bigint not null, primary key(board,user_id),unique(board,place)
);
create table public.prestige_versions(
 slug text,version int,rules jsonb not null,created_at timestamptz default now(),primary key(slug,version)
);
insert into public.prestige_versions select slug,rule_version,eligibility_rules,now() from public.achievements where slug is not null and eligibility_rules is not null;
-- Archive only the two weak community counters. Existing rows and dates remain.
update public.achievements set is_legacy=true,catalog_status='legacy'
where slug in ('moment-archivist','thoughtful-critic') and rule_version=2;
-- Explicitly lock down even when default grants target all roles.
do $$ declare t text; begin
 foreach t in array array['accounts','reads','sessions','events','products','orders','webhooks','settlements','review','boards','scores','versions'] loop
  execute format('alter table public.prestige_%I enable row level security',t);
  execute format('revoke all on public.prestige_%I from public,anon,authenticated',t);
  execute format('grant select,insert,update,delete on public.prestige_%I to service_role',t);
 end loop;
end $$;

create function public.prestige_stats(uid uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 with reads as materialized (
  select r.chapter_id,c.series_id,r.completed_at from public.prestige_reads r join public.chapters c on c.id=r.chapter_id
  where r.user_id=uid and c.status='published'
 ), series_seen as materialized (select series_id,count(*) ct from reads group by series_id),
 totals as (select count(*) chapters,count(distinct series_id) series,count(distinct (completed_at at time zone 'UTC')::date) days from reads)
 select jsonb_build_object('uniqueChapters',chapters,'uniqueSeries',series,'distinctActiveDays',days,
  'accountAgeDays',coalesce((select greatest(0,floor(extract(epoch from now()-joined)/86400)) from public.prestige_accounts where user_id=uid),0),
  'distinctGenres',(select count(distinct genre_id) from public.series_genres join series_seen using(series_id)),
  'completedSeries',(select count(*) from series_seen x join public.series s on x.series_id=s.id join (select series_id,count(*) total from public.chapters where status='published' group by series_id) sizes on sizes.series_id=x.series_id
   where s.status='completed' and sizes.total=x.ct),
  'contributions',(select count(distinct lower(trim(q.title))) from public.series_requests q join public.prestige_review v on v.source_id=q.id and v.kind='contribution'
    where v.approved and q.requested_by=uid and q.reviewed_by<>uid and q.status='approved' and q.reviewed_at is not null and v.reviewer<>uid),
  'events',(select jsonb_object_agg(id,jsonb_build_object('eventChapters',ct,'eventDays',days_read,'active',enabled and now()>=starts and now()<ends))
   from public.prestige_events cross join lateral (select count(*) ct,count(distinct (completed_at at time zone 'UTC')::date) days_read from reads where enabled and completed_at>=starts and completed_at<ends) a),
  'capacity',jsonb_build_object('uniqueChapters',(select count(*) from public.chapters where status='published'),
    'completedSeries',(select count(*) from public.series where status='completed'),'distinctGenres',(select count(*) from public.genres)),
  'dataAvailable',true,'snapshotAt',now(),'uniqueRatingsGiven',0,'momentsWithLikes',0,'legacyStreakDays',0)
 from totals
$$;

create function public.prestige_award(uid uuid) returns text[] language plpgsql security invoker set search_path='' as $$
declare stats jsonb; earned text[];
begin
 perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid));
 if not exists(select from public.prestige_accounts a join public.profiles p using(user_id) where a.user_id=uid and a.confirmed and not a.excluded and not p.is_banned) then return '{}'; end if;
 stats:=public.prestige_stats(uid);
 with qualified as (
 select a.* from public.achievements a
 where a.is_active and not a.is_legacy and a.catalog_status='active_catalog' and a.slug like 'quest-%' and a.rule_version>=3
 and (not(a.eligibility_rules?'event') or (stats->'events'->(a.eligibility_rules->>'event')->>'active')::boolean)
 and exists(select from public.cosmetic_catalog c where c.required_achievement_slug=a.slug and c.is_active)
 and a.eligibility_rules-'event'<>'{}'::jsonb
 and not exists(select 1 from jsonb_each_text(a.eligibility_rules-'event') r
   where coalesce((stats->>r.key)::bigint,(stats->'events'->(a.eligibility_rules->>'event')->>r.key)::bigint,-1)<r.value::bigint or r.value::bigint<=0)
 ), awards as (
 insert into public.user_achievements(user_id,achievement_type,achievement_id,rule_version)
 select uid,slug,id,rule_version from qualified on conflict do nothing returning achievement_type
 ) select coalesce(array_agg(achievement_type),'{}') into earned from awards;
 insert into public.cosmetic_entitlements(user_id,cosmetic_id,grant_source,source_record_id,status)
 select uid,c.id,'achievement',a.slug,'active' from public.user_achievements u join public.achievements a on a.id=u.achievement_id
 join public.cosmetic_catalog c on c.required_achievement_slug=a.slug and c.id=any(a.reward_cosmetic_ids)
 where u.user_id=uid and a.slug like 'quest-%' and c.is_active on conflict do nothing;
 return earned;
end $$;

create function public.prestige_checkpoint(uid uuid,chapter uuid,step text,joined_at timestamptz,verified boolean,page_key uuid default null)
returns text language plpgsql security invoker set search_path='' as $$
declare s public.prestige_sessions; pages int; actual_page int; t timestamptz:=now();
begin
 perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid));
 insert into public.prestige_accounts(user_id,joined,confirmed) values(uid,joined_at,verified) on conflict(user_id) do update set confirmed=excluded.confirmed
 where prestige_accounts.confirmed is distinct from excluded.confirmed;
 if not verified or not exists(select from public.profiles p join public.prestige_accounts a using(user_id) where user_id=uid and not p.is_banned and not a.excluded) then return 'ineligible'; end if;
 if exists(select from public.prestige_reads where user_id=uid and chapter_id=chapter) then return 'recorded'; end if;
 select case when coalesce(length(c.novel_content),0)>0 then greatest(1,length(c.novel_content)/500) else (select count(*) from public.chapter_pages where chapter_id=c.id) end
 into pages from public.chapters c where c.id=chapter and c.status='published';
 if coalesce(pages,0)<1 then return 'unavailable'; end if;
 select * into s from public.prestige_sessions where user_id=uid;
 if step='open' then
  if s.chapter_id is distinct from chapter or s.started<t-interval '3 hours' then
   insert into public.prestige_sessions(user_id,chapter_id) values(uid,chapter) on conflict(user_id) do update set chapter_id=chapter,started=t,middle=null;
  end if;
  return 'open';
 end if;
 if s.chapter_id is distinct from chapter or s.started<t-interval '3 hours' then return 'restart'; end if;
 -- The stage label alone cannot stand in for a real published page.
 if exists(select from public.chapter_pages where chapter_id=chapter) then
  select ordinal into actual_page from (
    select id,row_number() over(order by page_number,id) ordinal from public.chapter_pages where chapter_id=chapter
  ) p where id=page_key;
  if actual_page is null or (step='middle' and actual_page*10<pages*4) or (step='finish' and actual_page*10<pages*9) then return 'wait'; end if;
 end if;
 if step='middle' and t-s.started>=interval '6 seconds' then
  update public.prestige_sessions set middle=coalesce(middle,t) where user_id=uid;return 'middle';
 end if;
 if step='finish' and s.middle is not null and t-s.middle>=interval '6 seconds' and extract(epoch from t-s.started)>=greatest(15,least(120,pages*1.5))
 and (select count(*) from public.prestige_reads where user_id=uid and completed_at>t-interval '1 hour')<100 then
  insert into public.prestige_reads(user_id,chapter_id) values(uid,chapter) on conflict do nothing;
  perform public.prestige_award(uid);
  return 'recorded';
 end if;
 return 'wait';
end $$;

-- Score candidates are projected through current privacy flags on every read.
create view public.prestige_paid with(security_invoker=true) as
 select v.user_id,v.plan_id,v.expires_at,s.paid_at from public.vip_subscriptions v
 join public.prestige_settlements s on s.subscription=v.id join public.profiles p using(user_id)
 where not s.reversed and v.status='active' and v.amount_cents>0 and v.starts_at<=now()
 and (v.expires_at is null or v.expires_at>now()) and p.is_vip and (p.vip_expires_at is null or p.vip_expires_at>now())
 and p.vip_tier=v.plan_id and v.payment_provider in ('stripe','paypal','lemonsqueezy','esewa','khalti');
create view public.prestige_visible with(security_invoker=true) as
 select p.user_id,p.username,p.display_name,p.avatar_url,p.show_statistics,p.show_achievements,a.joined
 from public.profiles p join public.prestige_accounts a using(user_id)
 where p.profile_visibility='public' and not p.is_banned and not a.excluded and a.confirmed;
create view public.prestige_distinctions with(security_invoker=true) as
 with votes as (
 select distinct m.user_id,l.user_id voter
 from public.prestige_review v join public.moment_likes l on l.id=v.source_id join public.moments m on m.id=l.moment_id
 join public.prestige_accounts a on a.user_id=l.user_id join public.profiles p on p.user_id=a.user_id
 where v.kind='engagement' and v.approved and v.reviewer not in (m.user_id,l.user_id)
 and m.user_id<>l.user_id and m.visibility='public' and not a.excluded and a.confirmed and not p.is_banned
 and a.joined<=v.reviewed_at-interval '90 days' and
 (select count(distinct (completed_at at time zone 'UTC')::date) from public.prestige_reads where user_id=a.user_id and completed_at<=v.reviewed_at)>=15
 ), scores as (
 select 'popular' board,user_id,count(*) score from votes group by user_id
 union all select 'supporter',user_id,greatest(1,floor(extract(epoch from now()-paid_at)/86400)::bigint+1) from public.prestige_paid
 )
 select s.*,row_number() over(partition by s.board order by s.score desc,p.joined,s.user_id) place
 from scores s join public.prestige_visible p using(user_id) join public.prestige_boards b on b.id=s.board
 where b.enabled and p.show_statistics;
revoke all on public.prestige_paid,public.prestige_visible,public.prestige_distinctions from public,anon,authenticated;
grant select on public.prestige_paid,public.prestige_visible,public.prestige_distinctions to service_role;

-- Keep the two conditional podiums independent of ordinary reading writes.
-- Invalidate on relevant changes only. A timed rollover also catches expiry
-- and membership-day boundaries without needing an external scheduler.
alter table public.prestige_boards add column valid_until timestamptz;
create function public.prestige_invalidate() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.prestige_boards set valid_until=null
 where id in ('popular','supporter') and enabled and (tg_argv[0]='both' or id=tg_argv[0]);
 return null;
end $$;
revoke all on function public.prestige_invalidate() from public,anon,authenticated;
create trigger prestige_membership after insert or update or delete on public.vip_subscriptions
 for each statement execute function public.prestige_invalidate('supporter');
create trigger prestige_receipts after insert or update or delete on public.prestige_settlements
 for each statement execute function public.prestige_invalidate('supporter');
create trigger prestige_moderation after insert or update or delete on public.prestige_review
 for each statement execute function public.prestige_invalidate('popular');
create trigger prestige_like_removed after update or delete on public.moment_likes
 for each statement execute function public.prestige_invalidate('popular');
create trigger prestige_moment_visibility after update of visibility,user_id or delete on public.moments
 for each statement execute function public.prestige_invalidate('popular');
create trigger prestige_visibility after update of profile_visibility,show_statistics,is_banned,is_vip,vip_expires_at,vip_tier or delete on public.profiles
 for each statement execute function public.prestige_invalidate('both');
create trigger prestige_account_visibility after update of confirmed,excluded,joined or delete on public.prestige_accounts
 for each row execute function public.prestige_invalidate('both');
create trigger prestige_board_switch after update of enabled on public.prestige_boards
 for each statement execute function public.prestige_invalidate('both');

create function public.prestige_refresh_distinctions() returns void language plpgsql security invoker set search_path='' as $$
declare deadline timestamptz;
begin
 if not exists(select from public.prestige_boards where id in ('popular','supporter') and enabled and (valid_until is null or valid_until<=now())) then return; end if;
 perform 1 from public.prestige_boards where id in ('supporter','popular') order by id for update;
 if not exists(select from public.prestige_boards where id in ('popular','supporter') and enabled and (valid_until is null or valid_until<=now())) then return; end if;
 select least(now()+interval '5 minutes',min(v.expires_at),min(p.vip_expires_at),
   min(v.paid_at+(floor(extract(epoch from now()-v.paid_at)/86400)+1)*interval '24 hours'))
 into deadline from public.prestige_paid v join public.profiles p using(user_id);
 delete from public.prestige_scores where board in ('popular','supporter');
 insert into public.prestige_scores(board,user_id,score,place)
 select board,user_id,score,place from public.prestige_distinctions;
 update public.prestige_boards set refreshed=now(),valid_until=deadline where id in ('popular','supporter') and enabled;
end $$;

create function public.prestige_refresh() returns void language plpgsql security invoker set search_path='' as $$
begin
 if exists(select from public.prestige_boards where id='readers' and refreshed>now()-interval '5 minutes') then return; end if;
 perform pg_advisory_xact_lock(hashtext('prestige-boards'));
 if exists(select from public.prestige_boards where id='readers' and refreshed>now()-interval '5 minutes') then return; end if;
 delete from public.prestige_scores where board in ('readers','completionists','achievements');
 insert into public.prestige_scores(board,user_id,score,place)
 with sizes as (select series_id,count(*) total from public.chapters where status='published' group by series_id),
 progress as (select r.user_id,c.series_id,count(*) ct from public.prestige_reads r join public.chapters c on c.id=r.chapter_id
 where c.status='published' group by r.user_id,c.series_id),
 candidates as (
 select 'readers' board,user_id,sum(ct)::bigint score from progress group by user_id
 union all select 'completionists',user_id,count(*) from progress join sizes using(series_id) join public.series s on s.id=series_id
 where s.status='completed' and ct=total group by user_id
 union all select 'achievements',u.user_id,count(distinct u.achievement_id) from public.user_achievements u
 join public.achievements a on a.id=u.achievement_id where u.unlocked_at<=now() group by u.user_id
 )
 select board,c.user_id,score,row_number() over(partition by board order by score desc,p.joined,c.user_id)
 from candidates c join public.prestige_visible p using(user_id)
 where score>0 and case when board='achievements' then p.show_achievements else p.show_statistics end;
 update public.prestige_boards set refreshed=now() where id in ('readers','completionists','achievements');
end $$;

create function public.prestige_board(category text,offset_rows int,viewer uuid default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare live boolean:=category in ('supporter','popular');
begin
 if live then perform public.prestige_refresh_distinctions(); else perform public.prestige_refresh(); end if;
 return (with visible as (
 select x.place,x.score,p.user_id,p.username,p.display_name,p.avatar_url from public.prestige_scores x join public.prestige_visible p using(user_id)
 where x.board=category and case when category='achievements' then p.show_achievements else p.show_statistics end
 order by x.place offset offset_rows limit 26)
 select jsonb_build_object('categories',(select jsonb_agg(id order by case id when 'readers' then 0 else 1 end,id) from public.prestige_boards where enabled),
 'updated',b.refreshed,'mine',(select place from public.prestige_scores join public.prestige_visible using(user_id) where board=category and user_id=viewer and case when category='achievements' then show_achievements else show_statistics end),
 'rows',coalesce((select jsonb_agg(visible order by place) from visible),'[]'))
 from public.prestige_boards b where id=category and enabled);
end $$;

-- Identity batches carry only valid IDs and labels. No payment details leave the server.
create function public.prestige_access(ids uuid[]) returns jsonb language sql volatile security invoker set search_path='' as $$
select public.prestige_refresh_distinctions();
with ranks as materialized (select user_id,place,string_agg(case board when 'popular' then 'Top Popular #' else 'Top Supporter #' end||place,' · ' order by board) label
 from public.prestige_scores s join public.prestige_boards b on b.id=s.board where b.enabled and board in ('popular','supporter') and user_id=any(ids) and place<=3 group by user_id,place),
 access_list as (select u.uid,c.id from unnest(ids) u(uid)
 left join public.prestige_accounts a on a.user_id=u.uid
 join public.profiles p on p.user_id=u.uid and not p.is_banned
 cross join public.cosmetic_catalog c
 left join public.cosmetic_entitlements e on e.user_id=u.uid and e.cosmetic_id=c.id
 where not coalesce(a.excluded,false) and c.metadata?'edition' and c.is_active and e.status is distinct from 'revoked' and case c.eligibility_type
 when 'rank' then exists(select from ranks where user_id=u.uid and place=(c.metadata->>'rank')::int)
 when 'creator' then exists(select from public.user_roles where user_id=u.uid and role='admin')
 when 'vip' then exists(select from public.prestige_paid v where v.user_id=u.uid and array_position(array['supporter','empress','founder'],v.plan_id)>=array_position(array['supporter','empress','founder'],c.vip_min_tier))
 when 'purchase' then exists(select from public.prestige_orders o where o.user_id=u.uid and o.edition=c.metadata->>'edition' and o.status='paid')
 when 'achievement' then exists(select from public.user_achievements ua join public.achievements ach on ach.id=ua.achievement_id
 where ua.user_id=u.uid and ach.slug=c.required_achievement_slug and c.id=any(ach.reward_cosmetic_ids))
 else false end)
select coalesce(jsonb_object_agg(uid,jsonb_build_object('ids',coalesce((select jsonb_agg(id) from access_list x where x.uid=u.uid),'[]'),
'labels',(select jsonb_object_agg(place,label) from ranks where user_id=u.uid))),'{}') from unnest(ids) u(uid)
$$;

-- Reserve a single offer from the database. There is no live payment path here.
create function public.prestige_reserve(uid uuid,product text) returns public.prestige_orders language plpgsql security invoker set search_path='' as $$
declare o public.prestige_orders;
begin
 perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid));
 insert into public.prestige_orders(user_id,edition,price)
 select uid,edition,test_price from public.prestige_products p join public.prestige_events e on e.id=p.event
 where p.enabled and e.enabled and now()>=starts and now()<ends and edition=product and test_price is not null
 and (select count(*) from public.cosmetic_catalog where metadata->>'edition'=product and is_active and eligibility_type='purchase')=8
 on conflict do nothing returning * into o;
 return o;
end $$;

create function public.prestige_settle(event_id text,kind text,order_key uuid,session_key text,ref text,buyer uuid,price_key text,amount int,unit text,paid_at timestamptz)
returns void language plpgsql security invoker set search_path='' as $$
declare o public.prestige_orders;
begin
 perform pg_advisory_xact_lock(hashtext('prestige-ref:'||ref));
 insert into public.prestige_webhooks values(event_id,ref,kind,now()) on conflict do nothing;
 if not found then return; end if;
 if kind='reversed' then
  update public.prestige_settlements set reversed=true where reference=ref;
  update public.prestige_orders set status='reversed',updated_at=now() where intent=ref returning * into o;
  if found then update public.cosmetic_entitlements set status='revoked' where grant_source='purchase' and source_record_id=o.id::text and user_id=o.user_id; end if;
  return;
 end if;
 select * into strict o from public.prestige_orders where id=order_key and session_id=session_key and user_id=buyer for update;
 if o.status<>'pending' then return; end if;
 if kind in ('failed','expired') then update public.prestige_orders set status=kind,updated_at=now() where id=o.id; return; end if;
 if kind<>'paid' or ref is null or o.price is distinct from price_key or not exists(
  select from public.prestige_products p join public.prestige_events e on e.id=p.event where edition=o.edition and cents=amount and currency=unit
  and o.created_at>=starts and paid_at>=o.created_at-interval '1 second' and paid_at<ends and paid_at<=now()+interval '1 minute')
 then raise exception 'Settlement mismatch'; end if;
 if exists(select from public.prestige_webhooks w where w.reference=ref and w.kind='reversed') then
  update public.prestige_orders set status='reversed',intent=ref,updated_at=now() where id=o.id; return;
 end if;
 update public.prestige_orders set status='paid',intent=ref,updated_at=now() where id=o.id;
 insert into public.cosmetic_entitlements(user_id,cosmetic_id,grant_source,source_record_id,status)
 select buyer,c.id,'purchase',o.id::text,'active' from public.cosmetic_catalog c where c.metadata->>'edition'=o.edition and c.eligibility_type='purchase'
 on conflict(user_id,cosmetic_id) do update set status='active',source_record_id=excluded.source_record_id where cosmetic_entitlements.grant_source='purchase';
 if (select count(*) from public.cosmetic_entitlements where user_id=buyer and source_record_id=o.id::text)<>8 then raise exception 'Incomplete package'; end if;
end $$;

create function public.prestige_manage(actor uuid,op text,target text,settings jsonb,reason_text text) returns void
language plpgsql security invoker set search_path='' as $$
declare before_row jsonb; new_rules jsonb;
begin
 if not exists(select from public.user_roles where user_id=actor and role='admin') or length(trim(coalesce(reason_text,'')))<6 then raise exception 'Forbidden'; end if;
 case op
 when 'event' then
  select to_jsonb(e) into before_row from public.prestige_events e where id=target for update;
  update public.prestige_events set starts=(settings->>'starts')::timestamptz,ends=(settings->>'ends')::timestamptz,enabled=(settings->>'enabled')::boolean where id=target;
 when 'product' then
  if (settings->>'enabled')::boolean and settings->>'price' is null then raise exception 'Missing test price'; end if;
  update public.prestige_products set enabled=(settings->>'enabled')::boolean,test_price=settings->>'price' where edition=target;
 when 'edition' then
  update public.cosmetic_catalog set is_active=(settings->>'enabled')::boolean where metadata->>'edition'=target;
 when 'review' then
  if settings->>'kind'='engagement' then
   perform 1 from public.moment_likes l join public.moments m on m.id=l.moment_id where l.id=target::uuid and actor not in (l.user_id,m.user_id) and l.user_id<>m.user_id;
  else
   perform 1 from public.series_requests where id=target::uuid and requested_by<>actor and status='approved' and reviewed_by<>requested_by;
  end if;
  if not found then raise exception 'Invalid review'; end if;
  insert into public.prestige_review values(settings->>'kind',target::uuid,(settings->>'enabled')::boolean,actor,now())
   on conflict(kind,source_id) do update set approved=excluded.approved,reviewer=actor,reviewed_at=now();
 when 'rules' then
  select eligibility_rules into strict before_row from public.achievements where slug=target and slug like 'quest-%' for update;
  new_rules:=settings->'rules';
  if new_rules is null or jsonb_typeof(new_rules)<>'object' or not new_rules?&array(select jsonb_object_keys(before_row))
   or not before_row?&array(select jsonb_object_keys(new_rules)) or new_rules->'event' is distinct from before_row->'event'
   or exists(select from jsonb_each_text(new_rules-'event') r where r.value is null or r.value::int<(before_row->>r.key)::int or r.value::int>100000)
   or exists(select from public.achievements where slug=target and rarity not in ('divine','mythic') and (new_rules->>'uniqueChapters')::int>=10000)
   then raise exception 'Invalid threshold'; end if;
  insert into public.prestige_versions select slug,rule_version,eligibility_rules,now() from public.achievements where slug=target on conflict do nothing;
  update public.achievements set eligibility_rules=new_rules,rule_version=rule_version+1 where slug=target;
 when 'reconcile' then
  perform 1 from public.prestige_accounts where user_id=target::uuid and confirmed and not excluded;
  if not found then raise exception 'Ineligible account'; end if;
  perform public.prestige_award(target::uuid);
  perform public.prestige_refresh_distinctions();
 when 'refresh' then
  update public.prestige_boards set refreshed=null,valid_until=null where id is not null;
  perform public.prestige_refresh_distinctions();
  perform public.prestige_refresh();
 else raise exception 'Unknown operation'; end case;
 if not found then raise exception 'Unknown target'; end if;
 insert into public.cosmetic_audit_log(actor_id,action,reason,metadata) values(actor,'prestige.'||op,trim(reason_text),jsonb_build_object('target',target,'before',before_row,'input',settings));
end $$;

create function public.prestige_receipt(subscription_id uuid,ref text,settled timestamptz) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext('prestige-ref:'||ref));
 insert into public.prestige_settlements(subscription,reference,paid_at,reversed)
 values(subscription_id,ref,settled,exists(select from public.prestige_webhooks where reference=ref and kind='reversed'))
 on conflict(subscription) do update set reference=excluded.reference,paid_at=excluded.paid_at,reversed=excluded.reversed
 where prestige_settlements.paid_at<excluded.paid_at;
end $$;
revoke all on function public.prestige_receipt(uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.prestige_receipt(uuid,text,timestamptz) to service_role;
-- New privileged functions are invoker-only. Do not grant them to browser roles.
do $$ declare fn regprocedure; begin
 for fn in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in
 ('prestige_stats','prestige_award','prestige_checkpoint','prestige_access','prestige_refresh','prestige_refresh_distinctions','prestige_board','prestige_reserve','prestige_settle','prestige_manage')
 loop
 execute format('revoke all on function %s from public,anon,authenticated',fn);
 execute format('grant execute on function %s to service_role',fn);
 end loop;
end $$;
CREATE OR REPLACE FUNCTION public.admin_manage_cosmetic_entitlement(
  _target_user_id uuid,
  _cosmetic_id text,
  _action text,
  _reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_role text := current_setting('role', true);
BEGIN
  IF v_role NOT IN ('postgres', 'service_role', 'supabase_admin')
     AND NOT public.has_role(v_actor, 'admin') THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF exists(select from public.cosmetic_catalog where id=_cosmetic_id and metadata?'edition') THEN
    raise exception 'Prestige requires source verification';
  END IF;
  IF _reason IS NULL OR length(trim(_reason)) < 3 THEN
    RAISE EXCEPTION 'A documented reason (min 3 chars) is required';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('cosmetics:' || _target_user_id::text));

  IF _action = 'grant' THEN
    INSERT INTO public.cosmetic_entitlements (user_id, cosmetic_id, grant_source, status, acquired_at, updated_at)
    VALUES (_target_user_id, _cosmetic_id, 'admin_grant', 'active', now(), now())
    ON CONFLICT (user_id, cosmetic_id) DO UPDATE
      SET status = 'active',
          grant_source = 'admin_grant',
          updated_at = now();
  ELSIF _action = 'revoke' THEN
    UPDATE public.cosmetic_entitlements
    SET status = 'revoked', updated_at = now()
    WHERE user_id = _target_user_id AND cosmetic_id = _cosmetic_id;
  ELSE
    RAISE EXCEPTION 'Unsupported action: %', _action;
  END IF;

  INSERT INTO public.cosmetic_audit_log (actor_id, target_user_id, cosmetic_id, action, reason)
  VALUES (v_actor, _target_user_id, _cosmetic_id, _action, trim(_reason));

  RETURN jsonb_build_object('ok', true, 'action', _action, 'cosmetic_id', _cosmetic_id);
END;
$$;

create or replace function public.save_atelier_equipment(_user_id uuid, _equipment jsonb, _earned text[])
returns void language plpgsql security invoker set search_path='' as $$
declare
  _tier text;
  _is_admin boolean;
  _badge_ids text[];
  _title text;
  _access jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('cosmetics:' || _user_id::text));
  select case when is_vip and (vip_expires_at is null or vip_expires_at>now()) then vip_tier end
    into strict _tier from public.profiles where user_id=_user_id for update;
  select exists(
    select 1 from public.user_roles where user_id=_user_id and role='admin'
  ) into _is_admin;

  perform public.prestige_award(_user_id);
  _access:=public.prestige_access(array[_user_id])->_user_id::text->'ids';
  _earned:=array(select slug from unnest(_earned) slug where slug not like 'quest-%');
  -- The server computes the earned list from verified progress, never request JSON.
  insert into public.user_achievements(user_id,achievement_type,achievement_id,rule_version)
  select _user_id,a.slug,a.id,a.rule_version from public.achievements a
  where a.slug=any(_earned) and a.is_active and not a.is_legacy and a.catalog_status='active_catalog'
  and not exists(select 1 from public.user_achievements u where u.user_id=_user_id and u.achievement_id=a.id)
  on conflict do nothing;

  insert into public.cosmetic_entitlements(user_id,cosmetic_id,grant_source,source_record_id,status)
  select _user_id,c.id,'achievement',a.slug,'active'
  from public.achievements a join public.cosmetic_catalog c on c.required_achievement_slug=a.slug
  where a.slug=any(_earned) and a.is_active and not a.is_legacy and a.catalog_status='active_catalog'
  and c.eligibility_type='achievement' and c.is_active and c.id=any(a.reward_cosmetic_ids)
  on conflict(user_id,cosmetic_id) do nothing;
  if _equipment is null then

    return;
  end if;
  _badge_ids:=array(select jsonb_array_elements_text(_equipment->'featuredBadgeIds'));
  if cardinality(_badge_ids)>6 then raise exception 'Badge limit exceeded'; end if;
  if exists(
    with requested(slot,id) as (
      values ('avatar_decoration',_equipment->>'avatarDecorationId'),('profile_frame',_equipment->>'profileFrameId'),
        ('nameplate',_equipment->>'nameplateId'),('name_style',_equipment->>'nameStyleId'),('tag',_equipment->>'tagId'),
        ('title',_equipment->>'titleId'),('profile_effect',_equipment->>'profileEffectId')
      union all select 'achievement_badge',unnest(_badge_ids)
    ), earned as (
      select coalesce(a.slug,u.achievement_type) slug from public.user_achievements u
      left join public.achievements a on a.id=u.achievement_id where u.user_id=_user_id
    )
    select 1 from requested r left join public.cosmetic_catalog c on c.id=r.id and c.slot=r.slot
    left join public.cosmetic_entitlements e on e.user_id=_user_id and e.cosmetic_id=c.id
    where r.id is not null and not coalesce(
      (r.slot='achievement_badge' and c.id is null and (
        r.id in (select slug from earned)
        or (_is_admin and r.id not like 'quest-%' and exists(select 1 from public.achievements a where a.slug=r.id))
      ))
      or (c.is_active and c.metadata?'edition' and _access ? c.id)
      or (c.is_active and not(c.metadata?'edition') and (
        _is_admin
        or (e.status is distinct from 'revoked' and (
          c.eligibility_type='default'
          or (e.status='active' and e.grant_source<>'vip' and (e.expires_at is null or e.expires_at>now()))
          or (c.eligibility_type='achievement' and c.required_achievement_slug in (select slug from earned))
          or (c.eligibility_type='vip' and array_position(array['supporter','empress','founder'],_tier)>=
                array_position(array['supporter','empress','founder'],c.vip_min_tier))
        ))
      )),false)
  ) then raise exception 'Invalid slot or unavailable entitlement' using errcode='42501'; end if;

  insert into public.user_equipped_cosmetics(user_id,avatar_decoration_id,profile_frame_id,nameplate_id,
    name_style_id,tag_id,title_id,profile_effect_id,featured_badge_ids,hide_optional_badges)
  values (_user_id,_equipment->>'avatarDecorationId',_equipment->>'profileFrameId',_equipment->>'nameplateId',
    _equipment->>'nameStyleId',_equipment->>'tagId',_equipment->>'titleId',_equipment->>'profileEffectId',
    _badge_ids,coalesce((_equipment->>'hideOptionalBadges')::boolean,false))
  on conflict(user_id) do update set avatar_decoration_id=excluded.avatar_decoration_id,
    profile_frame_id=excluded.profile_frame_id,nameplate_id=excluded.nameplate_id,name_style_id=excluded.name_style_id,
    tag_id=excluded.tag_id,title_id=excluded.title_id,profile_effect_id=excluded.profile_effect_id,
    featured_badge_ids=excluded.featured_badge_ids,hide_optional_badges=excluded.hide_optional_badges,updated_at=now();

  select display_label into _title from public.cosmetic_catalog where id=_equipment->>'titleId';
  update public.profiles set reader_settings=coalesce(reader_settings,'{}'::jsonb)||jsonb_build_object('equippedCosmetics',_equipment),
    avatar_frame=_equipment->>'avatarDecorationId',reader_title=case
      when reader_title in ('Shadow Monarch','Binge Sovereign','Night Owl','Day-One Reader','Lore Keeper','Scanlation Patron') then reader_title
      else _title end,
    equipped_badge_ids=_badge_ids where user_id=_user_id;
end;
$$;
revoke all on function public.save_atelier_equipment(uuid,jsonb,text[]) from public,anon,authenticated;
grant execute on function public.save_atelier_equipment(uuid,jsonb,text[]) to service_role;


notify pgrst,'reload schema';
commit;
