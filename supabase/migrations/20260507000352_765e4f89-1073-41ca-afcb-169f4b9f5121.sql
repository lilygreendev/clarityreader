CREATE TABLE public.shared_readings (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  text text NOT NULL,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  title text,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.shared_readings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Shared readings are publicly viewable"
ON public.shared_readings
FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can create shared readings"
ON public.shared_readings
FOR INSERT
WITH CHECK (true);

CREATE POLICY "Users can delete their own shared readings"
ON public.shared_readings
FOR DELETE
USING (auth.uid() = created_by);