-- MY RESTAURANT Hospitality Suite: additive/idempotent migration. No existing rows are deleted.
alter table public.restaurant_tables add column if not exists qr_label text;
update public.restaurant_tables set qr_label=coalesce(qr_label,label) where qr_label is null;
alter table public.restaurant_tables add column if not exists occupancy_status text not null default 'available';
alter table public.order_items add column if not exists customizations jsonb not null default '[]'::jsonb;
alter table public.orders add column if not exists feedback_requested_at timestamptz;
alter table public.restaurant_settings add column if not exists whatsapp_enabled boolean not null default false;
alter table public.restaurant_settings add column if not exists whatsapp_phone_number_id text not null default '';
alter table public.restaurant_settings add column if not exists reservation_enabled boolean not null default true;
alter table public.restaurant_settings add column if not exists guest_wifi_show_after_paid boolean not null default true;

create table if not exists public.restaurant_reservations (
 id uuid primary key default gen_random_uuid(), customer_name text not null, customer_mobile text not null,
 reservation_date date not null, reservation_time time not null, party_size integer not null check(party_size between 1 and 30),
 table_number integer, notes text not null default '', status text not null default 'pending' check(status in ('pending','confirmed','seated','completed','cancelled','no_show')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists reservations_date_idx on public.restaurant_reservations(reservation_date,status);
create table if not exists public.restaurant_waiter_calls (
 id uuid primary key default gen_random_uuid(), table_number integer not null, table_token text not null,
 request_type text not null default 'waiter' check(request_type in ('waiter','bill','water','assistance')),
 status text not null default 'pending' check(status in ('pending','acknowledged','completed','cancelled')),
 created_at timestamptz not null default now(), handled_by uuid references auth.users(id) on delete set null
);
create index if not exists waiter_calls_status_idx on public.restaurant_waiter_calls(status,created_at desc);
create table if not exists public.restaurant_feedback (
 id uuid primary key default gen_random_uuid(), order_id uuid not null unique references public.orders(id) on delete cascade,
 rating integer not null check(rating between 1 and 5), comment text not null default '', customer_name text not null default '',
 created_at timestamptz not null default now(), published boolean not null default false
);
create table if not exists public.staff_attendance (
 id uuid primary key default gen_random_uuid(), staff_id uuid not null references auth.users(id) on delete cascade,
 attendance_date date not null default current_date, check_in timestamptz not null default now(), check_out timestamptz,
 note text not null default '', unique(staff_id,attendance_date)
);
create index if not exists attendance_date_idx on public.staff_attendance(attendance_date desc);

alter table public.restaurant_reservations enable row level security;
alter table public.restaurant_waiter_calls enable row level security;
alter table public.restaurant_feedback enable row level security;
alter table public.staff_attendance enable row level security;
-- Service-role API routes perform public inserts and all privileged reads/writes. Authenticated staff policies are explicit.
drop policy if exists "Staff manage reservations" on public.restaurant_reservations;
create policy "Staff manage reservations" on public.restaurant_reservations for all to authenticated using(public.current_staff_role() in ('owner','manager','waiter')) with check(public.current_staff_role() in ('owner','manager','waiter'));
drop policy if exists "Staff manage waiter calls" on public.restaurant_waiter_calls;
create policy "Staff manage waiter calls" on public.restaurant_waiter_calls for all to authenticated using(public.current_staff_role() in ('owner','manager','waiter','cashier')) with check(public.current_staff_role() in ('owner','manager','waiter','cashier'));
drop policy if exists "Staff manage feedback" on public.restaurant_feedback;
create policy "Staff manage feedback" on public.restaurant_feedback for all to authenticated using(public.current_staff_role() in ('owner','manager')) with check(public.current_staff_role() in ('owner','manager'));
drop policy if exists "Staff read attendance" on public.staff_attendance;
create policy "Staff read attendance" on public.staff_attendance for select to authenticated using(staff_id=auth.uid() or public.current_staff_role() in ('owner','manager'));
drop policy if exists "Staff update own attendance" on public.staff_attendance;
create policy "Staff update own attendance" on public.staff_attendance for all to authenticated using(staff_id=auth.uid() or public.current_staff_role() in ('owner','manager')) with check(staff_id=auth.uid() or public.current_staff_role() in ('owner','manager'));

do $$ begin alter publication supabase_realtime add table public.restaurant_waiter_calls; exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.restaurant_reservations; exception when duplicate_object then null; when undefined_object then null; end $$;
