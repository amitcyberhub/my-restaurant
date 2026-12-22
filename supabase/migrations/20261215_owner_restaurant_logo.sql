-- Owner-managed restaurant logo. Additive migration; preserves existing settings.
alter table public.restaurant_settings
  add column if not exists logo_url text;

comment on column public.restaurant_settings.logo_url is
  'Public URL for the restaurant logo uploaded by the owner.';
