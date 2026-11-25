"use client";

import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { dateKey, minutesOf, timeOf } from "../data/calendar";
import { bookingError, bookingRepository, scheduleSchema, type ScheduleInterval, type TeacherSchedule } from "../lib/bookingRepository";
import { useAuth } from "./AuthState";

const days = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const newInterval = () => ({ start: 540, end: 600 });

function IntervalEditor({ intervals, label, change }: {
  intervals: ScheduleInterval[]; label: string; change: (intervals: ScheduleInterval[]) => void;
}) {
  return <div className="schedule-intervals" aria-label={label}>
    {intervals.map((interval, index) => <div className="schedule-interval" key={index}>
      <input type="time" aria-label={`${label}, начало интервала ${index + 1}`} value={timeOf(interval.start)}
        onChange={event => {
          if (!event.target.value) return;
          const start = minutesOf(event.target.value);
          change(intervals.map((value, i) => i === index ? { ...value, start } : value));
        }}/>
      <span aria-hidden="true">–</span>
      <input type="time" aria-label={`${label}, конец интервала ${index + 1}`} value={timeOf(interval.end % 1440)}
        onChange={event => {
          if (!event.target.value) return;
          const end = minutesOf(event.target.value) || 1440;
          change(intervals.map((value, i) => i === index ? { ...value, end } : value));
        }}/>
      <button type="button" className="feature-button icon-button" aria-label={`Удалить интервал ${index + 1}: ${label}`}
        onClick={() => change(intervals.filter((_, i) => i !== index))}><Trash2 size={15}/></button>
    </div>)}
    {intervals.length < 10 && <button type="button" className="feature-button schedule-small"
      onClick={() => change([...intervals, newInterval()])}><Plus size={15}/> Добавить интервал</button>}
  </div>;
}

export function ScheduleSettings() {
  const { client } = useAuth();
  const repository = useMemo(() => client ? bookingRepository(client) : null, [client]);
  const heading = useId();
  const zonesId = useId();
  const [draft, setDraft] = useState<TeacherSchedule>();
  const [zones, setZones] = useState<string[]>([]);
  const [exceptionDate, setExceptionDate] = useState("");
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!repository) return;
    const controller = new AbortController();
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    setZones([...new Set(["UTC", timezone, ...(Intl.supportedValuesOf?.("timeZone") ?? [])])]);
    setExceptionDate(dateKey(new Date()));
    void repository.schedule(controller.signal).then(value => {
      if (!controller.signal.aborted) {
        setDraft(value ?? { timezone, revision: 0, weekdays: [], exceptions: [] });
        setLoadError(false);
      }
    }).catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [repository, revision]);

  function update(value: TeacherSchedule) {
    setDraft(value);
    setSaved(false);
    setError("");
  }

  return <section className="feature-panel schedule-settings" aria-labelledby={heading}>
    <h2 id={heading}><CalendarClock size={20} aria-hidden="true"/> Моё расписание</h2>
    {loadError && <p role="alert">Не удалось загрузить расписание. <button type="button" className="feature-button"
      onClick={() => { setLoadError(false); setRevision(value => value + 1); }}>Повторить</button></p>}
    {!draft && !loadError && <p role="status">Загружаем расписание…</p>}
    {draft && <form className="feature-form" onSubmit={event => {
      event.preventDefault();
      if (!repository || busy) return;
      if (!scheduleSchema.safeParse(draft).success) {
        setError("Проверьте интервалы. Они должны длиться не менее часа и не пересекаться.");
        return;
      }
      try { new Intl.DateTimeFormat("ru", { timeZone: draft.timezone }); }
      catch { setError("Укажите действительный часовой пояс."); return; }
      setError("");
      setBusy(true);
      void repository.save(draft).then(next => {
        setDraft({ ...draft, revision: next });
        setSaved(true);
      }).catch(reason => setError(bookingError(reason, "Не удалось сохранить расписание.")))
        .finally(() => setBusy(false));
    }}>
      <fieldset disabled={busy} className="schedule-fields">
        <label>Часовой пояс<input required list={zonesId} value={draft.timezone} onChange={event => update({ ...draft, timezone: event.target.value })}/>
          <datalist id={zonesId}>{zones.map(zone => <option key={zone} value={zone}/>)}</datalist>
        </label>
        <div className="schedule-days">
          {days.map((label, index) => {
            const weekday = index + 1;
            const day = draft.weekdays.find(row => row.weekday === weekday);
            const change = (intervals: ScheduleInterval[] | null) => update({ ...draft,
              weekdays: [...draft.weekdays.filter(row => row.weekday !== weekday), ...(intervals?.length ? [{ weekday, intervals }] : [])],
            });
            return <div className="schedule-day" key={weekday}>
              <label className="schedule-check"><input type="checkbox" checked={!!day} onChange={event => change(event.target.checked ? [newInterval()] : null)}/>{label}</label>
              {day && <IntervalEditor intervals={day.intervals} label={label} change={change}/>}
            </div>;
          })}
        </div>
        <div className="schedule-exceptions">
          <h3>Исключения по датам</h3>
          <div className="feature-actions">
            <label>Дата<input type="date" value={exceptionDate} onChange={event => setExceptionDate(event.target.value)}/></label>
            <button type="button" className="feature-button schedule-small" disabled={!exceptionDate || draft.exceptions.length >= 366
              || draft.exceptions.some(row => row.date === exceptionDate)} onClick={() => {
                update({ ...draft, exceptions: [...draft.exceptions, { date: exceptionDate, intervals: [] }]
                  .sort((a, b) => a.date.localeCompare(b.date)) });
              }}><Plus size={15}/> Добавить исключение</button>
          </div>
          {draft.exceptions.map(row => <div className="schedule-day" key={row.date}>
            <div className="schedule-exception-heading">
              <b>{row.date.split("-").reverse().join(".")}{row.intervals.length === 0 ? " · Выходной" : ""}</b>
              <button type="button" className="feature-button icon-button" aria-label={`Удалить исключение ${row.date}`}
                onClick={() => update({ ...draft, exceptions: draft.exceptions.filter(item => item.date !== row.date) })}><Trash2 size={15}/></button>
            </div>
            <IntervalEditor intervals={row.intervals} label={row.date} change={intervals => update({ ...draft,
              exceptions: draft.exceptions.map(item => item.date === row.date ? { ...item, intervals } : item),
            })}/>
          </div>)}
        </div>
      </fieldset>
      {error && <p role="alert">{error} {error.includes("в другом окне") && <button type="button" className="feature-button"
        onClick={() => { setError(""); setDraft(undefined); setRevision(value => value + 1); }}>Загрузить снова</button>}</p>}
      {saved && <p role="status">Расписание сохранено.</p>}
      <div className="feature-actions"><button type="submit" className="feature-button primary-feature-button" disabled={busy}>
        {busy ? "Сохраняем…" : "Сохранить расписание"}
      </button></div>
    </form>}
  </section>;
}
