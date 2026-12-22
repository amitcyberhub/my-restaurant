# MY RESTAURANT — update status

## Included in this package
- Existing Next.js + Supabase restaurant application and its current modules.
- Customer homepage, menu, QR-based ordering, Cash/Razorpay flow, order tracking, kitchen/staff operations, receipt, offers/coupons, reviews, owner settings and reports as present in the source snapshot.
- Owner staff email editing and owner-triggered staff password reset routes already present in this snapshot. Passwords are sent to Supabase Auth and are not returned by the app.
- Customer menu filter consolidated to one category bar: All, Veg, Non-Veg, Snacks, Drinks & Water. Veg/Non-Veg use the menu item's `food_type`; Snacks and Drinks & Water use the existing `category` field. Drinks & Water matches legacy values such as `Water & Drinks`, `Drinks`, and `Water`.
- Price sorting: Low to High and High to Low. Filtering and sorting compose together.
- Additive SQL grant migration for the existing service-role Owner Offers API: `supabase/migrations/20261215_service_role_offers_grants.sql`.

## Not included / not complete
- Custom roles with per-permission authorization.
- Owner-controlled staff dashboard context/control with an audited delegation model.
- GSTIN and configurable GST/tax calculation integrated consistently into order creation, payment, kitchen/cashier views and receipts.

These are intentionally not marked complete because they require coordinated database, authorization, payment and receipt work.

## Validation status
- The menu filter source was checked for the five requested categories, one category-filter bar, food-type/category matching and both price-sort directions.
- A full Next.js production build was **not verified** in this packaging environment: the extracted `node_modules` directory does not contain the Next.js/TypeScript executables, and offline dependency installation is missing cached packages. Run `npm ci` followed by `npm run build` on the Windows development machine before deploying.
- Apply the SQL migration in Supabase SQL Editor before testing Owner Offers if the API still reports a table permission error. Back up production data first and run the migration only once.

## Important deployment reminders
- Keep `SUPABASE_SERVICE_ROLE_KEY` and Razorpay secrets server-side only. Never commit `.env.local`.
- Test payments with Razorpay Test Mode and verify webhook behavior before live payments.
- Do not run the base schema over a live database without reviewing it; use the additive migrations and back up existing data.


## 16 Dec 2026 – Individual Activity Reports patch
- Added Owner-only Daily Activity Reports page and API.
- Owner actions and Staff actions are displayed in separate sections.
- Each Staff member has an independent report keyed by their own account and Staff ID; same-role staff are never merged.
- Order actions are recorded in `staff_activity` with actor identity snapshots.
- Apply `supabase/migrations/20261216_individual_activity_reports.sql` before testing this patch.
- Full production build remains unverified because `npm ci` timed out in the packaging environment; run `npm ci` and `npm run build` locally.

### 16 Dec 2026 — Global image upload optimization
Added a shared PNG/JPG/JPEG/WebP optimizer and integrated it into menu, logo, cover and offer-banner uploads. Added `restaurant_offers.image_url` migration. Gallery upload UI was not present in the inspected project source, so it is not claimed as implemented.

### 2026-12-16 — 3D homepage + detailed table booking
See `UPDATE-ALL-FEATURES-STATUS.md`. Added colorful 3D styling, Book a Table CTAs, full reservation form and additive reservation-details migration. Production build remains unverified because dependency installation timed out.

## Owner-managed reservation options (16 Dec 2026)
- Added `reservation_options` table with default occasion and seating choices.
- Owner-only `/reservation-settings` lets Owner add occasion/seating labels and switch each choice ON/OFF.
- Customer booking form loads only active options; disabled options disappear from new bookings.
- Reservation POST validates selected values against active database options, preventing stale/forged selections.
- Existing reservation rows are preserved when an option is disabled.
- Apply `supabase/migrations/20261216_reservation_option_management.sql` before using this feature.
