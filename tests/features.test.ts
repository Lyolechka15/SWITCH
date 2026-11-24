import assert from "node:assert/strict";
import { test } from "node:test";
import { notificationStore, profileStore, toggleNotificationTypes } from "../data/account";
import {
  addDays, addMonths, calendarEntries, calendarEventSchema, calendarStore, dateKey, monthDays,
  placeDayEvents, weekStart,
} from "../data/calendar";
import { monthlyRanking, monthlyRewards, rank, skillScores } from "../data/rankings";

function memoryStorage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) };
}

test("calendar uses local dates and clamps month navigation across leap days", () => {
  assert.equal(dateKey(weekStart(new Date(2026, 10, 29))), "2026-11-23");
  assert.equal(dateKey(addDays(new Date(2026, 11, 31), 1)), "2027-01-01");
  assert.equal(dateKey(addMonths(new Date(2024, 0, 31), 1)), "2024-02-29");
  const days = monthDays(new Date(2024, 1, 1));
  assert.equal(days[0].getDay(), 1);
  assert.equal(days.at(-1)?.getDay(), 0);
  assert.equal(days.filter(day => day.getMonth() === 1).length, 29);
});

test("calendar keeps private events separate from imported lessons and lays out overlaps", () => {
  const event = { id: "note", date: "2026-11-24", title: "Заметка", start: 540, duration: 60, kind: "note" as const };
  assert.equal(calendarEventSchema.safeParse({ ...event, start: 1430 }).success, false);
  const calendar = calendarEntries([event], [{ ...event, id: "class", start: 570, conversationId: "alexey" }]);
  assert.deepEqual(calendar.map(item => item.source), ["personal", "conversation"]);
  assert.deepEqual(placeDayEvents(calendar).map(item => [item.lane, item.lanes]), [[0, 2], [1, 2]]);
  const storage = memoryStorage();
  calendarStore.write(storage, [event]);
  assert.deepEqual(calendarStore.read(storage), [event]);
  assert.deepEqual(calendarStore.read({ getItem: () => "{" }), []);
});

test("profile and notification preferences round-trip independently", () => {
  const storage = memoryStorage();
  const profile = { ...profileStore.initial, city: "Казань", learning: ["Python"], photo: "data:image/png;base64,AAAA" };
  profileStore.write(storage, profile);
  const enabled = { ...notificationStore.initial, enabled: true };
  const some = { ...enabled, types: { ...enabled.types, lessons: false } };
  notificationStore.write(storage, { ...some, enabled: false });
  assert.equal(notificationStore.read(storage).enabled, false);
  assert.deepEqual(notificationStore.read(storage).types, some.types);
  assert.ok(Object.values(toggleNotificationTypes(some, true).types).every(Boolean));
  assert.deepEqual(profileStore.read(storage), profile);
});

test("skills rankings change by skill and monthly rewards match first to third", () => {
  assert.deepEqual(rank(skillScores.Python).map(member => member.id), ["alexey", "olga"]);
  assert.deepEqual(rank(skillScores.Фотография).map(member => member.id), ["ivan"]);
  assert.deepEqual(monthlyRanking.slice(0, 3).map((member, index) => [member.place, monthlyRewards[index]]), [[1, 8], [2, 5], [3, 3]]);
});
