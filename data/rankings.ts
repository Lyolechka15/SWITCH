import { currentMemberId, teachers } from "./members";

const names: Record<string, string> = Object.fromEntries(teachers.map(teacher => [teacher.id, teacher.name]));
names[currentMemberId] = "Ольга Смирнова";

const general: Record<string, number> = { maria: 41.5, alexey: 38, elena: 34.5, olga: 31, ivan: 28 };
const month: Record<string, number> = { maria: 18, alexey: 16, elena: 14, olga: 11, ivan: 9.5 };
export const skillScores = {
  Python: { alexey: 28, olga: 18 },
  Иллюстрация: { maria: 31 },
  "Английский язык": { elena: 26 },
  Фотография: { ivan: 23 },
  C: { olga: 7 },
};
export type RankedMember = { id: string; name: string; score: number; place: number };
export function rank(scores: Record<string, number>): RankedMember[] {
  return Object.entries(scores).sort((a, b) => b[1] - a[1]).map(([id, score], index) => ({
    id, score, name: names[id], place: index + 1,
  }));
}
export const overallRanking = rank(general);
export const monthlyRanking = rank(month);
export const monthlyRewards = [8, 5, 3] as const;
