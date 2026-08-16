-- Trigger function: create a profile row for every new auth.user
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    insert into public.profiles (id, full_name)
    values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
    return new;
end;
$$;

-- Drop existing trigger if it exists so this migration is idempotent
drop trigger if exists on_auth_user_created on auth.users;

-- Attach trigger to auth.users
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- Tighten execution privileges: only postgres/service_role should invoke this trigger function
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to service_role;
