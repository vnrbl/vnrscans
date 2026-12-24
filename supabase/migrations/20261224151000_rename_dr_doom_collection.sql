-- Correct Avengers: Doomsday character collection labels from "Dr. Doomsday" to "Dr. Doom"
begin;

update public.cosmetic_catalog set
  collection = 'Dr. Doom',
  name = replace(replace(name, 'Dr. Doomsday', 'Dr. Doom'), 'Iron Oath', 'Dr. Doom'),
  description = 'Dr. Doom iron mask & emerald hood · Dr. Doom (Avengers: Doomsday) collection',
  display_label = case slot when 'tag' then 'Doom' when 'title' then 'Dr. Doom' else display_label end
where metadata->>'edition' = 'iron-oath';

update public.cosmetic_catalog set
  collection = 'Doom''s Mantle',
  name = replace(replace(name, 'Doomsday Mantle', 'Doom''s Mantle'), 'Emerald Dominion', 'Doom''s Mantle'),
  description = 'Emerald sovereign cloak & brass clasps · Doom''s Mantle (Avengers: Doomsday) collection',
  display_label = case slot when 'tag' then 'Mantle' when 'title' then 'Doom''s Mantle' else display_label end
where metadata->>'edition' = 'emerald-dominion';

update public.cosmetic_catalog set
  collection = 'Throne of Doom',
  name = replace(name, 'Throne of Doomsday', 'Throne of Doom'),
  description = 'Armored citadel throne & viridian runes · Throne of Doom (Avengers: Doomsday) collection',
  display_label = case slot when 'tag' then 'Bastion' when 'title' then 'Throne of Doom' else display_label end
where metadata->>'edition' = 'throne-of-doom';

update public.achievements set name = 'Dr. Doom' where slug = 'quest-iron-oath';

commit;
