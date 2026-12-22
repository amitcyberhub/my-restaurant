import { createClient } from "@supabase/supabase-js";
// Placeholder values allow the public pages to build before Supabase is configured.
// Set the real values in .env.local before using database-backed features.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "public-anon-key-not-configured";
export const supabase = createClient(url, key, {auth:{persistSession:true,autoRefreshToken:true}});
