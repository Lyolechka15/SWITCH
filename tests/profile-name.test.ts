import assert from "node:assert/strict";
import test from "node:test";
import { ownProfileName, profileSurname } from "../lib/profileName";

test("own profile combines the display name and private surname without duplicates", () => {
  assert.equal(ownProfileName("Лёля", "Алхимова"), "Лёля Алхимова");
  assert.equal(ownProfileName("Лёля", "лёля Алхимова"), "Лёля Алхимова");
  assert.equal(ownProfileName("Лёля Алхимова", "Лёля Алхимова"), "Лёля Алхимова");
  assert.equal(ownProfileName("Лёля Алхимова", "Иванова"), "Лёля Иванова");
  assert.equal(ownProfileName("Лёля", null), "Лёля");
  assert.equal(ownProfileName("Лёля", "Лёля"), "Лёля");
  assert.equal(ownProfileName("Лёля Алхимова", null), "Лёля Алхимова");
  assert.equal(profileSurname("Лёля", "Алхимова Лёля"), "Алхимова");
});
