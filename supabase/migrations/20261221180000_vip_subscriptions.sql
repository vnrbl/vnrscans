-- VIP Subscription Plans & Member Subscriptions (idempotent)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS vip_tier TEXT,
  ADD COLUMN IF NOT EXISTS vip_expires_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.vip_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  badge_color TEXT NOT NULL DEFAULT '#fbbf24',
  price_monthly_cents INTEGER NOT NULL DEFAULT 499 CHECK (price_monthly_cents >= 0),
  price_yearly_cents INTEGER NOT NULL DEFAULT 4790 CHECK (price_yearly_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  perks JSONB NOT NULL DEFAULT '[]'::jsonb,
  checkout_url_monthly TEXT,
  checkout_url_yearly TEXT,
  is_popular BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  position INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.vip_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active VIP plans are public" ON public.vip_plans;
CREATE POLICY "Active VIP plans are public"
  ON public.vip_plans
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    OR EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = (SELECT auth.uid())
        AND user_roles.role = 'admin'::public.app_role
    )
  );

DROP POLICY IF EXISTS "Admins manage VIP plans" ON public.vip_plans;
CREATE POLICY "Admins manage VIP plans"
  ON public.vip_plans
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = (SELECT auth.uid())
        AND user_roles.role = 'admin'::public.app_role
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = (SELECT auth.uid())
        AND user_roles.role = 'admin'::public.app_role
    )
  );

INSERT INTO public.vip_plans (
  id, name, tagline, badge_color, price_monthly_cents, price_yearly_cents, currency, perks, is_popular, is_active, position
)
VALUES
  (
    'supporter',
    'Supporter VIP',
    'Ad-free reading & early chapter access',
    '#38bdf8',
    499,
    4790,
    'USD',
    '["Zero ads across all series & chapters", "Skip the early-access hold timer", "Golden VIP crown badge on profile & comments", "Priority offline chapter downloads"]'::jsonb,
    false,
    true,
    1
  ),
  (
    'empress',
    'Empress Patron',
    'Best value for daily binge readers',
    '#fbbf24',
    999,
    9590,
    'USD',
    '["Everything in Supporter VIP", "Custom animated GIF / video avatar & banner", "Exclusive Empress role color in comments", "Vote on upcoming series translations", "Priority Discord supporter role"]'::jsonb,
    true,
    true,
    2
  ),
  (
    'founder',
    'Royal Founder',
    'Directly sponsor new manhwa & faster drops',
    '#e11d48',
    1999,
    19190,
    'USD',
    '["Everything in Empress Patron", "Founder credit in chapter release notes", "Request 1 priority series review per month", "Exclusive Founder profile title & crest", "Direct feedback channel with Group Leads"]'::jsonb,
    false,
    true,
    3
  )
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.vip_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES public.vip_plans(id) ON DELETE RESTRICT,
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly', 'lifetime')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'expired', 'cancelled', 'rejected')),
  payment_provider TEXT NOT NULL DEFAULT 'manual',
  payment_reference TEXT,
  amount_cents INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vip_subscriptions_user_status
  ON public.vip_subscriptions (user_id, status);

CREATE INDEX IF NOT EXISTS idx_vip_subscriptions_status_created
  ON public.vip_subscriptions (status, created_at DESC);

ALTER TABLE public.vip_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own VIP subscriptions" ON public.vip_subscriptions;
CREATE POLICY "Users read own VIP subscriptions"
  ON public.vip_subscriptions
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = (SELECT auth.uid())
        AND user_roles.role = 'admin'::public.app_role
    )
  );

DROP POLICY IF EXISTS "Users request own pending VIP subscription" ON public.vip_subscriptions;
CREATE POLICY "Users request own pending VIP subscription"
  ON public.vip_subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'pending'
  );

DROP POLICY IF EXISTS "Admins manage VIP subscriptions" ON public.vip_subscriptions;
CREATE POLICY "Admins manage VIP subscriptions"
  ON public.vip_subscriptions
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = (SELECT auth.uid())
        AND user_roles.role = 'admin'::public.app_role
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = (SELECT auth.uid())
        AND user_roles.role = 'admin'::public.app_role
    )
  );
