-- 1. Allow 'granted' status (awaiting manual user claim from notifications)
ALTER TABLE public.vip_subscriptions
  DROP CONSTRAINT IF EXISTS vip_subscriptions_status_check;

ALTER TABLE public.vip_subscriptions
  ADD CONSTRAINT vip_subscriptions_status_check
  CHECK (status = ANY (ARRAY['pending'::text, 'granted'::text, 'active'::text, 'expired'::text, 'cancelled'::text, 'rejected'::text]));

-- 2. Admin grants a VIP gift -> inserts status='granted' + sends claimable user_notification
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
    'You were granted ' || v_plan_name || ' (' || v_cycle || '). Click Claim VIP in your notifications to activate your perks.',
    '/notifications?claim=' || v_sub_id::text,
    false
  );

  RETURN v_sub_id;
END;
$$;

-- 3. User manually claims their granted VIP gift -> activates subscription & updates profile
CREATE OR REPLACE FUNCTION public.claim_vip_gift(_subscription_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sub record;
  v_expires timestamptz;
  v_plan_name text;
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
  WHERE id = v_sub.id;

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
    'subscription_id', v_sub.id,
    'plan_id', v_sub.plan_id,
    'plan_name', COALESCE(v_plan_name, v_sub.plan_id),
    'billing_cycle', v_sub.billing_cycle,
    'expires_at', v_expires
  );
END;
$$;

-- 4. Admin updates subscription status (approve / revoke / reject / expire) safely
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
  v_expires timestamptz;
  v_other record;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF _status NOT IN ('active', 'cancelled', 'rejected', 'expired', 'granted') THEN
    RAISE EXCEPTION 'Invalid status: %', _status;
  END IF;

  SELECT * INTO v_sub FROM public.vip_subscriptions WHERE id = _subscription_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription not found';
  END IF;

  IF _status = 'active' THEN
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

GRANT EXECUTE ON FUNCTION public.admin_grant_vip_gift(uuid, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_vip_gift(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_vip_subscription_status(uuid, text) TO authenticated;

-- 5. Enable realtime broadcasts for user_notifications so VIP gifts light up the bell immediately
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'user_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
  END IF;
END $$;
