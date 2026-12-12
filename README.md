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
1. **New project:** run `supabase/schema.sql` in the Supabase SQL Editor first.
2. **Always (new or existing project):** run `supabase/migrations/001_owner_staff_dashboard.sql`. It is safe to run twice, deletes nothing, adds no demo data, renames the old `admin` role to `owner`, adds staff columns, an activity log and an order-number search column, and tightens Row Level Security.
3. Do not re-run the old `schema.sql` on a live database after the migration (it would restore the old policies). If you do, run the migration again.

Back up the database before changing a production project.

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

## 5. First owner account
1. Supabase > Authentication > Users > Add user (email + password, tick "Auto Confirm User").
2. SQL Editor (replace the email):
```sql
insert into public.profiles(id, full_name, email, role, is_active)
select id, 'Owner', email, 'owner', true from auth.users where email = 'owner@example.com'
on conflict (id) do update set role = 'owner', is_active = true;
```
If you already had an `admin` account, the migration turned it into `owner` automatically.
3. Supabase > Authentication > URL Configuration: add `https://YOUR-DOMAIN/reset-password` (and `http://localhost:3000/reset-password`) to **Redirect URLs**. Needed for "Forgot password".
4. Supabase > Authentication > Providers > Email: turn **off** "Allow new users to sign up". Staff are created only by the owner.

## 6. Logins, roles and routes
| Route | Who |
|---|---|
| `/`, `/menu`, `/track/ID` | customers (unchanged) |
| `/admin-login` | owner login (email, password, show/hide, forgot password) |
| `/admin` | owner dashboard: Overview, Orders, Reports, Staff, Menu, Tables & QR, Settings |
| `/login` | staff login (every person has their own email + password) |
| `/staff` | live order board for manager, waiter, kitchen, cashier (and owner) |

| Role | Can do |
|---|---|
| Owner | everything, including sales reports, staff accounts, menu, QR, settings |
| Manager | order board; confirm cash; kitchen steps; deliver; cancel and mark refunded. No reports or staff screens |
| Cashier | confirm cash; cancel unpaid orders |
| Kitchen staff | start preparing, mark ready |
| Waiter | mark ready orders delivered |

Old `waiter` accounts could also confirm cash. If someone still needs that, change their role to Cashier or Manager in Owner Dashboard > Staff.

The owner creates staff in **Staff > Add staff member**, can change roles, switch Active/Inactive (this also blocks the Supabase login), set a new password or email a reset link, and see recent activity. Passwords are handled only by Supabase Auth (hashed); this app never stores or logs them.

### How sales are counted
Every order is in exactly one group: **Refunded**, **Cancelled** (cancelled or payment failed), **Paid**, or **Pending**. Only **Paid** orders are sales. Average order value = revenue / paid orders. Days and months use `RESTAURANT_TIMEZONE` (default `Asia/Kolkata`). "Mark as refunded" only updates your records: refund the money in Razorpay (or hand back cash) yourself.

### Security notes
- Every `/api/admin/*` route re-checks the user in the database (role and active flag). The browser's own role claim is never used.
- Staff can no longer read the orders table directly (RLS); they use `/api/staff/orders`, which checks their role.
- `SUPABASE_SERVICE_ROLE_KEY` is used only in server files (`lib/server-auth.ts` and API routes).
- Page guards in the browser are for convenience; the real protection is in the API routes and RLS.

### Tests
```powershell
npm run test        # calculations, time zone, CSV and permission rules
npm run build
npm run test:api    # runs the built app against a mock Supabase and checks every role on every route
```

## 7. How payments work
- Razorpay orders remain pending until the server verifies a captured payment (signature + Razorpay payment lookup) or a valid webhook arrives.
- Cash orders appear as `awaiting_cash`; counter/admin staff must confirm cash received. Only then does the order enter the kitchen queue.
- Receipts can be printed or saved as PDF from the browser print dialog.

## Important limitations / production checklist
- Test this upgrade with your own Supabase project and Razorpay TEST keys before going live (it was verified here against a mock Supabase and a real Postgres, not your live services).
- Customer name + mobile are stored as a customer profile without OTP. This is a convenience registration/profile, **not strong identity authentication**; anyone who knows a mobile number could enter it. For a real customer login, add a password/PIN or OTP-based verification and account recovery.
- Table QR token validation blocks ordering without an active table QR. It is not GPS/geofencing: a customer could share a QR link outside the premises. Keep QR links private and rotate a table token if exposed. A reliable inside-only guarantee needs physical staff validation or a dedicated on-premises network/access control design.
- Dish photos are entered as image URLs. For production, configure a private/admin-only image upload bucket and validate uploaded files.
- This is a starter project, not a certified POS/payment product. Before live use, review RLS and privacy, add rate limiting, refunds/reconciliation, audit logs, backups, monitoring, legal/tax details and test duplicate/delayed webhook handling.

## Deploy
Deploy to Vercel, add all environment variables in Project Settings, run `supabase/schema.sql` on the production Supabase project, and configure the production Razorpay webhook URL. Never test with real payments until the complete flow has been checked in Test Mode.
