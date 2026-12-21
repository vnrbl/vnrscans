-- Enable realtime broadcasts for user_library (follows) and ratings,
-- and update increment_series_view so page views never mutate updated_at.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'user_library'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_library;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'ratings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.ratings;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.increment_series_view(_series_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.series
  SET view_count = COALESCE(view_count, 0) + 1
  WHERE id = _series_id
    AND (is_hidden = false OR public.has_role(auth.uid(), 'admin'));
END;
$function$;
