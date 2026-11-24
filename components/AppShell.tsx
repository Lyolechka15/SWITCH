"use client";

import { usePathname } from "next/navigation";
import { Bell, ChevronDown, LogOut, Medal, Menu, Search, Settings, UserRound, Wallet, X } from "lucide-react";
import { useState } from "react";
import { SiteLink } from "./SiteLink";
import { siteRoute } from "./siteRoutes";

const nav = [
  ["Главная", "/"], ["Каталог", "/catalog"], ["Преподаватели", "/teachers"], ["Календарь", "/calendar"], ["Мессенджер", "/messages"],
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  return <><header className="app-header"><SiteLink href="/" className="brand switch-brand" aria-label="SWITCH — главная"><span className="brand-mark" aria-hidden="true">S</span><span>SWITCH</span></SiteLink><nav className={menu ? "app-nav show" : "app-nav"}>{nav.map(([label, href])=><SiteLink key={href} href={href} className={siteRoute(pathname, import.meta.env.BASE_URL)===href ? "active" : ""} onClick={()=>setMenu(false)}>{label}</SiteLink>)}</nav><div className="app-tools"><label className="app-search"><Search size={16}/><input placeholder="Поиск" aria-label="Поиск"/></label><SiteLink href="/wallet" className="hours-pill"><Wallet size={15}/><b>8.5</b><span>Hours</span></SiteLink><button className="bell" aria-label="Уведомления"><Bell size={18}/><i/></button><div className="user-menu"><button onClick={()=>setOpen(!open)} className="user-trigger"><span className="avatar avatar-olga">О</span><span className="user-name">Ольга</span><ChevronDown size={15}/></button>{open&&<div className="dropdown"><SiteLink href="/profile" onClick={()=>setOpen(false)}><UserRound size={16}/>Мой профиль</SiteLink><SiteLink href="/ratings" onClick={()=>setOpen(false)}><Medal size={16}/>Рейтинг</SiteLink><SiteLink href="/settings" onClick={()=>setOpen(false)}><Settings size={16}/>Настройки</SiteLink><button onClick={()=>setOpen(false)}><LogOut size={16}/>Выйти</button></div>}</div><button className="mobile-toggle" onClick={()=>setMenu(!menu)} aria-label="Меню">{menu?<X/>:<Menu/>}</button></div></header>{children}</>;
}
