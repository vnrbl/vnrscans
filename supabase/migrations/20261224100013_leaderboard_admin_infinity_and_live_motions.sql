-- Synchronize Cultivation Realms leaderboard with Admin Max Everything
-- (Primordial Dao Ancestor · Lv. ∞ · ∞ Qi) and return is_admin on board rows.
begin;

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
    cross join interval_utc
    where r.completed_at >= lo and r.completed_at < hi
    group by r.user_id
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

create or replace function public.progression_board(
  num int,
  category text,
  offset_rows int,
  viewer uuid,
  term text default ''
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  stamp timestamptz;
begin
  if num is null or num < 0 or num > public.current_season() or offset_rows < 0 or length(term) > 64
     or not exists (select from public.prestige_boards where enabled and id = category)
     or (num > 0 and category not in ('readers', 'completionists', 'achievements')) then
    return null;
  end if;

  if num > 0 then
    perform public.refresh_season(num);
    select refreshed into stamp from public.season_snapshots where season = num;
  else
    if category in ('popular', 'supporter') then
      perform public.prestige_refresh_distinctions();
    else
      perform public.prestige_refresh();
    end if;
    select refreshed into stamp from public.prestige_boards where id = category;
  end if;

  return (
    with scores as not materialized (
      select user_id, place, score, previous_place, qualified
      from public.prestige_scores
      where num = 0 and board = category
      union all
      select user_id, place, score, previous_place, qualified
      from public.season_scores
      where num > 0 and board = category and season = num
    ),
    visible as not materialized (
      select
        place,
        score,
        previous_place - place as movement,
        qualified,
        user_id,
        username,
        display_name,
        avatar_url
      from scores
      join public.prestige_visible using (user_id)
      where case when category = 'achievements' then show_achievements else show_statistics end
    ),
    page as (
      select *
      from visible
      where term = '' or strpos(lower(concat_ws(' ', username, display_name)), lower(term)) > 0
      order by place
      limit 26
      offset offset_rows
    ),
    enriched as (
      select
        page.*,
        exists (select 1 from public.user_roles ur where ur.user_id = page.user_id and ur.role = 'admin') as is_admin,
        case
          when category = 'cultivation' then
            case
              when exists (select 1 from public.user_roles ur where ur.user_id = page.user_id and ur.role = 'admin') then 100
              else (
                select public.progress_level(p, public.progression_rules(1))
                from public.earned_progress p
                where p.user_id = page.user_id
              )
            end
        end as level
      from page
    ),
    mine as (
      select * from visible where user_id = viewer
    )
    select jsonb_build_object(
      'categories', (
        select jsonb_agg(id order by case id when 'readers' then 0 else 1 end, id)
        from public.prestige_boards
        where enabled and (num = 0 or id in ('readers', 'achievements', 'completionists'))
      ),
      'updated', stamp,
      'season', num,
      'mine', (select place from mine),
      'distance', (
        select greatest(0, v.score - m.score + 1)
        from mine m
        join visible v on v.place = m.place - 1
        where category <> 'cultivation'
      ),
      'podium', public.podium_rules(),
      'rows', coalesce((select jsonb_agg(enriched order by place) from enriched), '[]')
    )
  );
end $$;

revoke all on function public.progression_board(int, text, int, uuid, text) from public, anon, authenticated;
grant execute on function public.progression_board(int, text, int, uuid, text) to service_role;

-- Force immediate refresh of Cultivation Realms & all-time boards
update public.prestige_boards
set refreshed = null
where id not in ('supporter', 'popular');
select public.prestige_refresh();

notify pgrst, 'reload schema';
commit;
