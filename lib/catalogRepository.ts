import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { skillInput } from "./skillsRepository";

const publicSkill = skillInput.extend({
  user_id: z.string().uuid(),
  skill_id: z.string().uuid(),
  display_name: z.string(),
  avatar_path: z.string().nullable(),
  level: skillInput.shape.level.unwrap(),
});
export type PublicSkill = z.infer<typeof publicSkill>;

export function catalogRepository(client: SupabaseClient) {
  return {
    async mentorBio(mentorId: string, signal: AbortSignal) {
      const { data, error } = await client.rpc("get_public_mentor_bio", { mentor_id: mentorId }).abortSignal(signal);
      if (error) throw error;
      return z.string().nullable().parse(data) ?? "";
    },
    async list(signal: AbortSignal, mentorId?: string): Promise<PublicSkill[]> {
      const rows: PublicSkill[] = [];
      let after: string | undefined;
      while (!signal.aborted) {
        const { data, error } = await client.rpc("list_public_teaching_skills", {
          mentor_id: mentorId ?? null, after_skill_id: after ?? null,
        }).abortSignal(signal);
        if (error) throw error;
        const page = publicSkill.array().parse(data);
        if (!page.length) return rows;
        rows.push(...page);
        after = page[page.length - 1].skill_id;
      }
      signal.throwIfAborted();
      return rows;
    },
  };
}

const normalize = (text: string) => text.toLocaleLowerCase("ru").replace(/ё/g, "е");

export function filterPublicSkills(rows: readonly PublicSkill[], query: string, category = "", level = "") {
  const terms = normalize(query.trim()).split(/\s+/);
  return rows.filter(row => (!category || row.category_code === category) && (!level || row.level === level)
    && terms.every(term => normalize(row.title + " " + row.display_name).includes(term)));
}

export function groupMentors(rows: readonly PublicSkill[]) {
  const mentors = new Map<string, { id: string; name: string; avatar: string | null; skills: PublicSkill[] }>();
  for (const row of rows) {
    if (!mentors.has(row.user_id)) {
      mentors.set(row.user_id, { id: row.user_id, name: row.display_name, avatar: row.avatar_path, skills: [] });
    }
    mentors.get(row.user_id)!.skills.push(row);
  }
  return [...mentors.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

export function catalogErrorMessage(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : "";
  if (code === "PGRST202" || code === "42883") return "Каталог пока недоступен. Попробуйте позже.";
  if (code === "42501" || code === "PGRST301") return "Не удалось получить доступ к каталогу. Проверьте, выполнен ли вход.";
  return "Не удалось загрузить каталог. Повторите попытку.";
}
