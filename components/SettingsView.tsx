"use client";

import { Bell, Camera, Plus, Save, X } from "lucide-react";
import { useRef, useState } from "react";
import {
  notificationLabels, notificationStore, photoPattern, profileSchema, profileStore, toggleNotificationTypes,
  type NotificationSettings, type NotificationType, type Profile,
} from "../data/account";
import { skills } from "../data/catalog";
import { ScheduleSettings } from "./ScheduleSettings";
import { SettingsSignOut } from "./SettingsSignOut";
import { useAuth } from "./AuthState";
import { RemoteProfileSettings } from "./RemoteProfileSettings";
import { MemberAvatar } from "./MemberAvatar";
import { ProductFrame } from "./ProductFrame";
import { SiteLink } from "./SiteLink";
import { useLocalRecord } from "./useLocalRecord";

const suggestions = [...new Set([...skills.map(skill => skill.title), "C", "Иллюстрация"])];

function SkillEditor({ title, id, items, update }: {
  title: string; id: string; items: string[]; update: (items: string[]) => void;
}) {
  const [input, setInput] = useState("");
  const skill = input.trim();
  const canAdd = skill && items.length < 30 && !items.some(item => item.toLowerCase() === skill.toLowerCase());
  function add() {
    if (!canAdd) return;
    update([...items, skill]);
    setInput("");
  }
  return <fieldset className="skill-editor">
    <legend>{title}</legend>
    <ul>{items.map(item => <li key={item}>{item}<button type="button" aria-label={`Удалить навык ${item}`}
      onClick={() => update(items.filter(skill => skill !== item))}><X size={16}/></button></li>)}</ul>
    <div className="skill-input-row">
      <input aria-label={`Добавить навык: ${title}`} value={input} maxLength={60} list={id}
        placeholder="Выберите или введите навык" onChange={event => setInput(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); add(); } }}/>
      <datalist id={id}>{suggestions.map(item => <option key={item} value={item}/>)}</datalist>
      <button type="button" className="feature-button" disabled={!canAdd} onClick={add}><Plus size={17}/> Добавить</button>
    </div>
  </fieldset>;
}

function ProfileSettings({ initial, save }: { initial: Profile; save: (profile: Profile) => void }) {
  const [draft, setDraft] = useState(initial);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const photoReader = useRef<FileReader | null>(null);

  function change<K extends keyof Profile>(key: K, value: Profile[K]) {
    setDraft(current => ({ ...current, [key]: value }));
    setFeedback(null);
  }

  function readPhoto(file?: File) {
    if (!file) return;
    photoReader.current?.abort();
    setReadingPhoto(false);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setFeedback({ text: "Выберите JPEG, PNG или WebP размером до 2 МБ.", error: true });
      return;
    }
    const reader = new FileReader();
    photoReader.current = reader;
    setReadingPhoto(true);
    reader.onload = () => {
      setReadingPhoto(false);
      if (typeof reader.result === "string" && photoPattern.test(reader.result)) change("photo", reader.result);
      else setFeedback({ text: "Не удалось прочитать фотографию.", error: true });
    };
    reader.onerror = () => {
      setReadingPhoto(false);
      setFeedback({ text: "Не удалось прочитать фотографию.", error: true });
    };
    reader.readAsDataURL(file);
  }

  return <section className="feature-panel settings-panel">
    <h2>Профиль</h2>
    <form className="feature-form" onSubmit={event => {
      event.preventDefault();
      const parsed = profileSchema.safeParse(draft);
      if (!parsed.success) {
        setFeedback({ text: "Проверьте ФИО, возраст и заполненные поля.", error: true });
        return;
      }
      try {
        save(parsed.data);
        setDraft(parsed.data);
        setFeedback({ text: "Профиль сохранён.", error: false });
      } catch {
        setFeedback({ text: "Не удалось сохранить профиль. Проверьте доступность хранилища браузера.", error: true });
      }
    }}>
      <div className="photo-editor">
        <MemberAvatar name={draft.fullName} photo={draft.photo}/>
        <div>
          <label className="photo-label"><Camera size={18}/> Фотография
            <input type="file" accept="image/jpeg,image/png,image/webp"
              onChange={event => { readPhoto(event.target.files?.[0]); event.target.value = ""; }}/>
          </label>
          <small>JPEG, PNG или WebP до 2 МБ</small>
          {draft.photo && <button type="button" className="text-button" onClick={() => {
            photoReader.current?.abort(); setReadingPhoto(false); change("photo", null);
          }}>Удалить фото</button>}
        </div>
      </div>
      <label>Фамилия, имя, отчество<input required minLength={2} maxLength={100} value={draft.fullName}
        onChange={event => change("fullName", event.target.value)}/></label>
      <div className="form-columns">
        <label>Город<input maxLength={80} value={draft.city} onChange={event => change("city", event.target.value)}/></label>
        <label>Возраст<input type="number" min={1} max={120} value={draft.age ?? ""}
          onChange={event => change("age", event.target.value ? event.target.valueAsNumber : null)}/></label>
      </div>
      <label>О себе<textarea rows={4} maxLength={600} value={draft.bio} onChange={event => change("bio", event.target.value)}/></label>
      <SkillEditor title="Я могу научить" id="teaching-skills" items={draft.teaching} update={items => change("teaching", items)}/>
      <SkillEditor title="Я хочу изучить" id="learning-skills" items={draft.learning} update={items => change("learning", items)}/>
      <div className="feature-actions">
        <button type="submit" className="feature-button primary-feature-button" disabled={readingPhoto}><Save size={17}/> Сохранить изменения</button>
        <SiteLink href="/profile" className="feature-button">Открыть профиль</SiteLink>
      </div>
      {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    </form>
  </section>;
}

function NotificationPanel({ value, save }: { value: NotificationSettings; save: (next: NotificationSettings) => void }) {
  const [error, setError] = useState(false);
  const entries = Object.entries(notificationLabels) as [NotificationType, string][];
  const all = Object.values(value.types).every(Boolean);

  function update(next: NotificationSettings) {
    try {
      save(next);
      setError(false);
    } catch {
      setError(true);
    }
  }

  return <section className="feature-panel settings-panel">
    <h2><Bell size={22}/> Уведомления</h2>
    <label className="notification-row master-toggle">Включить уведомления
      <input type="checkbox" role="switch" checked={value.enabled}
        onChange={event => update({ ...value, enabled: event.target.checked })}/>
    </label>
    <fieldset className="notification-options" disabled={!value.enabled}>
      <legend>Типы уведомлений</legend>
      <label className="notification-row">Все уведомления
        <input type="checkbox" checked={value.enabled && all}
          onChange={event => update(toggleNotificationTypes(value, event.target.checked))}/>
      </label>
      {entries.map(([key, label]) => <label key={key} className="notification-row">{label}
        <input type="checkbox" role="switch" checked={value.enabled && value.types[key]}
          onChange={event => update({ ...value, types: { ...value.types, [key]: event.target.checked } })}/>
      </label>)}
    </fieldset>
    {error && <p role="alert">Не удалось сохранить настройки в браузере.</p>}
  </section>;
}

export function SettingsView() {
  const auth = useAuth();
  if (auth.mode === "demo") return <DemoSettingsView/>;

  return <ProductFrame title="Настройки" kicker="Ваше пространство" className="switch-settings">
    {auth.mode === "loading" || (auth.mode === "real" && !auth.sessionReady) ? <p role="status">Открываем настройки…</p>
      : auth.mode === "error" ? <p role="alert">{auth.authError}</p>
      : !auth.user || auth.recovery ? <SiteLink href="/account" className="feature-button">
        {auth.recovery ? "Завершить восстановление пароля" : "Войти в аккаунт"}
      </SiteLink>
      : auth.profileError ? <><p role="alert">{auth.profileError}</p><button className="feature-button" onClick={auth.retryProfile}>Повторить</button></>
      : auth.profile ? <div key={auth.profile.id}><RemoteProfileSettings profile={auth.profile}/><ScheduleSettings/></div>
      : <p role="status">Загружаем профиль из Supabase…</p>}
    {auth.user && (!auth.profile || auth.profileError || auth.recovery) && <SettingsSignOut/>}
  </ProductFrame>;
}

function DemoSettingsView() {
  const profile = useLocalRecord(profileStore);
  const notifications = useLocalRecord(notificationStore);

  return <ProductFrame title="Настройки" kicker="Ваше пространство" className="switch-settings">
    {profile.ready && notifications.ready ? <div className="settings-panels">
      <ProfileSettings initial={profile.value} save={profile.save}/>
      <NotificationPanel value={notifications.value} save={notifications.save}/>
    </div> : <p role="status">Открываем настройки…</p>}
  </ProductFrame>;
}
