# Order Notification Reliability Update

This update strengthens the existing staff Operations dashboard without changing the order/payment database schema.

## What changed

- Supabase Realtime remains the fast path for order, order-item, waiter-call and complaint events.
- A 5-second server refresh is the recovery path if a Realtime event is missed or the connection is interrupted.
- The dashboard refreshes immediately when the tab becomes visible again or the browser comes back online.
- A server-snapshot comparison detects new orders and relevant status/payment transitions.
- Alert keys are deduplicated in the active page session to avoid duplicate beeps from Realtime plus recovery polling.
- A louder three-tone alert and supported-device vibration are used after the user enables sound.
- Optional browser desktop notifications can be enabled separately by the user.
- The dashboard shows the last successful sync time and alert count.
- Staff dashboards now include a private **My Work Reports** section with current Daily and Monthly activity from that staff member’s own audit records. Staff cannot query another staff member’s report through this endpoint.

## Role routing in the current Operations page

- Owner / Manager: new orders and important order/payment transitions.
- Kitchen: paid orders entering the `new` kitchen queue.
- Cashier: new cash orders and cash payment transitions.
- Waiter: orders becoming `ready`, plus waiter/table-service calls.

The app's current Operations page routes alerts using the existing Owner, Manager, Cashier, Kitchen and Waiter role values. If a custom role is represented by one of those base roles in `profiles.role`, it receives that base-role alert stream; this patch does not introduce new custom permission rules.

## Important browser limitation

Sound and browser notifications require the Operations page to be open in a browser. Browsers may block sound until the user clicks **Enable loud sound alerts**. Desktop notifications require permission. This patch does not claim background Web Push delivery when the browser is closed; that requires VAPID keys, a push-subscription table, a service worker and a server-side push sender.

## Database

No new migration is required for notifications. The staff Daily/Monthly report uses the existing `staff_activity` table and the already-included `20261216_individual_activity_reports.sql` migration for the actor-attributed log columns. Existing Realtime publication and staff APIs are reused. Ensure the existing migrations that add `orders`, `order_items`, `restaurant_waiter_calls` and `restaurant_complaints` to `supabase_realtime` have been applied. Realtime permissions/RLS must allow the signed-in staff role to receive the relevant table events; the 5-second server refresh remains the recovery path for missed Realtime events.

## Verification

- Static source checks and ZIP integrity are required before delivery.
- A full Next.js production build and live Supabase event test still need to be run in the user's configured environment.
