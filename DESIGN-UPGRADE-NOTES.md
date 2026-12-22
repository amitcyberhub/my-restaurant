# My Restaurant — Luxury Design Upgrade

This update is an additive visual refresh of the existing Next.js application.

## Updated
- Added a premium black, champagne-gold, ivory and neutral-grey design layer in `app/globals.css`.
- Refreshed shared customer-facing elements including navigation, buttons, typography, menu cards, reviews, offers and the reservation call-to-action.
- Added editorial homepage sections for the restaurant story, service highlights and ambience gallery.
- Kept the existing homepage data fetch and existing menu, offers, review, reservation and ordering links.
- Kept the QR poster out of the homepage.
- Replaced the unrelated hardcoded Google review destination with a generic restaurant-name search fallback; a configured `google_review_url` still takes precedence.
- Replaced credential-like values in `.env.example` with safe setup placeholders.

## Not changed
- Supabase schema and migrations.
- Authentication, API routes, Razorpay integration and existing dashboard routes.
- Existing order, menu, staff, attendance, reservation and QR workflows.

## Verification
- Confirmed homepage section tags are balanced.
- Confirmed CSS braces are balanced.
- Confirmed the homepage does not contain a QR poster section.
- A production build could not be run in this environment because `npm ci` timed out before dependencies were installed. Run `npm ci` and `npm run build` locally before deployment.

## Security reminder
If the original archive contained live credentials, rotate those credentials in their respective provider dashboards. `.env.example` is now a placeholder template; put real values in an untracked `.env.local` file and deployment environment variables.
