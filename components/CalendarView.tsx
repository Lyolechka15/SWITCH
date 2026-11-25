"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  addDays, addMonths, bookingCalendarEntries, calendarEntries, calendarEventSchema, calendarStore, dateKey,
  minutesOf, monthDays, placeDayEvents, timeOf, weekStart,
  type CalendarEvent, type ScheduledLesson,
} from "../data/calendar";
import { bookingStatusLabel } from "../lib/bookingRepository";
import { BookingDetails, formatBookingTime } from "./BookingDetails";
import { useBookings } from "./useBookings";
import { ProductFrame } from "./ProductFrame";
import { useLocalRecord } from "./useLocalRecord";

const views = { day: "День", week: "Неделя", month: "Месяц" };
type View = keyof typeof views;
const hours = Array.from({ length: 24 }, (_, index) => index);
const hourHeight = 52;
const labelDay = new Intl.DateTimeFormat("ru", { weekday: "short", day: "numeric", month: "short" });
const fullDay = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", year: "numeric" });
const monthLabel = new Intl.DateTimeFormat("ru", { month: "long", year: "numeric" });
const noLessons: readonly ScheduledLesson[] = [];

export function CalendarView({ lessons = noLessons }: { lessons?: readonly ScheduledLesson[] }) {
  const [selected, setSelected] = useState<Date | null>(null);
  const [today, setToday] = useState<Date | null>(null);
  const [view, setView] = useState<View>("week");
  const { value: personal, ready, save } = useLocalRecord(calendarStore);
  const [draft, setDraft] = useState<CalendarEvent | null>(null);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const bookings = useBookings();
  const [bookingId, setBookingId] = useState<string | null>(null);
  const bookingDialog = useRef<HTMLDialogElement>(null);
  const currentBooking = bookings.rows.find(row => row.id === bookingId);
  const timeline = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const now = new Date();
    setToday(now);
    setSelected(now);
    setBookingId(new URLSearchParams(location.search).get("booking"));
  }, []);
  useEffect(() => {
    const modal = bookingDialog.current;
    if (currentBooking && modal && !modal.open) modal.showModal();
  }, [currentBooking?.id]);
  useEffect(() => {
    if (timeline.current) timeline.current.scrollTop = hourHeight * 8;
  }, [selected, view]);

  function openEvent(event: CalendarEvent) {
    setError("");
    setDraft(event);
    dialog.current?.showModal();
  }

  function saveEvent() {
    if (!draft) return;
    const parsed = calendarEventSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0].path.length ? "Укажите название, время и длительность от 15 минут." : parsed.error.issues[0].message);
      return;
    }
    const next = personal.some(event => event.id === draft.id)
      ? personal.map(event => event.id === draft.id ? parsed.data : event)
      : [...personal, parsed.data];
    persist(next);
  }

  function persist(events: CalendarEvent[]) {
    try {
      save(events);
      dialog.current?.close();
    } catch {
      setError("Не удалось сохранить событие в браузере.");
    }
  }

  const week = selected ? Array.from({ length: 7 }, (_, index) => addDays(weekStart(selected), index)) : [];
  const days = selected && view === "day" ? [selected] : week;
  const entries = calendarEntries(personal, [...lessons, ...bookingCalendarEntries(bookings.rows)]);
  const upcoming = bookings.rows.filter(row => (row.status === "confirmed" || row.status === "pending")
    && Date.parse(row.ends_at) > Date.now());
  const label = selected && (view === "month" ? monthLabel.format(selected) : view === "day"
    ? fullDay.format(selected) : `${labelDay.format(week[0])} — ${labelDay.format(week[6])}`);

  return (
    <ProductFrame title="Календарь" kicker="Ваше время" className="switch-calendar">
      <p className="local-note">Личные занятия и заметки сохраняются в этом браузере.</p>
      {bookings.repository && <section className="feature-panel upcoming-bookings">
        <h2>Ближайшие занятия</h2>
        {bookings.error ? <p role="alert">Не удалось загрузить занятия. <button type="button" className="feature-button schedule-small"
          onClick={bookings.refresh}>Повторить</button></p>
          : bookings.loading ? <p role="status">Загружаем занятия…</p>
          : !upcoming.length ? <p>Ближайших занятий пока нет.</p>
          : <div className="upcoming-booking-list">{upcoming.slice(0, 5).map(row => <button className="feature-button"
            type="button" key={row.id} onClick={() => setBookingId(row.id)}>
            <strong>{row.skill_title}</strong><span>{formatBookingTime(row.starts_at)}</span>
            <span className="booking-status">{bookingStatusLabel(row)}</span>
          </button>)}</div>}
        {bookingId && !currentBooking && !bookings.loading && !bookings.error && <p role="status">Занятие не найдено.</p>}
      </section>}
      <div className="feature-controls">
        <div className="tabs feature-tabs" role="group" aria-label="Режим календаря">
          {Object.entries(views).map(([key, text]) => (
            <button key={key} type="button" aria-pressed={view === key} className={view === key ? "active" : ""}
              onClick={() => setView(key as View)}>{text}</button>
          ))}
        </div>
        <button className="feature-button" type="button" onClick={() => {
          const now = new Date();
          setToday(now);
          setSelected(now);
        }}>Сегодня</button>
      </div>

      {!selected || !today ? <p role="status">Открываем календарь…</p> : (
        <section className="feature-panel calendar-panel">
          <header className="calendar-period">
            <button type="button" className="feature-button icon-button" aria-label="Предыдущий период"
              onClick={() => setSelected(view === "month" ? addMonths(selected, -1) : addDays(selected, view === "week" ? -7 : -1))}><ChevronLeft size={20}/></button>
            <h2 aria-live="polite">{label}</h2>
            <button type="button" className="feature-button icon-button" aria-label="Следующий период"
              onClick={() => setSelected(view === "month" ? addMonths(selected, 1) : addDays(selected, view === "week" ? 7 : 1))}><ChevronRight size={20}/></button>
          </header>
          {view === "month" ? (
            <div className="calendar-month">
              {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map(day => <span key={day}>{day}</span>)}
              {monthDays(selected).map(day => {
                const key = dateKey(day);
                const online = entries.filter(event => event.date === key && event.source === "conversation"
                  && bookings.rows.some(row => row.id === event.id));
                return <div key={key} className="calendar-month-cell">
                  <button type="button" aria-label={fullDay.format(day)}
                    aria-current={key === dateKey(today) ? "date" : undefined} aria-pressed={key === dateKey(selected)}
                    className={day.getMonth() === selected.getMonth() ? "" : "other-month"}
                    onClick={() => { setSelected(day); setView("day"); }}>{day.getDate()}</button>
                  {online.slice(0, 2).map(event => <button key={event.id} type="button" className="calendar-month-lesson"
                    title={event.title} onClick={() => setBookingId(event.id)}>{timeOf(event.start)} · {event.title}</button>)}
                  {online.length > 2 && <button type="button" className="calendar-month-lesson" onClick={() => { setSelected(day); setView("day"); }}>
                    Ещё {online.length - 2}
                  </button>}
                </div>;
              })}
            </div>
          ) : (
            <div className={`timeline-scroll timeline-${view}`} ref={timeline}>
              <div className="timeline-header">
                <span aria-hidden="true"/>
                {days.map(day => <button key={dateKey(day)} type="button" aria-current={dateKey(day) === dateKey(today) ? "date" : undefined}
                  onClick={() => { setSelected(day); setView("day"); }}>{labelDay.format(day)}</button>)}
              </div>
              <div className="timeline-body">
                <div className="timeline-hours" aria-hidden="true">
                  {hours.map(hour => <span key={hour}>{timeOf(hour * 60)}</span>)}
                </div>
                {days.map(day => (
                  <div className="timeline-day" key={dateKey(day)}>
                    {hours.map(hour => <button key={hour} className="timeline-slot" type="button" disabled={!ready}
                      aria-label={`Добавить событие, ${labelDay.format(day)}, ${timeOf(hour * 60)}`}
                      onClick={() => openEvent({ id: crypto.randomUUID(), date: dateKey(day), kind: "lesson", title: "", start: hour * 60, duration: 60 })}><Plus size={16}/></button>)}
                    {placeDayEvents(entries.filter(event => event.date === dateKey(day))).map(({ event, lane, lanes }) => {
                      const style = {
                        top: event.start / 60 * hourHeight,
                        height: event.duration / 60 * hourHeight,
                        left: `calc(${lane / lanes * 100}% + 2px)`,
                        width: `calc(${100 / lanes}% - 4px)`,
                      };
                      const text = `${timeOf(event.start)} · ${event.title}`;
                      return event.source === "personal"
                        ? <button key={event.id} type="button" className={`timeline-event event-${event.kind}`} style={style}
                          aria-label={`Редактировать ${text}`} title={text} onClick={() => openEvent(event)}>{text}</button>
                        : bookings.rows.some(row => row.id === event.id)
                          ? <button key={event.id} type="button" className="timeline-event event-lesson" style={style}
                            title={text} onClick={() => setBookingId(event.id)}>{text}</button>
                          : <div key={event.id} className="timeline-event event-lesson" style={style} title={text}>{text}</div>;
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <dialog ref={bookingDialog} className="feature-panel event-editor booking-dialog" aria-labelledby="booking-title" onClose={() => setBookingId(null)}>
        {currentBooking && <BookingDetails key={currentBooking.id} booking={currentBooking} state={bookings}/>}
        <form method="dialog"><button type="submit" className="feature-button">Закрыть</button></form>
      </dialog>

      <dialog ref={dialog} className="feature-panel event-editor" aria-labelledby="event-title" onClose={() => setDraft(null)}>
        {draft && <form className="feature-form" onSubmit={event => { event.preventDefault(); saveEvent(); }}>
          <h2 id="event-title">{personal.some(event => event.id === draft.id) ? "Редактировать событие" : "Добавить событие"}</h2>
          <p className="local-note">{draft.date.split("-").reverse().join(".")}</p>
          <label>Тип события<select value={draft.kind} onChange={event => setDraft({ ...draft, kind: event.target.value as CalendarEvent["kind"] })}>
            <option value="lesson">Личное занятие</option><option value="note">Личная заметка</option>
          </select></label>
          <label>Название<input autoFocus required maxLength={100} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })}/></label>
          <div className="form-columns">
            <label>Начало<input type="time" required value={Number.isFinite(draft.start) ? timeOf(draft.start) : ""}
              onChange={event => setDraft({ ...draft, start: event.target.value ? minutesOf(event.target.value) : NaN })}/></label>
            <label>Длительность, мин<input type="number" required min={15} max={1440}
              value={Number.isFinite(draft.duration) ? draft.duration : ""} onChange={event => setDraft({ ...draft, duration: event.target.valueAsNumber })}/></label>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="feature-actions">
            <button type="submit" className="feature-button primary-feature-button">Сохранить</button>
            <button type="button" className="feature-button" onClick={() => dialog.current?.close()}>Отмена</button>
            {personal.some(event => event.id === draft.id) && <button type="button" className="feature-button delete-button"
              onClick={() => persist(personal.filter(event => event.id !== draft.id))}>Удалить</button>}
          </div>
        </form>}
      </dialog>
    </ProductFrame>
  );
}
