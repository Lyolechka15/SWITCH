"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { useMessengerInbox } from "./MessengerState";
import { formatHours } from "../lib/walletRepository";
import { ownProfileName } from "../lib/profileName";
import { skillLevels } from "../lib/skillsRepository";
import { SkillCategoryCover } from "./SkillCategoryCover";
import { catalogRepository } from "../lib/catalogRepository";
import { ProfileMetrics } from "./ProfileMetrics";
import { MessageMentorButton } from "./MessageMentorButton";
import { usePublicCatalog } from "./usePublicCatalog";
import { useAuth } from "./AuthState";
import { MemberAvatar } from "./MemberAvatar";
import { ProductFrame } from "./ProductFrame";
import { OnlineSkills } from "./OnlineSkills";
import { useAvatarUrl } from "./useAvatarUrl";
import { SiteLink } from "./SiteLink";

export function RemoteMemberProfile() {
  const auth = useAuth();
  const { wallet } = useMessengerInbox();
  const [member, setMember] = useState<string | null>();
  useEffect(() => {
    setMember(new URLSearchParams(window.location.search).get("member"));
  }, []);
  const other = !!member && member !== auth.user?.id;
  const userId = auth.user?.id;
  const validMentor = other && z.string().uuid().safeParse(member).success;
  const catalog = usePublicCatalog(validMentor, validMentor ? member! : undefined);
  const data = catalog.result && "rows" in catalog.result ? catalog.result : undefined;
  const own = !other ? auth.profile : undefined;
  const entry = other ? data?.rows[0] : own;
  const avatar = useAvatarUrl(entry?.avatar_path);
  const name = own ? ownProfileName(own.display_name, own.full_name) : entry?.display_name ?? "";
  const location = [own?.city, own?.age != null ? new Intl.NumberFormat("ru", {
    style: "unit", unit: "year", unitDisplay: "long",
  }).format(own.age) : null].filter(Boolean).join(" · ");
  const [ownSkills, setOwnSkills] = useState<{ userId: string; count: number }>();
  const [about, setAbout] = useState<{ viewer: string; mentor: string; bio: string }>();
  const { client } = auth;
  const mentorId = validMentor && data?.rows.length ? member : null;
  useEffect(() => {
    if (!client || !userId || !mentorId) return;
    const controller = new AbortController();
    void catalogRepository(client).mentorBio(mentorId, controller.signal).then(bio => {
      if (!controller.signal.aborted) setAbout({ viewer: userId, mentor: mentorId, bio });
    }).catch(() => {
      if (!controller.signal.aborted) setAbout(undefined);
    });
    return () => controller.abort();
  }, [client, userId, mentorId]);
  const bio = about?.mentor === mentorId && about?.viewer === userId ? about?.bio : "";

  return <ProductFrame title={other ? "Профиль участника" : "Мой профиль"} kicker="Личная траектория" className="member-page">
    {auth.mode === "loading" || member === undefined || (auth.mode === "real" && !auth.sessionReady) ? <p role="status">Открываем профиль…</p>
      : auth.mode === "error" ? <p role="alert">{auth.authError}</p>
      : !auth.user || auth.recovery ? <p><SiteLink href="/account" className="feature-button">{auth.recovery ? "Завершить восстановление пароля" : "Войти в аккаунт"}</SiteLink></p>
      : !other && auth.profileError ? <><p role="alert">{auth.profileError}</p><button className="feature-button" onClick={auth.retryProfile}>Повторить</button></>
      : other && catalog.result && "error" in catalog.result ? <>
        <p role="alert">Не удалось загрузить профиль участника.</p>
        <button className="feature-button" onClick={catalog.retry}>Повторить</button>
      </>
      : other && (!validMentor || (data && !entry)) ? <p>Публичный профиль не найден.</p>
      : !entry ? <p role="status">Загружаем профиль из Supabase…</p>
      : <>
        <section className={other ? "feature-panel member-hero public-member-hero" : "feature-panel member-hero own-member-hero"}>
          <div className="member-identity">
            <MemberAvatar name={name} photo={avatar}/>
            <div>
              <h2>{name}</h2>
              {location && <p className="member-location">{location}</p>}
              {own?.bio && <p className="member-bio">{own.bio}</p>}
              {other && mentorId && <MessageMentorButton key={mentorId} mentorId={mentorId}/>}
            </div>
          </div>
          <ProfileMetrics skills={other ? data?.rows.length : ownSkills?.userId === userId ? ownSkills?.count : undefined}
            hours={other ? undefined : formatHours(wallet?.available_minutes)}/>
        </section>
        {other && data ? <>
          {bio && <section className="feature-panel public-mentor-about">
            <h2>О наставнике</h2>
            <p className="member-bio">{bio}</p>
          </section>}
          <section className="public-mentor-skills">
            <h2 className="feature-subtitle">Чему могу научить</h2>
            <div className="skills-v3">
              {data.rows.map(skill => <article className="skill-card-v3 online-skill-card" key={skill.skill_id}>
                <SkillCategoryCover category={skill.category_code}/>
                <div className="skill-card-content">
                  <span className="skill-badge">{data.categories.find(category => category.code === skill.category_code)?.title ?? skill.category_code}</span>
                  <h3>{skill.title}</h3>
                  <p className="skill-level">{skillLevels[skill.level]}</p>
                </div>
              </article>)}
            </div>
          </section>
        </> : <OnlineSkills key={userId} onCount={setOwnSkills}/>}
      </>}
  </ProductFrame>;
}
