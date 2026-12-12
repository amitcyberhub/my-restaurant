-- =====================================================================
-- MY RESTAURANT  |  Migration 001: Owner dashboard + individual staff accounts
--
-- HOW TO RUN
--   Supabase Dashboard -> SQL Editor -> paste this whole file -> Run.
--   Run it AFTER supabase/schema.sql (new project) or directly on your
--   existing project. It is safe to run more than once.
--
-- SAFETY
--   * Does NOT delete any row from any table.
--   * Does NOT insert demo / fake orders, sales or menu items.
--   * Existing role 'admin' is renamed to 'owner' (same people, same access).
--   * Everything is inside one transaction: if any step fails, nothing changes.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. Staff profile columns (each staff member = one Supabase Auth user)
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists is_active boolean not null default true;
alter table public.profiles add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
alter table public.profiles add column if not exists staff_code text;

-- Human-friendly staff ID (MR-0001, MR-0002 ...) in addition to the auth UUID.
create sequence if not exists public.staff_code_seq start 1;
update public.profiles
   set staff_code = 'MR-' || lpad(nextval('public.staff_code_seq')::text, 4, '0')
 where staff_code is null;
alter table public.profiles
  alter column staff_code set default ('MR-' || lpad(nextval('public.staff_code_seq')::text, 4, '0'));
create unique index if not exists profiles_staff_code_key on public.profiles(staff_code);

-- Copy login e-mail next to the profile (display only; Supabase Auth stays the source of truth).
update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is null;

-- ---------------------------------------------------------------------
-- 2. Roles: owner, manager, waiter, kitchen, cashier
-- ---------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role = 'owner' where role = 'admin';
alter table public.profiles
  add constraint profiles_role_check check (role in ('owner','manager','waiter','kitchen','cashier'));

-- Self-signups (anyone can call supabase.auth.signUp with the public anon key)
-- must NOT become staff. New auth users now get an INACTIVE profile; only the
-- owner dashboard (server side) can activate an account.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, email, role, is_active)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.email, 'waiter', false)
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Role lookup used by RLS. Inactive accounts have NO role.
create or replace function public.current_staff_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active = true;
$$;

-- ---------------------------------------------------------------------
-- 3. Search / performance helpers for orders and reports
-- ---------------------------------------------------------------------
-- short_id = the "#a1b2c3d4" order number customers already see on /track.
alter table public.orders add column if not exists short_id text generated always as (left(id::text, 8)) stored;
create index if not exists orders_short_id_idx      on public.orders(short_id);
create index if not exists orders_created_at_idx    on public.orders(created_at desc);
create index if not exists orders_payment_status_idx on public.orders(payment_status);
create index if not exists order_items_order_id_idx on public.order_items(order_id);
create index if not exists order_items_menu_item_idx on public.order_items(menu_item_id);

-- ---------------------------------------------------------------------
-- 4. Staff activity log (written only by the server with the service key)
-- ---------------------------------------------------------------------
create table if not exists public.staff_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,         -- who did it
  target_user_id uuid references auth.users(id) on delete set null,  -- who it was done to (account changes)
  action text not null,
  order_id uuid references public.orders(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists staff_activity_user_idx   on public.staff_activity(user_id, created_at desc);
create index if not exists staff_activity_target_idx on public.staff_activity(target_user_id, created_at desc);
alter table public.staff_activity enable row level security;
drop policy if exists "Owner reads staff activity" on public.staff_activity;
create policy "Owner reads staff activity" on public.staff_activity
  for select to authenticated using (public.current_staff_role() = 'owner');

-- ---------------------------------------------------------------------
-- 5. Row Level Security: owner-only data stays owner-only
--    Staff never read or write orders/tables/profiles directly any more;
--    they use the protected server API (which re-checks their role).
-- ---------------------------------------------------------------------
-- profiles: read your own row (owner reads all). No direct updates by anyone:
-- role / active changes go through the owner API only.
drop policy if exists "Staff read own profile" on public.profiles;
create policy "Staff read own profile" on public.profiles
  for select to authenticated using (id = auth.uid() or public.current_staff_role() = 'owner');
drop policy if exists "Admins update profiles" on public.profiles;

-- menu
drop policy if exists "Public can read available menu" on public.menu_items;
create policy "Public can read available menu" on public.menu_items
  for select to anon, authenticated using (is_available = true or public.current_staff_role() = 'owner');
drop policy if exists "Admins manage menu" on public.menu_items;
drop policy if exists "Owner manages menu" on public.menu_items;
create policy "Owner manages menu" on public.menu_items
  for all to authenticated using (public.current_staff_role() = 'owner') with check (public.current_staff_role() = 'owner');

-- tables (their tokens are the QR secrets -> owner only)
drop policy if exists "Staff read tables" on public.restaurant_tables;
drop policy if exists "Admins manage tables" on public.restaurant_tables;
drop policy if exists "Owner manages tables" on public.restaurant_tables;
create policy "Owner manages tables" on public.restaurant_tables
  for all to authenticated using (public.current_staff_role() = 'owner') with check (public.current_staff_role() = 'owner');

-- settings (public read stays, the menu page needs it)
drop policy if exists "Admins manage restaurant settings" on public.restaurant_settings;
drop policy if exists "Owner manages restaurant settings" on public.restaurant_settings;
create policy "Owner manages restaurant settings" on public.restaurant_settings
  for all to authenticated using (public.current_staff_role() = 'owner') with check (public.current_staff_role() = 'owner');

-- orders + order items: no direct staff access, no direct staff updates
drop policy if exists "Staff read orders" on public.orders;
drop policy if exists "Staff update orders" on public.orders;
drop policy if exists "Owner reads orders" on public.orders;
create policy "Owner reads orders" on public.orders
  for select to authenticated using (public.current_staff_role() = 'owner');
drop policy if exists "Staff read order items" on public.order_items;
drop policy if exists "Owner reads order items" on public.order_items;
create policy "Owner reads order items" on public.order_items
  for select to authenticated using (public.current_staff_role() = 'owner');

-- customers keep RLS enabled with no policy: only the server (service key) can read them.

-- ---------------------------------------------------------------------
-- 6. Heads-up if nobody can open the owner dashboard yet
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from public.profiles where role = 'owner' and is_active) then
    raise notice 'No active OWNER yet. Create the owner user in Authentication > Users, then run the "first owner" SQL from README.md.';
  end if;
end $$;

commit;
