-- Keep the 20261223 guard on client writes. Only a trusted writer executing
-- inside a definer function may change Qi and level under a reader session.
begin;
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  acting_role text;
BEGIN
  acting_role := current_setting('role', true);
  IF acting_role IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.is_vip IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'Not allowed to set is_vip' USING ERRCODE = '42501';
    END IF;
    IF NEW.vip_tier IS NOT NULL THEN
      RAISE EXCEPTION 'Not allowed to set vip_tier' USING ERRCODE = '42501';
    END IF;
    IF NEW.vip_expires_at IS NOT NULL THEN
      RAISE EXCEPTION 'Not allowed to set vip_expires_at' USING ERRCODE = '42501';
    END IF;
    IF NEW.username_changed_at IS NOT NULL THEN
      RAISE EXCEPTION 'Not allowed to set username_changed_at' USING ERRCODE = '42501';
    END IF;
    IF NEW.experience_points IS DISTINCT FROM 0 THEN
      RAISE EXCEPTION 'Not allowed to set experience_points' USING ERRCODE = '42501';
    END IF;
    IF NEW.user_level IS DISTINCT FROM 1 THEN
      RAISE EXCEPTION 'Not allowed to set user_level' USING ERRCODE = '42501';
    END IF;
    IF NEW.is_banned IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'Not allowed to set is_banned' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.is_vip IS DISTINCT FROM OLD.is_vip THEN
    RAISE EXCEPTION 'Not allowed to modify is_vip' USING ERRCODE = '42501';
  END IF;
  IF NEW.vip_tier IS DISTINCT FROM OLD.vip_tier THEN
    RAISE EXCEPTION 'Not allowed to modify vip_tier' USING ERRCODE = '42501';
  END IF;
  IF NEW.vip_expires_at IS DISTINCT FROM OLD.vip_expires_at THEN
    RAISE EXCEPTION 'Not allowed to modify vip_expires_at' USING ERRCODE = '42501';
  END IF;
  IF NEW.username_changed_at IS DISTINCT FROM OLD.username_changed_at THEN
    RAISE EXCEPTION 'Not allowed to modify username_changed_at' USING ERRCODE = '42501';
  END IF;
  IF current_user NOT IN ('postgres','service_role','supabase_admin') AND NEW.experience_points IS DISTINCT FROM OLD.experience_points THEN
    RAISE EXCEPTION 'Not allowed to modify experience_points' USING ERRCODE = '42501';
  END IF;
  IF current_user NOT IN ('postgres','service_role','supabase_admin') AND NEW.user_level IS DISTINCT FROM OLD.user_level THEN
    RAISE EXCEPTION 'Not allowed to modify user_level' USING ERRCODE = '42501';
  END IF;
  IF NEW.is_banned IS DISTINCT FROM OLD.is_banned THEN
    RAISE EXCEPTION 'Not allowed to modify is_banned' USING ERRCODE = '42501';
  END IF;
  IF NEW.ban_reason IS DISTINCT FROM OLD.ban_reason THEN
    RAISE EXCEPTION 'Not allowed to modify ban_reason' USING ERRCODE = '42501';
  END IF;
  IF NEW.banned_at IS DISTINCT FROM OLD.banned_at THEN
    RAISE EXCEPTION 'Not allowed to modify banned_at' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

create or replace function public._grant_xp(
  _user_id        uuid,
  _amount         integer,
  _source         text,
  _reference_id   uuid    default null,
  _reference_type text    default null,
  _description    text    default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted boolean;
  v_is_admin boolean := false;
begin
  if _amount <= 0 or _user_id is null then
    return 0;
  end if;

  select exists (
    select 1 from public.user_roles ur where ur.user_id = _user_id and ur.role = 'admin'
  ) into v_is_admin;


  -- Insert into ledger using partial unique index conflict target (NOT ON CONSTRAINT)
  insert into public.xp_transactions (user_id, amount, source, reference_id, reference_type, description)
  values (_user_id, _amount, _source, _reference_id, _reference_type, _description)
  on conflict (user_id, source, reference_id) where reference_id is not null do nothing
  returning true into v_inserted;

  if not coalesce(v_inserted, false) then
    return 0;
  end if;

  -- If user is admin / Dao Ancestor, do not increment profile points (boundless Qi)
  if coalesce(v_is_admin, false) then
    return _amount;
  end if;

  update public.profiles
  set experience_points = coalesce(experience_points, 0) + _amount,
      user_level = least(100,floor(sqrt(coalesce(experience_points, 0) + _amount) / 2) + 1)
  where user_id = _user_id;

  return _amount;
end;
$$;

revoke all on function public._grant_xp(uuid, integer, text, uuid, text, text) from public, anon, authenticated;

-- The reader's completion RPC and the final checkpoint can arrive in either order.
-- Use only the verified record to credit Qi, once per chapter number across sources.
create or replace function public.credit_verified_chapter(uid uuid,chapter uuid) returns int
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare ch public.chapters; delta int:=0;
begin
  select * into strict ch from public.chapters where id=chapter;
  if ch.status<>'published' or not exists(select from public.prestige_reads where user_id=uid and chapter_id=chapter) then return 0; end if;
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
end $$;
revoke all on function public.credit_verified_chapter(uuid,uuid) from public,anon,authenticated;
grant execute on function public.credit_verified_chapter(uuid,uuid) to service_role;

create or replace function public.prestige_checkpoint(uid uuid,chapter uuid,step text,joined_at timestamptz,verified boolean,page_key uuid default null)
returns text language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare s public.prestige_sessions; pages int; actual_page int; t timestamptz:=now(); qi int:=0;
begin
 perform pg_advisory_xact_lock(hashtext('cosmetics:'||uid));
 insert into public.prestige_accounts(user_id,joined,confirmed) values(uid,joined_at,verified) on conflict(user_id) do update set confirmed=excluded.confirmed
 where prestige_accounts.confirmed is distinct from excluded.confirmed;
 if not verified or not exists(select from public.profiles p join public.prestige_accounts a using(user_id) where user_id=uid and not p.is_banned and not a.excluded) then return 'ineligible'; end if;
 if exists(select from public.prestige_reads r join public.chapters old on old.id=r.chapter_id
    join public.chapters c on c.id=chapter and old.series_id=c.series_id and old.chapter_number=c.chapter_number
    where r.user_id=uid) then return 'recorded'; end if;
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
  if found then qi:=public.credit_verified_chapter(uid,chapter); end if;
  return array_to_string(array[case when qi>0 then 'credited' else 'recorded' end] || public.prestige_award(uid),':');
 end if;
 return 'wait';
end $$;



-- Preserve completion history and the existing RPC shape. The client cannot mint Qi.
create or replace function public.award_chapter_completion_xp(_chapter_id uuid)
returns table (xp_gained int, source text, description text, total_xp int, new_level int, leveled_up boolean)
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare uid uuid:=auth.uid(); ch public.chapters;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  select * into strict ch from public.chapters where id=_chapter_id and status='published';
  insert into public.reading_history(user_id,series_id,chapter_id,progress,xp_awarded,updated_at)
  select uid,ch.series_id,c.id,100,
    exists(select from public.prestige_reads where user_id=uid and chapter_id=_chapter_id),now()
  from public.chapters c where c.series_id=ch.series_id and c.chapter_number=ch.chapter_number and c.status='published'
  on conflict(user_id,chapter_id) do update set progress=100,updated_at=now(),
    xp_awarded=public.reading_history.xp_awarded or excluded.xp_awarded;
  return;
end $$;
revoke execute on function public.award_chapter_completion_xp(uuid) from public,anon;
grant execute on function public.award_chapter_completion_xp(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
