-- MY RESTAURANT: Growth Studio is Owner-only. Additive permission hardening.
-- Does not modify or delete existing restaurant data.

alter table if exists public.restaurant_settings enable row level security;
drop policy if exists "Owner manages restaurant settings" on public.restaurant_settings;
create policy "Owner manages restaurant settings" on public.restaurant_settings
  for all to authenticated
  using (public.current_staff_role() = 'owner')
  with check (public.current_staff_role() = 'owner');

alter table if exists public.restaurant_offers enable row level security;
drop policy if exists "Owner manager manage offers" on public.restaurant_offers;
drop policy if exists "Owner manages restaurant offers" on public.restaurant_offers;
create policy "Owner manages restaurant offers" on public.restaurant_offers
  for all to authenticated
  using (public.current_staff_role() = 'owner')
  with check (public.current_staff_role() = 'owner');
