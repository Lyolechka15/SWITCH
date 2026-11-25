import { BookOpen } from "lucide-react";
import { skills } from "../data/catalog";
import { siteHref } from "./siteRoutes";

// Reuse the existing catalog illustration for a representative skill in each category.
const representativeSkills: Record<string, string> = {
  languages: "english",
  development: "python",
  design: "graphic",
  study: "math",
  creative: "photo",
  business: "marketing",
  other: "other",
};

export function SkillCategoryCover({ category }: { category: string }) {
  const illustration = skills.find(skill => skill.id === representativeSkills[category])?.illustration;
  return <div className="skill-illustration category-skill-cover">
    {illustration ? <img src={siteHref(illustration.src, import.meta.env.BASE_URL)}
      alt={illustration.alt} width={640} height={640} loading="lazy"/>
      : <span className="skill-placeholder" aria-hidden="true"><BookOpen size={34}/></span>}
  </div>;
}
