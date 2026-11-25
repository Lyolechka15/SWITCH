import assert from "node:assert/strict";
import { test } from "node:test";
import { accountRedirect, authErrorText, authService } from "../lib/authService";
import { editableProfile } from "../lib/profileRepository";

test("Auth redirects target the static account route in both environments", () => {
  assert.equal(accountRedirect("http://localhost:5173", "/"), "http://localhost:5173/account");
  assert.equal(accountRedirect("https://lyolechka15.github.io", "/SWITCH/"), "https://lyolechka15.github.io/SWITCH/account");
});

test("sign-up, resend and recovery pass only the configured callback and public metadata", async () => {
  const calls: { method: string; args: unknown[] }[] = [];
  const client = { auth: Object.fromEntries(
    ["signUp", "resetPasswordForEmail", "resend"].map(method => [method, (...args: unknown[]) => {
      calls.push({ method, args });
      return Promise.resolve({ data: { session: null }, error: null });
    }]),
  ) } as unknown as Parameters<typeof authService>[0];
  const redirect = "https://lyolechka15.github.io/SWITCH/account";
  const service = authService(client, redirect);
  const email = "example@example.test";
  assert.equal(await service.signUp(email, "test-password", "  Анна   Тестова  "), false);
  await service.recover(email);
  await service.resend(email);
  assert.deepEqual(calls, [
    { method: "signUp", args: [{ email, password: "test-password", options: { emailRedirectTo: redirect, data: { display_name: "Анна Тестова" } } }] },
    { method: "resetPasswordForEmail", args: [email, { redirectTo: redirect }] },
    { method: "resend", args: [{ type: "signup", email, options: { emailRedirectTo: redirect } }] },
  ]);
});

test("profile updates validate user fields and omit system fields from the payload", () => {
  const input = { display_name: "  Анна ", full_name: null, city: " Казань ", age: 31, bio: "", is_listed: false };
  assert.deepEqual(editableProfile.parse({ ...input, id: "injected", balance: 100, updated_at: "injected" }), {
    ...input, display_name: "Анна", city: "Казань",
  });
  assert.equal(editableProfile.safeParse({ ...input, age: 121 }).success, false);
  assert.match(authErrorText({ code: "email_not_confirmed" }), /Подтвердите/);
  assert.doesNotMatch(authErrorText({ message: "internal detail" }), /internal detail/);
});
