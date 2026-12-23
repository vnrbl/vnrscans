-- Additive Winter Solstice / Christmas Event Hub migration:
-- 1. Seeds the 8-piece "Christmas Sovereign" collection into cosmetic_catalog
--    and quest-christmas-sovereign (is_active = false, preserving owner-approval gating).
-- 2. Initializes configurable winter event window in prestige_events if unset.
-- 3. Creates RLS-protected christmas_event_claims with primary-key duplicate-claim protection.

begin;

insert into public.cosmetic_catalog (
  id, slug, collection, name, description, slot, rarity, eligibility_type,
  required_achievement_slug, vip_min_tier, asset_svg, static_fallback_svg,
  animated, accent_color, secondary_color, display_label, unlock_hint,
  version, permanent_on_vip_end, metadata
) values
  ('p-christmas-sovereign-avatar_decoration', 'p-christmas-sovereign-avatar_decoration', 'Christmas Sovereign', 'Christmas Sovereign Halo', 'YuleCrown inlay · Christmas Sovereign collection', 'avatar_decoration', 'limited', 'achievement', 'quest-christmas-sovereign', null, '/cosmetics/svg/p-christmas-sovereign-avatar_decoration.svg', '/cosmetics/svg/p-christmas-sovereign-avatar_decoration.svg', true, '#103c2f', '#d9b674', null, '90 new event chapters + 14 event days', 3, true, '{"edition":"christmas-sovereign","motion":"ascend"}'::jsonb),
  ('p-christmas-sovereign-profile_frame', 'p-christmas-sovereign-profile_frame', 'Christmas Sovereign', 'Christmas Sovereign Surround', 'YuleCrown inlay · Christmas Sovereign collection', 'profile_frame', 'limited', 'achievement', 'quest-christmas-sovereign', null, '/cosmetics/svg/p-christmas-sovereign-profile_frame.svg', '/cosmetics/svg/p-christmas-sovereign-profile_frame.svg', true, '#103c2f', '#d9b674', null, '90 new event chapters + 14 event days', 3, true, '{"edition":"christmas-sovereign","motion":"ascend"}'::jsonb),
  ('p-christmas-sovereign-nameplate', 'p-christmas-sovereign-nameplate', 'Christmas Sovereign', 'Christmas Sovereign Plaque', 'YuleCrown inlay · Christmas Sovereign collection', 'nameplate', 'limited', 'achievement', 'quest-christmas-sovereign', null, '/cosmetics/svg/p-christmas-sovereign-nameplate.svg', '/cosmetics/svg/p-christmas-sovereign-nameplate.svg', true, '#103c2f', '#d9b674', null, '90 new event chapters + 14 event days', 3, true, '{"edition":"christmas-sovereign","motion":"ascend"}'::jsonb),
  ('p-christmas-sovereign-name_style', 'p-christmas-sovereign-name_style', 'Christmas Sovereign', 'Christmas Sovereign Lettering', 'YuleCrown inlay · Christmas Sovereign collection', 'name_style', 'limited', 'achievement', 'quest-christmas-sovereign', null, '/cosmetics/svg/p-christmas-sovereign-name_style.svg', '/cosmetics/svg/p-christmas-sovereign-name_style.svg', true, '#103c2f', '#d9b674', null, '90 new event chapters + 14 event days', 3, true, '{"edition":"christmas-sovereign","motion":"ascend"}'::jsonb),
  ('p-christmas-sovereign-tag', 'p-christmas-sovereign-tag', 'Christmas Sovereign', 'Christmas Sovereign Mark', 'YuleCrown inlay · Christmas Sovereign collection', 'tag', 'limited', 'achievement', 'quest-christmas-sovereign', null, '/cosmetics/svg/p-christmas-sovereign-tag.svg', '/cosmetics/svg/p-christmas-sovereign-tag.svg', true, '#103c2f', '#d9b674', 'YuleCrown', '90 new event chapters + 14 event days', 3, true, '{"edition":"christmas-sovereign","motion":"ascend"}'::jsonb),
  ('p-christmas-sovereign-title', 'p-christmas-sovereign-title', 'Christmas Sovereign', 'Christmas Sovereign Title', 'YuleCrown inlay · Christmas Sovereign collection', 'title', 'limited', 'achievement', 'quest-christmas-sovereign', null, '/cosmetics/svg/p-christmas-sovereign-title.svg', '/cosmetics/svg/p-christmas-sovereign-title.svg', true, '#103c2f', '#d9b674', 'Christmas Sovereign', '90 new event chapters + 14 event days', 3, true, '{"edition":"christmas-sovereign","motion":"ascend"}'::jsonb),
  ('p-christmas-sovereign-achievement_badge', 'p-christmas-sovereign-achievement_badge', 'Christmas Sovereign', 'Christmas Sovereign Seal', 'YuleCrown inlay · Christmas Sovereign collection', 'achievement_badge', 'limited', 'achievement', 'quest-christmas-sovereign', null, '/cosmetics/svg/p-christmas-sovereign-achievement_badge.svg', '/cosmetics/svg/p-christmas-sovereign-achievement_badge.svg', true, '#103c2f', '#d9b674', null, '90 new event chapters + 14 event days', 3, true, '{"edition":"christmas-sovereign","motion":"ascend"}'::jsonb),
  ('p-christmas-sovereign-profile_effect', 'p-christmas-sovereign-profile_effect', 'Christmas Sovereign', 'Christmas Sovereign Reveal', 'YuleCrown inlay · Christmas Sovereign collection', 'profile_effect', 'limited', 'achievement', 'quest-christmas-sovereign', null, '/cosmetics/svg/p-christmas-sovereign-profile_effect.svg', '/cosmetics/svg/p-christmas-sovereign-profile_effect.svg', true, '#103c2f', '#d9b674', null, '90 new event chapters + 14 event days', 3, true, '{"edition":"christmas-sovereign","motion":"ascend"}'::jsonb)
on conflict (id) do update
  set asset_svg = excluded.asset_svg,
      static_fallback_svg = excluded.static_fallback_svg,
      accent_color = excluded.accent_color,
      secondary_color = excluded.secondary_color,
      metadata = excluded.metadata
  where public.cosmetic_catalog.version = excluded.version;

update public.cosmetic_catalog
set accent_color = '#a52639',
    secondary_color = '#d9b674'
where metadata->>'edition' = 'holly-gold'
  and version = 3;

insert into public.achievements (
  slug, name, description, category, rarity, rule_version, is_legacy,
  catalog_status, is_active, reward_cosmetic_ids, eligibility_rules
) values (
  'quest-christmas-sovereign',
  'Christmas Sovereign',
  '90 new event chapters + 14 event days',
  'seasonal',
  'limited',
  3,
  false,
  'active_catalog',
  false,
  array[
    'p-christmas-sovereign-avatar_decoration',
    'p-christmas-sovereign-profile_frame',
    'p-christmas-sovereign-nameplate',
    'p-christmas-sovereign-name_style',
    'p-christmas-sovereign-tag',
    'p-christmas-sovereign-title',
    'p-christmas-sovereign-achievement_badge',
    'p-christmas-sovereign-profile_effect'
  ]::text[],
  '{"event":"winter","eventChapters":90,"eventDays":14}'::jsonb
)
on conflict (slug) where slug is not null do nothing;

insert into public.prestige_versions (slug, version, rules, created_at)
select slug, rule_version, eligibility_rules, now()
from public.achievements
where slug = 'quest-christmas-sovereign'
on conflict do nothing;

-- Configure default winter event window only when unset (configurable anytime by Admin)
update public.prestige_events
set starts = '2026-12-15T00:00:00Z'::timestamptz,
    ends = '2027-01-15T23:59:59Z'::timestamptz,
    enabled = true
where id = 'winter'
  and starts is null
  and ends is null;

create table if not exists public.christmas_event_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null default 'winter' references public.prestige_events(id) on delete cascade,
  mission_slug text not null check (
    mission_slug in (
      'advent-first-chapter',
      'advent-three-genres',
      'advent-three-day-streak',
      'advent-ten-chapters',
      'advent-series-complete',
      'easter-egg-bell'
    )
  ),
  claimed_at timestamptz not null default now(),
  primary key (user_id, event_id, mission_slug)
);

create index if not exists idx_christmas_event_claims_event_time
  on public.christmas_event_claims(event_id, claimed_at desc);

alter table public.christmas_event_claims enable row level security;

revoke all on public.christmas_event_claims from public, anon;
grant select on public.christmas_event_claims to authenticated;
grant select, insert, update, delete on public.christmas_event_claims to service_role;

drop policy if exists "Users can read own christmas event claims" on public.christmas_event_claims;
create policy "Users can read own christmas event claims"
  on public.christmas_event_claims
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';

commit;
