"use client";

import { useEffect, useMemo, useState } from "react";
import { skillsRepository, skillLevels, type UserSkill, type SkillCategory, type SkillInput } from "../lib/skillsRepository";
import { useAuth } from "./AuthState";

const titles = { teach: "Чему я могу научить", learn: "Чему я хочу научиться" };
const kinds = ["teach", "learn"] as const;

function SkillSection({ kind, skills, categories, repository, change, remove }: {
  kind: UserSkill["kind"]; skills: UserSkill[]; categories: SkillCategory[];
  repository: ReturnType<typeof skillsRepository>;
  change: (skill: UserSkill) => void; remove: (id: string) => void;
}) {
  const [draft, setDraft] = useState<Partial<UserSkill>>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  return <section className="feature-panel settings-panel">
    <h2>{titles[kind]}</h2>
    <ul className="online-skills-list">{skills.map(skill => <li key={skill.id}>
      <div><strong>{skill.title}</strong><br/><small>{categories.find(category => category.code === skill.category_code)?.title}{skill.level && ` · ${skillLevels[skill.level]}`}</small></div>
      <div className="feature-actions">
        <button type="button" className="feature-button" disabled={busy} onClick={() => { setDraft(skill); setFeedback(""); }}>Изменить</button>
        <button type="button" className="feature-button" disabled={busy} onClick={async () => {
          setBusy(true); setFeedback("");
          try { await repository.remove(skill.id); remove(skill.id); if (draft?.id === skill.id) setDraft(undefined); }
          catch { setFeedback("Не удалось удалить навык. Повторите попытку."); }
          finally { setBusy(false); }
        }}>Удалить</button>
      </div>
    </li>)}</ul>
    {!skills.length && <p className="local-note">Навыки пока не добавлены.</p>}
    {feedback && <p role="alert">{feedback}</p>}
    {draft ? <form key={draft.id ?? "new"} className="feature-form" onSubmit={async event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const input = {
        title: String(fields.get("title") ?? ""),
        category_code: String(fields.get("category") ?? ""),
        level: kind === "teach" ? (fields.get("level") || null) : null,
      } as SkillInput;
      if (!input.title.trim() || !input.category_code || (kind === "teach" && !input.level)) {
        setFeedback("Заполните название, категорию и уровень для навыков преподавания."); return;
      }
      setBusy(true); setFeedback("");
      try { change(await repository.save(kind, input, draft.id)); setDraft(undefined); }
      catch (error) {
        setFeedback(error && typeof error === "object" && "code" in error && error.code === "23505"
          ? "Такой навык уже есть в этом разделе и категории." : "Не удалось сохранить навык. Проверьте поля и повторите попытку.");
      } finally { setBusy(false); }
    }}>
      <label>Название навыка<input name="title" maxLength={60} defaultValue={draft.title ?? ""}/></label>
      <label>Категория<select name="category" defaultValue={draft.category_code ?? ""}>
        <option value="">Выберите категорию</option>{categories.map(category => <option key={category.code} value={category.code}>{category.title}</option>)}
      </select></label>
      {kind === "teach" && <label>Уровень владения<select name="level" defaultValue={draft.level ?? ""}>
        <option value="">Выберите уровень</option>{Object.entries(skillLevels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>}
      <div className="feature-actions">
        <button className="feature-button primary-feature-button" disabled={busy}>{busy ? "Сохранение…" : "Сохранить навык"}</button>
        <button type="button" className="feature-button" disabled={busy} onClick={() => { setDraft(undefined); setFeedback(""); }}>Отмена</button>
      </div>
    </form> : <button className="feature-button" disabled={busy} onClick={() => { setDraft({}); setFeedback(""); }}>Добавить навык</button>}
  </section>;
}

export function OnlineSkills({ editable = false, onCount }: {
  editable?: boolean;
  onCount?: (value: { userId: string; count: number }) => void;
}) {
  const { client, user } = useAuth();
  const repository = useMemo(() => client ? skillsRepository(client) : null, [client]);
  const id = user?.id;
  const [loaded, setLoaded] = useState<{ id: string; skills: UserSkill[]; categories: SkillCategory[] }>();
  const [error, setError] = useState<{ id: string; message: string }>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!id || !repository) return;
    setError(undefined);
    const controller = new AbortController();
    void Promise.all([repository.list(id, controller.signal), repository.categories(controller.signal)]).then(([skills, categories]) => {
      if (!controller.signal.aborted) setLoaded({ id, skills, categories });
    }).catch(error => {
      if (controller.signal.aborted) return;
      const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
      const message = code === "PGRST205" || code === "42P01"
        ? "Таблицы навыков пока недоступны. Обратитесь к администратору SWITCH."
        : code === "42501" ? "Supabase отклонил доступ к навыкам. Попробуйте войти снова."
          : "Не удалось загрузить навыки из Supabase.";
      setError({ id, message });
    });
    return () => controller.abort();
  }, [id, repository, revision]);
  useEffect(() => {
    if (id && loaded?.id === id) onCount?.({ userId: id, count: loaded.skills.filter(skill => skill.kind === "teach").length });
  }, [id, loaded, onCount]);
  if (!id || !repository) return null;
  if (error?.id === id) return <section className="feature-panel"><p role="alert">{error.message}</p>
    <button className="feature-button" onClick={() => setRevision(n => n+1)}>Повторить</button></section>;
  if (!loaded || loaded.id !== id) return <p role="status">Загружаем навыки…</p>;
  const name = (category: string) => loaded.categories.find(item => item.code === category)?.title;
  return <div className="member-skill-grid">
    {kinds.map(kind => {
      const skills = loaded.skills.filter(skill => skill.kind === kind);
      return editable ? <SkillSection key={kind} kind={kind} skills={skills} categories={loaded.categories} repository={repository}
        change={skill => setLoaded(current => current?.id === id ? { ...current,
          skills: current.skills.some(item => item.id === skill.id)
            ? current.skills.map(item => item.id === skill.id ? skill : item) : [...current.skills, skill],
        } : current)}
        remove={skillId => setLoaded(current => current?.id === id
          ? { ...current, skills: current.skills.filter(item => item.id !== skillId) } : current)}/>
        : <section key={kind} className="feature-panel member-skills"><h2>{titles[kind]}</h2>
          {skills.length ? <ul>{skills.map(skill => <li key={skill.id}><span><strong>{skill.title}</strong><br/><small>{name(skill.category_code)}{skill.level && ` · ${skillLevels[skill.level]}`}</small></span></li>)}</ul>
            : <p className="local-note">Навыки пока не добавлены.</p>}
        </section>;
    })}
  </div>;
}
