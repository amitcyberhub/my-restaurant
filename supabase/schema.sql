-- My Restaurant schema. Run this entire file in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'waiter' check (role in ('owner','manager','cashier','kitchen','waiter')),
  created_at timestamptz not null default now()
);
create table if not exists public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  table_number integer not null unique check (table_number > 0),
  label text not null,
  token text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  category text not null default 'Mains',
  image_url text,
  food_type text not null default 'veg' check (food_type in ('veg','non-veg')),
  price numeric(10,2) not null check (price >= 0),
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.menu_items add column if not exists category text not null default 'Mains';
alter table public.menu_items add column if not exists image_url text;
alter table public.menu_items add column if not exists food_type text not null default 'veg';
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  table_number integer not null,
  status text not null default 'new',
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','refunded')),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  payment_method text not null default 'razorpay' check (payment_method in ('razorpay','cash','upi')),
  customer_name text,
  customer_mobile text,
  eta_minutes integer,
  estimated_ready_at timestamptz,
  total numeric(10,2) not null default 0 check(total >= 0),
  created_at timestamptz not null default now()
);
-- Payment fields and pending-payment state (safe to rerun on an existing database).
alter table public.orders add column if not exists payment_status text not null default 'pending';
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check check (payment_status in ('pending','paid','failed','refunded'));
alter table public.orders add column if not exists razorpay_order_id text;
alter table public.orders add column if not exists razorpay_payment_id text;
alter table public.orders add column if not exists payment_method text not null default 'razorpay';
alter table public.orders add column if not exists customer_name text;
alter table public.orders add column if not exists customer_mobile text;
alter table public.orders add column if not exists eta_minutes integer;
alter table public.orders add column if not exists estimated_ready_at timestamptz;
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (status in ('pending_payment','awaiting_cash','new','preparing','ready','delivered','cancelled'));
create unique index if not exists orders_razorpay_order_id_unique on public.orders(razorpay_order_id) where razorpay_order_id is not null;
create unique index if not exists orders_razorpay_payment_id_unique on public.orders(razorpay_payment_id) where razorpay_payment_id is not null;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0)
);

-- Automatically create a basic waiter profile for newly registered staff accounts.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into public.profiles(id,full_name,role) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''), 'waiter') on conflict(id) do nothing; return new; end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.current_staff_role() returns text language sql stable security definer set search_path=public as $$
  select role from public.profiles where id=auth.uid();
$$;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  mobile text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.restaurant_settings (
  id integer primary key default 1 check (id=1),
  restaurant_name text not null default 'MY RESTAURANT',
  address text default '',
  phone text default '',
  service_radius_m integer not null default 0 check (service_radius_m >= 0),
  ordering_enabled boolean not null default true,
  default_eta_minutes integer not null default 20 check (default_eta_minutes between 1 and 240),
  updated_at timestamptz not null default now()
);
insert into public.restaurant_settings(id) values(1) on conflict(id) do nothing;
alter table public.customers enable row level security;
alter table public.restaurant_settings enable row level security;
drop policy if exists "Public read restaurant settings" on public.restaurant_settings;
create policy "Public read restaurant settings" on public.restaurant_settings for select to anon,authenticated using(true);
drop policy if exists "Admins manage restaurant settings" on public.restaurant_settings;
drop policy if exists "Owner and manager manage restaurant settings" on public.restaurant_settings;
drop policy if exists "Owner manages restaurant settings" on public.restaurant_settings;
create policy "Owner manages restaurant settings" on public.restaurant_settings for all to authenticated using(public.current_staff_role()='owner') with check(public.current_staff_role()='owner');
alter table public.profiles enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Public can read available menu" on public.menu_items;
create policy "Public can read available menu" on public.menu_items for select to anon,authenticated using(is_available=true or public.current_staff_role() in ('owner','manager'));
drop policy if exists "Admins manage menu" on public.menu_items;
create policy "Admins manage menu" on public.menu_items for all to authenticated using(public.current_staff_role() in ('owner','manager')) with check(public.current_staff_role() in ('owner','manager'));
drop policy if exists "Staff read tables" on public.restaurant_tables;
create policy "Staff read tables" on public.restaurant_tables for select to authenticated using(public.current_staff_role() in ('owner','manager','waiter','kitchen','cashier'));
drop policy if exists "Admins manage tables" on public.restaurant_tables;
create policy "Admins manage tables" on public.restaurant_tables for all to authenticated using(public.current_staff_role() in ('owner','manager')) with check(public.current_staff_role() in ('owner','manager'));
drop policy if exists "Staff read orders" on public.orders;
create policy "Staff read orders" on public.orders for select to authenticated using(public.current_staff_role() in ('owner','manager','waiter','kitchen','cashier'));
drop policy if exists "Staff update orders" on public.orders;
create policy "Staff update orders" on public.orders for update to authenticated using(public.current_staff_role() in ('owner','manager','waiter','kitchen','cashier')) with check(public.current_staff_role() in ('owner','manager','waiter','kitchen','cashier'));
drop policy if exists "Staff read order items" on public.order_items;
create policy "Staff read order items" on public.order_items for select to authenticated using(public.current_staff_role() in ('owner','manager','waiter','kitchen','cashier'));
drop policy if exists "Staff read own profile" on public.profiles;
create policy "Staff read own profile" on public.profiles for select to authenticated using(id=auth.uid() or public.current_staff_role()='owner');
drop policy if exists "Admins update profiles" on public.profiles;
create policy "Admins update profiles" on public.profiles for update to authenticated using(public.current_staff_role()='owner') with check(public.current_staff_role()='owner');

-- Sample menu (edit prices/items in the Admin dashboard after setup).
create unique index if not exists menu_items_name_unique on public.menu_items (lower(name));
insert into public.menu_items(name,description,category,price) values
('Paneer Butter Masala','Creamy tomato gravy with fresh paneer','Mains',220),
('Veg Biryani','Aromatic basmati rice with seasonal vegetables','Mains',180),
('Masala Dosa','Crispy dosa served with chutney and sambar','Starters',100),
('Tandoori Momos','Smoky, spiced momos with mint chutney','Starters',160),
('Garden Fresh Salad','Seasonal greens, cucumber and house dressing','Starters',199),
('Chocolate Brownie','Warm chocolate brownie','Desserts',120),
('Fresh Lime Soda','Fresh lime, soda and a hint of mint','Beverages',80)
on conflict do nothing;
-- Create sample QR tables only once. Tokens are random and should be kept private.
insert into public.restaurant_tables(table_number,label,token)
select n, 'Table '||lpad(n::text,2,'0'), encode(gen_random_bytes(24),'hex') from generate_series(1,10) n
on conflict(table_number) do nothing;

-- Enable realtime for the order board; safe to rerun.
do $$ begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.order_items;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- Customer ordering notes and complaint management.
alter table public.orders add column if not exists special_instructions text not null default '';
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
alter table public.restaurant_complaints enable row level security;
drop policy if exists "Owner and manager read complaints" on public.restaurant_complaints;
create policy "Owner and manager read complaints" on public.restaurant_complaints for select to authenticated
using(public.current_staff_role() in ('owner','manager'));
