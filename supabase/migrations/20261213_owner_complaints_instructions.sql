-- MY RESTAURANT additive update: Owner-only top role, customer instructions and complaints.
-- Safe to run once on the existing database. Does not delete orders, menu, tables, payments or profiles.
begin;

-- Remove the separate Admin role. Existing Admin accounts are promoted to Owner so no existing staff account is locked out.
alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role='owner' where role='admin';
alter table public.profiles add constraint profiles_role_check
  check (role in ('owner','manager','cashier','kitchen','waiter'));

-- Customer notes are stored with the order and shown to authorized staff.
alter table public.orders add column if not exists special_instructions text not null default '';

-- Customer complaints: one complaint per delivered order, with full status history fields.
create table if not exists public.restaurant_complaints (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  customer_name text not null,
  customer_mobile text not null,
  category text not null,
  details text not null,
  status text not null default 'pending' check (status in ('pending','in_progress','solved')),
  resolution_notes text not null default '',
  handled_by uuid references auth.users(id) on delete set null,
  handled_by_role text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists restaurant_complaints_status_created_idx
  on public.restaurant_complaints(status, created_at desc);
alter table public.restaurant_complaints enable row level security;

-- Replace old Admin-only policies with Owner/Manager policies and preserve staff access.
drop policy if exists "Admins manage restaurant settings" on public.restaurant_settings;
drop policy if exists "Owner and manager manage restaurant settings" on public.restaurant_settings;
create policy "Owner and manager manage restaurant settings" on public.restaurant_settings
  for all to authenticated
  using (public.current_staff_role() in ('owner','manager'))
  with check (public.current_staff_role() in ('owner','manager'));

drop policy if exists "Public can read available menu" on public.menu_items;
create policy "Public can read available menu" on public.menu_items
  for select to anon,authenticated
  using (is_available=true or public.current_staff_role() in ('owner','manager'));
drop policy if exists "Admins manage menu" on public.menu_items;
drop policy if exists "Owner and manager manage menu" on public.menu_items;
create policy "Owner and manager manage menu" on public.menu_items
  for all to authenticated
  using (public.current_staff_role() in ('owner','manager'))
  with check (public.current_staff_role() in ('owner','manager'));

drop policy if exists "Staff read tables" on public.restaurant_tables;
create policy "Staff read tables" on public.restaurant_tables
  for select to authenticated
  using (public.current_staff_role() in ('owner','manager','waiter','kitchen'));
drop policy if exists "Admins manage tables" on public.restaurant_tables;
drop policy if exists "Owner and manager manage tables" on public.restaurant_tables;
create policy "Owner and manager manage tables" on public.restaurant_tables
  for all to authenticated
  using (public.current_staff_role() in ('owner','manager'))
  with check (public.current_staff_role() in ('owner','manager'));

drop policy if exists "Staff read orders" on public.orders;
create policy "Staff read orders" on public.orders
  for select to authenticated
  using (public.current_staff_role() in ('owner','manager','cashier','waiter','kitchen'));
drop policy if exists "Staff update orders" on public.orders;
create policy "Staff update orders" on public.orders
  for update to authenticated
  using (public.current_staff_role() in ('owner','manager','cashier','waiter','kitchen'))
  with check (public.current_staff_role() in ('owner','manager','cashier','waiter','kitchen'));

drop policy if exists "Staff read order items" on public.order_items;
create policy "Staff read order items" on public.order_items
  for select to authenticated
  using (public.current_staff_role() in ('owner','manager','cashier','waiter','kitchen'));

drop policy if exists "Staff read own profile" on public.profiles;
create policy "Staff read own profile" on public.profiles
  for select to authenticated
  using (id=auth.uid() or public.current_staff_role()='owner');
drop policy if exists "Admins update profiles" on public.profiles;
drop policy if exists "Owner updates profiles" on public.profiles;
create policy "Owner updates profiles" on public.profiles
  for update to authenticated
  using (public.current_staff_role()='owner')
  with check (public.current_staff_role()='owner');

drop policy if exists "Staff read restaurant reviews" on public.restaurant_reviews;
create policy "Staff read restaurant reviews" on public.restaurant_reviews
  for select to authenticated
  using (public.current_staff_role() in ('owner','manager'));

drop policy if exists "Managers read order events" on public.restaurant_order_events;
create policy "Managers read order events" on public.restaurant_order_events
  for select to authenticated
  using (public.current_staff_role() in ('owner','manager'));

drop policy if exists "Owner and manager read complaints" on public.restaurant_complaints;
create policy "Owner and manager read complaints" on public.restaurant_complaints
  for select to authenticated
  using (public.current_staff_role() in ('owner','manager'));

-- Include old row values in realtime UPDATE events so status-transition sounds can be detected.
alter table public.orders replica identity full;
alter table public.order_items replica identity full;

-- Enable realtime for role-specific alerts.
do $$ begin alter publication supabase_realtime add table public.restaurant_complaints;
exception when duplicate_object then null; when undefined_object then null; end $$;

commit;
