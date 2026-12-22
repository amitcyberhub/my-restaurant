# My Restaurant – All Features Update (source-based patch)

## Source used
`my-restaurant-customer-welcome-waiter-update.zip` uploaded by the user. Existing project and data model were retained; this patch is additive.

## Changes in this patch
- Added `supabase/migrations/20261216_individual_activity_reports.sql` to add actor role/name/staff-code snapshots to `staff_activity`.
- Added owner-only API `GET /api/admin/activity-reports?date=YYYY-MM-DD`.
- Added `/activity-reports` Owner page with separate Owner Activity and per-person Staff Daily Activity sections.
- Each Staff report is keyed by profile UUID and displays the existing Staff ID, name, role, status, daily action count and individual events. Staff are not grouped together by role.
- Added a Daily Activity Reports link in the Owner Staff Management panel.
- `logActivity` now snapshots actor role, Staff ID and name when creating new records.
- Order status/payment actions now also create actor-attributed `staff_activity` records, in addition to the existing `restaurant_order_events` audit record.
- Report day boundaries use Asia/Kolkata (IST).

## Apply before testing
Run `supabase/migrations/20261216_individual_activity_reports.sql` in Supabase SQL Editor. This migration is additive and does not delete existing data.

## Known limitations / not marked complete
- Older activity rows remain visible, but their actor snapshot columns are null; the report resolves their current role/name from `profiles` where possible. A role changed later can therefore affect how an older unsnapshotted row is classified.
- Full Owner View/Manage Mode staff-dashboard delegation and custom per-permission roles are not implemented by this patch; they require a separate authorization model and server-side audit/delegation flow.
- A full Next.js production build could not be run in this environment because dependency installation timed out and the `next` executable is unavailable. Run `npm ci` and `npm run build` locally before deployment.
- Do not deploy before applying and testing the migration on a backed-up Supabase project.

## Global Owner Image Upload + Optimization (16 Dec 2026)
- Added shared client-side `lib/image-optimizer.ts` for PNG/JPG/JPEG/WebP uploads (up to 15 MB), resizing and compression before storage upload.
- Integrated optimization for menu item images in both menu-management interfaces and restaurant logo / cover image uploads.
- Added Owner offer banner image upload, preview, and public offer image field support.
- Added additive migration `20261216_offer_image_url.sql` for `restaurant_offers.image_url`.
- Transparent PNGs retain PNG format; non-PNG images are converted to WebP when smaller. The uploaded optimized asset is served; the original file is not separately archived in Storage.
- Gallery image uploader is not present in the inspected source; this shared utility should be used when a gallery uploader is added.
- Browser canvas optimization, Supabase Storage upload, database migration and production build still require testing in the user's configured environment.

## 2026-12-16 — Colorful 3D homepage and detailed table booking
- Added 3D depth/hover styling for the homepage hero, food cards, review cards and category shortcuts, with colorful gradient accents and reduced-motion support.
- Added Book a Table links to the homepage navigation, hero and visit call-to-action.
- Rebuilt `/book-table` as a detailed, mobile-responsive reservation experience with customer name, mobile, optional email, guests, date, time, occasion, seating preference and special requests.
- Booking remains separate from food orders and does not require QR scanning. The page clearly explains that a submitted request is pending until restaurant confirmation.
- Added additive migration `20261216_reservation_details.sql` for reservation email, occasion and seating preference. Existing reservations are preserved.
- Updated the staff reservation list to show the new reservation details.
- Build status: not verified in this environment because `next` is not installed and `npm ci` timed out. Apply migrations and run `npm ci` + `npm run build` locally before deployment.
