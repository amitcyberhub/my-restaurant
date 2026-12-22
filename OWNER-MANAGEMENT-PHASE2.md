# Owner Management – Phase 2 update

This is an additive update to the existing project. No database migration is required for the changes in this phase.

## Implemented in this phase

1. Fixed staff creation: the Supabase auth trigger creates a default `waiter` profile. The owner API now updates the profile by the newly created user ID without assuming the default role is always `waiter`.
2. Added owner-only staff email editing. The API updates the Supabase Auth email through the server-side Admin API and synchronizes `profiles.email`. Passwords are never read or returned by this feature.
3. Added selected-period review listing to Owner/Manager reports. Reviews are filtered by the same date window selected in the report.
4. Added best-selling items to Owner/Manager reports. Quantities and revenue are calculated only from paid, non-cancelled orders and their order items.

## Not completed yet

- Custom roles and per-permission authorization.
- Owner-controlled staff dashboard view/control context with audited actions.
- GSTIN, optional GST configuration, tax calculation, payment amount and receipt integration.

These require coordinated database, authorization, payment and receipt changes. They are deliberately not represented as completed in this phase.

## Validation

Source edits were made, but a full TypeScript/Next.js production build could not be run in this environment because dependency installation did not complete. Run `npm ci` and `npm run build` on the Windows development machine before deploying.
