-- Customer Wi-Fi details shown only on a verified paid receipt.
alter table public.restaurant_settings add column if not exists wifi_enabled boolean not null default false;
alter table public.restaurant_settings add column if not exists wifi_ssid text not null default '';
alter table public.restaurant_settings add column if not exists wifi_password text not null default '';
