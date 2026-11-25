import assert from "node:assert/strict";
import { test } from "node:test";
import { getBrowserSupabase, readSupabaseConfig } from "../lib/supabase";

test("Supabase remains optional in demo mode and is not instantiated on the server", () => {
  assert.equal(readSupabaseConfig(), null);
  assert.equal(getBrowserSupabase(), null);
});

test("accepts an HTTPS origin and a publishable key, and rejects partial or private configuration", () => {
  const url = "https://example.supabase.co";
  const key = "sb_publishable_test";
  assert.deepEqual(readSupabaseConfig(` ${url}/ `, key), { url, publishableKey: key });
  assert.throws(() => readSupabaseConfig(url), /Set both/);
  assert.throws(() => readSupabaseConfig("http://example.supabase.co", key), /HTTPS/);
  assert.throws(() => readSupabaseConfig(`${url}/rest/v1`, key), /HTTPS/);
  assert.throws(() => readSupabaseConfig(url, "sb_secret_test"), /publishable key/);
});
