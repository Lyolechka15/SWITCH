import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notificationHref, notificationRepository } from "../lib/notificationRepository";

const booking = "12000000-0000-4000-8000-000000000001";
const allEvents = [
  "new_message", "booking_created", "booking_confirmed", "booking_declined", "booking_completed", "booking_cancelled", "lesson_reminder",
  "hours_credited", "hours_debited", "review_received", "system", "hours_welcome", "hours_returned",
  "lesson_confirmation_required", "hours_purchase", "hours_ad_reward",
  "homework_assigned", "homework_submitted", "homework_reviewed", "homework_revision",
  "lesson_confirmation_24h", "lesson_confirmation_48h", "lesson_under_review", "lesson_review_resolved",
];

test("all 24 types and future events can coexist in one notification feed", async () => {
  const unknown = ["future_event", "__proto__", "constructor"];
  const data = [...allEvents, ...unknown].map((event_type, index) => ({
    event_type, id: `13000000-0000-4000-8000-${String(index+1).padStart(12,"0")}`,
    title: "Занятие", body: "Текст", related_id: booking, created_at: "2026-12-02T12:00:00Z", read_at: null,
  }));
  const marks: unknown[] = [];
  const query = {
    select() { return this; }, is() { return this; }, order() { return this; }, limit() { return this; },
    async abortSignal() { return { data, error: null }; },
  };
  const client = {
    from: () => query,
    rpc: async (...args: unknown[]) => { marks.push(args); return { error: null }; },
  } as unknown as SupabaseClient;
  const repository = notificationRepository(client);
  const rows = await repository.list(true, 30, new AbortController().signal);
  assert.deepEqual(rows.slice(0, 24).map(row => row.event_type), allEvents);
  assert.deepEqual(rows.slice(24).map(row => row.event_type), ["unknown", "unknown", "unknown"]);
  for (const row of rows.slice(16, 24)) assert.equal(notificationHref(row), `/calendar?booking=${booking}`);
  for (const row of rows.slice(24)) assert.equal(notificationHref(row), undefined);
  await repository.markRead(rows[24].id);
  assert.deepEqual(marks, [["mark_notifications_read", { notification_id: rows[24].id }]]);
});
