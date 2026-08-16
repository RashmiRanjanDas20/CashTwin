-- Switch helper functions from SECURITY DEFINER to SECURITY INVOKER
-- so they execute with the caller's privileges and RLS view.

alter function public.has_business_role(uuid, uuid, public.app_role) owner to postgres;

create or replace function public.has_business_role(_business_id uuid, _user_id uuid, _role app_role)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members
    where business_id = _business_id
      and user_id = _user_id
      and role = _role
  );
$$;

alter function public.is_business_member(uuid, uuid) owner to postgres;

create or replace function public.is_business_member(_business_id uuid, _user_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members
    where business_id = _business_id
      and user_id = _user_id
  );
$$;

-- Replace the circular membership read policy with a direct ownership check.
-- Users can always read their own membership rows; admins retain full management.
drop policy if exists "Members can read membership" on public.business_members;

create policy "Users can read own membership"
    on public.business_members
    for select
    to authenticated
    using (auth.uid() = user_id);
