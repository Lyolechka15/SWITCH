"use client";

import { BookOpen, Clock3, MapPin, MessageCircle, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { profileStore } from "../data/account";
import { currentMemberId, demoBalance, teachers } from "../data/members";
import { MemberAvatar } from "./MemberAvatar";
import { ProductFrame } from "./ProductFrame";
import { SiteLink } from "./SiteLink";
import { useLocalRecord } from "./useLocalRecord";

function ProfileSkills({ title, skills }: { title: string; skills: readonly string[] }) {
  return <section className="feature-panel member-skills">
    <h2>{title}</h2>
    {skills.length ? <ul>{skills.map(skill => <li key={skill}><BookOpen size={18}/><span>{skill}</span></li>)}</ul>
      : <p className="local-note">Навыки пока не добавлены.</p>}
  </section>;
}

export function MemberProfile() {
  const { value: own } = useLocalRecord(profileStore);
  const [owner, setOwner] = useState<string | null>(null);

  useEffect(() => {
    setOwner(new URLSearchParams(window.location.search).get("member") || currentMemberId);
  }, []);

  const teacher = teachers.find(person => person.id === owner);
  const me = owner === currentMemberId;
  const title = me ? "Мой профиль" : "Профиль участника";
  const profile = me ? own : teacher && { ...teacher, photo: null, teaching: [teacher.skill] };

  return <ProductFrame title={title} kicker="Личная траектория" className="member-page">
    {owner === null ? <p role="status">Открываем профиль…</p>
      : !profile ? <p>Участник не найден. <SiteLink href="/teachers">К преподавателям</SiteLink></p>
      : <>
        <p className="local-note">{me ? "Демонстрационные показатели. Ваши изменения хранятся в этом браузере." : "Демонстрационный профиль преподавателя."}</p>
        <section className="feature-panel member-hero">
          <div className="member-identity">
            <MemberAvatar name={profile.fullName} photo={profile.photo}/>
            <div>
              <h2>{profile.fullName}</h2>
              <p className="member-location">
                {profile.city && <span><MapPin size={16}/>{profile.city}</span>}
                {profile.age !== null && <span>Возраст · {profile.age}</span>}
              </p>
              {profile.bio && <p className="member-bio">{profile.bio}</p>}
            </div>
          </div>
          <aside className="member-metrics" aria-label="Показатели участника">
            <div><span>SWITCH Level</span><strong>{me ? "06" : String(teacher?.switchLevel).padStart(2, "0")}</strong></div>
            {me ? <SiteLink href="/wallet"><span><Clock3 size={17}/> SWITCH Hours</span><strong>{demoBalance}</strong></SiteLink>
              : <div><span><Clock3 size={17}/> SWITCH Hours</span><strong>{teacher?.balance}</strong></div>}
            <div><span><Star size={17}/> Рейтинг</span><strong>{(teacher?.rating ?? 4.9).toFixed(1)}</strong></div>
            {!me && <SiteLink href={`/messages?member=${teacher?.id}`} className="feature-button primary-feature-button"><MessageCircle size={16}/> Написать</SiteLink>}
          </aside>
        </section>
        <div className="member-skill-grid">
          <ProfileSkills title="Я могу научить" skills={profile.teaching}/>
          <ProfileSkills title="Я хочу изучить" skills={profile.learning}/>
        </div>
      </>}
  </ProductFrame>;
}
