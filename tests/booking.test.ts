import assert from "node:assert/strict";
import test from "node:test";
import { addDays, bookingCalendarEntries, dateKey } from "../data/calendar";
import { bookingActions, bookingStatusLabel, scheduleSchema, type Booking } from "../lib/bookingRepository";

const booking: Booking = {
  id: "90000000-0000-4000-8000-000000000001", conversation_id: "90000000-0000-4000-8000-000000000002",
  peer_id: "90000000-0000-4000-8000-000000000003", peer_name: "Наставник", avatar_path: null,
  starts_at: new Date(2026, 10, 26, 23, 30).toISOString(), ends_at: new Date(2026, 10, 27, 0, 30).toISOString(),
  skill_title: "Алгебра", status: "pending", role: "student",
};

test("schedule accepts an entire day off and rejects short or overlapping intervals", () => {
  const draft = {
    timezone: "Europe/Moscow", revision: 0, exceptions: [{ date: "2026-11-28", intervals: [] }],
    weekdays: [{ weekday: 1, intervals: [{ start: 600, end: 660 }, { start: 840, end: 900 }] }],
  };
  assert.ok(scheduleSchema.safeParse(draft).success);
  for (const interval of [{ start: 599, end: 659 }, { start: 900, end: 930 }]) {
    assert.ok(!scheduleSchema.safeParse({ ...draft, weekdays: [{ weekday: 1, intervals: [...draft.weekdays[0].intervals, interval] }] }).success);
  }
});

test("calendar places online lessons in the browser time zone and hides cancelled and declined rows", () => {
  const rows = bookingCalendarEntries([booking, { ...booking, status: "cancelled" }, { ...booking, status: "declined" }]);
  const start = new Date(booking.starts_at);
  assert.deepEqual(rows.map(entry => [entry.date, entry.start, entry.duration]),
    [[dateKey(start), 1410, 30], [dateKey(addDays(start, 1)), 0, 30]]);
});

test("actions are limited by participant role, status and server interval", () => {
  const start = Date.parse(booking.starts_at);
  const end = Date.parse(booking.ends_at);
  assert.deepEqual(bookingActions(booking, start - 1), ["cancelled"]);
  assert.deepEqual(bookingActions({ ...booking, role: "teacher" }, start - 1), ["confirmed", "declined", "cancelled"]);
  assert.deepEqual(bookingActions({ ...booking, role: "teacher", status: "confirmed" }, end - 1), []);
  assert.deepEqual(bookingActions({ ...booking, role: "teacher", status: "confirmed" }, end), ["delivered"]);
});

test("both participants may confirm delivery once after the lesson", () => {
  const end = Date.parse(booking.ends_at);
  const finished = { ...booking, status: "confirmed" as const };
  assert.deepEqual(bookingActions(finished, end), ["delivered"]);
  const one = { ...finished, student_confirmed_at: new Date(end).toISOString() };
  assert.deepEqual(bookingActions(one, end), []);
  assert.deepEqual(bookingActions({ ...one, role: "teacher" }, end), ["delivered"]);
  assert.equal(bookingStatusLabel(one), "Ожидаем подтверждения преподавателя");
  assert.equal(bookingStatusLabel({ ...one, status: "completed" }), "Занятие завершено");
});
