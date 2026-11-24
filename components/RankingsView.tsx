"use client";

import { Crown, Medal } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { currentMemberId } from "../data/members";
import { monthlyRanking, monthlyRewards, overallRanking, rank, skillScores, type RankedMember } from "../data/rankings";
import { MemberAvatar } from "./MemberAvatar";
import { ProductFrame } from "./ProductFrame";
import { useScrollReveal } from "./useScrollReveal";

const tabs = { month: "Рейтинг месяца", skill: "Рейтинг по навыкам", overall: "Общий рейтинг" };
type RatingTab = keyof typeof tabs;
const skills = Object.keys(skillScores) as (keyof typeof skillScores)[];

const stagger = (index: number) => ({ "--rank-delay": `${Math.min(index, 6) * 135}ms` }) as CSSProperties;
const highlighted = (member: RankedMember) => member.id === currentMemberId ? " rank-current" : "";

function RankRows({ members, label }: { members: RankedMember[]; label: string }) {
  const { grid, motion } = useScrollReveal();
  return <div ref={grid} data-motion={motion} className="rating-reveal">
    <ol className="rating-rows" aria-label={label}>
      {members.map((member, index) => <li key={member.id} className={`feature-panel rating-row${highlighted(member)}`} style={stagger(index)}>
        <span className="rank-place">#{member.place}</span>
        <MemberAvatar name={member.name}/>
        <div><strong>{member.name}</strong>{member.id === currentMemberId && <small>Вы</small>}</div>
        <span className="rank-score">{member.score.toFixed(1)} Hours</span>
      </li>)}
    </ol>
  </div>;
}

const podiumOrder = [2, 1, 3] as const;
const confettiColors = ["#a88ccb", "#d7c1ed", "#fff9ff", "#cead6b"];

function PodiumConfetti() {
  return <div className="podium-confetti" aria-hidden="true">
    {Array.from({ length: 20 }, (_, index) => {
      const side = index % 2 === 0 ? -1 : 1;
      const spread = (index * 19) % 31;
      const style = {
        "--particle-x": `${side * (12 + spread)}cqw`,
        "--particle-y": `${-12 - (index * 7) % 45}px`,
        "--particle-spin": `${side * (65 + index * 11)}deg`,
        "--particle-delay": `${(index % 5) * 26}ms`,
        "--particle-color": confettiColors[Math.floor(index / 2) % confettiColors.length],
      } as CSSProperties;
      return <i key={index} className={index % 3 === 0 ? "confetti-star" : undefined} style={style}/>;
    })}
  </div>;
}

function Podium({ members, monthly }: { members: RankedMember[]; monthly: boolean }) {
  return <div className="podium-stage">
    <PodiumConfetti/>
    <ol className="ratings-podium" aria-label="Первые три места">
      {podiumOrder.map(place => {
        const member = members[place - 1];
        const Icon = place === 1 ? Crown : Medal;
        return <li key={place} className={`feature-panel podium-place podium-${place}${member ? highlighted(member) : " podium-empty"}`}>
          <Icon size={23} aria-hidden="true"/>
          {member ? <>
            <MemberAvatar name={member.name}/>
            <strong>{member.name}{member.id === currentMemberId && <small> · Вы</small>}</strong>
            <span>{place} место · {member.score.toFixed(1)} Hours</span>
            {monthly && <b>+{monthlyRewards[place - 1]} SWITCH Hours</b>}
          </> : <span>{place} место<br/>Пока нет участника</span>}
        </li>;
      })}
    </ol>
  </div>;
}

export function RankingsView() {
  const [tab, setTab] = useState<RatingTab>("month");
  const [skill, setSkill] = useState<(typeof skills)[number]>("Python");
  const members = tab === "overall" ? overallRanking : tab === "skill" ? rank(skillScores[skill]) : monthlyRanking;
  const podiumKey = tab === "skill" ? `skill:${skill}` : tab;
  const remaining = members.slice(3);

  return <ProductFrame title="Рейтинг" kicker="Вклад в сообщество" className="ratings-page">
    <p className="local-note">Демонстрационные результаты и награды. Баланс SWITCH Hours от них не меняется.</p>
    <div className="feature-controls">
      <div className="tabs feature-tabs" role="group" aria-label="Вид рейтинга">
        {Object.entries(tabs).map(([key, label]) => <button key={key} type="button"
          aria-pressed={tab === key} className={tab === key ? "active" : ""} onClick={() => setTab(key as RatingTab)}>{label}</button>)}
      </div>
      {tab === "skill" && <label className="rating-skill-select">Навык
        <select value={skill} onChange={event => setSkill(event.target.value as typeof skill)}>
          {skills.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>}
    </div>
    <Podium key={podiumKey} members={members} monthly={tab === "month"}/>
    {remaining.length > 0 && <>
      <h2 className="feature-subtitle">Остальные участники</h2>
      <RankRows key={podiumKey} members={remaining} label="Остальные участники"/>
    </>}
  </ProductFrame>;
}
