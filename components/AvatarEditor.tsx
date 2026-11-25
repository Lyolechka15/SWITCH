"use client";

import { Camera } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { encodeAvatar, paintAvatar, prepareAvatar, type Crop } from "../lib/avatarImage";
import { useAuth } from "./AuthState";
import { MemberAvatar } from "./MemberAvatar";
import { useAvatarUrl } from "./useAvatarUrl";

const centered: Crop = { zoom: 1, x: 50, y: 50 };
const controls = [
  { key: "zoom", title: "Масштаб", min: 1, max: 3, step: .01 },
  { key: "x", title: "Горизонталь", min: 0, max: 100, step: 1 },
  { key: "y", title: "Вертикаль", min: 0, max: 100, step: 1 },
] as const;

export function AvatarEditor({ path, name }: { path: string | null; name: string }) {
  const { changeAvatar } = useAuth();
  const avatar = useAvatarUrl(path);
  const [image, setImage] = useState<HTMLImageElement>();
  const [crop, setCrop] = useState(centered);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const title = useId();

  useEffect(() => {
    if (image && canvas.current) paintAvatar(canvas.current, image, crop);
  }, [image, crop]);

  useEffect(() => {
    if (notice !== "Фотография сохранена.") return;
    const timeout = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  async function save(remove: boolean) {
    if (busy || (!remove && !image)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const file = remove ? null : await encodeAvatar(image!, crop);
      const clean = await changeAvatar(file);
      setImage(undefined);
      setNotice(clean ? (file ? "Фотография сохранена." : "Фотография удалена.") : "Профиль обновлён, но не удалось удалить прежний файл.");
    } catch { setError("Не удалось обновить фотографию. Проверьте подключение и повторите попытку."); }
    finally { setBusy(false); }
  }

  return <section className="feature-panel settings-panel avatar-settings" aria-labelledby={title}>
    <h2 id={title}>Фотография</h2>
    <div className="photo-editor">
      <MemberAvatar name={name} photo={avatar}/>
      <div className="feature-actions">
        <input ref={picker} type="file" hidden accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif"
          onChange={async event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file || busy) return;
            setError(""); setNotice(""); setBusy(true); setImage(undefined);
            try { setImage(await prepareAvatar(file)); setCrop(centered); }
            catch (failure) { setError(failure instanceof Error ? failure.message : "Не удалось открыть фотографию."); }
            finally { setBusy(false); }
          }}/>
        <button type="button" className="feature-button" disabled={busy} onClick={() => picker.current?.click()}>
          <Camera size={17} aria-hidden="true"/> {path ? "Изменить" : "Загрузить фото"}
        </button>
        {path && !image && <button type="button" className="feature-button" disabled={busy} onClick={() => void save(true)}>Удалить</button>}
      </div>
    </div>
    {image && <div className="avatar-crop">
      <canvas ref={canvas} width={240} height={240} role="img" aria-label="Предпросмотр кадрированного аватара"/>
      <div className="feature-form">
        {controls.map(control => <label key={control.key}>{control.title}
          <input type="range" disabled={busy} min={control.min} max={control.max} step={control.step} value={crop[control.key]}
            onChange={event => setCrop({ ...crop, [control.key]: event.target.valueAsNumber })}/>
        </label>)}
        <div className="feature-actions">
          <button type="button" className="feature-button primary-feature-button" disabled={busy} onClick={() => void save(false)}>Сохранить фото</button>
          <button type="button" className="feature-button" disabled={busy} onClick={() => setImage(undefined)}>Отмена</button>
        </div>
      </div>
    </div>}
    {busy && <p role="status">Обрабатываем фотографию…</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
