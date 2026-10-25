CREATE TABLE public.reading_sessions_backup (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  name text NOT NULL,
  text text NOT NULL,
  bookmarks jsonb NOT NULL DEFAULT '[]'::jsonb,
  annotations jsonb NOT NULL DEFAULT '[]'::jsonb,
  highlights jsonb NOT NULL DEFAULT '[]'::jsonb,
  progress real NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  backed_up_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.reading_sessions_backup TO service_role;
ALTER TABLE public.reading_sessions_backup ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.analytics_events_backup (
  id uuid PRIMARY KEY,
  event_name text NOT NULL,
  properties jsonb DEFAULT '{}'::jsonb,
  session_id text,
  user_agent text,
  created_at timestamptz NOT NULL,
  backed_up_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.analytics_events_backup TO service_role;
ALTER TABLE public.analytics_events_backup ENABLE ROW LEVEL SECURITY;