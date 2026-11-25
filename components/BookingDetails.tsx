"use client";

import { useState } from "react";
import { bookingActions, bookingError, bookingStatusLabel, type Booking, type BookingAction } from "../lib/bookingRepository";
import { useMessengerInbox } from "./MessengerState";
import { CatalogAvatar } from "./CatalogAvatar";
import { SiteLink } from "./SiteLink";
import type { useBookings } from "./useBookings";

const actionLabels: Record<BookingAction, string> = {
  confirmed: "Подтвердить", declined: "Отклонить", cancelled: "Отменить занятие", delivered: "Подтвердить проведение занятия",
};
const fullTime = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

const detailTime = new Intl.DateTimeFormat("ru", {
  day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
});

export const formatBookingTime = (start: string) => fullTime.format(new Date(start));

export function BookingActions({ booking, state }: { booking: Booking; state: ReturnType<typeof useBookings> }) {
  const { refreshWallet } = useMessengerInbox();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const actions = bookingActions(booking);
  if (!actions.length && !error) return null;
  return <>
    <div className="feature-actions booking-actions">
      {actions.map(status => <button type="button" key={status} disabled={busy} className={status === "confirmed"
        ? "feature-button primary-feature-button" : "feature-button"} onClick={async () => {
          if (busy || !state.repository) return;
          setBusy(true);
          setError("");
          try { await state.repository.status(booking.id, status); }
          catch (reason) { setError(bookingError(reason, "Не удалось изменить статус занятия.")); }
          finally { state.refresh(); refreshWallet(); setBusy(false); }
        }}>{actionLabels[status]}</button>)}
    </div>
    {error && <p role="alert">{error}</p>}
  </>;
}

export function BookingDetails({ booking, state }: { booking: Booking; state: ReturnType<typeof useBookings> }) {
  const duration = (Date.parse(booking.ends_at) - Date.parse(booking.starts_at)) / 60_000;
  return <>
    <h2 id="booking-title">{booking.skill_title}</h2>
    <div className="booking-person">
      <CatalogAvatar name={booking.peer_name} path={booking.avatar_path}/>
      <div><strong>{booking.peer_name}</strong><p>{booking.role === "teacher" ? "Вы — преподаватель" : "Вы — ученик"}</p></div>
    </div>
    <dl className="booking-detail-list">
      <div><dt>Дата и время</dt><dd>{detailTime.format(new Date(booking.starts_at))}</dd></div>
      <div><dt>Длительность</dt><dd>{duration} мин</dd></div>
      <div><dt>Статус</dt><dd>{bookingStatusLabel(booking)}</dd></div>
    </dl>
    <BookingActions booking={booking} state={state}/>
    <SiteLink href={`/messages?conversation=${booking.conversation_id}`} className="feature-button">Перейти в диалог</SiteLink>
  </>;
}
