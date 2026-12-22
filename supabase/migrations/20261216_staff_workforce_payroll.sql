-- Workforce management: shifts, monthly/daily payroll and performance source records.
begin;
create table if not exists public.staff_shifts (
 id uuid primary key default gen_random_uuid(),
 staff_id uuid not null references public.profiles(id) on delete cascade,
 shift_date date not null,
 start_time time not null,
 end_time time not null,
 break_minutes integer not null default 0 check (break_minutes between 0 and 600),
 role_note text,
 status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (end_time <> start_time)
);
create index if not exists staff_shifts_date_idx on public.staff_shifts(shift_date, staff_id);
create table if not exists public.staff_payroll (
 id uuid primary key default gen_random_uuid(),
 staff_id uuid not null references public.profiles(id) on delete cascade,
 pay_type text not null check (pay_type in ('monthly','daily')),
 period_start date not null,
 period_end date not null,
 amount numeric(12,2) not null check (amount >= 0),
 days_worked numeric(6,2) not null default 0 check (days_worked >= 0),
 note text,
 status text not null default 'pending' check (status in ('pending','paid')),
 paid_at timestamptz,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (period_end >= period_start)
);
create index if not exists staff_payroll_staff_period_idx on public.staff_payroll(staff_id, period_start desc);
alter table public.staff_shifts enable row level security;
alter table public.staff_payroll enable row level security;
-- No client policies: all writes/reads go through owner-only service-role API.
commit;
