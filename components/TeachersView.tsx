"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { filterPublicSkills, groupMentors } from "../lib/catalogRepository";
import { useAuth } from "./AuthState";
import { CatalogAvatar } from "./CatalogAvatar";
import { CatalogState } from "./CatalogState";
import { ProductFrame } from "./ProductFrame";
import { TeachersPage } from "./PrototypePages";
import { SiteLink } from "./SiteLink";
import { usePublicCatalog } from "./usePublicCatalog";

export function TeachersView() {
  const { mode } = useAuth();
  const [query, setQuery] = useState("");
  const catalog = usePublicCatalog(mode === "real");
  if (mode === "demo") return <TeachersPage/>;
  const data = catalog.result && "rows" in catalog.result ? catalog.result : undefined;
  const matchingIds = new Set(filterPublicSkills(data?.rows ?? [], query).map(skill => skill.user_id));
  const mentors = groupMentors(data?.rows ?? []).filter(mentor => matchingIds.has(mentor.id));

  return <ProductFrame title="Преподаватели" kicker="Учитесь у практиков" className="teachers-page">
    <div className="intro-row">
      <p>Люди, которые готовы поделиться опытом и помочь сделать следующий шаг.</p>
      <label className="teachers-search">
        <Search size={16} aria-hidden="true"/>
        <input aria-label="Найти преподавателя" placeholder="Найти преподавателя..."
          value={query} onChange={event => setQuery(event.target.value)}/>
      </label>
    </div>
    {!data ? <CatalogState catalog={catalog}/>
      : mentors.length === 0 ? <p className="catalog-empty">Наставники не найдены.</p>
      : <div className="teacher-grid">
        {mentors.map(mentor => <article className="feature-panel teacher-card online-teacher-card" key={mentor.id}>
          <CatalogAvatar name={mentor.name} path={mentor.avatar}/>
          <div>
            <h3>{mentor.name}</h3>
            <ul className="online-mentor-skills">{mentor.skills.map(skill => <li key={skill.skill_id}>{skill.title}</li>)}</ul>
          </div>
          <div className="card-actions"><SiteLink className="feature-button" href={`/profile?member=${mentor.id}`}>Профиль</SiteLink></div>
        </article>)}
      </div>}
  </ProductFrame>;
}
