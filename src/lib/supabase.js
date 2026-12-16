import { createClient } from "@supabase/supabase-js";

// Browser-side Supabase client (uses the public anon key only).
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.warn("Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY - copy .env.example to .env and fill them in.");
}

export const supabase = createClient(url || "http://localhost", anonKey || "missing-anon-key", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
