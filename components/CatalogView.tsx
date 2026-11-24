"use client";

import { ArrowRight, ChevronDown, Grid2X2, Heart, List, Search, SlidersHorizontal, Star, X } from "lucide-react";
import { useRef, useState } from "react";
import { catalogCategories, skills } from "../data/catalog";
import { AppShell } from "./AppShell";
import { SiteLink } from "./SiteLink";
import { siteHref } from "./siteRoutes";

const defaults = { category: "Все", level: "Любой", format: "Любой", time: "Любое" };
const filterGroups = [
  { key: "level", title: "Уровень", items: ["Любой", "Для начинающих", "Средний", "Продвинутый"] },
  { key: "format", title: "Формат занятий", items: ["Любой", "Онлайн", "Очно", "Гибридный"] },
  { key: "time", title: "Доступное время", items: ["Любое", "Будни", "Выходные", "Утро", "День", "Вечер"] },
] as const;
const sortOptions = {
  popular: "Сначала популярные",
  rating: "По рейтингу",
  teachers: "По количеству преподавателей",
};

export function CatalogView() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(defaults);
  const [draft, setDraft] = useState(defaults);
  const [sort, setSort] = useState<keyof typeof sortOptions>("popular");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [favourites, setFavourites] = useState<string[]>([]);

  const search = query.trim().toLowerCase();
  const shown = skills.filter(skill =>
    `${skill.title} ${skill.category}`.toLowerCase().includes(search)
    && Object.entries(filters).every(([key, value]) => {
      const field = key as keyof typeof filters;
      return value === defaults[field] || value === skill[field];
    })
  ).sort((a, b) => sort === "rating" ? b.rating - a.rating
    : sort === "teachers" ? b.teachers - a.teachers : b.reviews - a.reviews);

  const openFilters = () => {
    setDraft(filters);
    dialog.current?.showModal();
  };

  return (
    <AppShell>
      <main className="catalog-page-v3">
        <section className="catalog-intro">
          <p className="switch-kicker">КАТАЛОГ НАВЫКОВ</p>
          <h1>Найдите навык,<br/>который хотите <em>освоить</em></h1>
          <p>Выберите направление или найдите конкретный навык.</p>
          <div className="catalog-controls">
            <label className="catalog-search">
              <Search size={18} aria-hidden="true"/>
              <input aria-label="Поиск навыков" value={query} onChange={event => setQuery(event.target.value)}
                placeholder="Например: Python, английский, дизайн..." />
            </label>
            <button type="button" className="catalog-filter-trigger" aria-haspopup="dialog" onClick={openFilters}>
              <SlidersHorizontal size={16}/> Фильтры
            </button>
            <div className="catalog-sort">
              <select value={sort} onChange={event => setSort(event.target.value as keyof typeof sortOptions)} aria-label="Сортировка">
                {Object.entries(sortOptions).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true"/>
            </div>
          </div>
          <div className="category-chips" role="group" aria-label="Категории навыков">
            {catalogCategories.map(category => (
              <button type="button" key={category} aria-pressed={filters.category === category}
                className={filters.category === category ? "selected" : ""}
                onClick={() => setFilters(current => ({ ...current, category }))}>
                {category}
              </button>
            ))}
          </div>
        </section>

        <section className="catalog-layout" aria-label="Результаты поиска">
          <p className="catalog-count" role="status">Навыков найдено: {shown.length}</p>
          <div className={`skills-v3 ${view}`}>
            {shown.map(skill => {
              const Icon = skill.icon;
              const favourite = favourites.includes(skill.id);
              return (
                <article className="skill-card-v3" key={skill.id}>
                  <div className="skill-illustration">
                    {skill.illustration ? (
                      <img src={siteHref(skill.illustration.src, import.meta.env.BASE_URL)}
                        alt={skill.illustration.alt} width={640} height={640} loading="lazy"/>
                    ) : (
                      <><i aria-hidden="true"/><i aria-hidden="true"/><span className="skill-placeholder" aria-hidden="true"><Icon size={34}/></span></>
                    )}
                    <button type="button" className={favourite ? "favourite on" : "favourite"}
                      aria-pressed={favourite} aria-label={`Избранное: ${skill.title}`}
                      onClick={() => setFavourites(current => current.includes(skill.id)
                        ? current.filter(id => id !== skill.id) : [...current, skill.id])}>
                      <Heart size={18} fill={favourite ? "currentColor" : "none"}/>
                    </button>
                  </div>
                  <div className="skill-card-content">
                    <span className="skill-badge">{skill.category}</span>
                    <h3>{skill.title}</h3>
                    <p className="skill-rating"><Star size={14} fill="currentColor"/> {skill.rating} <span>({skill.reviews})</span></p>
                    <p className="skill-details">{skill.teachers} преподавателей</p>
                    <p className="skill-level">{skill.level}{skill.level === "Для начинающих" ? " — Продвинутый" : ""}</p>
                    <SiteLink href="/teachers">Найти наставника <ArrowRight size={16}/></SiteLink>
                  </div>
                </article>
              );
            })}
          </div>
          {shown.length === 0 && <div className="catalog-empty">По этим фильтрам пока нет навыков. Попробуйте сбросить часть условий.</div>}
        </section>

        <dialog className="catalog-dialog" ref={dialog} aria-labelledby="catalog-dialog-title">
          <form method="dialog" onSubmit={event => {
            event.preventDefault();
            setFilters(draft);
            dialog.current?.close();
          }}>
            <div className="catalog-dialog-header">
              <h2 id="catalog-dialog-title">Фильтры</h2>
              <button type="button" aria-label="Закрыть фильтры" onClick={() => dialog.current?.close()}><X size={20}/></button>
            </div>
            <label className="catalog-dialog-category">
              Категория
              <select value={draft.category} onChange={event => setDraft(current => ({ ...current, category: event.target.value }))}>
                {catalogCategories.map(category => <option key={category}>{category}</option>)}
              </select>
            </label>
            <div className="catalog-dialog-groups">
              {filterGroups.map(({ key, title, items }) => (
                <fieldset className="catalog-filter-group" key={key}>
                  <legend>{title}</legend>
                  {items.map(item => (
                    <label key={item}>
                      <input type="radio" name={key} checked={draft[key] === item}
                        onChange={() => setDraft(current => ({ ...current, [key]: item }))}/>
                      <span>{item}</span>
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
            <fieldset className="catalog-view-options">
              <legend>Вид каталога</legend>
              <div className="view-switch">
                <button type="button" onClick={() => setView("grid")} aria-pressed={view === "grid"}>
                  <Grid2X2 size={17} aria-hidden="true"/> Сетка
                </button>
                <button type="button" onClick={() => setView("list")} aria-pressed={view === "list"}>
                  <List size={18} aria-hidden="true"/> Список
                </button>
              </div>
            </fieldset>
            <div className="catalog-dialog-footer">
              <button type="button" onClick={() => {
                setDraft(defaults);
                setFilters(defaults);
                setQuery("");
              }}>Сбросить все</button>
              <button type="submit">Применить</button>
            </div>
          </form>
        </dialog>
      </main>
    </AppShell>
  );
}
