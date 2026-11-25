"use client";

import { usePathname } from "next/navigation";
import { ChevronDown, LogOut, Medal, Menu, Search, Settings, UserRound, Wallet, X } from "lucide-react";
import { useState } from "react";
import { useAvatarUrl } from "./useAvatarUrl";
import { formatHours } from "../lib/walletRepository";
import { useMessengerInbox } from "./MessengerState";
import { NotificationCenter } from "./NotificationCenter";
import { useAuth } from "./AuthState";
import { SiteLink } from "./SiteLink";
import { siteHref, siteRoute } from "./siteRoutes";

const nav = [
  ["Главная", "/"], ["Каталог", "/catalog"], ["Преподаватели", "/teachers"], ["Календарь", "/calendar"], ["Мессенджер", "/messages"],
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const auth = useAuth();
  const { wallet } = useMessengerInbox();
  const demo = auth.mode === "demo";
  const hasAccount = !!auth.user && !auth.recovery;
  const signedOut = auth.mode === "real" && auth.sessionReady && !hasAccount;
  const name = demo ? "Ольга" : auth.profile?.display_name || (hasAccount ? "Аккаунт" : signedOut ? "Войти" : "Аккаунт");
  const avatar = useAvatarUrl(auth.profile?.avatar_path);
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("");
  const [signOutError, setSignOutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    if (demo) { setOpen(false); return; }
    if (!auth.service || signingOut) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      await auth.service.signOut();
      setOpen(false);
      if (siteRoute(pathname, import.meta.env.BASE_URL) !== "/account") {
        window.location.assign(siteHref("/account", import.meta.env.BASE_URL));
      }
    } catch {
      setSignOutError("Не удалось выйти. Повторите попытку.");
    } finally {
      setSigningOut(false);
    }
  }
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  return <><header className="app-header"><SiteLink href="/" className="brand switch-brand" aria-label="SWITCH — главная"><span className="brand-mark" aria-hidden="true">S</span><span>SWITCH</span></SiteLink><nav className={menu ? "app-nav show" : "app-nav"}>{nav.map(([label, href])=><SiteLink key={href} href={href} className={siteRoute(pathname, import.meta.env.BASE_URL)===href ? "active" : ""} onClick={()=>setMenu(false)}>{label}</SiteLink>)}</nav><div className="app-tools"><label className="app-search"><Search size={16}/><input placeholder="Поиск" aria-label="Поиск"/></label><SiteLink href="/wallet" className="hours-pill"><Wallet size={15}/><b>{demo ? "8.5" : formatHours(wallet?.available_minutes)}</b><span>Hours</span></SiteLink><NotificationCenter/><div className="user-menu"><button onClick={()=>setOpen(!open)} className="user-trigger" aria-label={`Меню пользователя: ${name}`} aria-expanded={open}><span className="avatar avatar-olga">{avatar ? <img className="account-avatar-image" src={avatar} alt=""/> : initials}</span><span className="user-name account-user-name" title={name}>{name}</span><ChevronDown size={15}/></button>{open&&<div className="dropdown"><SiteLink href={demo || hasAccount ? "/profile" : "/account"} onClick={()=>setOpen(false)}><UserRound size={16}/>{demo || hasAccount ? "Мой профиль" : "Вход и регистрация"}</SiteLink><SiteLink href="/ratings" onClick={()=>setOpen(false)}><Medal size={16}/>Рейтинг</SiteLink><SiteLink href="/settings" onClick={()=>setOpen(false)}><Settings size={16}/>Настройки</SiteLink>{(demo || hasAccount || auth.recovery) && <button onClick={() => void signOut()} disabled={signingOut}><LogOut size={16}/>Выйти</button>}{signOutError && <p role="alert">{signOutError}</p>}</div>}</div><button className="mobile-toggle" onClick={()=>setMenu(!menu)} aria-label="Меню">{menu?<X/>:<Menu/>}</button></div></header>{children}</>;
}
