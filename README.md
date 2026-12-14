# MY RESTAURANT — Complete QR Ordering Starter

A Next.js 15 + React 19 + Supabase restaurant starter with a colourful branded UI, table QR ordering, customer name/mobile profile capture (no OTP), Veg/Non-Veg filters and dish photos, Cash and Razorpay UPI/card checkout, kitchen workflow, estimated preparation time, receipt printing/PDF, staff role management and restaurant settings.

## Requirements
- Node.js 20+
- Supabase project
- Razorpay account for online UPI/card payments (Test Mode for testing)

## 1. Install and configure
```bash
npm install
cp .env.example .env.local
npm run dev
```
Set the Supabase URL, anon key and service-role key in `.env.local`. Never expose or commit the service-role key.

## 2. Database setup
Run the complete `supabase/schema.sql` in the Supabase SQL Editor. It creates/updates menu photos and food types, customer profiles, restaurant settings, cash/online payment fields, ETA fields, tables, orders and staff profiles. The script creates sample menu items and 10 random-token tables. Back up any production database before applying schema changes.

## 3. Razorpay TEST credentials
1. Open https://dashboard.razorpay.com/app/website-app-settings/api-keys and select Test Mode.
2. Generate a Test Key ID and Key Secret.
3. Add these to `.env.local`:
```env
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxx
RAZORPAY_KEY_SECRET=your_test_key_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
```
The two secrets must remain server-side. Do not use `NEXT_PUBLIC_` for them and never paste them into chat.

## 4. Razorpay webhook
In Razorpay Dashboard → Account & Settings → Webhooks, add `https://YOUR-DOMAIN/api/payments/webhook`, the same webhook secret, and events `payment.captured` and `payment.failed`. Localhost requires a public HTTPS tunnel. Enable automatic payment capture in Razorpay; otherwise authorized payments may not become captured/confirmed.

## 5. First Owner account
Create an account in Supabase → Authentication → Users. Then set its profile to owner using SQL (replace the email):
```sql
update public.profiles
set role='owner'
where id=(select id from auth.users where email='owner@example.com');
```
Staff accounts are also created in Supabase Authentication. The SQL trigger initially gives them the waiter role. In Owner → Staff role management, enter an existing staff email and assign Manager, Cashier, Kitchen or Waiter. Owner and staff sign in at `/login`; Owner is redirected to the full-control dashboard at `/operations`.

## 6. Features and routes
- `/` — branded restaurant landing page
- `/menu?table=1&token=...` — menu, customer name/mobile, cart, Cash or Razorpay checkout
- `/track/ORDER_UUID` — live order state, estimated ready time, receipt print / Save as PDF
- `/login` — staff login
- `/staff` — counter and kitchen order dashboard; counter confirms cash receipt before the kitchen can start
- `/admin` — compatibility redirect to the role-based Operations dashboard; Owner and Manager use Restaurant Management

## 7. How payments work
- Razorpay orders remain pending until the server verifies a captured payment (signature + Razorpay payment lookup) or a valid webhook arrives.
- Cash orders appear as `awaiting_cash`; Cashier or Owner must confirm cash received. Only then does the order enter the kitchen queue.
- Receipts can be printed or saved as PDF from the browser print dialog.

## Important limitations / production checklist
- Customer name + mobile are stored as a customer profile without OTP. This is a convenience registration/profile, **not strong identity authentication**; anyone who knows a mobile number could enter it. For a real customer login, add a password/PIN or OTP-based verification and account recovery.
- Table QR token validation blocks ordering without an active table QR. It is not GPS/geofencing: a customer could share a QR link outside the premises. Keep QR links private and rotate a table token if exposed. A reliable inside-only guarantee needs physical staff validation or a dedicated on-premises network/access control design.
- Dish photos are entered as image URLs. For production, configure a private/admin-only image upload bucket and validate uploaded files.
- This is a starter project, not a certified POS/payment product. Before live use, review RLS and privacy, add rate limiting, refunds/reconciliation, audit logs, backups, monitoring, legal/tax details and test duplicate/delayed webhook handling.

## Deploy
Deploy to Vercel, add all environment variables in Project Settings, run `supabase/schema.sql` on the production Supabase project, and configure the production Razorpay webhook URL. Never test with real payments until the complete flow has been checked in Test Mode.

## Additive features package (13 Dec 2026)

The new feature modules are added as separate routes and APIs. Existing home, menu, admin, staff, order, and payment page source files are retained as supplied.

### Apply the additive database migration

1. Open Supabase Dashboard → SQL Editor.
2. Run `supabase/migrations/20261213_additive_features.sql` once.
3. The first migration adds role dashboards, receipt snapshots, customer reviews, staff action audit events and Realtime. Then run `supabase/migrations/20261213_owner_complaints_instructions.sql` to migrate any old `admin` profiles to `owner`, remove the Admin role, add customer special instructions and complaint management. Existing orders, menu, tables, payments and profiles are retained. It does not delete existing orders, menu items, QR tables, or profiles.
4. The new Owner migration converts existing `admin` profiles to `owner`. If more than one account previously had the Admin role, each becomes an Owner; review staff access and demote any extra Owner accounts to Manager after migration. To assign a specific verified account as Owner:

```sql
update public.profiles set role = 'owner' where id = 'AUTH_USER_UUID';
```

### New routes

- `/new-features` — links to the added modules.
- `/operations` — role-based Manager, Cashier, Kitchen, and Waiter dashboard.
- `/manager-control` — manager menu, table and QR management.
- `/track-my-order` — customer search for Current and Previous orders using name + mobile.
- `/receipt/<order-id>` — paid order receipt with browser Print / Save as PDF.
- `/manager-settings` — Owner/Manager can edit Restaurant Name and Address + Mobile Number (one combined field).
- `/manager-reports` — sales, payment, rating, review and staff-action reports.
- `/staff-management` — assign Manager, Cashier, Kitchen, and Waiter roles to existing Auth users.

### Staff sound and live workflow

Staff must sign in using the existing login, then open `/operations` and press **Enable sound alerts** once in that browser. This is required by browser autoplay restrictions. No popup or toast notifications are generated by the new dashboard; only a short sound is played for the relevant new work. Supabase Realtime order changes refresh the queue without manual page refresh.

- Cashier sound: a new Cash on Counter order is inserted.
- Kitchen sound: an order becomes `paid` + `new` (online payment verification or cashier confirmation); Kitchen then Accepts and starts Preparing.
- Waiter sound: an order changes to `ready`.
- Online orders are released to Kitchen only after the existing server-side Razorpay verification/webhook marks them paid.
- Cash orders remain `awaiting_cash` until the cashier confirms cash through the new operations API.

### Customer tracking and receipts

The customer tracking search returns only orders matching the exact customer name and mobile number. It separates current orders from delivered/cancelled previous orders. Tracking cards do not display table or payment details; those remain on the receipt. Current order status is refreshed automatically while the page is open. Customer reviews are accepted only for a matching delivered order and only once per order.

Restaurant name/address/mobile are snapshotted on each order by a database trigger. Updating the restaurant identity affects new receipts; existing receipt snapshots remain unchanged.

### Environment and security

Copy `.env.example` to `.env.local` and use fresh credentials. Do not upload `.env.local` or commit secrets. The supplied `.env.example` contains placeholders only. If real credentials were ever pasted into a public location, rotate them before deployment. Configure `RAZORPAY_WEBHOOK_SECRET` with the actual secret value from Razorpay Dashboard (not its URL).

### Deployment

After applying the migration and setting Vercel Environment Variables, deploy the project to the existing Vercel project. The added modules are separate routes; the original pages and business logic are retained. Open `/new-features` to access the add-on modules.


## Latest Owner, customer feedback and sound update
- Staff sign-in now reads the authenticated user's `profiles.role` and sends staff accounts to `/operations`.
- `/staff` is a compatibility redirect to the authenticated role dashboard.
- Only Owner sees the Owner Dashboard and can open Staff Role Management.
- Managers see the Manager Dashboard and can manage restaurant operations, but cannot promote another account to Manager.
- Cashier, Kitchen and Waiter dashboards are filtered by their operational queues through the server API.
- Customer-facing footer no longer displays Staff/Admin portal links. Direct staff URLs still require a valid authenticated role.

Apply the existing additive migration `supabase/migrations/20261213_additive_features.sql` in Supabase if it has not already been applied. Do not reset or delete existing tables/data.


### Latest additive update — Owner / Manager / Complaints / Customer Instructions

Run `supabase/migrations/20261213_owner_complaints_instructions.sql` in Supabase SQL Editor **after** the earlier `20261213_additive_features.sql` migration. Do not reset the database or rerun a production schema reset. The migration maps existing `admin` profiles to `owner`, then removes `admin` from the allowed profile roles; it adds `orders.special_instructions` and `restaurant_complaints`, plus Owner/Manager read policies and Realtime publication. Existing order and payment rows are not deleted.

- Owner and Manager dashboards show top-level Total Orders, New Orders, Preparing, Ready, Completed Orders and Pending Complaints.
- Owner/Manager order cards show customer name, mobile number, table, items, payment state and special instructions.
- Customer cart has optional “Add Something? / Special Instructions”; these notes are saved with the order and shown to Kitchen and authorized supervisors.
- After an order is marked Delivered, the customer tracking page offers ratings/comments and one complaint per order. Complaint submission is checked against the delivered order's customer name and mobile.
- Owner and Manager can set complaint status to Pending, In Progress or Solved and save resolution notes. Customer tracking displays the complaint status and resolution notes.
- Sound rules: Manager hears new orders and new complaints; Kitchen hears newly released paid orders, extra order items on already-paid orders and changed cooking instructions; Cashier hears new Cash on Counter orders and cash payment received; Waiter hears Food Ready; Owner hears new orders, complaints, payment success, Food Ready and Delivered.
- Each staff user must open `/operations` and press **Enable sound alerts** once per browser/device. Browser audio restrictions prevent guaranteed sound before that user gesture. Dashboard must remain open for live in-page sounds.
- The separate Admin dashboard is removed; `/admin` redirects to `/operations`. Old `admin` profiles are promoted to Owner by the migration. Review accounts after migration if multiple old Admin accounts existed.
- Staff access is enforced by server APIs as well as role-specific dashboard filtering. Customer order tracking does not expose the customer's mobile number through the public order detail endpoint.

## Additive Growth Update — 14 Dec 2026

Run `supabase/migrations/20261214_growth_features.sql` **after** both migrations listed above. This migration is additive: it adds homepage fields, smart menu metadata, stock quantity, coupon/offer tables, loyalty records, table occupancy state and the public restaurant-media storage bucket. It does not drop existing tables or delete existing rows.

### New owner/manager features
- `/manager-growth` — edit restaurant homepage name/about, upload a JPG/PNG/WebP cover image (max 5 MB), link the cover to the restaurant Instagram URL, set Google Maps directions URL, configure points per ₹100, create and pause coupon offers, and look up customer loyalty balances.
- Homepage — restaurant name/about, linked cover image, map directions, available menu highlights ranked by paid sales, new-dish highlights, active offers and customer review highlights.
- Menu — Smart Tags, new-dish marker, preparation minutes and optional stock quantity. A finite stock value blocks an order when requested quantity exceeds the current recorded stock; blank stock means unlimited.
- Checkout — optional coupon code; the server validates active offer and minimum order, calculates discount and charges the discounted total.
- Operations — kitchen preparation ETA and late-order warning; table occupancy can be changed to Available, Occupied, Reserved or Cleaning in Restaurant Management.
- Loyalty — points are added to the customer loyalty balance when an order is marked Delivered, based on the Owner/Manager configured points per ₹100. Owner/Manager/Cashier can look up the balance by mobile number.

### Important setup notes
- The migration creates a public `restaurant-media` bucket for cover images; only authenticated Owner/Manager accounts can upload or update files. The image itself is public so it can display on the customer website.
- Upload a cover from Growth Studio, then save Homepage Content. Add the Instagram URL to make the cover image open that link. No separate Instagram button/label is shown on the customer homepage.
- Coupon use limits and points redemption are not exposed in this update; loyalty points are currently earned and viewable, not redeemable at checkout.
- Stock checks validate current recorded quantities but do not yet perform a transactional reservation/decrement across simultaneous orders. For strict inventory accounting, add a database transaction/reservation workflow before live high-volume use.
- The homepage uses live menu sales data for best-seller ordering; it does not accept customer-submitted review replies. Existing customer ratings/comments and complaints are retained.


## Customer Guest Wi-Fi (added 2026-12-14)
Run `supabase/migrations/20261214_customer_wifi.sql` once in Supabase SQL Editor. Owner can enable and configure Guest Wi-Fi in Operations → Restaurant Settings. Wi-Fi details are returned only by the receipt endpoint after the order is confirmed paid, and the customer gets a Copy Wi-Fi Password button on that receipt. Keep the guest Wi-Fi network isolated from POS, CCTV, staff devices, and internal systems; rotate the guest password periodically.

## Hospitality Suite Update — 14 Dec 2026

This additive update builds on `my-restaurant-customer-wifi-update.zip`. Existing tables, orders, payments, users, role assignments and previous migrations are retained. Apply the new migration only:

`supabase/migrations/20261214_hospitality_suite.sql`

### Added modules

- **Guest Wi-Fi:** after a verified paid order, customer order tracking retrieves the configured guest SSID/password and provides Copy Wi-Fi Password. Configure credentials in Owner Wi-Fi settings. The existing `/api/features/manager/wifi` API remains Owner-only. Use a guest network/VLAN; do not share the staff/POS network password.
- **Smart QR tables:** existing table QR links continue to open `/menu?table=...&token=...`. Manager Control now also provides a second Service QR for `/table-service?table=...&token=...` with Call Waiter, Request Bill, Water and Assistance actions.
- **Smart Kitchen:** `/kitchen` shows active paid kitchen tickets, item customizations and ETA. Kitchen can move New → Preparing → Ready; Waiter delivers from Operations.
- **Advanced Analytics:** `/analytics` is Owner/Manager-only and reports paid revenue, paid orders, average order value, active orders, ratings and popular dishes for the last 30 days.
- **WhatsApp:** `/whatsapp` sends approved Meta WhatsApp Cloud API templates to customers who have opted in. Set `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` as server-side environment variables. Create/approve a template in Meta first. This module is intentionally manual; do not message customers without opt-in. Template variables are passed in order, separated by `|`.
- **Reservations:** `/book-table` accepts customer requests; `/reservations` lets Owner, Manager and Waiter confirm, seat, complete or cancel requests. A request is not a confirmed booking until staff confirms it.
- **Staff Attendance:** `/attendance` allows staff check-in/check-out; Owner/Manager can view team attendance.
- **Food Customization:** customer menu cards accept preparation preferences (e.g. less spicy/no onion); these are saved in `order_items.customizations` and displayed on Kitchen Display. Free-text customizations do not add extra charges in this version.
- **Live Waiter Calls:** Service QR sends table-bound waiter/bill/water/assistance requests; `/service-requests` is the staff queue.
- **Automatic Feedback & Reviews:** existing delivered-order review prompt and review API remain active; the new feedback table/API supports a separate simple 1–5 star feedback channel for paid orders. Existing reviews are not migrated or deleted.

### Testing checklist

1. Back up the Supabase project before applying the migration. Run the migration once in Supabase SQL Editor; it is safe to rerun and does not drop existing data.
2. Sign in as Owner and Manager. Confirm `/analytics`, `/reservations`, `/service-requests`, `/kitchen`, `/attendance` and `/whatsapp` enforce their role permissions. Confirm Cashier/Waiter/Kitchen cannot open Owner-only analytics.
3. Open Manager Control. Verify existing table QR still opens the menu. Open the new Service QR and test each request; verify it appears in `/service-requests` and can be acknowledged/completed.
4. Submit a reservation at `/book-table`; confirm it appears in `/reservations`. Confirm and mark seated/completed.
5. Place a test order with a preparation preference. Verify the preference is stored in `order_items.customizations` and visible on `/kitchen`. Verify kitchen can set Preparing and Ready; Waiter delivers it in Operations.
6. Complete a test Razorpay payment. Confirm tracking shows Wi-Fi only after payment is verified and Copy Wi-Fi Password works. Test an unpaid/cancelled order and confirm Wi-Fi is not shown.
7. Check in/out from `/attendance`; verify the same staff user cannot create duplicate daily check-in rows and Owner/Manager can inspect team attendance.
8. Test analytics with paid and unpaid orders. Only paid orders should count toward revenue.
9. Configure Meta WhatsApp credentials and an approved template in a test environment. Send only to a test number with opt-in. Without credentials, the endpoint should return a configuration error instead of pretending to send.
10. Deliver an order and verify the existing review/complaint flow still works. Verify existing customer reviews and all previous orders remain intact.

### Notes / limitations

- Full end-to-end production validation requires your real Supabase project, Razorpay test credentials, deployment environment and Meta WhatsApp configuration. No external payment, WhatsApp or database call is claimed to have been executed from this ZIP build.
- Reservations are request/confirmation based; there is no automated live inventory/seat locking or deposit collection in this module.
- WhatsApp is template-based and staff-triggered, not automatically sent on every order event. Add explicit customer opt-in capture and approved templates before automating transactional messages.
- Food customization is a free-text preference and does not affect item pricing.
- QR images are generated through the existing QR image provider URL. Keep table tokens private and regenerate a token if a QR is exposed.

## 2026-12-14 additive security patch

- Restaurant Settings API (`GET` and `PATCH`) now requires the `owner` role. Manager requests are rejected server-side.
- Added `supabase/migrations/20261214_owner_only_restaurant_settings.sql` to remove legacy Owner+Manager/Admin write policies and replace them with an Owner-only write policy. It does not modify or delete restaurant settings rows.
- The fresh-install `supabase/schema.sql` was updated to use the same Owner-only settings write policy.

### Apply this patch to an existing Supabase project

1. Back up the database first.
2. Open Supabase Dashboard → SQL Editor.
3. Run `supabase/migrations/20261214_owner_only_restaurant_settings.sql`.
4. Verify that an Owner can update Restaurant Settings and a Manager receives an authorization error from the settings API.
5. Existing public website settings reads remain available through the public read policy; authenticated settings writes are Owner-only.

### Verification status

- Source ZIP integrity: passed (`141` entries; no corrupt member detected).
- Static authorization check: passed (both settings API methods require `owner`).
- Full Next.js build: not run; dependencies are not installed in this environment. Run `npm.cmd install` and `npm.cmd run build` on Windows before deployment.

## Customer menu browsing update (2026-12-14)
- Public homepage displays up to 20 available dishes ranked by paid-order quantities, with a continuously auto-scrolling dish strip and category shortcuts.
- Public `/menu` browsing works without a table QR. Without a valid table/table token, cart controls and checkout are hidden; order API still requires QR credentials.
- Public menu filters use the four approved categories: Veg, Non-Veg, Snacks, Water & Drinks.
- Public menu shows existing customer comments and calculated average ratings without requiring a QR scan.
- Review submission rules remain unchanged: a matching delivered order is required.
- Owner/Manager menu management supports uploading/replacing food images (PNG/JPG/WebP, max 5 MB) using the existing `restaurant-media` Supabase Storage bucket. No image URL field was added.
- Existing menu records and reviews are not seeded, renamed, or overwritten. Upload photos for the restaurant's actual dishes through Menu Management.


## Instagram Reel homepage preview update

After deploying this update, run `supabase/migrations/20261214_instagram_reel_preview.sql` in the Supabase SQL Editor. Then open **Growth Studio → Homepage & Brand Content**, paste a public Instagram Reel URL into **Instagram Reel URL**, and save. Instagram's official embed supplies the Reel preview/thumbnail; the Reel must be public and embeddable.

**Receipt Settings** is now shown only to the Owner. The existing receipt settings API already enforces the Owner role; the Manager dashboard no longer links to this page, and non-Owner visits are redirected.


## 2026-12-15 Owner permissions and starter food image library

- Growth Studio homepage settings and offer/coupon controls are now Owner-only in the UI and server routes. The Manager Growth page exposes only the existing customer loyalty lookup.
- The legacy Supabase `Owner manager manage offers` policy is removed by `supabase/migrations/20261215_owner_growth_studio.sql`; public reading of currently active offers remains governed by the existing public-read policy.
- 20 starter food photos are included under `public/food-library/` as optimized WebP assets. `public/food-library/manifest.json` lists their names and paths.
- In Restaurant Management, choose a starter image when adding a dish, or assign one to an existing dish. You can replace it later by uploading your own photo.
- Starter photos are assets only: no menu items, prices, availability, orders, or historical records are inserted or modified. Assign each image to the correct real menu dish and enter its actual price before publishing.

### Apply the latest migration

Run `supabase/migrations/20261215_owner_growth_studio.sql` in the Supabase SQL Editor after the existing migrations. It changes permissions only and does not delete business data.


## Show the 20 starter food dishes on the Customer Page

1. Deploy this project update so the bundled files in `public/food-library/` are available.
2. In the correct Supabase project, open **SQL Editor → New query**.
3. Run `supabase/migrations/20261215_seed_20_food_menu.sql`. This inserts the 20 starter dishes and connects each dish to its bundled image. Existing matching dish prices are preserved; prices for newly inserted dishes are starter estimates and can be edited later in Owner/Manager → Restaurant Management.
4. Refresh the Customer Page. The homepage food strip shows up to 20 image-backed dishes; the full Menu page shows the menu records.

The migration does not delete orders, customers, tables, staff, or existing menu rows. It re-enables the 20 matching starter dishes and updates their image/category/details. Review the starter prices before accepting customer orders.


## Customer homepage food menu update
This package includes 20 Indian restaurant menu items with bundled WebP photos. To show them on the live customer homepage, deploy the project and run `supabase/migrations/20261215_seed_20_food_menu.sql` once in the matching Supabase project's SQL Editor. The homepage displays available database menu items with photos, names and prices; it intentionally does not use a heading claiming these are trending dishes. Prices are starter estimates and should be reviewed in the dashboard before accepting orders. The homepage also includes a food-photo quote section.
