-- 1. Enable REPLICA IDENTITY FULL on user_library and ratings so filtered DELETE
--    events broadcast reliably over Supabase Realtime (e.g. live unfollow updates).
ALTER TABLE public.user_library REPLICA IDENTITY FULL;
ALTER TABLE public.ratings REPLICA IDENTITY FULL;

-- 2. Reset seeded/inflated view counts to genuine 0 so every series counts only
--    real page visits from this point forward.
UPDATE public.series SET view_count = 0;

-- 3. Add always-on discount fields to vip_plans and set pricing to $1 - $4/mo.
ALTER TABLE public.vip_plans
  ADD COLUMN IF NOT EXISTS original_monthly_cents INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS original_yearly_cents INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_label TEXT NOT NULL DEFAULT '50% OFF';

UPDATE public.vip_plans
SET
  price_monthly_cents = 100,
  original_monthly_cents = 200,
  price_yearly_cents = 900,
  original_yearly_cents = 2400,
  discount_label = '50% OFF',
  updated_at = now()
WHERE id = 'supporter';

UPDATE public.vip_plans
SET
  price_monthly_cents = 250,
  original_monthly_cents = 500,
  price_yearly_cents = 2200,
  original_yearly_cents = 6000,
  discount_label = '50% OFF',
  updated_at = now()
WHERE id = 'empress';

UPDATE public.vip_plans
SET
  price_monthly_cents = 400,
  original_monthly_cents = 800,
  price_yearly_cents = 3600,
  original_yearly_cents = 9600,
  discount_label = '50% OFF',
  updated_at = now()
WHERE id = 'founder';
