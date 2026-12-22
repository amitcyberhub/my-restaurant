-- MY RESTAURANT: enforce Owner-only access to restaurant settings.
-- Safe additive policy change: existing settings rows and values are untouched.
-- Remove legacy policies that allowed managers or admins to write settings.
drop policy if exists "Admins manage restaurant settings" on public.restaurant_settings;
drop policy if exists "Owner and manager manage restaurant settings" on public.restaurant_settings;
drop policy if exists "Owner manages restaurant settings" on public.restaurant_settings;

-- Public visitors may read only the restaurant's public-facing settings through
-- the existing public read policy. Authenticated writes are Owner-only.
create policy "Owner manages restaurant settings"
on public.restaurant_settings
for all to authenticated
using (public.current_staff_role() = 'owner')
with check (public.current_staff_role() = 'owner');
