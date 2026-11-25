import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
export const skillLevels = { beginner: "Начальный", intermediate: "Средний", advanced: "Продвинутый" };
export const skillInput = z.object({
  title: z.string().trim().min(1,"Введите название навыка.").max(60,"Название должно быть не длиннее 60 символов."),
  category_code: z.string().min(1,"Выберите категорию."),
  level: z.enum(["beginner","intermediate","advanced"]).nullable(),
});
export const skillKind = z.enum(["teach","learn"]);
const row = skillInput.extend({ id: z.string().uuid(), kind: skillKind });
const category = z.object({ code: z.string(), title: z.string() });
const columns = "id,title,kind,category_code,level";
export type UserSkill = z.infer<typeof row>;
export type SkillInput = z.infer<typeof skillInput>;
export type SkillCategory = z.infer<typeof category>;
export function skillsRepository(client: SupabaseClient) {
  return {
    async list(userId: string, signal: AbortSignal) {
      const { data, error } = await client.from("user_skills").select(columns).eq("user_id",userId)
        .order("created_at").order("id").abortSignal(signal);
      if (error) throw error;
      return row.array().parse(data);
    },
    async categories(signal: AbortSignal) {
      const { data, error } = await client.from("skill_categories").select("code,title").order("title").abortSignal(signal);
      if (error) throw error;
      return category.array().parse(data);
    },
    async save(kind: UserSkill["kind"], input: SkillInput, id?: string) {
      const values = skillInput.parse(input);
      if ((kind === "teach") !== (values.level !== null)) throw new Error("Укажите уровень преподавания.");
      const table = client.from("user_skills");
      const { data, error } = await (id ? table.update(values).eq("id",id) : table.insert({ ...values, kind }))
        .select(columns).single();
      if (error) throw error;
      return row.parse(data);
    },
    async remove(id: string) {
      const { error } = await client.from("user_skills").delete().eq("id",id).select("id").single();
      if (error) throw error;
    },
  };
}
