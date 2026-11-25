import assert from "node:assert/strict";
import { test } from "node:test";
import { authService } from "../lib/authService";
import { avatarExtension, avatarRepository } from "../lib/avatarRepository";
import { skillsRepository } from "../lib/skillsRepository";

test("signup verification submits six digits using Supabase email OTP and requires a session", async () => {
  const calls: unknown[] = [];
  let session: object | null = null;
  const client = { auth: { verifyOtp: async (input: unknown) => {
    calls.push(input);
    return { data: { session }, error: null };
  } } } as unknown as Parameters<typeof authService>[0];
  const service = authService(client, "https://example.test/SWITCH/account");
  await assert.rejects(service.verifySignup("me@example.test", "12345"), /шестизначный/);
  await assert.rejects(service.verifySignup("me@example.test", "012345"), /SESSION_REQUIRED/);
  session = {};
  await service.verifySignup("me@example.test", "012345");
  assert.deepEqual(calls, Array(2).fill({ email: "me@example.test", token: "012345", type: "email" }));
});

test("avatars validate size and file signature, use a user's directory, and request short-lived URLs", async () => {
  const png = new File([new Uint8Array([137,80,78,71,13,10,26,10])], "test.png", { type: "image/png" });
  await assert.rejects(avatarExtension(new Blob(["bad"], { type: "image/png" })));
  await assert.rejects(avatarExtension(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)])), /5 МБ/);
  const calls: unknown[][] = [];
  const client = { storage: { from(bucket: string) {
    assert.equal(bucket, "profile-avatars");
    return {
      async upload(...args: unknown[]) { calls.push(args); return { error: null }; },
      async createSignedUrl(...args: unknown[]) { calls.push(args); return { data: { signedUrl: "temporary" }, error: null }; },
    };
  } } } as unknown as Parameters<typeof avatarRepository>[0];
  const repo = avatarRepository(client);
  const path = await repo.upload("owner", png);
  assert.match(path, /^owner\/[a-f0-9-]+\.png$/);
  assert.deepEqual(calls[0], [path, png, { contentType: "image/png", upsert: false }]);
  assert.equal(await repo.signedUrl(path), "temporary");
  assert.deepEqual(calls[1], [path, 60]);
});

test("skills repository sends validated personal skills without accepting an owner override", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  let sent: unknown;
  const client = { from(table: string) {
    assert.equal(table, "user_skills");
    return { insert(input: object) {
      sent = input;
      return { select() { return { async single() { return { data: { id, ...input }, error: null }; } }; } };
    } };
  } } as unknown as Parameters<typeof skillsRepository>[0];
  const repo = skillsRepository(client);
  const input = { title:" Python ", category_code:"development", level:"advanced" as const, user_id:"other" };
  await assert.rejects(repo.save("learn", input), /уровень/);
  assert.equal((await repo.save("teach", input)).title, "Python");
  assert.deepEqual(sent, { kind:"teach", title:"Python", category_code:"development", level:"advanced" });
});
