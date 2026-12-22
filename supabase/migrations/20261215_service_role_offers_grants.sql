-- Required for the server-side Owner Offers API, which uses SUPABASE_SERVICE_ROLE_KEY.
-- This does not disable RLS or grant these privileges to anon/authenticated users.
GRANT SELECT, INSERT, UPDATE ON TABLE public.restaurant_offers TO service_role;
