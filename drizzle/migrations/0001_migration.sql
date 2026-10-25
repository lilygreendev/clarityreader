DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Users can view their own profile" ON public.profiles
FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Shared readings are publicly viewable" ON public.shared_readings;
CREATE POLICY "Owners can view their shared readings" ON public.shared_readings
FOR SELECT TO authenticated USING (auth.uid() = created_by);

CREATE OR REPLACE FUNCTION public.get_shared_reading(_id uuid)
RETURNS TABLE (id uuid, text text, title text, settings jsonb, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT s.id, s.text, s.title, s.settings, s.created_at
  FROM public.shared_readings s WHERE s.id = _id;
$$;
REVOKE ALL ON FUNCTION public.get_shared_reading(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_reading(uuid) TO anon, authenticated;