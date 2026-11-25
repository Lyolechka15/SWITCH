import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { normalizedDisplayName } from "./authService";

export const editableProfile = z.object({
  display_name: z.string().transform(normalizedDisplayName).pipe(z.string().min(2, "Введите имя от 2 символов.").max(100, "Имя должно быть не длиннее 100 символов.")),
  full_name: z.string().trim().min(2, "Введите фамилию от 2 символов.").max(100, "Фамилия должна быть не длиннее 100 символов.").nullable(),
  city: z.string().trim().max(80, "Город должен быть не длиннее 80 символов.").nullable(),
  age: z.number().int("Введите возраст целым числом.").min(1, "Возраст должен быть от 1 до 120 лет.").max(120, "Возраст должен быть от 1 до 120 лет.").nullable(),
  bio: z.string().trim().max(600, "Описание должно быть не длиннее 600 символов."),
  is_listed: z.boolean(),
});
const ownProfile = editableProfile.extend({ id: z.string().uuid(), avatar_path: z.string().nullable() });
const directoryProfile = z.object({ id: z.string().uuid(), display_name: z.string(), avatar_path: z.string().nullable() });
const columns = "id,display_name,full_name,city,age,bio,is_listed,avatar_path";
export type ProfileEdit = z.input<typeof editableProfile>;
export type RemoteProfile = z.output<typeof ownProfile>;
export type DirectoryProfile = z.output<typeof directoryProfile>;

export function profileRepository(client: SupabaseClient) {
  return {
    async read(id: string, signal: AbortSignal) {
      const { data, error } = await client.from("profiles").select(columns).eq("id", id).abortSignal(signal).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("PROFILE_MISSING");
      return ownProfile.parse(data);
    },
    async update(id: string, input: ProfileEdit) {
      const { data, error } = await client.from("profiles").update(editableProfile.parse(input))
        .eq("id", id).select(columns).single();
      if (error) throw error;
      return ownProfile.parse(data);
    },
    async setAvatar(id: string, next: string | null, previous: string | null) {
      const update = client.from("profiles").update({ avatar_path: next }).eq("id", id);
      const { data, error } = await (previous === null ? update.is("avatar_path", null) : update.eq("avatar_path", previous))
        .select(columns).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("AVATAR_CHANGED");
      return ownProfile.parse(data);
    },
    async directory(id: string, signal: AbortSignal) {
      const { data, error } = await client.rpc("get_directory_profile", { profile_id: id }).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data ? directoryProfile.parse(data) : null;
    },
  };
}
