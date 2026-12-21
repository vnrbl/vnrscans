-- 1. Deduplicate any existing duplicate active VIP subscriptions per user
--    (keeps Lifetime first, then latest expiry, then newest created_at).
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY user_id
      ORDER BY
        CASE WHEN billing_cycle = 'lifetime' OR expires_at IS NULL THEN 0 ELSE 1 END,
        expires_at DESC NULLS FIRST,
        created_at DESC
    ) AS rn
  FROM public.vip_subscriptions
  WHERE status = 'active'
)
UPDATE public.vip_subscriptions vs
SET
  status = 'cancelled',
  notes = COALESCE(NULLIF(trim(vs.notes), '') || ' — ', '') || 'Deduplicated duplicate active VIP',
  updated_at = now()
FROM ranked r
WHERE vs.id = r.id
  AND r.rn > 1;

-- 2. Enforce strictly 1 active VIP row per user at the database level
CREATE UNIQUE INDEX IF NOT EXISTS idx_vip_subscriptions_one_active_per_user
  ON public.vip_subscriptions (user_id)
  WHERE status = 'active';

-- 3. Update admin_grant_vip_gift to block duplicate Lifetime VIPs and explain stacking
CREATE OR REPLACE FUNCTION public.admin_grant_vip_gift(
  _target_user_id uuid,
  _plan_id text,
  _billing_cycle text,
  _note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_name text;
  v_sub_id uuid;
  v_cycle text := lower(coalesce(_billing_cycle, 'monthly'));
  v_existing record;
  v_pending_lifetime uuid;
  v_msg text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF v_cycle NOT IN ('monthly', 'yearly', 'lifetime') THEN
    RAISE EXCEPTION 'Invalid billing cycle: %', v_cycle;
  END IF;

  SELECT name INTO v_plan_name FROM public.vip_plans WHERE id = _plan_id;
  IF v_plan_name IS NULL THEN
    RAISE EXCEPTION 'VIP plan not found: %', _plan_id;
  END IF;

  -- Check if user already has an active VIP
  SELECT * INTO v_existing
  FROM public.vip_subscriptions
  WHERE user_id = _target_user_id
    AND status = 'active'
  LIMIT 1;

  IF FOUND AND (v_existing.billing_cycle = 'lifetime' OR v_existing.expires_at IS NULL) THEN
    RAISE EXCEPTION 'User already has an active Lifetime VIP membership';
  END IF;

  IF v_cycle = 'lifetime' THEN
    SELECT id INTO v_pending_lifetime
    FROM public.vip_subscriptions
    WHERE user_id = _target_user_id
      AND status = 'granted'
      AND billing_cycle = 'lifetime'
    LIMIT 1;

    IF v_pending_lifetime IS NOT NULL THEN
      RAISE EXCEPTION 'User already has an unclaimed Lifetime VIP gift waiting';
    END IF;
  END IF;

  INSERT INTO public.vip_subscriptions (
    user_id,
    plan_id,
    billing_cycle,
    status,
    payment_provider,
    payment_reference,
    amount_cents,
    notes,
    updated_at
  )
  VALUES (
    _target_user_id,
    _plan_id,
    v_cycle,
    'granted',
    'admin_grant',
    'admin_gift',
    0,
    COALESCE(NULLIF(trim(_note), ''), 'VIP Gift from Admin'),
    now()
  )
  RETURNING id INTO v_sub_id;

  IF v_existing.id IS NOT NULL AND v_cycle <> 'lifetime' THEN
    v_msg := 'You were granted ' || v_plan_name || ' (' || v_cycle || '). Claiming will add +' ||
      CASE WHEN v_cycle = 'yearly' THEN '1 year' ELSE '1 month' END ||
      ' onto your current VIP membership.';
  ELSE
    v_msg := 'You were granted ' || v_plan_name || ' (' || v_cycle || '). Click Claim VIP in your notifications to activate your perks.';
  END IF;

  INSERT INTO public.user_notifications (
    user_id,
    notification_type,
    icon,
    title,
    message,
    link_url,
    is_read
  )
  VALUES (
    _target_user_id,
    'system',
    'vip_gift',
    'VIP Gift Received: ' || v_plan_name,
    v_msg,
    '/notifications?claim=' || v_sub_id::text,
    false
  );

  RETURN v_sub_id;
END;
$$;

-- 4. Update claim_vip_gift to block 2nd Lifetime and stack monthly/yearly onto 1 single active row
CREATE OR REPLACE FUNCTION public.claim_vip_gift(_subscription_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sub record;
  v_existing record;
  v_base timestamptz;
  v_expires timestamptz;
  v_cycle text;
  v_plan_name text;
  v_stacked boolean := false;
  v_result_sub_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Please sign in to claim your VIP gift';
  END IF;

  SELECT * INTO v_sub
  FROM public.vip_subscriptions
  WHERE id = _subscription_id
    AND user_id = v_uid
    AND status = 'granted'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'VIP gift not found or already claimed';
  END IF;

  SELECT name INTO v_plan_name FROM public.vip_plans WHERE id = v_sub.plan_id;

  SELECT * INTO v_existing
  FROM public.vip_subscriptions
  WHERE user_id = v_uid
    AND status = 'active'
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing.billing_cycle = 'lifetime' OR v_existing.expires_at IS NULL THEN
      UPDATE public.vip_subscriptions
      SET status = 'cancelled',
          notes = COALESCE(NULLIF(trim(notes), '') || ' — ', '') || 'Blocked: already Lifetime VIP',
          updated_at = now()
      WHERE id = v_sub.id;

      RAISE EXCEPTION 'You already have an active Lifetime VIP membership';
    END IF;

    v_stacked := true;
    v_base := GREATEST(COALESCE(v_existing.expires_at, now()), now());

    IF v_sub.billing_cycle = 'lifetime' THEN
      v_expires := NULL;
      v_cycle := 'lifetime';
    ELSIF v_sub.billing_cycle = 'yearly' THEN
      v_expires := v_base + interval '1 year';
      v_cycle := 'yearly';
    ELSE
      v_expires := v_base + interval '1 month';
      v_cycle := CASE WHEN v_existing.billing_cycle = 'yearly' THEN 'yearly' ELSE 'monthly' END;
    END IF;

    UPDATE public.vip_subscriptions
    SET plan_id = v_sub.plan_id,
        billing_cycle = v_cycle,
        expires_at = v_expires,
        updated_at = now()
    WHERE id = v_existing.id;

    UPDATE public.vip_subscriptions
    SET status = 'cancelled',
        notes = COALESCE(NULLIF(trim(notes), '') || ' — ', '') || 'Stacked onto existing active VIP',
        updated_at = now()
    WHERE id = v_sub.id;

    v_result_sub_id := v_existing.id;
  ELSE
    v_cycle := v_sub.billing_cycle;
    IF v_cycle = 'lifetime' THEN
      v_expires := NULL;
    ELSIF v_cycle = 'yearly' THEN
      v_expires := now() + interval '1 year';
    ELSE
      v_expires := now() + interval '1 month';
    END IF;

    UPDATE public.vip_subscriptions
    SET status = 'active',
        starts_at = now(),
        expires_at = v_expires,
        updated_at = now()
    WHERE id = v_sub.id;

    v_result_sub_id := v_sub.id;
  END IF;

  UPDATE public.profiles
  SET is_vip = true,
      vip_tier = v_sub.plan_id,
      vip_expires_at = v_expires
  WHERE user_id = v_uid;

  UPDATE public.user_notifications
  SET is_read = true
  WHERE user_id = v_uid
    AND link_url LIKE '%' || _subscription_id::text || '%';

  RETURN jsonb_build_object(
    'subscription_id', v_result_sub_id,
    'plan_id', v_sub.plan_id,
    'plan_name', COALESCE(v_plan_name, v_sub.plan_id),
    'billing_cycle', v_cycle,
    'expires_at', v_expires,
    'stacked', v_stacked
  );
END;
$$;

-- 5. Update admin_set_vip_subscription_status to enforce single-active stacking on approval
CREATE OR REPLACE FUNCTION public.admin_set_vip_subscription_status(
  _subscription_id uuid,
  _status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub record;
  v_existing record;
  v_base timestamptz;
  v_expires timestamptz;
  v_cycle text;
  v_other record;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF _status NOT IN ('active', 'cancelled', 'rejected', 'expired', 'granted') THEN
    RAISE EXCEPTION 'Invalid status: %', _status;
  END IF;

  SELECT * INTO v_sub FROM public.vip_subscriptions WHERE id = _subscription_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription not found';
  END IF;

  IF _status = 'active' THEN
    SELECT * INTO v_existing
    FROM public.vip_subscriptions
    WHERE user_id = v_sub.user_id
      AND status = 'active'
      AND id <> _subscription_id
    FOR UPDATE;

    IF FOUND THEN
      IF v_existing.billing_cycle = 'lifetime' OR v_existing.expires_at IS NULL THEN
        RAISE EXCEPTION 'User already has an active Lifetime VIP membership';
      END IF;

      v_base := GREATEST(COALESCE(v_existing.expires_at, now()), now());
      IF v_sub.billing_cycle = 'lifetime' THEN
        v_expires := NULL;
        v_cycle := 'lifetime';
      ELSIF v_sub.billing_cycle = 'yearly' THEN
        v_expires := v_base + interval '1 year';
        v_cycle := 'yearly';
      ELSE
        v_expires := v_base + interval '1 month';
        v_cycle := CASE WHEN v_existing.billing_cycle = 'yearly' THEN 'yearly' ELSE 'monthly' END;
      END IF;

      UPDATE public.vip_subscriptions
      SET plan_id = v_sub.plan_id,
          billing_cycle = v_cycle,
          expires_at = v_expires,
          updated_at = now()
      WHERE id = v_existing.id;

      UPDATE public.vip_subscriptions
      SET status = 'cancelled',
          notes = COALESCE(NULLIF(trim(notes), '') || ' — ', '') || 'Stacked onto existing active VIP',
          updated_at = now()
      WHERE id = _subscription_id;
    ELSE
      IF v_sub.billing_cycle = 'lifetime' THEN
        v_expires := NULL;
      ELSIF v_sub.billing_cycle = 'yearly' THEN
        v_expires := now() + interval '1 year';
      ELSE
        v_expires := now() + interval '1 month';
      END IF;

      UPDATE public.vip_subscriptions
      SET status = 'active',
          starts_at = now(),
          expires_at = v_expires,
          updated_at = now()
      WHERE id = _subscription_id;
    END IF;

    UPDATE public.profiles
    SET is_vip = true,
        vip_tier = v_sub.plan_id,
        vip_expires_at = v_expires
    WHERE user_id = v_sub.user_id;
  ELSE
    UPDATE public.vip_subscriptions
    SET status = _status,
        updated_at = now()
    WHERE id = _subscription_id;

    SELECT id, plan_id, expires_at INTO v_other
    FROM public.vip_subscriptions
    WHERE user_id = v_sub.user_id
      AND status = 'active'
      AND id <> _subscription_id
    ORDER BY created_at DESC
    LIMIT 1;

    IF FOUND THEN
      UPDATE public.profiles
      SET is_vip = true,
          vip_tier = v_other.plan_id,
          vip_expires_at = v_other.expires_at
      WHERE user_id = v_sub.user_id;
    ELSE
      UPDATE public.profiles
      SET is_vip = false,
          vip_tier = NULL,
          vip_expires_at = NULL
      WHERE user_id = v_sub.user_id;
    END IF;
  END IF;
END;
$$;

-- 6. Server-only RPC for all paid payment gateways (Stripe, PayPal, Khalti, eSewa, Razorpay, Lemon Squeezy, Crypto)
--    Idempotent per stripe_session_id / gateway_order_id and stacks duration onto 1 single active VIP row.
CREATE OR REPLACE FUNCTION public.upsert_paid_vip_subscription(
  _user_id uuid,
  _plan_id text,
  _billing_cycle text,
  _provider text,
  _payment_reference text,
  _amount_cents integer,
  _stripe_session_id text DEFAULT NULL,
  _stripe_customer_id text DEFAULT NULL,
  _stripe_subscription_id text DEFAULT NULL,
  _gateway_order_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_already record;
  v_existing record;
  v_cycle text := lower(coalesce(_billing_cycle, 'monthly'));
  v_base timestamptz;
  v_expires timestamptz;
  v_final_cycle text;
  v_stacked boolean := false;
BEGIN
  IF v_cycle NOT IN ('monthly', 'yearly', 'lifetime') THEN
    v_cycle := 'monthly';
  END IF;

  -- Idempotency check so webhook + redirect return never double-stack
  IF _stripe_session_id IS NOT NULL AND _stripe_session_id <> '' THEN
    SELECT * INTO v_already FROM public.vip_subscriptions WHERE stripe_session_id = _stripe_session_id LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'expires_at', v_already.expires_at,
        'plan_id', v_already.plan_id,
        'billing_cycle', v_already.billing_cycle,
        'already_processed', true
      );
    END IF;
  END IF;

  IF _gateway_order_id IS NOT NULL AND _gateway_order_id <> '' THEN
    SELECT * INTO v_already FROM public.vip_subscriptions WHERE gateway_order_id = _gateway_order_id LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'expires_at', v_already.expires_at,
        'plan_id', v_already.plan_id,
        'billing_cycle', v_already.billing_cycle,
        'already_processed', true
      );
    END IF;
  END IF;

  SELECT * INTO v_existing
  FROM public.vip_subscriptions
  WHERE user_id = _user_id
    AND status = 'active'
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing.billing_cycle = 'lifetime' OR v_existing.expires_at IS NULL THEN
      RETURN jsonb_build_object(
        'expires_at', NULL,
        'plan_id', v_existing.plan_id,
        'billing_cycle', 'lifetime',
        'already_lifetime', true
      );
    END IF;

    v_stacked := true;
    v_base := GREATEST(COALESCE(v_existing.expires_at, now()), now());
    IF v_cycle = 'lifetime' THEN
      v_expires := NULL;
      v_final_cycle := 'lifetime';
    ELSIF v_cycle = 'yearly' THEN
      v_expires := v_base + interval '1 year';
      v_final_cycle := 'yearly';
    ELSE
      v_expires := v_base + interval '1 month';
      v_final_cycle := CASE WHEN v_existing.billing_cycle = 'yearly' THEN 'yearly' ELSE 'monthly' END;
    END IF;

    UPDATE public.vip_subscriptions
    SET
      plan_id = _plan_id,
      billing_cycle = v_final_cycle,
      payment_provider = _provider,
      payment_reference = COALESCE(NULLIF(_payment_reference, ''), payment_reference),
      stripe_session_id = COALESCE(NULLIF(_stripe_session_id, ''), stripe_session_id),
      stripe_customer_id = COALESCE(NULLIF(_stripe_customer_id, ''), stripe_customer_id),
      stripe_subscription_id = COALESCE(NULLIF(_stripe_subscription_id, ''), stripe_subscription_id),
      gateway_order_id = COALESCE(NULLIF(_gateway_order_id, ''), gateway_order_id),
      amount_cents = COALESCE(amount_cents, 0) + GREATEST(0, COALESCE(_amount_cents, 0)),
      expires_at = v_expires,
      updated_at = now()
    WHERE id = v_existing.id;
  ELSE
    v_final_cycle := v_cycle;
    IF v_final_cycle = 'lifetime' THEN
      v_expires := NULL;
    ELSIF v_final_cycle = 'yearly' THEN
      v_expires := now() + interval '1 year';
    ELSE
      v_expires := now() + interval '1 month';
    END IF;

    INSERT INTO public.vip_subscriptions (
      user_id,
      plan_id,
      billing_cycle,
      status,
      payment_provider,
      payment_reference,
      stripe_session_id,
      stripe_customer_id,
      stripe_subscription_id,
      gateway_order_id,
      amount_cents,
      starts_at,
      expires_at,
      updated_at
    )
    VALUES (
      _user_id,
      _plan_id,
      v_final_cycle,
      'active',
      _provider,
      _payment_reference,
      NULLIF(_stripe_session_id, ''),
      NULLIF(_stripe_customer_id, ''),
      NULLIF(_stripe_subscription_id, ''),
      NULLIF(_gateway_order_id, ''),
      GREATEST(0, COALESCE(_amount_cents, 0)),
      now(),
      v_expires,
      now()
    );
  END IF;

  UPDATE public.profiles
  SET is_vip = true,
      vip_tier = _plan_id,
      vip_expires_at = v_expires
  WHERE user_id = _user_id;

  RETURN jsonb_build_object(
    'expires_at', v_expires,
    'plan_id', _plan_id,
    'billing_cycle', v_final_cycle,
    'stacked', v_stacked
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_grant_vip_gift(uuid, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_vip_gift(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_vip_subscription_status(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.upsert_paid_vip_subscription(uuid, text, text, text, text, integer, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_paid_vip_subscription(uuid, text, text, text, text, integer, text, text, text, text) TO service_role;
