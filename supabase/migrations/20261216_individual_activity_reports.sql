-- Individual owner/staff daily activity reporting. Additive and safe to rerun.
begin;
alter table public.staff_activity add column if not exists actor_role text;
alter table public.staff_activity add column if not exists actor_staff_code text;
alter table public.staff_activity add column if not exists actor_name text;
create index if not exists staff_activity_actor_role_created_idx
  on public.staff_activity(actor_role, created_at desc);
create index if not exists staff_activity_actor_created_idx
  on public.staff_activity(user_id, created_at desc);

-- Keep the log private to server-side service-role writes; only active owners may read via API.
alter table public.staff_activity enable row level security;
drop policy if exists "Owner reads staff activity" on public.staff_activity;
create policy "Owner reads staff activity" on public.staff_activity
  for select to authenticated using (public.current_staff_role() = 'owner');
commit;
