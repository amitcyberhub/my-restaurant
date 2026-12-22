-- MY RESTAURANT additive feature migration. Does not drop or rewrite existing business tables.
create extension if not exists pgcrypto;

-- Extend roles while preserving existing admin/waiter/kitchen accounts.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('owner','manager','admin','cashier','kitchen','waiter'));

-- Snapshot restaurant identity on each order so old receipts never change after settings edits.
alter table public.orders add column if not exists receipt_restaurant_name text;
alter table public.orders add column if not exists receipt_address text;
alter table public.orders add column if not exists receipt_phone text;
update public.orders o set
  receipt_restaurant_name = coalesce(o.receipt_restaurant_name,s.restaurant_name),
  receipt_address = coalesce(o.receipt_address,s.address),
  receipt_phone = coalesce(o.receipt_phone,s.phone)
from public.restaurant_settings s where s.id=1;
create or replace function public.snapshot_restaurant_receipt_details()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.receipt_restaurant_name is null or new.receipt_address is null or new.receipt_phone is null then
    select coalesce(new.receipt_restaurant_name,s.restaurant_name),
           coalesce(new.receipt_address,s.address),
           coalesce(new.receipt_phone,s.phone)
      into new.receipt_restaurant_name,new.receipt_address,new.receipt_phone
      from public.restaurant_settings s where s.id=1;
  end if;
  return new;
end; $$;
drop trigger if exists orders_snapshot_receipt_details on public.orders;
create trigger orders_snapshot_receipt_details before insert on public.orders
for each row execute function public.snapshot_restaurant_receipt_details();

create table if not exists public.restaurant_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  customer_name text not null,
  customer_mobile text not null,
  food_quality smallint not null check(food_quality between 1 and 5),
  food_taste smallint not null check(food_taste between 1 and 5),
  service_rating smallint not null check(service_rating between 1 and 5),
  value_rating smallint not null check(value_rating between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now()
);
alter table public.restaurant_reviews enable row level security;
drop policy if exists "Staff read restaurant reviews" on public.restaurant_reviews;
create policy "Staff read restaurant reviews" on public.restaurant_reviews for select to authenticated
using(public.current_staff_role() in ('owner','manager','admin'));

create index if not exists orders_customer_mobile_created_idx on public.orders(customer_mobile,created_at desc);
create index if not exists orders_status_created_idx on public.orders(status,created_at desc);
create index if not exists reviews_created_at_idx on public.restaurant_reviews(created_at desc);

-- Realtime events power the added role dashboards. Existing publication entries are retained.
do $$ begin alter publication supabase_realtime add table public.restaurant_reviews;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- Keep the existing public settings read policy; writes are performed by a server-authorized manager/owner API.

drop policy if exists "Staff read orders" on public.orders;
create policy "Staff read orders" on public.orders for select to authenticated
using(public.current_staff_role() in ('owner','manager','admin','cashier','waiter','kitchen'));
drop policy if exists "Staff update orders" on public.orders;
create policy "Staff update orders" on public.orders for update to authenticated
using(public.current_staff_role() in ('owner','manager','admin','cashier','waiter','kitchen'))
with check(public.current_staff_role() in ('owner','manager','admin','cashier','waiter','kitchen'));
drop policy if exists "Staff read order items" on public.order_items;
create policy "Staff read order items" on public.order_items for select to authenticated
using(public.current_staff_role() in ('owner','manager','admin','cashier','waiter','kitchen'));


create table if not exists public.restaurant_order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  staff_user_id uuid references auth.users(id) on delete set null,
  staff_role text not null,
  action text not null,
  created_at timestamptz not null default now()
);
alter table public.restaurant_order_events enable row level security;
drop policy if exists "Managers read order events" on public.restaurant_order_events;
create policy "Managers read order events" on public.restaurant_order_events for select to authenticated
using(public.current_staff_role() in ('owner','manager','admin'));
create index if not exists order_events_created_at_idx on public.restaurant_order_events(created_at desc);
do $$ begin alter publication supabase_realtime add table public.restaurant_order_events;
exception when duplicate_object then null; when undefined_object then null; end $$;


-- Add a distinct kitchen acceptance stage without changing existing order rows.
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (status in ('pending_payment','awaiting_cash','new','accepted','preparing','ready','delivered','cancelled'));
