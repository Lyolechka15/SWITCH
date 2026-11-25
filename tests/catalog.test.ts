import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { catalogErrorMessage, catalogRepository, filterPublicSkills, groupMentors, type PublicSkill } from "../lib/catalogRepository";

const mentor = "00000000-0000-4000-8000-000000000001";
const row: PublicSkill = {
  user_id: mentor, display_name: "Алёна", avatar_path: null,
  skill_id: "00000000-0000-4000-8000-000000000002", title: "Разговорный английский", category_code: "languages", level: "advanced",
};
const second: PublicSkill = {
  ...row, skill_id: "00000000-0000-4000-8000-000000000003", title: "Иллюстрация", category_code: "design", level: "beginner",
};
const third: PublicSkill = { ...row, user_id: second.skill_id, skill_id: mentor, display_name: row.display_name };

test("catalog searches by skill and mentor, with category and level filters", () => {
  assert.deepEqual(filterPublicSkills([row, second], "  АЛЕНА английский  ", "languages", "advanced"), [row]);
  assert.deepEqual(filterPublicSkills([row, second], "", "languages", "beginner"), []);
  assert.deepEqual(filterPublicSkills([row, second], "", "", "beginner"), [second]);
  assert.deepEqual(filterPublicSkills([row, second], ""), [row, second]);
});

test("mentor cards are grouped by account even when display names match", () => {
  const result = groupMentors([row, second, third]);
  assert.equal(result.length, 2);
  assert.deepEqual(result.find(person => person.id === mentor)?.skills, [row, second]);
});

test("repository pages through the public RPC and strips private response fields", async () => {
  const signal = new AbortController().signal;
  const cursors: (string | null)[] = [];
  const pages = [[{ ...row, city: "Private city", full_name: "Private name", email: "private@example.test" }], [second], []];
  const client = { rpc(name: string, args: { mentor_id: string; after_skill_id: string | null }) {
    assert.equal(name, "list_public_teaching_skills");
    assert.equal(args.mentor_id, mentor);
    cursors.push(args.after_skill_id);
    return { async abortSignal(value: AbortSignal) {
      assert.equal(value, signal);
      return { data: pages.shift(), error: null };
    } };
  } } as unknown as SupabaseClient;
  assert.deepEqual(await catalogRepository(client).list(signal, mentor), [row, second]);
  assert.deepEqual(cursors, [null, row.skill_id, second.skill_id]);
});

test("catalog reports backend errors without returning fixture data", async () => {
  const missing = { code: "PGRST202" };
  const client = { rpc: () => ({ abortSignal: async () => ({ data: null, error: missing }) }) } as unknown as SupabaseClient;
  await assert.rejects(catalogRepository(client).list(new AbortController().signal), error => error === missing);
  assert.equal(catalogErrorMessage(missing), "Каталог пока недоступен. Попробуйте позже.");
  assert.match(catalogErrorMessage({ code: "42501" }), /вход/);
  assert.match(catalogErrorMessage(new Error()), /Повторите попытку/);
});
