-- Owner-managed reservation choices. Existing reservation records are untouched.
create table if not exists public.reservation_options (
  id uuid primary key default gen_random_uuid(),
  option_type text not null check (option_type in ('occasion','seating')),
  label text not null check (char_length(trim(label)) between 2 and 60),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(option_type, label)
);

insert into public.reservation_options(option_type,label,is_active,sort_order) values
('occasion','Normal Dining',true,0),
('occasion','Birthday Celebration',true,1),
('occasion','Anniversary',true,2),
('occasion','Family Dinner',true,3),
('occasion','Friends Party',true,4),
('occasion','Business Meeting',true,5),
('occasion','Romantic Dinner',true,6),
('occasion','Special Celebration',true,7),
('seating','No preference',true,0),
('seating','Indoor',true,1),
('seating','Outdoor',true,2),
('seating','Quiet corner',true,3),
('seating','Window side',true,4)
on conflict(option_type,label) do nothing;

alter table public.reservation_options enable row level security;
drop policy if exists "Public can view active reservation options" on public.reservation_options;
create policy "Public can view active reservation options" on public.reservation_options
for select to anon, authenticated using (is_active = true);
drop policy if exists "Owner manages reservation options" on public.reservation_options;
create policy "Owner manages reservation options" on public.reservation_options
for all to authenticated using (public.current_staff_role() = 'owner')
with check (public.current_staff_role() = 'owner');
