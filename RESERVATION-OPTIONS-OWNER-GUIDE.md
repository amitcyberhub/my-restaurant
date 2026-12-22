# Owner-managed Table Booking Options

1. Run `supabase/migrations/20261216_reservation_option_management.sql` in Supabase SQL Editor.
2. Sign in as Owner and open Manager Settings -> Manage Table Booking Options, or visit `/reservation-settings`.
3. Choose **Occasions** to add options such as Graduation Celebration or **Seating Preferences** to add Garden Seating.
4. Switch any option ON/OFF. OFF options are hidden from new customer booking forms; existing reservation records remain unchanged.
5. At least one active option in each group must remain enabled.

The customer booking page fetches active choices from `/api/features/reservations`. The API validates them again on submission. Table reservations remain separate from QR-based food orders.
