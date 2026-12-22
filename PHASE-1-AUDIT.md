# My Restaurant — Phased Upgrade Audit

## Baseline
- Project root: repository-level `my-restaurant/` directory (the ZIP also contains a nested `my-restaurant/` starter folder; it is retained and not treated as the main app).
- Stack declared by the main package: Next.js 15, React 19, TypeScript, Supabase JS, Recharts, QRCode.
- Existing application routes include customer menu/order/tracking, booking/reservations, owner/admin, manager, kitchen, staff, attendance, workforce, analytics, service requests, WhatsApp and payment APIs.
- Supabase assets: `supabase/schema.sql` plus 20 migration files.
- Existing Razorpay checkout verification and webhook signature verification helpers are present.
- Staff APIs use server-side `requireRole` checks for role-gated operations.
- No `middleware.ts` or `proxy.ts` file is present; route-level authorization is used in the inspected API handlers.
- The customer homepage already loads public restaurant content from `/api/features/public`; it includes live menu, offers, reviews, reservations CTA and configured social/map links.
- QR ordering is handled in the existing table/menu workflow, not as a homepage QR poster.

## Phase 1 changes in this update
- Added a shared Luxury Black / Champagne Gold / Ivory design token layer at the end of the existing global stylesheet. Existing selectors, routes and page logic are retained.
- Applied the same visual direction to the existing reservation UI and common cards, controls, buttons and focus states.
- Added visible keyboard focus styling and a reduced-motion fallback.
- Replaced non-placeholder values in `.env.example` with safe setup placeholders. Actual `.env.local` files are ignored by `.gitignore` and are not changed by this update.
- No Supabase schema or migration was changed.
- No API route, payment logic, authentication flow, order logic, QR flow, staff role, or dashboard route was deleted or rewritten.

## Audit cautions for later phases
- The homepage's Google review fallback URL currently points to a specific external listing. Configure the restaurant's own `google_review_url` in settings before launch.
- The homepage currently uses a menu section for the `#story` anchor; a proper owner-editable About/Story section is a later content phase, not part of this styling-only phase.
- `app/api/features/public/route.ts` returns settings, menu, reviews, offers, table metadata and paid sales-derived best sellers. Review public-field minimization and caching before production.
- The `.env.example` in the original archive contained non-placeholder values for environment keys. Those values have been removed from the updated example. Rotate any corresponding credentials if they were real and have been exposed elsewhere.
- Production build and integration tests require dependency installation and environment configuration; they are not claimed as passed in this phase.

## Validation
- Source archive extracted successfully.
- Main package manifest and route/migration inventory inspected.
- CSS change is additive; no existing source page or API route was removed.
- Build/test status: not run yet (dependencies are not installed in the extracted workspace).
