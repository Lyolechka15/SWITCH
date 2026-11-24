import { BookOpen, Braces, Camera, Languages, LayoutPanelTop, Palette, PenTool, Sigma, Music2, Mic, TrendingUp } from "lucide-react";

export const catalogCategories = ["Все", "Языки", "Программирование", "Дизайн", "Учёба", "Творчество", "Бизнес", "Другое"];

export type Skill = {
  id: string; title: string; category: string; rating: number; reviews: number; teachers: number;
  level: string; format: "Онлайн" | "Очно" | "Гибридный"; time: "Будни" | "Выходные" | "Утро" | "День" | "Вечер";
  icon: typeof BookOpen;
  illustration?: { src: string; alt: string };
};

export const skills: Skill[] = [
  { id:"english", title:"Английский язык", category:"Языки", rating:4.9, reviews:124, teachers:34, level:"Средний", format:"Гибридный", time:"Вечер", icon:Languages, illustration: { src: "/assets/english.webp", alt: "Английские учебники и наушники на фоне Биг-Бена" } },
  { id:"python", title:"Python", category:"Программирование", rating:4.8, reviews:96, teachers:28, level:"Для начинающих", format:"Онлайн", time:"Будни", icon:Braces, illustration: { src: "/assets/programming.webp", alt: "Редактор кода и книги по программированию" } },
  { id:"chinese", title:"Китайский язык", category:"Языки", rating:4.9, reviews:58, teachers:16, level:"Для начинающих", format:"Онлайн", time:"Выходные", icon:Languages, illustration: { src: "/assets/chinese.webp", alt: "Учебники китайского, веер и фонарь под светящейся орбитой" } },
  { id:"web", title:"Веб-разработка", category:"Программирование", rating:4.7, reviews:82, teachers:24, level:"Средний", format:"Онлайн", time:"Вечер", icon:LayoutPanelTop, illustration: { src: "/assets/programming.webp", alt: "Редактор кода с открытыми окнами веб-разработки" } },
  { id:"graphic", title:"Графический дизайн", category:"Дизайн", rating:4.8, reviews:71, teachers:19, level:"Для начинающих", format:"Гибридный", time:"День", icon:Palette, illustration: { src: "/assets/design.webp", alt: "Графический планшет, образцы цветов и инструменты дизайна" } },
  { id:"math", title:"Математика", category:"Учёба", rating:4.9, reviews:111, teachers:31, level:"Продвинутый", format:"Онлайн", time:"Будни", icon:Sigma, illustration: { src: "/images/skills/mathematics.webp", alt: "Рабочее место для занятий математикой" } },
  { id:"ege", title:"Подготовка к ЕГЭ", category:"Учёба", rating:4.8, reviews:103, teachers:27, level:"Средний", format:"Очно", time:"Выходные", icon:BookOpen, illustration: { src: "/images/skills/ege.webp", alt: "Учебные материалы для подготовки к ЕГЭ" } },
  { id:"photo", title:"Фотография", category:"Творчество", rating:4.7, reviews:45, teachers:12, level:"Для начинающих", format:"Очно", time:"Утро", icon:Camera, illustration: { src: "/assets/photography.webp", alt: "Фотоаппарат, объектив и отпечатанные снимки" } },
  { id:"ux", title:"UI/UX дизайн", category:"Дизайн", rating:4.9, reviews:88, teachers:22, level:"Средний", format:"Онлайн", time:"Вечер", icon:PenTool, illustration: { src: "/assets/design.webp", alt: "Экран с макетом и инструменты цифрового дизайна" } },
  { id:"marketing", title:"Основы маркетинга", category:"Бизнес", rating:4.7, reviews:39, teachers:11, level:"Для начинающих", format:"Гибридный", time:"День", icon:TrendingUp, illustration: { src: "/images/skills/marketing.webp", alt: "Учебное пространство с материалами по маркетингу" } },
  { id:"music", title:"Музыкальная теория", category:"Творчество", rating:4.6, reviews:26, teachers:8, level:"Для начинающих", format:"Очно", time:"Выходные", icon:Music2, illustration: { src: "/images/skills/music-theory.webp", alt: "Студия для изучения музыкальной теории" } },
  { id:"other", title:"Публичные выступления", category:"Другое", rating:4.8, reviews:51, teachers:14, level:"Средний", format:"Гибридный", time:"Вечер", icon:Mic, illustration: { src: "/images/skills/public-speaking.webp", alt: "Сцена для публичных выступлений" } },
];
