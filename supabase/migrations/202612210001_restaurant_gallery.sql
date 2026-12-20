-- Purple Basil owner/manager photo gallery and storage.
create table if not exists public.restaurant_gallery (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  public_url text not null,
  category text not null default 'Rooftop Moments'
    check (category in ('Rooftop Moments','Warm Service','Family & Love','Food & Dishes','Offers & Events','Homepage Hero')),
  title text not null default '',
  alt_text text not null default 'Purple Basil restaurant photo',
  is_published boolean not null default true,
  display_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.restaurant_gallery enable row level security;
drop policy if exists "Public can view published restaurant gallery" on public.restaurant_gallery;
create policy "Public can view published restaurant gallery" on public.restaurant_gallery
for select to anon, authenticated using (is_published = true);
drop policy if exists "Owner manager manage restaurant gallery" on public.restaurant_gallery;
create policy "Owner manager manage restaurant gallery" on public.restaurant_gallery
for all to authenticated
using (public.current_staff_role() in ('owner','manager'))
with check (public.current_staff_role() in ('owner','manager'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('restaurant-gallery','restaurant-gallery',true,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true, file_size_limit=10485760, allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Public read restaurant gallery files" on storage.objects;
create policy "Public read restaurant gallery files" on storage.objects
for select to anon, authenticated using (bucket_id='restaurant-gallery');
drop policy if exists "Owner manager upload restaurant gallery files" on storage.objects;
create policy "Owner manager upload restaurant gallery files" on storage.objects
for insert to authenticated with check (bucket_id='restaurant-gallery' and public.current_staff_role() in ('owner','manager'));
drop policy if exists "Owner manager update restaurant gallery files" on storage.objects;
create policy "Owner manager update restaurant gallery files" on storage.objects
for update to authenticated using (bucket_id='restaurant-gallery' and public.current_staff_role() in ('owner','manager'))
with check (bucket_id='restaurant-gallery' and public.current_staff_role() in ('owner','manager'));
drop policy if exists "Owner manager delete restaurant gallery files" on storage.objects;
create policy "Owner manager delete restaurant gallery files" on storage.objects
for delete to authenticated using (bucket_id='restaurant-gallery' and public.current_staff_role() in ('owner','manager'));
