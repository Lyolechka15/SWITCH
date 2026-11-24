import { z } from "zod";
import { localStore } from "../lib/localStore";

export const photoPattern = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
export const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  city: z.string().trim().max(80),
  age: z.number().int().min(1).max(120).nullable(),
  bio: z.string().trim().max(600),
  photo: z.string().max(2_800_000).regex(photoPattern).nullable(),
  teaching: z.array(z.string().trim().min(1).max(60)).max(30),
  learning: z.array(z.string().trim().min(1).max(60)).max(30),
});
export type Profile = z.infer<typeof profileSchema>;
export const profileStore = localStore("switch.profile.v1", profileSchema, {
  fullName: "Смирнова Ольга Александровна", city: "Москва", age: 29,
  bio: "Люблю разбирать сложное по шагам и верю, что знания становятся ценнее, когда ими делятся.",
  photo: null, teaching: ["Python", "C"], learning: ["UI/UX дизайн", "Фотография", "Английский язык"],
});

export const notificationLabels = {
  messages: "Новые сообщения",
  lessons: "Напоминания о занятиях",
  ranking: "Повышение в рейтинге",
  hours: "Получение SWITCH Hours",
};
const notificationTypes = z.object({ messages: z.boolean(), lessons: z.boolean(), ranking: z.boolean(), hours: z.boolean() });
export type NotificationType = keyof typeof notificationLabels;
export type NotificationSettings = { enabled: boolean; types: Record<NotificationType, boolean> };
export const notificationStore = localStore("switch.notifications.v1", z.object({
  enabled: z.boolean(), types: notificationTypes,
}), { enabled: false, types: { messages: true, lessons: true, ranking: true, hours: true } });

export function toggleNotificationTypes(settings: NotificationSettings, enabled: boolean): NotificationSettings {
  return { ...settings, types: { messages: enabled, lessons: enabled, ranking: enabled, hours: enabled } };
}
