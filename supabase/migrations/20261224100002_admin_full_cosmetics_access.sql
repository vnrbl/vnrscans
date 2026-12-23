-- Allow server-verified admins to equip any active cosmetic or achievement badge
-- while preserving strict server-only entitlement enforcement for all other users.
create or replace function public.save_atelier_equipment(_user_id uuid, _equipment jsonb, _earned text[])
returns void language plpgsql security invoker set search_path='' as $$
declare
  _tier text;
  _is_admin boolean;
  _badge_ids text[];
  _title text;
begin
  perform pg_advisory_xact_lock(hashtext('cosmetics:' || _user_id::text));
  select case when is_vip and (vip_expires_at is null or vip_expires_at>now()) then vip_tier end
    into strict _tier from public.profiles where user_id=_user_id for update;
  select exists(
    select 1 from public.user_roles where user_id=_user_id and role='admin'
  ) into _is_admin;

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
    perform public.recompute_user_progression_and_achievements(_user_id);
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
        or (_is_admin and exists(select 1 from public.achievements a where a.slug=r.id))
      ))
      or (c.is_active and (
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
