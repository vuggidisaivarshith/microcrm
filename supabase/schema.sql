-- PocketDesk Micro-CRM — Production Supabase / PostgreSQL Schema
-- Matches the approved architecture in micro_crm_plan.md
-- Enable pgcrypto for gen_random_uuid()
create extension if not exists "pgcrypto";

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  business_type text not null default 'other',
  phone text,
  currency text not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  upi_id text,
  google_review_url text,
  quiet_hours_start text not null default '21:00',
  quiet_hours_end text not null default '08:00',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner',
  primary key (workspace_id, user_id)
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  duration_min integer not null default 30,
  price_cents integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  phone text not null,
  status text not null default 'lead' check (status in ('lead', 'booked', 'done', 'repeat')),
  tags text[] not null default '{}',
  notes text not null default '',
  opted_out boolean not null default false,
  last_visit_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_customers_workspace_phone on public.customers(workspace_id, phone);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'confirmed' check (status in ('confirmed', 'completed', 'cancelled')),
  source text not null default 'owner' check (source in ('owner', 'public_link')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_bookings_workspace_start on public.bookings(workspace_id, start_at);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  invoice_number text not null,
  items jsonb not null default '[]'::jsonb,
  amount_cents integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'sent', 'paid', 'overdue')),
  due_date date not null,
  payment_url text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, invoice_number)
);

create table if not exists public.message_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  trigger_type text not null,
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'sms')),
  enabled boolean not null default true,
  body text not null,
  unique (workspace_id, trigger_type)
);

create table if not exists public.message_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  channel text not null check (channel in ('whatsapp', 'sms')),
  trigger_type text not null,
  status text not null check (status in ('queued', 'sent', 'skipped', 'failed')),
  idempotency_key text not null unique,
  scheduled_for timestamptz,
  sent_at timestamptz,
  preview text,
  created_at timestamptz not null default now()
);

-- Enable Row-Level Security (RLS) on every tenant table
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.services enable row level security;
alter table public.customers enable row level security;
alter table public.bookings enable row level security;
alter table public.invoices enable row level security;
alter table public.message_templates enable row level security;
alter table public.message_logs enable row level security;

-- Allow authenticated users to read their own workspace memberships
create policy "users_read_own_memberships" on public.workspace_members
  for select using (user_id = auth.uid());

-- Helper RPC so a newly signed-up owner can atomically create a workspace
create or replace function public.create_workspace_for_user(
  ws_name text,
  ws_slug text,
  ws_business_type text default 'salon',
  ws_currency text default 'INR'
)
returns uuid
language plpgsql
security definer
as $$
declare
  new_ws_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  insert into public.workspaces (name, slug, business_type, currency)
  values (ws_name, ws_slug, ws_business_type, ws_currency)
  returning id into new_ws_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (new_ws_id, auth.uid(), 'owner');

  return new_ws_id;
end;
$$;

-- Helper function: checks if current user belongs to workspace
create or replace function public.is_workspace_member(ws_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws_id
      and m.user_id = auth.uid()
  );
$$;

create policy "members_read_workspace" on public.workspaces
  for select using (public.is_workspace_member(id));
create policy "members_update_workspace" on public.workspaces
  for update using (public.is_workspace_member(id));

create policy "members_manage_services" on public.services
  for all using (public.is_workspace_member(workspace_id));
create policy "members_manage_customers" on public.customers
  for all using (public.is_workspace_member(workspace_id));
create policy "members_manage_bookings" on public.bookings
  for all using (public.is_workspace_member(workspace_id));
create policy "members_manage_invoices" on public.invoices
  for all using (public.is_workspace_member(workspace_id));
create policy "members_manage_templates" on public.message_templates
  for all using (public.is_workspace_member(workspace_id));
create policy "members_manage_logs" on public.message_logs
  for all using (public.is_workspace_member(workspace_id));

-- --- Universal Pilot Launch Additive Migrations ---

-- Expenses table (syncs Money -> Expenses & Net Profit)
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category text not null default 'other',
  description text not null,
  amount_cents integer not null default 0,
  spent_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.expenses enable row level security;
create policy "members_manage_expenses" on public.expenses
  for all using (public.is_workspace_member(workspace_id));

-- Additive columns for staff, deposits, self-reschedule & recurring bookings
alter table public.bookings
  add column if not exists staff_name text,
  add column if not exists deposit_amount_cents integer default 0,
  add column if not exists deposit_status text default 'none',
  add column if not exists reschedule_token text unique,
  add column if not exists recurrence_group_id text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.invoices
  add column if not exists tax_rate_pct numeric default 0,
  add column if not exists customer_gstin text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.customers
  add column if not exists updated_at timestamptz not null default now();

alter table public.services
  add column if not exists updated_at timestamptz not null default now();

-- Updated-at trigger helper for last-write-wins conflict safety
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_bookings_updated_at on public.bookings;
create trigger trg_bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_invoices_updated_at on public.invoices;
create trigger trg_invoices_updated_at before update on public.invoices
  for each row execute function public.set_updated_at();

drop trigger if exists trg_customers_updated_at on public.customers;
create trigger trg_customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();
