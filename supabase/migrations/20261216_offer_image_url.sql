-- Owner-managed promotional artwork for offers/coupons.
-- Additive migration; existing offers and discount logic are unchanged.
alter table public.restaurant_offers
  add column if not exists image_url text;
