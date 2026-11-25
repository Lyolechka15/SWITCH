"use client";

import { useState } from "react";
import { profileSurname } from "../lib/profileName";
import { editableProfile, type RemoteProfile } from "../lib/profileRepository";
import { AvatarEditor } from "./AvatarEditor";
import { OnlineSkills } from "./OnlineSkills";
import { useAuth } from "./AuthState";
import { SettingsSignOut } from "./SettingsSignOut";
import { SiteLink } from "./SiteLink";

export function RemoteProfileSettings({ profile }: { profile: RemoteProfile }) {
  const { saveProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  return <div className="settings-panels online-profile-fields">
  <section className="feature-panel settings-panel">
    <h2>Профиль</h2>
    <form className="feature-form" noValidate onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      setSaved(false);
      setError("");
      const fields = new FormData(event.currentTarget);
      const text = (name: string) => String(fields.get(name) ?? "");
      const age = text("age").trim();
      if (age && !/^\d+$/.test(age)) return setError("Введите возраст целым числом от 1 до 120.");
      const displayName = text("displayName");
      const surname = text("surname").trim();
      const existingSurname = profileSurname(profile.display_name, profile.full_name);
      const input = editableProfile.safeParse({
        display_name: displayName,
        full_name: displayName.trim() === profile.display_name && surname === existingSurname
          ? profile.full_name : surname || null,
        city: text("city").trim() || null, age: age ? Number(age) : null,
        bio: text("bio"), is_listed: fields.has("listed"),
      });
      if (!input.success) return setError(input.error.issues[0].message);
      setBusy(true);
      try {
        await saveProfile(input.data);
        setSaved(true);
      } catch {
        setError("Не удалось сохранить профиль в Supabase. Проверьте подключение и повторите попытку.");
      } finally {
        setBusy(false);
      }
    }}>
      <label>Отображаемое имя<input name="displayName" defaultValue={profile.display_name} maxLength={100}/></label>
      <label>Фамилия<input name="surname" autoComplete="family-name"
        defaultValue={profileSurname(profile.display_name, profile.full_name)} maxLength={100}/></label>
      <div className="form-columns">
        <label>Город<input name="city" defaultValue={profile.city ?? ""} maxLength={80}/></label>
        <label>Возраст<input name="age" inputMode="numeric" defaultValue={profile.age ?? ""} maxLength={3}/></label>
      </div>
      <label>О себе<textarea name="bio" rows={4} maxLength={600} defaultValue={profile.bio}/></label>
      <label className="profile-listing"><input name="listed" type="checkbox" defaultChecked={profile.is_listed}/> Показывать отображаемое имя, фото и навыки преподавания в каталоге</label>
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Профиль сохранён.</p>}
      <div className="feature-actions">
        <button type="submit" className="feature-button primary-feature-button" disabled={busy}>{busy ? "Сохранение…" : "Сохранить изменения"}</button>
        <SiteLink href="/profile" className="feature-button">Открыть профиль</SiteLink>
      </div>
    </form>
  </section>
  <div className="online-settings-side">
    <AvatarEditor path={profile.avatar_path} name={profile.display_name}/>
    <OnlineSkills editable/>
    <SettingsSignOut/>
  </div>
  </div>;
}
