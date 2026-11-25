import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const uuid = z.string().uuid();
const instant = z.iso.datetime({ offset: true });
const interval = z.object({ start: z.number().int().min(0), end: z.number().int().max(1440) })
  .refine(value => value.end - value.start >= 60);
const periods = interval.array().max(10).refine(values => {
  const sorted = [...values].sort((a, b) => a.start - b.start);
  return sorted.every((value, index) => index === 0 || sorted[index - 1].end <= value.start);
});
export const scheduleSchema = z.object({
  timezone: z.string().min(1),
  revision: z.number().int().nonnegative(),
  weekdays: z.object({ weekday: z.number().int().min(1).max(7), intervals: periods }).array().max(7),
  exceptions: z.object({ date: z.iso.date(), intervals: periods }).array().max(366),
});
export type TeacherSchedule = z.infer<typeof scheduleSchema>;
export type ScheduleInterval = z.infer<typeof interval>;
const bookingSchema = z.object({
  id: uuid, conversation_id: uuid, skill_title: z.string(),
  status: z.enum(["pending", "confirmed", "declined", "cancelled", "completed"]),
  starts_at: instant, ends_at: instant, role: z.enum(["teacher", "student"]),
  peer_id: uuid, peer_name: z.string(), avatar_path: z.string().nullable(),
  cost_minutes: z.number().int().positive().nullish(),
  teacher_confirmed_at: instant.nullish(), student_confirmed_at: instant.nullish(),
});
export type Booking = z.infer<typeof bookingSchema>;
export type BookingStatus = Booking["status"];
export type BookingAction = "confirmed" | "declined" | "cancelled" | "delivered";
const optionsSchema = z.object({ skills: z.object({ id: uuid, title: z.string() }).array(), slots: instant.array() });
export type BookingOptions = z.infer<typeof optionsSchema>;

export function bookingRepository(client: SupabaseClient) {
  return {
    async schedule(signal: AbortSignal) {
      const { data, error } = await client.rpc("get_teacher_schedule").abortSignal(signal);
      if (error) throw error;
      return scheduleSchema.nullable().parse(data);
    },
    async save(input: TeacherSchedule) {
      const values = scheduleSchema.parse(input);
      const { data, error } = await client.rpc("save_teacher_schedule", {
        schedule_zone: values.timezone, expected_revision: values.revision,
        weekdays: values.weekdays, exceptions: values.exceptions,
      });
      if (error) throw error;
      return z.number().int().parse(data);
    },
    async options(chatId: string, date: string, timezone: string, signal: AbortSignal) {
      const { data, error } = await client.rpc("get_booking_options", {
        chat_id: chatId, selected_day: date, viewer_zone: timezone,
      }).abortSignal(signal);
      if (error) throw error;
      return optionsSchema.parse(data);
    },
    async request(chatId: string, skillId: string, start: string, requestId: string) {
      const { data, error } = await client.rpc("request_booking", {
        chat_id: chatId, requested_skill: skillId, starts: start, client_request: requestId,
      });
      if (error) throw error;
      return uuid.parse(data);
    },
    async status(id: string, action: BookingAction) {
      const { error } = action === "delivered"
        ? await client.rpc("confirm_booking_delivery", { target_id: id })
        : await client.rpc("change_booking_status", { target_id: id, next_status: action });
      if (error) throw error;
    },
    async list(signal: AbortSignal, chatId?: string) {
      const results: Booking[] = [];
      const pageSize = 100;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await client.rpc("get_my_bookings", { only_chat: chatId ?? null })
          .order("starts_at").order("id").range(offset, offset + pageSize - 1).abortSignal(signal);
        if (error) throw error;
        const page = bookingSchema.array().parse(data);
        results.push(...page);
        if (page.length < pageSize) return results;
      }
    },
  };
}

export function bookingActions(booking: Booking, now = Date.now()): BookingAction[] {
  const future = Date.parse(booking.starts_at) > now;
  if (booking.status === "pending") {
    return booking.role === "teacher" ? [...(future ? ["confirmed" as const] : []), "declined", "cancelled"] : ["cancelled"];
  }
  if (booking.status === "confirmed") {
    if (future) return ["cancelled"];
    const confirmed = booking.role === "teacher" ? booking.teacher_confirmed_at : booking.student_confirmed_at;
    if (!confirmed && Date.parse(booking.ends_at) <= now) return ["delivered"];
  }
  return [];
}

export function bookingError(error: unknown, fallback: string) {
  const message = error && typeof error === "object" && "message" in error ? error.message : "";
  if (message === "INSUFFICIENT_HOURS") return "Недостаточно SWITCH Hours. Для записи нужен 1 свободный час.";
  if (message === "TIME_NOT_AVAILABLE") return "Это время больше недоступно. Выберите другой интервал.";
  if (message === "SKILL_NOT_AVAILABLE") return "Навык больше недоступен для записи.";
  if (message === "SCHEDULE_CHANGED") return "Расписание изменилось в другом окне. Загрузите его снова.";
  if (message === "INVALID_SCHEDULE_INTERVALS" || message === "OVERLAPPING_SCHEDULE_INTERVALS") {
    return "Проверьте интервалы. Они должны длиться не менее часа и не пересекаться.";
  }
  if (message === "INVALID_BOOKING_STATUS") return "Статус занятия изменился или это действие больше недоступно.";
  return fallback;
}

export const bookingStatuses: Record<BookingStatus, string> = {
  pending: "Ожидает подтверждения", confirmed: "Подтверждено", declined: "Отклонено",
  cancelled: "Отменено", completed: "Завершено",
};

export function bookingStatusLabel(booking: Booking) {
  if (booking.status === "completed") return "Занятие завершено";
  if (booking.status === "confirmed") {
    if (!booking.teacher_confirmed_at && booking.student_confirmed_at) return "Ожидаем подтверждения преподавателя";
    if (booking.teacher_confirmed_at && !booking.student_confirmed_at) return "Ожидаем подтверждения ученика";
  }
  return bookingStatuses[booking.status];
}
