-- Fix search_path on trigger function
alter function public.set_updated_at() set search_path = public;

-- Restrict security definer helper functions: revoke public access, grant only authenticated/service_role
revoke execute on function public.has_business_role(uuid, uuid, public.app_role) from public, anon;
revoke execute on function public.is_business_member(uuid, uuid) from public, anon;

grant execute on function public.has_business_role(uuid, uuid, public.app_role) to authenticated, service_role;
grant execute on function public.is_business_member(uuid, uuid) to authenticated, service_role;
