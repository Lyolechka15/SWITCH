import { BookOpen, Clock3, Star } from "lucide-react";
import { SiteLink } from "./SiteLink";

export function ProfileMetrics({ skills, hours }: { skills?: number; hours?: string | number }) {
  return <aside className="member-metrics profile-metrics" aria-label="Показатели участника">
    <div><span><BookOpen size={17} aria-hidden="true"/> Количество навыков</span><strong>{skills ?? "—"}</strong></div>
    {hours !== undefined && <SiteLink href="/wallet"><span><Clock3 size={17} aria-hidden="true"/> SWITCH Hours</span><strong>{hours}</strong></SiteLink>}
    <div><span><Star size={17} aria-hidden="true"/> Рейтинг</span><strong>—</strong></div>
  </aside>;
}
