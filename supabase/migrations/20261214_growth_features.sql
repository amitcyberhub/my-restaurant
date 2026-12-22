-- MY RESTAURANT: additive growth, menu intelligence, loyalty and occupancy.
-- Safe to run once; no existing business rows are deleted or rewritten.
alter table public.restaurant_settings add column if not exists cover_image_url text;
alter table public.restaurant_settings add column if not exists instagram_url text;
alter table public.restaurant_settings add column if not exists about_text text not null default '';
alter table public.restaurant_settings add column if not exists map_url text;
alter table public.restaurant_settings add column if not exists loyalty_points_per_100 numeric(6,2) not null default 1;
alter table public.menu_items add column if not exists stock_quantity integer;
alter table public.menu_items add column if not exists is_new boolean not null default false;
alter table public.menu_items add column if not exists prep_minutes integer not null default 15;
alter table public.menu_items add column if not exists smart_tags text[] not null default '{}';
alter table public.orders add column if not exists coupon_code text;
alter table public.orders add column if not exists discount_amount numeric(10,2) not null default 0;
alter table public.orders add column if not exists loyalty_points_earned integer not null default 0;
alter table public.orders add column if not exists loyalty_points_redeemed integer not null default 0;
alter table public.restaurant_tables add column if not exists occupancy_status text not null default 'available';
alter table public.restaurant_tables drop constraint if exists restaurant_tables_occupancy_status_check;
alter table public.restaurant_tables add constraint restaurant_tables_occupancy_status_check check (occupancy_status in ('available','occupied','reserved','cleaning'));

create table if not exists public.restaurant_offers (
 id uuid primary key default gen_random_uuid(), code text not null unique,
 title text not null, description text not null default '', discount_type text not null check(discount_type in ('percent','fixed')),
 discount_value numeric(10,2) not null check(discount_value > 0), min_order numeric(10,2) not null default 0,
 max_discount numeric(10,2), starts_at timestamptz, ends_at timestamptz, usage_limit integer,
 usage_count integer not null default 0, is_active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.customer_loyalty (
 id uuid primary key default gen_random_uuid(), mobile text not null unique,
 customer_name text not null default '', points_balance integer not null default 0 check(points_balance >= 0),
 lifetime_points integer not null default 0, updated_at timestamptz not null default now()
);
create table if not exists public.loyalty_transactions (
 id uuid primary key default gen_random_uuid(), customer_mobile text not null,
 order_id uuid references public.orders(id) on delete set null,
 points integer not null, transaction_type text not null check(transaction_type in ('earned','redeemed','adjustment')),
 created_at timestamptz not null default now()
);
create index if not exists menu_items_stock_idx on public.menu_items(is_available,stock_quantity);
create index if not exists offers_active_idx on public.restaurant_offers(is_active,starts_at,ends_at);
create index if not exists loyalty_mobile_idx on public.loyalty_transactions(customer_mobile,created_at desc);

alter table public.restaurant_offers enable row level security;
alter table public.customer_loyalty enable row level security;
alter table public.loyalty_transactions enable row level security;
drop policy if exists "Public read active offers" on public.restaurant_offers;
create policy "Public read active offers" on public.restaurant_offers for select to anon,authenticated using(is_active=true and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>=now()));
drop policy if exists "Owner manager manage offers" on public.restaurant_offers;
create policy "Owner manager manage offers" on public.restaurant_offers for all to authenticated using(public.current_staff_role() in ('owner','manager')) with check(public.current_staff_role() in ('owner','manager'));
drop policy if exists "Staff read loyalty" on public.customer_loyalty;
create policy "Staff read loyalty" on public.customer_loyalty for select to authenticated using(public.current_staff_role() in ('owner','manager','cashier'));
drop policy if exists "Staff read loyalty transactions" on public.loyalty_transactions;
create policy "Staff read loyalty transactions" on public.loyalty_transactions for select to authenticated using(public.current_staff_role() in ('owner','manager','cashier'));
do $$ begin
 alter publication supabase_realtime add table public.restaurant_offers;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- Public restaurant hero/cover media bucket; only Owner/Manager can upload.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('restaurant-media','restaurant-media',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists "Public read restaurant media" on storage.objects;
create policy "Public read restaurant media" on storage.objects for select to anon,authenticated using(bucket_id='restaurant-media');
drop policy if exists "Owner manager upload restaurant media" on storage.objects;
create policy "Owner manager upload restaurant media" on storage.objects for insert to authenticated with check(bucket_id='restaurant-media' and public.current_staff_role() in ('owner','manager'));
drop policy if exists "Owner manager update restaurant media" on storage.objects;
create policy "Owner manager update restaurant media" on storage.objects for update to authenticated using(bucket_id='restaurant-media' and public.current_staff_role() in ('owner','manager')) with check(bucket_id='restaurant-media' and public.current_staff_role() in ('owner','manager'));
