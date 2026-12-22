-- Additive migration: custom staff roles, owner audit controls and GST snapshots.
-- Run once in Supabase SQL Editor. Existing roles/orders remain unchanged.

create table if not exists public.custom_staff_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  base_role text not null check (base_role in ('manager','cashier','kitchen','waiter')),
  permissions text[] not null default '{}',
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_staff_roles_name_unique unique (name)
);

alter table public.profiles add column if not exists custom_role_id uuid references public.custom_staff_roles(id) on delete set null;
alter table public.orders add column if not exists subtotal numeric(10,2) not null default 0;
alter table public.orders add column if not exists gst_enabled boolean not null default false;
alter table public.orders add column if not exists gstin_snapshot text;
alter table public.orders add column if not exists gst_rate numeric(5,2) not null default 0;
alter table public.orders add column if not exists gst_amount numeric(10,2) not null default 0;
alter table public.orders add column if not exists gst_mode text not null default 'exclusive' check (gst_mode in ('exclusive','inclusive'));
alter table public.orders add column if not exists taxable_amount numeric(10,2) not null default 0;

alter table public.restaurant_settings add column if not exists gst_enabled boolean not null default false;
alter table public.restaurant_settings add column if not exists gstin text;
alter table public.restaurant_settings add column if not exists gst_rate numeric(5,2) not null default 0 check (gst_rate >= 0 and gst_rate <= 100);
alter table public.restaurant_settings add column if not exists gst_mode text not null default 'exclusive' check (gst_mode in ('exclusive','inclusive'));

create table if not exists public.owner_staff_dashboard_audit (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  staff_id uuid not null references public.profiles(id) on delete cascade,
  action text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

alter table public.custom_staff_roles enable row level security;
alter table public.owner_staff_dashboard_audit enable row level security;
drop policy if exists "Owner manages custom staff roles" on public.custom_staff_roles;
create policy "Owner manages custom staff roles" on public.custom_staff_roles for all to authenticated
  using (public.current_staff_role() = 'owner') with check (public.current_staff_role() = 'owner');
drop policy if exists "Owner reads dashboard audit" on public.owner_staff_dashboard_audit;
create policy "Owner reads dashboard audit" on public.owner_staff_dashboard_audit for select to authenticated
  using (public.current_staff_role() = 'owner');
revoke all on public.custom_staff_roles from anon;
revoke all on public.owner_staff_dashboard_audit from anon;
grant select, insert, update, delete on public.custom_staff_roles to authenticated;
grant select, insert on public.owner_staff_dashboard_audit to authenticated;
grant all on public.custom_staff_roles to service_role;
grant all on public.owner_staff_dashboard_audit to service_role;
