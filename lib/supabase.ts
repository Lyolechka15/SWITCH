import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function readSupabaseConfig(rawUrl?: string, rawKey?: string) {
  const value = rawUrl?.trim();
  const publishableKey = rawKey?.trim();

  if (!value && !publishableKey) return null;
  if (!value || !publishableKey) {
    throw new Error("Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.");
  }

  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || url.protocol !== "https:" || url.username || url.password
      || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("VITE_SUPABASE_URL must be an HTTPS project origin.");
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.");
  }
  return { url: url.origin, publishableKey };
}

let browserClient: SupabaseClient | undefined;

export function getBrowserSupabase(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  if (browserClient) return browserClient;

  const config = readSupabaseConfig(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  );
  if (!config) return null;

  browserClient = createClient(config.url, config.publishableKey, {
    auth: { flowType: "implicit", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return browserClient;
}
