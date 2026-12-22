# Customer homepage branding update

- Added owner-managed restaurant logo upload and welcome message fields.
- Customer QR menu page shows restaurant logo, restaurant name, welcome message and verified table number above the menu.
- Added a Call Waiter action only when a table number and QR token are present; the existing API validates the active table token server-side.
- Menu remains browseable without a QR; ordering and waiter calls require a valid table QR.
- Apply `supabase/migrations/20261216_customer_branding.sql` before deploying this update.
- Logo upload uses the existing `restaurant-media` Supabase Storage bucket.
