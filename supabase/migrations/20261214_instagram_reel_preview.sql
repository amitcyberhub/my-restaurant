-- MY RESTAURANT: store one public Instagram Reel URL for the customer homepage.
-- Additive and safe to rerun; existing restaurant settings remain unchanged.
alter table public.restaurant_settings
  add column if not exists instagram_reel_url text;
