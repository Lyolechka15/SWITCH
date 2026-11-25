"use client";

import { BookOpen, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { profileStore } from "../data/account";
import { currentMemberId, demoBalance, teachers } from "../data/members";
import { useAuth } from "./AuthState";
import { RemoteMemberProfile } from "./RemoteMemberProfile";
import { MemberAvatar } from "./MemberAvatar";
import { ProfileMetrics } from "./ProfileMetrics";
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
  return useAuth().mode === "demo" ? <DemoMemberProfile/> : <RemoteMemberProfile/>;
}

function DemoMemberProfile() {
  const { value: own } = useLocalRecord(profileStore);
  const [owner, setOwner] = useState<string | null>(null);

  useEffect(() => {
    setOwner(new URLSearchParams(window.location.search).get("member") || currentMemberId);
  }, []);

  const teacher = teachers.find(person => person.id === owner);
  const me = owner === currentMemberId;
  const title = me ? "Мой профиль" : "Профиль участника";
  const profile = me ? own : teacher && { ...teacher, photo: null, teaching: [teacher.skill] };

  const location = profile && [profile.city, profile.age != null ? new Intl.NumberFormat("ru", {
    style: "unit", unit: "year", unitDisplay: "long",
  }).format(profile.age) : null].filter(Boolean).join(" · ");

  return <ProductFrame title={title} kicker="Личная траектория" className="member-page">
    {owner === null ? <p role="status">Открываем профиль…</p>
      : !profile ? <p>Участник не найден. <SiteLink href="/teachers">К преподавателям</SiteLink></p>
      : <>
        <p className="local-note">{me ? "Демонстрационные показатели. Ваши изменения хранятся в этом браузере." : "Демонстрационный профиль преподавателя."}</p>
        <section className={me ? "feature-panel member-hero own-member-hero" : "feature-panel member-hero"}>
          <div className="member-identity">
            <MemberAvatar name={profile.fullName} photo={profile.photo}/>
            <div>
              <h2>{profile.fullName}</h2>
              {me ? location && <p className="member-location">{location}</p> : <p className="member-location">
                {profile.city && <span><MapPin size={16}/>{profile.city}</span>}
                {profile.age !== null && <span>Возраст · {profile.age}</span>}
              </p>}
              {profile.bio && <p className="member-bio">{profile.bio}</p>}
            </div>
          </div>
          <ProfileMetrics skills={profile.teaching.length} hours={me ? demoBalance : undefined}/>
        </section>
        <div className="member-skill-grid">
          <ProfileSkills title="Я могу научить" skills={profile.teaching}/>
          <ProfileSkills title="Я хочу изучить" skills={profile.learning}/>
        </div>
      </>}
  </ProductFrame>;
}
