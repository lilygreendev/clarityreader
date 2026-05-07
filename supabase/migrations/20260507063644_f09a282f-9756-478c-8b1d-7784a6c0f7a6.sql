
-- Delete orphaned rows with NULL created_by
DELETE FROM public.shared_readings WHERE created_by IS NULL;

-- Make created_by NOT NULL with default
ALTER TABLE public.shared_readings ALTER COLUMN created_by SET NOT NULL;
ALTER TABLE public.shared_readings ALTER COLUMN created_by SET DEFAULT auth.uid();

-- Fix analytics_events: remove public read access
DROP POLICY IF EXISTS "Authenticated users can read analytics events" ON public.analytics_events;
