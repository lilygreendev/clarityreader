-- Fix shared_readings INSERT policy: restrict to authenticated users with ownership check
DROP POLICY "Authenticated users can create shared readings" ON public.shared_readings;

CREATE POLICY "Authenticated users can create shared readings"
ON public.shared_readings
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = created_by);