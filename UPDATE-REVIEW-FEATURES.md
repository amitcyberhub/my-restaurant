# Restaurant review update

## Included
- Homepage shows only website customer ratings and comments in the review section.
- A small optional Google “G” logo icon appears beside the website review heading; clicking it opens the owner-configured Google Review URL in a new tab.
- No separate Google Reviews panel/card or Google reviews are displayed inside the website review feed.
- Google Reviews opens the Roots and Recipes Google Maps listing URL supplied in the conversation by default.
- Published website reviews appear in an automatically scrolling row; hover pauses it and reduced-motion preferences are respected.
- Owner-only Receipt Settings includes an editable Google Review URL field.
- Public homepage API returns the saved Google Review URL.
- Existing delivered-order verification and one-review-per-order submission logic was not changed.

## Required Supabase migration
Run `supabase/migrations/20261215_google_review_link.sql` in Supabase SQL Editor before deployment. It adds `google_review_url` to `public.restaurant_settings`.

## Deploy
1. Copy/merge the project files into your existing project.
2. Run the SQL migration in Supabase.
3. Run `npm install` if needed.
4. Run `npm run build` locally.
5. Commit and push the changes, then deploy on Vercel.

Google Reviews is optional and opens Google Maps. Customers must submit Google reviews themselves; the website cannot submit or edit a Google review on their behalf. Do not upload `.env.local`, service-role keys, `.git`, `.next`, or `node_modules` from this archive.
