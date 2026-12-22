-- Add detailed reservation fields without deleting or changing existing bookings.
alter table public.restaurant_reservations
  add column if not exists customer_email text not null default '',
  add column if not exists occasion text not null default 'Normal Dining',
  add column if not exists seating_preference text not null default 'No preference';

create index if not exists reservations_created_at_idx
  on public.restaurant_reservations(created_at desc);
