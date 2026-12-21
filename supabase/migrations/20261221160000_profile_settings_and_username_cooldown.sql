-- ─────────────────────────────────────────────────────────────────────────────
-- Profile Settings, Separate Display Name & 30-Day Username Cooldown (Idempotent)
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Add separate display_name and server-controlled username_changed_at
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS display_name TEXT,
  ADD COLUMN IF NOT EXISTS username_changed_at TIMESTAMPTZ;

-- Grant client write ONLY on display_name (NOT username_changed_at!)
GRANT INSERT (display_name) ON public.profiles TO authenticated;
GRANT UPDATE (display_name) ON public.profiles TO authenticated;

-- 2. Unique case-insensitive username index (guarded if duplicates exist)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE username IS NOT NULL
    GROUP BY lower(username)
    HAVING count(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower_unique
      ON public.profiles (lower(username))
      WHERE username IS NOT NULL;
  ELSE
    RAISE NOTICE 'Duplicate case-insensitive usernames exist; skipping unique index creation.';
  END IF;
END $$;

-- 3. Server-enforced username format, uniqueness & 30-day cooldown trigger
CREATE OR REPLACE FUNCTION public.enforce_username_change_cooldown()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  acting_role text;
  next_allowed timestamptz;
BEGIN
  IF NEW.username IS NOT DISTINCT FROM OLD.username THEN
    RETURN NEW;
  END IF;

  acting_role := current_setting('role', true);
  IF acting_role IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  NEW.username := btrim(coalesce(NEW.username, ''));

  IF NEW.username !~ '^[a-zA-Z0-9_.-]{3,24}$' THEN
    RAISE EXCEPTION 'Username must be 3-24 characters (letters, numbers, _, ., -).'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id <> NEW.user_id
      AND lower(username) = lower(NEW.username)
  ) THEN
    RAISE EXCEPTION 'That username is already taken.'
      USING ERRCODE = '23505';
  END IF;

  IF OLD.username_changed_at IS NOT NULL
     AND now() - OLD.username_changed_at < interval '30 days' THEN
    next_allowed := OLD.username_changed_at + interval '30 days';
    RAISE EXCEPTION 'You can only change your username once every 30 days. Next change available on %.',
      to_char(next_allowed, 'Mon DD, YYYY')
      USING ERRCODE = '22023';
  END IF;

  NEW.username_changed_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_enforce_username_cooldown ON public.profiles;
CREATE TRIGGER trigger_enforce_username_cooldown
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_username_change_cooldown();

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
