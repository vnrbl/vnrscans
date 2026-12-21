-- 1. Recompute every series rating_average strictly from real rows in public.ratings
--    (0 if there are no ratings; average on the 1..5 scale if ratings exist).
UPDATE public.series s
SET rating_average = COALESCE((
  SELECT ROUND(AVG(
    CASE WHEN r.rating > 5.0 THEN r.rating / 2.0 ELSE r.rating END
  )::numeric, 2)
  FROM public.ratings r
  WHERE r.series_id = s.id
), 0);

-- 2. Add Stripe payment gateway tracking columns to vip_subscriptions & vip_plans.
ALTER TABLE public.vip_subscriptions
  ADD COLUMN IF NOT EXISTS stripe_session_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_vip_subscriptions_stripe_session_id
  ON public.vip_subscriptions (stripe_session_id)
  WHERE stripe_session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_vip_subscriptions_stripe_sub_id
  ON public.vip_subscriptions (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

ALTER TABLE public.vip_plans
  ADD COLUMN IF NOT EXISTS stripe_price_id_monthly TEXT,
  ADD COLUMN IF NOT EXISTS stripe_price_id_yearly TEXT;
