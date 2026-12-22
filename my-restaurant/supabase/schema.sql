create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'waiter' check (role in ('admin','waiter','kitchen'))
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
  price numeric(10,2) not null check (price >= 0),
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  table_number integer not null,
  status text not null default 'new' check (status in ('new','preparing','ready','delivered','cancelled')),
  total numeric(10,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0)
);

alter table public.profiles enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Public menu read only. Staff/admin authorization policies should be added
-- after creating staff accounts and assigning profiles.role.
create policy "Public can read available menu" on public.menu_items
for select to anon, authenticated using (is_available = true);

create policy "Public can read active tables" on public.restaurant_tables
for select to anon, authenticated using (is_active = true);

-- Enable Realtime for the kitchen order board.
alter publication supabase_realtime add table public.orders;
alter publication supabase_realtime add table public.order_items;

-- Add starter menu items; adjust these prices and names in your dashboard.
insert into public.menu_items(name,description,price) values
('Paneer Butter Masala','Creamy tomato gravy',220),
('Veg Biryani','Aromatic rice with vegetables',180),
('Masala Dosa','Crispy dosa with chutney',100)
on conflict do nothing;
