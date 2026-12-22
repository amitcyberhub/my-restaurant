-- Secure Razorpay advance payments for table reservations.
-- Existing reservation rows remain valid and are marked as not requiring payment.
alter table public.restaurant_reservations
  add column if not exists booking_fee_amount numeric(12,2) not null default 0,
  add column if not exists advance_amount numeric(12,2) not null default 0,
  add column if not exists payment_status text not null default 'not_required',
  add column if not exists razorpay_order_id text,
  add column if not exists razorpay_payment_id text;

alter table public.restaurant_reservations
  drop constraint if exists restaurant_reservations_payment_status_check;
alter table public.restaurant_reservations
  add constraint restaurant_reservations_payment_status_check
  check (payment_status in ('not_required','pending','paid','failed','refunded'));

create unique index if not exists restaurant_reservations_razorpay_order_uidx
  on public.restaurant_reservations(razorpay_order_id)
  where razorpay_order_id is not null;
create unique index if not exists restaurant_reservations_razorpay_payment_uidx
  on public.restaurant_reservations(razorpay_payment_id)
  where razorpay_payment_id is not null;

notify pgrst, 'reload schema';
