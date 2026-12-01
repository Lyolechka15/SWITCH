"use client";

import { Bell, BookOpen, CalendarCheck, CalendarClock, CalendarPlus, CalendarX, Clock3, MessageCircle, Star, Wallet } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notificationHref, notificationRepository, type Notification } from "../lib/notificationRepository";
import { useAuth } from "./AuthState";
import { useMessengerInbox } from "./MessengerState";
import { siteHref } from "./siteRoutes";

const icons = {
  new_message: MessageCircle,
  booking_created: CalendarPlus,
  booking_confirmed: CalendarCheck,
  booking_cancelled: CalendarX,
  booking_declined: CalendarX,
  booking_completed: CalendarCheck,
  lesson_reminder: CalendarClock,
  hours_credited: Wallet,
  hours_welcome: Wallet,
  hours_purchase: Wallet,
  hours_ad_reward: Wallet,
  hours_returned: Wallet,
  lesson_confirmation_required: CalendarClock,
  lesson_confirmation_24h: CalendarClock,
  lesson_confirmation_48h: CalendarClock,
  lesson_under_review: CalendarClock,
  lesson_review_resolved: CalendarCheck,
  homework_assigned: BookOpen,
  homework_submitted: BookOpen,
  homework_reviewed: BookOpen,
  homework_revision: BookOpen,
  hours_debited: Clock3,
  review_received: Star,
  system: Bell,
  unknown: Bell,
} satisfies Record<Notification["event_type"], typeof Bell>;
const date = new Intl.DateTimeFormat("ru", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const pageSize = 30;

export function NotificationCenter() {
  const { client, user, sessionReady, recovery } = useAuth();
  return <NotificationPopover key={user?.id ?? "guest"} client={user && sessionReady && !recovery ? client : null}/>;
}

function NotificationPopover({ client }: { client: SupabaseClient | null }) {
  const { notificationRevision } = useMessengerInbox();
  const repository = useMemo(() => client ? notificationRepository(client) : null, [client]);
  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(true);
  const [limit, setLimit] = useState(pageSize);
  const [count, setCount] = useState(0);
  const [rows, setRows] = useState<Notification[]>();
  const [failed, setFailed] = useState(false);
  const [actionError, setActionError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const panelId = useId();
  const titleId = useId();

  useEffect(() => {
    if (!repository) return;
    const controller = new AbortController();
    void repository.unread(controller.signal).then(value => {
      if (!controller.signal.aborted) setCount(value);
    }).catch(() => {});
    return () => controller.abort();
  }, [repository, notificationRevision, revision, open]);

  useEffect(() => {
    if (!repository || !open) return;
    const controller = new AbortController();
    void repository.list(unreadOnly, limit + 1, controller.signal).then(items => {
      if (!controller.signal.aborted) { setRows(items); setFailed(false); }
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [repository, open, unreadOnly, limit, notificationRevision, revision]);

  useEffect(() => {
    if (!open) return;
    heading.current?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      bell.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function mark(id?: string, href?: string) {
    if (!repository || busy) return;
    setBusy(true);
    setActionError(false);
    try {
      await repository.markRead(id);
      if (href) {
        window.location.assign(href);
        return;
      }
      setRevision(value => value + 1);
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  }

  function selectFilter(unread: boolean) {
    if (unread === unreadOnly) return;
    setFailed(false);
    setRows(undefined);
    setLimit(pageSize);
    setUnreadOnly(unread);
  }

  function follow(event: MouseEvent<HTMLAnchorElement>, item: Notification) {
    if (item.read_at || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    void mark(item.id, event.currentTarget.href);
  }

  return <div className="notification-center" ref={root}>
    <button type="button" ref={bell} className="bell message-bell" aria-expanded={open} aria-controls={open ? panelId : undefined}
      aria-label={`Уведомления. Непрочитанных: ${count}`} onClick={() => {
        if (!open) {
          setUnreadOnly(true);
          setLimit(pageSize);
          setRows(undefined);
          setFailed(false);
        }
        setOpen(!open);
      }}>
      <Bell size={18} aria-hidden="true"/>{count > 0 && <b className="message-count" aria-hidden="true">{count > 99 ? "99+" : count}</b>}
    </button>
    {open && <section className="notification-panel" id={panelId} aria-labelledby={titleId}>
      <div className="notification-heading">
        <h2 ref={heading} tabIndex={-1} id={titleId}>Уведомления</h2>
        <button type="button" className="feature-button notification-read-all" disabled={!count || busy}
          onClick={() => void mark()}>Прочитать все</button>
      </div>
      <div className="notification-filters" role="group" aria-label="Фильтр уведомлений">
        <button type="button" aria-pressed={unreadOnly} onClick={() => selectFilter(true)}>Непрочитанные</button>
        <button type="button" aria-pressed={!unreadOnly} onClick={() => selectFilter(false)}>Все</button>
      </div>
      {actionError && <p className="notification-status" role="alert">Не удалось отметить уведомление. Повторите попытку.</p>}
      <div className="notification-feed">
        {failed ? <p className="notification-status" role="alert">Не удалось загрузить уведомления.{" "}
          <button type="button" className="feature-button" onClick={() => {
            setFailed(false);
            setRevision(value => value + 1);
          }}>Повторить</button></p>
          : repository && !rows ? <p className="notification-status" role="status">Загружаем уведомления…</p>
          : !rows?.length ? <p className="notification-status">{unreadOnly ? "Нет непрочитанных уведомлений" : "У вас пока нет уведомлений"}</p>
          : <ul>{rows.slice(0, limit).map(item => {
            const Icon = icons[item.event_type];
            const href = notificationHref(item);
            const content = <>
              <span className="notification-icon"><Icon size={18} aria-hidden="true"/></span>
              <span className="notification-copy">
                <strong>{item.title}</strong>
                {item.body && <span>{item.body}</span>}
                <time dateTime={item.created_at}>{date.format(new Date(item.created_at))}</time>
              </span>
              {!item.read_at && <span className="notification-dot"><span className="notification-visually-hidden">Непрочитанное</span></span>}
            </>;
            const className = item.read_at ? "notification-item" : "notification-item notification-unread";
            return <li key={item.id}>{href
              ? <a className={className} href={siteHref(href, import.meta.env.BASE_URL)} onClick={event => follow(event, item)}>{content}</a>
              : item.read_at ? <div className={className}>{content}</div>
              : <button type="button" className={className} disabled={busy} onClick={() => void mark(item.id)}>{content}</button>}</li>;
          })}</ul>}
        {rows && rows.length > limit && !failed && <button type="button" className="feature-button notification-more"
          onClick={() => setLimit(value => value + pageSize)}>Показать ещё</button>}
      </div>
    </section>}
  </div>;
}
