alter table public.businesses add column if not exists is_demo boolean not null default false;

create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  source_name text not null,
  counts jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.import_batches to authenticated;
grant all on public.import_batches to service_role;

alter table public.import_batches enable row level security;

create policy "Members can manage import batches"
on public.import_batches for all to authenticated
using (public.is_business_member(business_id, auth.uid()))
with check (public.is_business_member(business_id, auth.uid()));

create trigger import_batches_updated_at before update on public.import_batches
for each row execute function public.set_updated_at();

alter table public.customers add column if not exists import_batch_id uuid references public.import_batches(id) on delete set null;
alter table public.invoices add column if not exists import_batch_id uuid references public.import_batches(id) on delete cascade;
alter table public.receivables add column if not exists import_batch_id uuid references public.import_batches(id) on delete cascade;
alter table public.expenses add column if not exists import_batch_id uuid references public.import_batches(id) on delete cascade;
alter table public.payment_history add column if not exists import_batch_id uuid references public.import_batches(id) on delete cascade;

create index if not exists idx_import_batches_business on public.import_batches(business_id, created_at desc);