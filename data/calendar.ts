import { z } from "zod";
import type { Booking } from "../lib/bookingRepository";
import { localStore } from "../lib/localStore";

export function dateKey(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, "0")).join("-");
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function addMonths(date: Date, months: number): Date {
  const first = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return addDays(first, Math.min(date.getDate(), lastDay) - 1);
}

export function weekStart(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7));
}

export function monthDays(date: Date): Date[] {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const start = weekStart(first);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  const days: Date[] = [];
  for (let day = start; day <= last || days.length % 7 !== 0; day = addDays(day, 1)) days.push(day);
  return days;
}

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const timeOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export const calendarEventSchema = z.object({
  id: z.string().min(1),
  date: z.iso.date(),
  title: z.string().trim().min(1).max(100),
  kind: z.enum(["lesson", "note"]),
  start: z.number().int().min(0).max(1439),
  duration: z.number().int().min(15).max(1440),
}).refine(event => event.start + event.duration <= 1440, "Событие должно завершиться до конца выбранного дня.");
export type CalendarEvent = z.infer<typeof calendarEventSchema>;
export const calendarStore = localStore("switch.calendar.v1", z.array(calendarEventSchema), []);

export type ScheduledLesson = Omit<CalendarEvent, "kind"> & { conversationId: string };
export type CalendarEntry = CalendarEvent & { source: "personal" | "conversation" };
export function calendarEntries(personal: CalendarEvent[], lessons: readonly ScheduledLesson[]): CalendarEntry[] {
  return [
    ...personal.map(event => ({ ...event, source: "personal" as const })),
    ...lessons.map(({ conversationId: _, ...event }) => ({ ...event, kind: "lesson" as const, source: "conversation" as const })),
  ];
}

export function placeDayEvents(events: CalendarEntry[]) {
  const placed: Array<{ event: CalendarEntry; lane: number; lanes: number }> = [];
  let groupStart = 0;
  let groupEnd = 0;
  let laneEnds: number[] = [];

  const finishGroup = () => {
    for (let index = groupStart; index < placed.length; index++) placed[index].lanes = laneEnds.length;
  };

  for (const event of [...events].sort((a, b) => a.start - b.start)) {
    if (event.start >= groupEnd) {
      finishGroup();
      groupStart = placed.length;
      laneEnds = [];
    }
    const availableLane = laneEnds.findIndex(end => end <= event.start);
    const lane = availableLane < 0 ? laneEnds.length : availableLane;
    laneEnds[lane] = event.start + event.duration;
    groupEnd = Math.max(groupEnd, laneEnds[lane]);
    placed.push({ event, lane, lanes: 1 });
  }
  finishGroup();
  return placed;
}

export function bookingCalendarEntries(bookings: readonly Booking[]): ScheduledLesson[] {
  const entries: ScheduledLesson[] = [];
  for (const booking of bookings) {
    if (booking.status === "cancelled" || booking.status === "declined") continue;
    const start = new Date(booking.starts_at);
    const end = new Date(booking.ends_at);
    for (let day = addDays(start, 0); day < end; day = addDays(day, 1)) {
      const next = addDays(day, 1);
      const from = new Date(Math.max(day.getTime(), start.getTime()));
      const to = new Date(Math.min(next.getTime(), end.getTime()));
      const wallStart = from.getHours() * 60 + from.getMinutes();
      const wallEnd = to >= next ? 1440 : to.getHours() * 60 + to.getMinutes();
      const duration = wallEnd > wallStart ? wallEnd - wallStart
        : Math.min(1440 - wallStart, (to.getTime() - from.getTime()) / 60_000);
      entries.push({
        id: booking.id, date: dateKey(day), title: booking.skill_title, start: wallStart,
        duration, conversationId: booking.conversation_id,
      });
    }
  }
  return entries;
}
