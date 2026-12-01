import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const knownEventType = z.enum([
  "new_message", "booking_created", "booking_confirmed", "booking_declined", "booking_completed", "booking_cancelled", "lesson_reminder",
  "hours_credited", "hours_debited", "review_received", "system",
  "hours_welcome", "hours_returned", "lesson_confirmation_required", "hours_purchase", "hours_ad_reward",
  "homework_assigned", "homework_submitted", "homework_reviewed", "homework_revision",
  "lesson_confirmation_24h", "lesson_confirmation_48h", "lesson_under_review", "lesson_review_resolved",
]);

const notificationRow = z.object({
  id: z.string().uuid(),
  event_type: z.string().transform(value => {
    const known = knownEventType.safeParse(value);
    return known.success ? known.data : "unknown" as const;
  }),
  related_id: z.string().uuid().nullable(),
  title: z.string(),
  body: z.string(),
  created_at: z.string(),
  read_at: z.string().nullable(),
});
export type Notification = z.infer<typeof notificationRow>;

export function notificationHref(item: Pick<Notification, "event_type" | "related_id">) {
  if (["hours_welcome", "hours_purchase", "hours_ad_reward"].includes(item.event_type)) return "/wallet";
  if (!item.related_id) return undefined;
  switch (item.event_type) {
    case "new_message": return `/messages?conversation=${encodeURIComponent(item.related_id)}`;
    case "booking_created":
    case "booking_confirmed":
    case "booking_cancelled":
    case "booking_declined":
    case "booking_completed":
    case "homework_assigned":
    case "homework_submitted":
    case "homework_reviewed":
    case "homework_revision":
    case "lesson_confirmation_required":
    case "lesson_confirmation_24h":
    case "lesson_confirmation_48h":
    case "lesson_under_review":
    case "lesson_review_resolved":
    case "lesson_reminder": return `/calendar?booking=${encodeURIComponent(item.related_id)}`;
    case "hours_credited":
    case "hours_returned":
    case "hours_debited": return "/wallet";
    case "review_received": return "/ratings";
    default: return undefined;
  }
}

export function notificationRepository(client: SupabaseClient) {
  return {
    async list(unreadOnly: boolean, limit: number, signal: AbortSignal) {
      let feed = client.from("notifications").select("id,event_type,related_id,title,body,created_at,read_at");
      if (unreadOnly) feed = feed.is("read_at", null);
      const { data, error } = await feed.order("created_at", { ascending: false }).order("id", { ascending: false })
        .limit(limit).abortSignal(signal);
      if (error) throw error;
      return notificationRow.array().parse(data);
    },
    async unread(signal: AbortSignal) {
      const { count, error } = await client.from("notifications").select("id", { count: "exact", head: true })
        .is("read_at", null).abortSignal(signal);
      if (error) throw error;
      return z.number().int().nonnegative().parse(count);
    },
    async markRead(id?: string) {
      const { error } = await client.rpc("mark_notifications_read", id ? { notification_id: id } : {});
      if (error) throw error;
    },
  };
}
