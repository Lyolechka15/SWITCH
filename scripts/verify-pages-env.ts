import { readSupabaseConfig } from "../lib/supabase";

const config = readSupabaseConfig(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY);
if (!config) {
  throw new Error("GitHub Pages requires the public VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY variables.");
}

console.log("Public Supabase configuration validated.");
