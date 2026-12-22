# Owner Restaurant Logo Upload / Edit

## What changed
- Added `restaurant_settings.logo_url` (additive migration).
- Owner can upload a PNG/JPG/WebP logo up to 2 MB in **Restaurant Growth Studio → Homepage & Brand Content**.
- Uploaded logo preview appears before saving; uploading a new logo replaces the displayed logo after saving.
- Remove Logo clears the active logo URL and restores the built-in mark after saving.
- Logo displays on the customer homepage header/footer and customer menu header.
- Upload uses the existing `restaurant-media` Supabase Storage bucket; no service-role key is exposed in the browser.

## Supabase
Run `supabase/migrations/20261215_owner_restaurant_logo.sql` in the Supabase SQL Editor. The existing `20261214_growth_features.sql` migration creates the `restaurant-media` bucket and its read/upload policies. Ensure that migration has already been applied.

## Owner steps
1. Sign in as Owner.
2. Open **Restaurant Growth Studio** (`/manager-growth`).
3. Under **Homepage & Brand Content**, choose a logo image.
4. Confirm the preview, then click **Save Homepage Content**.
5. To replace it, upload another image and save. To remove it, click **Remove Logo** and save.

Supported formats: PNG, JPG/JPEG, WebP. Maximum size: 2 MB.
