-- Owner-managed optional Google Reviews destination link.
ALTER TABLE public.restaurant_settings
  ADD COLUMN IF NOT EXISTS google_review_url text;

COMMENT ON COLUMN public.restaurant_settings.google_review_url IS
  'Optional Google Maps review destination URL configured by the restaurant owner.';
