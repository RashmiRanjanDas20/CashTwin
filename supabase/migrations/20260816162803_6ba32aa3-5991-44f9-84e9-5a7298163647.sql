-- C2-B: CashTwin secure backend foundation
-- Auth, business membership, RLS, and core financial data schema

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'member', 'viewer');

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    full_name text,
    avatar_url text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- ---------------------------------------------------------------------------
-- Businesses
-- ---------------------------------------------------------------------------
create table public.businesses (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    legal_name text,
    gstin text,
    address jsonb,
    industry text,
    founded_date date,
    owner_id uuid not null references auth.users(id) on delete cascade,
    currency text not null default 'INR',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.businesses to authenticated;
grant all on public.businesses to service_role;

-- ---------------------------------------------------------------------------
-- Business Members
-- ---------------------------------------------------------------------------
create table public.business_members (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    role public.app_role not null default 'member',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (business_id, user_id)
);

grant select, insert, update, delete on public.business_members to authenticated;
grant all on public.business_members to service_role;

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------
create table public.customers (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses(id) on delete cascade,
    name text not null,
    contact_name text,
    email text,
    phone text,
    payment_terms_days int not null default 30,
    risk_tier text default 'medium',
    metadata jsonb default '{}',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.customers to authenticated;
grant all on public.customers to service_role;

-- ---------------------------------------------------------------------------
-- Invoices
-- ---------------------------------------------------------------------------
create table public.invoices (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses(id) on delete cascade,
    customer_id uuid references public.customers(id) on delete set null,
    invoice_number text not null,
    issue_date date not null,
    due_date date not null,
    amount numeric(14,2) not null default 0,
    status text not null default 'outstanding',
    paid_date date,
    description text,
    metadata jsonb default '{}',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.invoices to authenticated;
grant all on public.invoices to service_role;

-- ---------------------------------------------------------------------------
-- Receivables
-- ---------------------------------------------------------------------------
create table public.receivables (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses(id) on delete cascade,
    customer_id uuid references public.customers(id) on delete set null,
    invoice_id uuid references public.invoices(id) on delete set null,
    amount numeric(14,2) not null default 0,
    expected_date date,
    status text not null default 'pending',
    notes text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.receivables to authenticated;
grant all on public.receivables to service_role;

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
create table public.expenses (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses(id) on delete cascade,
    name text not null,
    amount numeric(14,2) not null default 0,
    frequency text not null default 'monthly',
    category text,
    next_due_date date,
    is_active boolean not null default true,
    metadata jsonb default '{}',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.expenses to authenticated;
grant all on public.expenses to service_role;

-- ---------------------------------------------------------------------------
-- Payment History
-- ---------------------------------------------------------------------------
create table public.payment_history (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses(id) on delete cascade,
    customer_id uuid references public.customers(id) on delete set null,
    invoice_id uuid references public.invoices(id) on delete set null,
    amount numeric(14,2) not null default 0,
    payment_date date not null,
    direction text not null default 'in',
    category text,
    description text,
    metadata jsonb default '{}',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.payment_history to authenticated;
grant all on public.payment_history to service_role;

-- ---------------------------------------------------------------------------
-- Scenarios
-- ---------------------------------------------------------------------------
create table public.scenarios (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses(id) on delete cascade,
    name text not null,
    payment_delay_days int not null default 0,
    revenue_shock_percent numeric(5,2) not null default 0,
    expense_shock_percent numeric(5,2) not null default 0,
    is_baseline boolean not null default false,
    metadata jsonb default '{}',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.scenarios to authenticated;
grant all on public.scenarios to service_role;

-- ---------------------------------------------------------------------------
-- Scenario Results
-- ---------------------------------------------------------------------------
create table public.scenario_results (
    id uuid primary key default gen_random_uuid(),
    scenario_id uuid not null references public.scenarios(id) on delete cascade,
    business_id uuid not null references public.businesses(id) on delete cascade,
    result_json jsonb not null default '{}',
    generated_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.scenario_results to authenticated;
grant all on public.scenario_results to service_role;

-- ---------------------------------------------------------------------------
-- Financial Options
-- ---------------------------------------------------------------------------
create table public.financial_options (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses(id) on delete cascade,
    option_type text not null,
    name text not null,
    description text,
    estimated_cost_percent numeric(5,2),
    liquidity_improvement numeric(14,2),
    gap_reduction numeric(14,2),
    trade_offs text,
    assumptions text,
    is_recommended boolean not null default false,
    metadata jsonb default '{}',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.financial_options to authenticated;
grant all on public.financial_options to service_role;

-- ---------------------------------------------------------------------------
-- Helper: check membership role for a user in a business
-- ---------------------------------------------------------------------------
create or replace function public.has_business_role(_business_id uuid, _user_id uuid, _role app_role)
returns boolean
language sql
stable
security definer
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

-- ---------------------------------------------------------------------------
-- Helper: check if user is any member of a business
-- ---------------------------------------------------------------------------
create or replace function public.is_business_member(_business_id uuid, _user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members
    where business_id = _business_id
      and user_id = _user_id
  );
$$;

-- ---------------------------------------------------------------------------
-- Enable RLS and create policies
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

create policy "Users can read own profile"
    on public.profiles
    for select
    to authenticated
    using (auth.uid() = id);

create policy "Users can update own profile"
    on public.profiles
    for update
    to authenticated
    using (auth.uid() = id)
    with check (auth.uid() = id);

alter table public.businesses enable row level security;

create policy "Members can read business"
    on public.businesses
    for select
    to authenticated
    using (public.is_business_member(id, auth.uid()));

create policy "Owner can update business"
    on public.businesses
    for update
    to authenticated
    using (auth.uid() = owner_id)
    with check (auth.uid() = owner_id);

create policy "Owner can delete business"
    on public.businesses
    for delete
    to authenticated
    using (auth.uid() = owner_id);

alter table public.business_members enable row level security;

create policy "Members can read membership"
    on public.business_members
    for select
    to authenticated
    using (public.is_business_member(business_id, auth.uid()));

create policy "Admins can manage membership"
    on public.business_members
    for all
    to authenticated
    using (public.has_business_role(business_id, auth.uid(), 'admin'))
    with check (public.has_business_role(business_id, auth.uid(), 'admin'));

alter table public.customers enable row level security;

create policy "Members can manage customers"
    on public.customers
    for all
    to authenticated
    using (public.is_business_member(business_id, auth.uid()))
    with check (public.is_business_member(business_id, auth.uid()));

alter table public.invoices enable row level security;

create policy "Members can manage invoices"
    on public.invoices
    for all
    to authenticated
    using (public.is_business_member(business_id, auth.uid()))
    with check (public.is_business_member(business_id, auth.uid()));

alter table public.receivables enable row level security;

create policy "Members can manage receivables"
    on public.receivables
    for all
    to authenticated
    using (public.is_business_member(business_id, auth.uid()))
    with check (public.is_business_member(business_id, auth.uid()));

alter table public.expenses enable row level security;

create policy "Members can manage expenses"
    on public.expenses
    for all
    to authenticated
    using (public.is_business_member(business_id, auth.uid()))
    with check (public.is_business_member(business_id, auth.uid()));

alter table public.payment_history enable row level security;

create policy "Members can manage payment history"
    on public.payment_history
    for all
    to authenticated
    using (public.is_business_member(business_id, auth.uid()))
    with check (public.is_business_member(business_id, auth.uid()));

alter table public.scenarios enable row level security;

create policy "Members can manage scenarios"
    on public.scenarios
    for all
    to authenticated
    using (public.is_business_member(business_id, auth.uid()))
    with check (public.is_business_member(business_id, auth.uid()));

alter table public.scenario_results enable row level security;

create policy "Members can manage scenario results"
    on public.scenario_results
    for all
    to authenticated
    using (public.is_business_member(business_id, auth.uid()))
    with check (public.is_business_member(business_id, auth.uid()));

alter table public.financial_options enable row level security;

create policy "Members can manage financial options"
    on public.financial_options
    for all
    to authenticated
    using (public.is_business_member(business_id, auth.uid()))
    with check (public.is_business_member(business_id, auth.uid()));

-- ---------------------------------------------------------------------------
-- Trigger function to keep updated_at current
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

-- Apply updated_at trigger to all tables
create trigger profiles_updated_at
    before update on public.profiles
    for each row execute function public.set_updated_at();

create trigger businesses_updated_at
    before update on public.businesses
    for each row execute function public.set_updated_at();

create trigger business_members_updated_at
    before update on public.business_members
    for each row execute function public.set_updated_at();

create trigger customers_updated_at
    before update on public.customers
    for each row execute function public.set_updated_at();

create trigger invoices_updated_at
    before update on public.invoices
    for each row execute function public.set_updated_at();

create trigger receivables_updated_at
    before update on public.receivables
    for each row execute function public.set_updated_at();

create trigger expenses_updated_at
    before update on public.expenses
    for each row execute function public.set_updated_at();

create trigger payment_history_updated_at
    before update on public.payment_history
    for each row execute function public.set_updated_at();

create trigger scenarios_updated_at
    before update on public.scenarios
    for each row execute function public.set_updated_at();

create trigger scenario_results_updated_at
    before update on public.scenario_results
    for each row execute function public.set_updated_at();

create trigger financial_options_updated_at
    before update on public.financial_options
    for each row execute function public.set_updated_at();
