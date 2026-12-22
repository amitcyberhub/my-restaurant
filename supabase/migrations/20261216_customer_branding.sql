-- Customer welcome branding: additive migration; existing settings and orders are preserved.
alter table public.restaurant_settings add column if not exists logo_url text;
alter table public.restaurant_settings add column if not exists welcome_message text not null default '';
comment on column public.restaurant_settings.logo_url is 'Public restaurant logo URL displayed on customer pages';
comment on column public.restaurant_settings.welcome_message is 'Owner-editable customer welcome message';
notify pgrst, 'reload schema';
