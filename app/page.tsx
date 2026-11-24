import { ArrowRight, BookOpen, Braces, Languages, Palette, Sparkles, UsersRound } from "lucide-react";
import { AppShell } from "../components/AppShell";
import type { CSSProperties } from "react";
import { DirectionGrid } from "../components/DirectionGrid";
import { HowSteps } from "../components/HowSteps";
import { SiteLink } from "../components/SiteLink";
import { siteHref } from "../components/siteRoutes";

export const dynamic = "force-static";

const directions = [
  ["Языки", "Английский, китайский и др.", Languages, "lavender"], ["Программирование", "Python, Java, веб-разработка", Braces, "blue"],
  ["Дизайн", "Графический, UI/UX и др.", Palette, "pink"], ["Учёба", "Школьные предметы, подготовка к экзаменам", BookOpen, "yellow"],
  ["Творчество", "Рисование, фото, музыка и др.", Sparkles, "peach"], ["Бизнес", "Маркетинг, менеджмент и др.", UsersRound, "mint"],
] as const;

function Orb() { return <div className="switch-orb" aria-hidden="true"><img className="orb-shape" src={siteHref("/assets/switch-crystal-orb.webp", import.meta.env.BASE_URL)} alt="" width={623} height={597} fetchPriority="high"/><div className="orb-ring ring-one"/><div className="orb-ring ring-two"/><div className="orb-spark spark-one">✦</div><div className="orb-spark spark-two">✦</div><div className="hero-float balance-card"><strong>+ 8.5 <small>Hours</small></strong><span>Ваш баланс</span></div><div className="hero-float float-directions"><b>Развивайтесь</b><span>в любимых направлениях</span></div><div className="hero-float float-people"><b>Встречайте</b><span>интересных людей</span></div><div className="hero-float float-knowledge"><b>Делитесь знаниями</b><span>и получайте новый опыт</span></div></div> }

export default function Home() { return <AppShell><main className="home-v3">
  <section className="v3-hero"><div className="v3-hero-copy"><p className="switch-kicker">ОБМЕН ЗНАНИЯМИ · РАЗВИТИЕ · НОВЫЕ ВОЗМОЖНОСТИ</p><h1>Делитесь знаниями.<br/><em>Открывайте возможности.</em></h1><p>SWITCH — платформа, где каждый может учить<br/>и учиться, делясь своими знаниями и временем.<br/>Без денег. Только знания, люди и возможности.</p><div className="hero-cta"><SiteLink href="/catalog" className="dark-cta">Найти навык <ArrowRight size={18}/></SiteLink><SiteLink href="/account" className="quiet-cta">Стать частью мира знаний</SiteLink></div></div><Orb/></section>
  <section className="home-section directions-section"><div className="section-v3-heading"><div><p className="switch-kicker">ИССЛЕДУЙТЕ ВОЗМОЖНОСТИ</p><h2>Популярные направления</h2></div><SiteLink href="/catalog">Смотреть все <ArrowRight size={16}/></SiteLink></div><DirectionGrid>{directions.map(([name, text, Icon, tone], index) => <SiteLink href="/catalog" className="direction-card" key={name} style={{ "--direction-delay": `${index * 175}ms` } as CSSProperties}><span className={`direction-icon ${tone}`}><Icon size={22}/></span><h3>{name}</h3><p>{text}</p><ArrowRight size={17}/></SiteLink>)}</DirectionGrid></section>
  <section className="how-section"><div className="home-section"><div className="section-v3-heading centered"><div><p className="switch-kicker">ПРОСТОЙ ПУТЬ К НОВОМУ</p><h2>Как это работает?</h2></div></div><HowSteps/></div></section>
  <section className="bottom-cta"><div><h2>Знания меняют людей.<br/><em>Люди меняют мир.</em></h2></div><div><p>Присоединяйтесь к SWITCH, чтобы найти наставника или поделиться своим опытом.</p><SiteLink href="/account">Начать сейчас <ArrowRight size={18}/></SiteLink></div></section>
</main></AppShell>; }
