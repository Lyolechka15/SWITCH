"use client";

import { useState } from "react";
import { ArrowRight, BookOpen, Filter, MessageCircle, Search, Star } from "lucide-react";
import { teachers as members } from "../data/members";
import { AppShell } from "./AppShell";
import { SiteLink } from "./SiteLink";

const teachers = members.map(member => [member.name, member.skill, member.level, member.rating.toFixed(1), member.availability, member.initials, member.id] as const);
const skills=[['Python для начинающих','Программирование','Начинающий','Онлайн','4.9'],['UI/UX: основы интерфейса','Дизайн и творчество','Начинающий','Онлайн','4.8'],['Разговорный английский','Языки','Средний','Гибрид','4.9'],['Фотография в городе','Фото и видео','Начинающий','Очно','4.7'],['Личный бюджет','Бизнес и финансы','Начинающий','Онлайн','4.8'],['Основы C','Программирование','Средний','Онлайн','4.7']];

function Page({title,kicker,children,className=""}:{title:string;kicker:string;children:React.ReactNode;className?:string}){return <AppShell><main className={`product-page ${className}`.trim()}><div className="page-title"><p className="eyebrow"><span/>{kicker}</p><h1>{title}</h1></div>{children}</main></AppShell>}
function Card({children,className=""}:{children:React.ReactNode;className?:string}){return <article className={`ui-card ${className}`}>{children}</article>}
const Button=({children,href="#"}:{children:React.ReactNode;href?:string})=><SiteLink className="small-button" href={href}>{children}<ArrowRight size={16}/></SiteLink>;

export function CatalogPage(){const [filter,setFilter]=useState('Все');const cats=['Все','Программирование','Дизайн','Языки','Бизнес','Фото и видео'];const shown=filter==='Все'?skills:skills.filter(s=>s[1].includes(filter)|| (filter==='Дизайн'&&s[1].includes('Дизайн')));return <Page title="Каталог навыков" kicker="Исследуйте возможности"><div className="toolbar"><label className="wide-search"><Search size={18}/><input placeholder="Что вы хотите изучить?"/></label><button className="filter-button"><Filter size={17}/>Фильтры</button></div><div className="chips">{cats.map(c=><button className={filter===c?'selected':''} onClick={()=>setFilter(c)} key={c}>{c}</button>)}</div><div className="skill-grid">{shown.map(s=><Card key={s[0]}><div className="skill-icon"><BookOpen size={23}/></div><p className="meta">{s[1]}</p><h3>{s[0]}</h3><div className="tags"><span>{s[2]}</span><span>{s[3]}</span></div><p className="rating"><Star size={14} fill="currentColor"/>{s[4]} <small>рейтинг</small></p><Button href="/teachers">Найти преподавателя</Button></Card>)}</div></Page>}

export function TeachersPage(){return <Page title="Преподаватели" kicker="Учитесь у практиков" className="teachers-page"><div className="intro-row"><p>Люди, которые готовы поделиться опытом и помочь сделать следующий шаг.</p><label className="teachers-search"><Search size={16} aria-hidden="true"/><input aria-label="Найти преподавателя" placeholder="Найти преподавателя..."/></label></div><div className="teacher-grid">{teachers.map(t=><Card key={t[0]} className="teacher-card"><div className="avatar large-avatar">{t[5]}</div><div><h3>{t[0]}</h3><p className="meta">{t[1]} · {t[2]}</p></div><p className="rating"><Star size={14} fill="currentColor"/>{t[3]}</p><p className="availability"><i/> {t[4]}</p><div className="card-actions"><Button href={`/profile?member=${t[6]}`}>Профиль</Button><SiteLink href={`/messages?member=${t[6]}`} className="outline-button"><MessageCircle size={16}/>Написать</SiteLink></div></Card>)}</div></Page>}
