CREATE POLICY "Owner can read own business"
ON public.businesses
FOR SELECT
TO authenticated
USING (auth.uid() = owner_id);