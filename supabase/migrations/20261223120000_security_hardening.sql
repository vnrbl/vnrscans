-- ─────────────────────────────────────────────────────────────────────────────
-- VNRScans Security Hardening Migration (UNAPPLIED — REQUIRES USER APPROVAL)
-- Generated as part of the Dec 2026 application security audit.
--
-- DO NOT run automatically against production without review & staging test.
-- Covers:
--   1. Revoke direct client UPDATE on vip_tier, vip_expires_at, username_changed_at
--   2. Extend guard_profile_privileged_columns() (pinned search_path)
--   3. Tighten user_library SELECT RLS + aggregate follower-count RPC
--   4. Unique index on vip_subscriptions.stripe_session_id + advisory locks on VIP RPCs
--   5. Pin search_path = public, pg_temp on legacy SECURITY DEFINER functions
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. Column-level write revocations on public.profiles ─────────────────────
REVOKE UPDATE (vip_tier, vip_expires_at, username_changed_at) ON public.profiles FROM authenticated;

-- ── 2. Strengthen guard_profile_privileged_columns() ─────────────────────────
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  acting_role text;
BEGIN
  acting_role := current_setting('role', true);
  IF acting_role IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.is_vip IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'Not allowed to set is_vip' USING ERRCODE = '42501';
    END IF;
    IF NEW.vip_tier IS NOT NULL THEN
      RAISE EXCEPTION 'Not allowed to set vip_tier' USING ERRCODE = '42501';
    END IF;
    IF NEW.vip_expires_at IS NOT NULL THEN
      RAISE EXCEPTION 'Not allowed to set vip_expires_at' USING ERRCODE = '42501';
    END IF;
    IF NEW.username_changed_at IS NOT NULL THEN
      RAISE EXCEPTION 'Not allowed to set username_changed_at' USING ERRCODE = '42501';
    END IF;
    IF NEW.experience_points IS DISTINCT FROM 0 THEN
      RAISE EXCEPTION 'Not allowed to set experience_points' USING ERRCODE = '42501';
    END IF;
    IF NEW.user_level IS DISTINCT FROM 1 THEN
      RAISE EXCEPTION 'Not allowed to set user_level' USING ERRCODE = '42501';
    END IF;
    IF NEW.is_banned IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'Not allowed to set is_banned' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.is_vip IS DISTINCT FROM OLD.is_vip THEN
    RAISE EXCEPTION 'Not allowed to modify is_vip' USING ERRCODE = '42501';
  END IF;
  IF NEW.vip_tier IS DISTINCT FROM OLD.vip_tier THEN
    RAISE EXCEPTION 'Not allowed to modify vip_tier' USING ERRCODE = '42501';
  END IF;
  IF NEW.vip_expires_at IS DISTINCT FROM OLD.vip_expires_at THEN
    RAISE EXCEPTION 'Not allowed to modify vip_expires_at' USING ERRCODE = '42501';
  END IF;
  IF NEW.username_changed_at IS DISTINCT FROM OLD.username_changed_at THEN
    RAISE EXCEPTION 'Not allowed to modify username_changed_at' USING ERRCODE = '42501';
  END IF;
  IF NEW.experience_points IS DISTINCT FROM OLD.experience_points THEN
    RAISE EXCEPTION 'Not allowed to modify experience_points' USING ERRCODE = '42501';
  END IF;
  IF NEW.user_level IS DISTINCT FROM OLD.user_level THEN
    RAISE EXCEPTION 'Not allowed to modify user_level' USING ERRCODE = '42501';
  END IF;
  IF NEW.is_banned IS DISTINCT FROM OLD.is_banned THEN
    RAISE EXCEPTION 'Not allowed to modify is_banned' USING ERRCODE = '42501';
  END IF;
  IF NEW.ban_reason IS DISTINCT FROM OLD.ban_reason THEN
    RAISE EXCEPTION 'Not allowed to modify ban_reason' USING ERRCODE = '42501';
  END IF;
  IF NEW.banned_at IS DISTINCT FROM OLD.banned_at THEN
    RAISE EXCEPTION 'Not allowed to modify banned_at' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_guard_profile_columns ON public.profiles;
CREATE TRIGGER trigger_guard_profile_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_privileged_columns();

-- ── 3. Tighten user_library SELECT RLS & provide aggregate follower RPC ──────
DROP POLICY IF EXISTS "user_library public read" ON public.user_library;
CREATE POLICY "user_library public read"
  ON public.user_library
  FOR SELECT
  TO anon, authenticated
  USING (
    auth.uid() = user_id
    OR public.has_role((SELECT auth.uid()), 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.user_id = user_library.user_id
        AND p.profile_visibility = 'public'
    )
  );

CREATE OR REPLACE FUNCTION public.get_series_follower_count(_series_id uuid)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COUNT(*)::bigint
  FROM public.series_follows
  WHERE series_id = _series_id;
$$;

REVOKE ALL ON FUNCTION public.get_series_follower_count(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_series_follower_count(uuid) TO anon, authenticated;

-- ── 4. Idempotency & race-condition locks for VIP subscriptions ──────────────
CREATE UNIQUE INDEX IF NOT EXISTS idx_vip_subscriptions_stripe_session_id
  ON public.vip_subscriptions (stripe_session_id)
  WHERE stripe_session_id IS NOT NULL;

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
SET search_path = public, pg_temp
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
  -- Serialize concurrent VIP mutations per user to prevent double-stacking races
  PERFORM pg_advisory_xact_lock(hashtext('vip:' || _user_id::text));

  IF v_cycle NOT IN ('monthly', 'yearly', 'lifetime') THEN
    v_cycle := 'monthly';
  END IF;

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

REVOKE ALL ON FUNCTION public.upsert_paid_vip_subscription(uuid, text, text, text, text, integer, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_paid_vip_subscription(uuid, text, text, text, text, integer, text, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_vip_gift(_subscription_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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

  PERFORM pg_advisory_xact_lock(hashtext('vip:' || v_uid::text));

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

-- ── 5. Pin search_path on legacy SECURITY DEFINER / trigger functions ────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'notify_followers_of_new_chapter' AND pronamespace = 'public'::regnamespace) THEN
    EXECUTE 'ALTER FUNCTION public.notify_followers_of_new_chapter() SET search_path = public, pg_temp';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'sync_library_to_follows' AND pronamespace = 'public'::regnamespace) THEN
    EXECUTE 'ALTER FUNCTION public.sync_library_to_follows() SET search_path = public, pg_temp';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'get_series_with_latest_chapters' AND pronamespace = 'public'::regnamespace) THEN
    EXECUTE 'ALTER FUNCTION public.get_series_with_latest_chapters(integer, integer) SET search_path = public, pg_temp';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'set_moments_updated_at' AND pronamespace = 'public'::regnamespace) THEN
    EXECUTE 'ALTER FUNCTION public.set_moments_updated_at() SET search_path = public, pg_temp';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
