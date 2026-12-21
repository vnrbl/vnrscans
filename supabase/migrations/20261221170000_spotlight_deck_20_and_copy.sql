-- Expand Big Card Deck / Spotlight Carousel to support 20 slides with editable hero copy
ALTER TABLE public.carousel_items
  ADD COLUMN IF NOT EXISTS headline_top TEXT,
  ADD COLUMN IF NOT EXISTS headline_bottom TEXT,
  ADD COLUMN IF NOT EXISTS accent_tagline TEXT,
  ADD COLUMN IF NOT EXISTS banner_url TEXT;

-- Deduplicate any duplicate series_id rows before adding unique index
DELETE FROM public.carousel_items a
USING public.carousel_items b
WHERE a.id > b.id
  AND a.series_id = b.series_id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_carousel_items_series_id_unique
  ON public.carousel_items (series_id);

-- Harden admin/moderator RLS policy with both USING and WITH CHECK using (SELECT auth.uid())
DROP POLICY IF EXISTS "Admins manage carousel items" ON public.carousel_items;
CREATE POLICY "Admins manage carousel items"
  ON public.carousel_items
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = (SELECT auth.uid())
        AND user_roles.role = ANY (ARRAY['admin'::public.app_role, 'moderator'::public.app_role])
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = (SELECT auth.uid())
        AND user_roles.role = ANY (ARRAY['admin'::public.app_role, 'moderator'::public.app_role])
    )
  );

-- Seed all 20 curated series into the Big Card Deck / Spotlight Carousel
WITH deck_seed(pos, slug, headline_top, headline_bottom, accent_tagline) AS (
  VALUES
    (1,  'solo-leveling',                  'ARISE FROM',   'SHADOWS',       'THE WEAKEST HUNTER RISES'),
    (2,  'omniscient-reader',              'SURVIVE',      'THE STORY',     'ONLY ONE KNOWS THE END'),
    (3,  'tower-of-god',                   'CLIMB THE',    'TOWER',         'EVERY FLOOR DEMANDS A PRICE'),
    (4,  'the-greatest-estate-developer',  'BUILD AN',     'EMPIRE',        'CHAOS, COINS & BLUEPRINTS'),
    (5,  'return-of-the-blossoming-blade', 'MOUNT HUA',    'REBORN',        'PETALS STRIKE LIKE STEEL'),
    (6,  'the-beginning-after-the-end',    'A KING',       'REBORN',        'NEW WORLD, SAME IRON WILL'),
    (7,  'nano-machine',                   'FUTURE TECH',  'DEMONIC BLADE', 'NANO PROTOCOL AWAKENS'),
    (8,  'eleceed',                        'LIGHTNING',    'AWAKENED',      'SPEED SHATTERS EVERY LIMIT'),
    (9,  'pick-me-up',                     'ONE-STAR',     'SURVIVOR',      'CLEAR THE TOWER OR PERISH'),
    (10, 'sss-class-revival-hunter',       'DIE ONCE,',    'RISE STRONGER', 'EVERY DEATH STEALS A SKILL'),
    (11, 'magic-emperor',                  'DEMONIC',      'SOVEREIGN',     'SCHEMES SHARPER THAN SWORDS'),
    (12, 'i-am-the-fated-villain',         'CROWN THE',    'VILLAIN',       'DESTINY BENDS TO MY WILL'),
    (13, 'martial-peak',                   'ASCEND THE',   'MARTIAL PEAK',  'THREE THOUSAND WORLDS AWAIT'),
    (14, 'top-tier-providence',            'CULTIVATE',    'IN SILENCE',    'STRIKE ONLY WHEN INVINCIBLE'),
    (15, 'tales-of-demons-and-gods',       'REWIND',       'THE ERA',       'REWRITE FATE FROM ASHES'),
    (16, 'chainsaw-man',                   'REV THE',      'ENGINE',        'DEVILS FEAR THE CHAINSAW'),
    (17, 'sakamoto-days',                  'RETIRED',      'LEGEND',        'NEVER MESS WITH HIS STORE'),
    (18, 'kagurabachi',                    'FORGE',        'WITH HATE',     'SEVEN ENCHANTED BLADES RISE'),
    (19, 'dandadan',                       'ALIENS',       '& SPIRITS',     'TOTAL SUPERNATURAL CHAOS'),
    (20, 'frieren-beyond-journeys-end',    'BEYOND',       'THE JOURNEY',   'MEMORIES OUTLIVE AN ERA')
)
INSERT INTO public.carousel_items (
  series_id,
  position,
  is_active,
  headline_top,
  headline_bottom,
  accent_tagline,
  updated_at
)
SELECT
  s.id,
  d.pos,
  true,
  d.headline_top,
  d.headline_bottom,
  d.accent_tagline,
  now()
FROM deck_seed d
JOIN public.series s ON s.slug = d.slug
ON CONFLICT (series_id) DO UPDATE SET
  position        = EXCLUDED.position,
  is_active       = EXCLUDED.is_active,
  headline_top    = EXCLUDED.headline_top,
  headline_bottom = EXCLUDED.headline_bottom,
  accent_tagline  = EXCLUDED.accent_tagline,
  updated_at      = now();
