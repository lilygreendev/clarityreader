
CREATE TABLE public.analytics_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_name TEXT NOT NULL,
  properties JSONB DEFAULT '{}',
  session_id TEXT,
  user_agent TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;

-- Allow anyone to insert events (anonymous tracking)
CREATE POLICY "Anyone can insert analytics events"
ON public.analytics_events
FOR INSERT
TO anon, authenticated
WITH CHECK (true);

-- Allow authenticated users to read events
CREATE POLICY "Authenticated users can read analytics events"
ON public.analytics_events
FOR SELECT
TO authenticated
USING (true);

-- Index for querying by event name and time
CREATE INDEX idx_analytics_events_name_created ON public.analytics_events (event_name, created_at DESC);
