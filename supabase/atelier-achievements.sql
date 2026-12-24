-- MommyScans achievement definitions (rule version 2).
-- Run after 20261224100000_collectible_cosmetics_and_achievements.sql and before
-- enabling save_atelier_equipment writes. Idempotent: updates by slug and keeps
-- existing achievement ids, user unlocks, xp rewards and durations untouched.
insert into public.achievements (slug,name,description,category,rarity,rule_version,is_legacy,catalog_status,reward_cosmetic_ids,eligibility_rules) values
('first-chapter','First Chapter','Complete 1 unique published chapter.','reading','common',2,false,'active_catalog',array['deco-inkbound','nameplate-inkbound','tag-inkbound']::text[],'{"uniqueChapters":1}'::jsonb),
('archive-initiate','Archive Initiate','Complete 15 unique published chapters across at least 2 series.','reading','common',2,false,'active_catalog',array['frame-inkbound','title-inkbound']::text[],'{"uniqueChapters":15,"uniqueSeries":2}'::jsonb),
('bibliophile','Bibliophile','Complete 100 unique published chapters across at least 5 series.','reading','uncommon',2,false,'active_catalog',array['deco-jade-archive','nameplate-jade-archive','namestyle-jade-serif','title-jade-archive']::text[],'{"uniqueChapters":100,"uniqueSeries":5}'::jsonb),
('chronicle-keeper','Chronicle Keeper','Complete 300 unique published chapters across at least 10 series.','reading','rare',2,false,'active_catalog',array['deco-crimson-chronicle','nameplate-crimson-chronicle','tag-crimson-chronicle']::text[],'{"uniqueChapters":300,"uniqueSeries":10}'::jsonb),
('genre-wanderer','Genre Wanderer','Complete chapters from at least 5 distinct catalog genres.','exploration','uncommon',2,false,'active_catalog',array['frame-jade-archive']::text[],'{"distinctGenres":5}'::jsonb),
('genre-scholar','Genre Scholar','Complete chapters from at least 12 distinct catalog genres.','exploration','rare',2,false,'active_catalog',array['frame-moonlit-librarian']::text[],'{"distinctGenres":12}'::jsonb),
('myriad-curator','Myriad Curator','Complete chapters from at least 20 distinct catalog genres.','exploration','epic',2,false,'active_catalog',array['frame-astral-codex']::text[],'{"distinctGenres":20}'::jsonb),
('first-finale','First Finale','Finish every published chapter of 1 completed series.','completion','uncommon',2,false,'active_catalog','{}'::text[],'{"completedSeries":1}'::jsonb),
('folio-finisher','Folio Finisher','Finish every published chapter of 3 completed series.','completion','rare',2,false,'active_catalog',array['frame-crimson-chronicle']::text[],'{"completedSeries":3}'::jsonb),
('steadfast-reader','Steadfast Reader','Complete verified reading activity on 14 distinct days (no streak required).','longevity','uncommon',2,false,'active_catalog',array['title-moonlit-librarian']::text[],'{"distinctActiveDays":14}'::jsonb),
('seasoned-patron','Seasoned Patron','Active on 45 distinct days with an account at least 60 days old.','longevity','rare',2,false,'active_catalog',array['deco-moonlit-librarian','nameplate-moonlit-librarian']::text[],'{"distinctActiveDays":45,"accountAgeDays":60}'::jsonb),
('veteran-archivist','Veteran Archivist','Active on 120 distinct days with an account at least 180 days old.','longevity','epic',2,false,'active_catalog',array['deco-astral-codex','nameplate-astral-codex','effect-astral-glint']::text[],'{"distinctActiveDays":120,"accountAgeDays":180}'::jsonb),
('ancient-keeper','Ancient Keeper','Active on 270 distinct days with an account at least 365 days old.','longevity','legendary',2,false,'active_catalog',array['deco-eternal-archive','frame-eternal-archive','title-eternal-archive']::text[],'{"distinctActiveDays":270,"accountAgeDays":365}'::jsonb),
('thoughtful-critic','Thoughtful Critic','Submit verified ratings on 10 distinct series.','community','uncommon',2,false,'active_catalog','{}'::text[],'{"uniqueRatingsGiven":10}'::jsonb),
('moment-archivist','Moment Archivist','Publish 5 Moments that each receive at least 1 community like.','community','rare',2,false,'active_catalog','{}'::text[],'{"momentsWithLikes":5}'::jsonb),
('series-completionist','Series Completionist','Finish every published chapter of 10 completed series.','completion','epic',2,false,'future_catalog','{}'::text[],'{"completedSeries":10}'::jsonb),
('grand-archivist','Grand Archivist','Complete 1,500 unique chapters across 25+ series and 60 distinct days.','reading','epic',2,false,'future_catalog','{}'::text[],'{"uniqueChapters":1500,"uniqueSeries":25,"distinctActiveDays":60}'::jsonb),
('eternal-reader','The Eternal Reader','Complete 5,000 unique chapters across 50+ series and 180 distinct days.','reading','legendary',2,false,'future_catalog','{}'::text[],'{"uniqueChapters":5000,"uniqueSeries":50,"distinctActiveDays":180}'::jsonb),
('living-archive','The Living Archive','Complete 10,000 unique chapters across 100+ series and 365 distinct days.','reading','mythic',2,false,'future_catalog',array['nameplate-eternal-archive']::text[],'{"uniqueChapters":10000,"uniqueSeries":100,"distinctActiveDays":365,"accountAgeDays":365}'::jsonb),
('legacy-bookworm','Bookworm (Legacy v1)','Legacy milestone: read 10 chapters under v1 rules.','legacy','uncommon',1,true,'legacy','{}'::text[],'{"uniqueChapters":10}'::jsonb),
('legacy-marathon-reader','Marathon Reader (Legacy v1)','Legacy milestone: read 100 chapters under v1 rules.','legacy','rare',1,true,'legacy','{}'::text[],'{"uniqueChapters":100}'::jsonb),
('legacy-week-warrior','Week Warrior (Legacy v1)','Legacy milestone: maintain a 7-day reading streak under v1 rules.','legacy','epic',1,true,'legacy','{}'::text[],'{"legacyStreakDays":7}'::jsonb)
on conflict (slug) where slug is not null do update set
  name=excluded.name,
  description=excluded.description,
  category=excluded.category,
  rarity=excluded.rarity,
  rule_version=excluded.rule_version,
  is_legacy=excluded.is_legacy,
  catalog_status=excluded.catalog_status,
  reward_cosmetic_ids=excluded.reward_cosmetic_ids,
  eligibility_rules=excluded.eligibility_rules;
