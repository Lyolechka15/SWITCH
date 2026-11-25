"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, dateKey } from "../data/calendar";
import { bookingError, bookingStatusLabel, type BookingOptions } from "../lib/bookingRepository";
import { BookingActions, formatBookingTime } from "./BookingDetails";
import { formatHours } from "../lib/walletRepository";
import { useMessengerInbox } from "./MessengerState";
import { useBookings } from "./useBookings";

const clock = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit", timeZoneName: "short" });

export function ChatBookingPanel({ chatId }: { chatId: string }) {
  const state = useBookings(chatId);
  const { wallet, walletError, refreshWallet } = useMessengerInbox();
  const insufficient = wallet !== undefined && wallet.available_minutes < 60;
  const { repository, revision } = state;
  const [date, setDate] = useState("");
  const [today, setToday] = useState("");
  const [lastDate, setLastDate] = useState("");
  const [skill, setSkill] = useState("");
  const [start, setStart] = useState("");
  const [options, setOptions] = useState<BookingOptions>();
  const [busy, setBusy] = useState(false);
  const [optionsError, setOptionsError] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const request = useRef<{ skill: string; start: string; id: string }>(null);

  useEffect(() => {
    const now = new Date();
    const day = dateKey(now);
    setToday(day);
    setDate(day);
    setLastDate(dateKey(addDays(now, 60)));
  }, []);

  useEffect(() => {
    if (!repository || !date || date < today || date > lastDate) return;
    const controller = new AbortController();
    void repository.options(chatId, date, Intl.DateTimeFormat().resolvedOptions().timeZone, controller.signal).then(value => {
      if (!controller.signal.aborted) {
        setOptions(value);
        setOptionsError(false);
        setSkill(selected => value.skills.some(row => row.id === selected) ? selected : value.skills[0]?.id ?? "");
        setStart(selected => value.slots.includes(selected) ? selected : "");
      }
    }).catch(() => { if (!controller.signal.aborted) setOptionsError(true); });
    return () => controller.abort();
  }, [repository, chatId, date, today, lastDate, revision]);

  const now = Date.now();
  const active = state.rows.filter(row => row.status === "pending" || row.status === "confirmed");
  const history = state.rows.filter(row => ["declined", "cancelled", "completed"].includes(row.status)).slice(-5).reverse();
  const next = active.find(row => Date.parse(row.ends_at) > now);
  const otherActive = active.filter(row => row.id !== next?.id);

  return <aside className="feature-panel chat-booking-panel" aria-label="Запись на занятие">
    <section>
      <h2>Ближайшее занятие</h2>
      {state.error ? <p role="alert">Не удалось загрузить занятия. <button className="feature-button schedule-small" type="button"
        onClick={state.refresh}>Повторить</button></p>
        : state.loading ? <p role="status">Загружаем занятия…</p>
        : next ? <div className="booking-summary">
          <strong>{next.skill_title}</strong>
          <time dateTime={next.starts_at}>{formatBookingTime(next.starts_at)}</time>
          <span className="booking-status">{bookingStatusLabel(next)}</span>
          <BookingActions key={next.id} booking={next} state={state}/>
        </div> : <p>Ближайших занятий пока нет.</p>}
      {otherActive.length > 0 && <details className="other-bookings">
        <summary>Другие заявки и занятия ({otherActive.length})</summary>
        {otherActive.map(row => <div className="booking-summary" key={row.id}>
          <strong>{row.skill_title}</strong>
          <time dateTime={row.starts_at}>{formatBookingTime(row.starts_at)}</time>
          <span className="booking-status">{bookingStatusLabel(row)}</span>
          <BookingActions booking={row} state={state}/>
        </div>)}
      </details>}
      {history.length > 0 && <details className="other-bookings">
        <summary>Последние записи</summary>
        {history.map(row => <div className="booking-summary" key={row.id}>
          <strong>{row.skill_title}</strong>
          <time dateTime={row.starts_at}>{formatBookingTime(row.starts_at)}</time>
          <span className="booking-status">{bookingStatusLabel(row)}</span>
        </div>)}
      </details>}
    </section>
    <section>
      <h2>Свободное время</h2>
      <form className="feature-form" onSubmit={async event => {
        event.preventDefault();
        if (!repository || !wallet || walletError || busy || insufficient || !Date.parse(start) || !options?.slots.includes(start) || !skill) return;
        const current = request.current?.start === start && request.current?.skill === skill ? request.current
          : { skill, start, id: crypto.randomUUID() };
        request.current = current;
        setBusy(true);
        setError("");
        setSent(false);
        try {
          await repository.request(chatId, skill, start, current.id);
          setSent(true);
          setStart("");
        } catch (reason) {
          setError(bookingError(reason, "Не удалось отправить заявку. Попробуйте снова."));
        } finally {
          state.refresh();
          refreshWallet();
          setBusy(false);
        }
      }}>
        <label>Дата<input type="date" min={today} max={lastDate} required value={date} onChange={event => {
          setDate(event.target.value);
          setStart("");
          setOptions(undefined);
          setOptionsError(false);
          setError("");
          setSent(false);
        }}/></label>
        {optionsError ? <p role="alert">Не удалось загрузить свободное время. <button type="button" className="feature-button schedule-small"
          onClick={state.refresh}>Повторить</button></p>
          : !date || date < today || date > lastDate ? <p>Выберите дату в пределах 60 дней.</p>
          : !options ? <p role="status">Загружаем свободное время…</p>
          : !options.skills.length ? <p>У собеседника пока нет навыков для записи.</p>
          : <>
            <label>Навык<select aria-label="Навык" value={skill} onChange={event => { setSkill(event.target.value); setSent(false); }}>
              {options.skills.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
            </select></label>
            {!options.slots.length ? <p>На эту дату свободного времени нет.</p>
              : <><label>Время<select aria-label="Время" required value={start} onChange={event => { setStart(event.target.value); setSent(false); }}>
                <option value="">Выберите время</option>
                {options.slots.map(slot => <option key={slot} value={slot}>{clock.format(new Date(slot))}</option>)}
              </select></label>
              <p className="booking-cost">Стоимость · 1 SWITCH Hour<br/>Доступно · {formatHours(wallet?.available_minutes)} SWITCH Hours</p>
              {walletError && <p role="alert">Не удалось загрузить баланс.{" "}
                <button type="button" className="feature-button schedule-small" onClick={refreshWallet}>Повторить</button></p>}
              {insufficient && !walletError && <p role="status">Недостаточно SWITCH Hours для записи.</p>}
              <button type="submit" className="feature-button primary-feature-button schedule-small" disabled={!skill || !start || !wallet || walletError || busy || insufficient}>
                {busy ? "Отправляем…" : "Отправить заявку"}
              </button></>}
          </>}
        {sent && <p role="status">Заявка отправлена.</p>}
        {error && <p role="alert">{error}</p>}
      </form>
    </section>
  </aside>;
}
