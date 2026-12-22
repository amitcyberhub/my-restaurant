# Owner Controls, Custom Roles and GST Update

## Database migration
Run `supabase/migrations/20261215_custom_roles_gst_owner_control.sql` in the Supabase SQL Editor before deploying this code. It is additive and preserves existing orders and staff records.

## Custom roles
- Owner can create named custom roles, choose a built-in base dashboard (Manager, Cashier, Kitchen or Waiter), and select permissions.
- Custom permissions are an additional restriction: they cannot grant more access than the selected base role.
- Owner can disable a custom role. Staff assigned to a disabled/misconfigured role are denied protected API access until corrected.
- Custom role assignment and changes are performed from Owner Dashboard > Staff & Permissions.

## Owner staff dashboard control
- Owner can open a read-only staff dashboard audit view without knowing or using the staff member's password.
- Staff credentials are never exposed and the feature does not impersonate a staff account.
- Existing Owner controls remain available: activate/deactivate staff, edit email, reset password, change role, and review recent activity.
- Owner dashboard viewing is recorded in `owner_staff_dashboard_audit`.

## GST settings and order calculation
- GST is disabled by default.
- Owner can configure GSTIN, percentage, and inclusive/exclusive tax treatment in Owner Dashboard > Receipt Settings.
- Server recalculates discount and GST; the saved order total is the amount sent to Razorpay and checked during payment verification.
- Each new order stores a GST snapshot so later settings changes do not rewrite older receipts.
- Paid receipts show subtotal, discount, taxable amount, GST rate, GST amount, GSTIN and final paid total.
- The configured tax rate/treatment must be confirmed for the restaurant's actual registration and supply by its tax professional. The app does not decide the legally applicable rate.

## Validation
- TypeScript/TSX syntax transpilation passed for 99 files.
- Full `npm run build` could not be run: the archived dependency tree has no Next.js executable, and `npm ci` timed out in this environment. Run `npm ci` and `npm run build` on the Windows project before deployment.
