DROP POLICY IF EXISTS "Anyone can insert analytics events" ON public.analytics_events;
CREATE POLICY "Anyone can insert valid analytics events" ON public.analytics_events
FOR INSERT TO anon, authenticated
WITH CHECK (
  event_name ~ '^[a-z0-9_]{1,64}$'
  AND (properties IS NULL OR pg_column_size(properties) <= 4096)
  AND (session_id IS NULL OR length(session_id) <= 128)
  AND (user_agent IS NULL OR length(user_agent) <= 512)
);