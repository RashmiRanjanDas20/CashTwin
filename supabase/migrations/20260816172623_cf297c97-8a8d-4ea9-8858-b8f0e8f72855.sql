-- Allow an authenticated user to create their own business, and make them admin member automatically.
CREATE POLICY "Users can create own business"
ON public.businesses
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = owner_id);

CREATE OR REPLACE FUNCTION public.handle_new_business()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
begin
  insert into public.business_members (business_id, user_id, role)
  values (new.id, new.owner_id, 'admin')
  on conflict (user_id, role) do nothing;
  return new;
end;
$$;

DROP TRIGGER IF EXISTS on_business_created ON public.businesses;
CREATE TRIGGER on_business_created
AFTER INSERT ON public.businesses
FOR EACH ROW EXECUTE FUNCTION public.handle_new_business();