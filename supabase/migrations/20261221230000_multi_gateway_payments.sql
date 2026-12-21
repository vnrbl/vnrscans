-- 1. Store admin-configured country & active payment gateways in site_settings
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS payment_config JSONB NOT NULL DEFAULT '{
    "country": "GLOBAL",
    "defaultGateway": "stripe",
    "enabledGateways": ["stripe", "paypal"],
    "nprRate": 135,
    "inrRate": 84,
    "lemonVariantMonthly": {},
    "lemonVariantYearly": {}
  }'::jsonb;

-- 2. Add idempotent gateway_order_id for non-Stripe payment providers
ALTER TABLE public.vip_subscriptions
  ADD COLUMN IF NOT EXISTS gateway_order_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_vip_subscriptions_gateway_order_id
  ON public.vip_subscriptions (gateway_order_id)
  WHERE gateway_order_id IS NOT NULL;
