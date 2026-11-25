import { createClient } from "@supabase/supabase-js";
import { readSupabaseConfig } from "../lib/supabase";

const config = readSupabaseConfig(
  process.env.VITE_SUPABASE_URL,
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

if (!config) throw new Error("Configure Supabase in .env.local before running the check.");

try {
  const response = await fetch(new URL("/auth/v1/settings", config.url), {
    headers: { apikey: config.publishableKey },
    signal: AbortSignal.timeout(12_000),
    redirect: "error",
  });
  await response.body?.cancel();
  console.log(`Auth settings: HTTP ${response.status}`);
  if (!response.ok) process.exitCode = 1;
} catch (error) {
  console.error(`Auth settings: request failed (${error instanceof Error ? error.name : "unknown error"})`);
  process.exitCode = 1;
}

const client = createClient(config.url, config.publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const protectedTables = ["profiles", "user_skills", "messages", "notifications", "bookings", "wallets", "hour_transactions"];
await Promise.all(protectedTables.map(async table => {
  const { status, error } = await client.from(table).select("*").limit(0).abortSignal(AbortSignal.timeout(12_000));
  if ((status === 401 || status === 403) && error?.code === "42501") {
    console.log(`${table}: anonymous access denied (HTTP ${status} / 42501).`);
  } else {
    console.error(`${table}: unexpected response (HTTP ${status} / ${error?.code || "no error code"}).`);
    process.exitCode = 1;
  }
}));
