"use client";

import { ArrowLeft, Check, CheckCheck, Search, Send } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { historyPageSize, mergeMessages, messengerRepository, type ChatMessage, type ChatSummary } from "../lib/messengerRepository";
import { useAuth } from "./AuthState";
import { ChatBookingPanel } from "./ChatBookingPanel";
import { CatalogAvatar } from "./CatalogAvatar";
import { useMessengerInbox } from "./MessengerState";
import { ProductFrame } from "./ProductFrame";
import { SiteLink } from "./SiteLink";

const time = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", year: "numeric" });
const formatTime = (date: string) => time.format(new Date(date));
const formatDay = (date: string) => day.format(new Date(date));

export function MessengerView() {
  const auth = useAuth();
  return <ProductFrame title="Мессенджер" kicker="Общайтесь и договаривайтесь" className="online-messenger-page">
    {auth.mode === "loading" || (auth.mode === "real" && !auth.sessionReady) ? <p role="status">Открываем сообщения…</p>
      : auth.mode === "error" ? <p role="alert">{auth.authError}</p>
      : auth.mode === "demo" ? <p className="feature-panel">Онлайн-переписка доступна в аккаунте SWITCH.</p>
      : !auth.user || !auth.client || auth.recovery ? <SiteLink href="/account" className="feature-button">Войти в аккаунт</SiteLink>
      : <Mailbox key={auth.user.id} client={auth.client} userId={auth.user.id}/>}
  </ProductFrame>;
}

function Mailbox({ client, userId }: { client: SupabaseClient; userId: string }) {
  const inbox = useMessengerInbox();
  const [active, setActive] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const sync = () => setActive(new URLSearchParams(location.search).get("conversation"));
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const chat = inbox.rows.find(row => row.conversation_id === active);
  const search = query.trim().toLocaleLowerCase("ru");
  const shown = inbox.rows.filter(row => (row.display_name + " " + (row.last_body ?? "")).toLocaleLowerCase("ru").includes(search));
  function select(id: string | null) {
    const url = new URL(location.href);
    if (id) url.searchParams.set("conversation", id);
    else url.searchParams.delete("conversation");
    history.pushState(null, "", url);
    setActive(id);
  }

  return <div className={chat ? "messenger-layout conversation-open" : "messenger-layout"}>
    <aside className="feature-panel online-dialogs" aria-label="Диалоги">
      <label className="teachers-search"><Search size={17} aria-hidden="true"/>
        <input aria-label="Поиск диалогов" placeholder="Поиск диалогов" value={query} onChange={event => setQuery(event.target.value)}/>
      </label>
      <div className="online-dialog-list">
        {inbox.error && <p role="alert">Не удалось загрузить диалоги. <button className="feature-button" onClick={inbox.refresh}>Повторить</button></p>}
        {inbox.loading ? <p role="status">Загружаем диалоги…</p>
          : !inbox.error && !shown.length && <p>{search ? "Диалоги не найдены." : "У вас пока нет диалогов."}</p>}
        {shown.map(row => <button type="button" key={row.conversation_id} className="online-dialog" aria-pressed={active === row.conversation_id}
          onClick={() => select(row.conversation_id)}>
          <CatalogAvatar name={row.display_name} path={row.avatar_path}/>
          <span className="dialog-preview"><strong>{row.display_name}</strong><span>{row.last_body ?? "Новый диалог"}</span></span>
          <span className="dialog-meta"><time dateTime={row.last_at}>{formatTime(row.last_at)}</time>
            {row.unread_count > 0 && <b className="message-count" aria-label={`Непрочитанных: ${row.unread_count}`}>{row.unread_count}</b>}
          </span>
        </button>)}
      </div>
    </aside>
    {chat ? <>
      <Conversation key={chat.conversation_id} client={client} chat={chat} userId={userId} back={() => select(null)}/>
      <ChatBookingPanel key={chat.conversation_id} chatId={chat.conversation_id}/>
    </>
      : <section className="feature-panel empty-thread">{active && !inbox.loading && !inbox.error
        ? "Диалог не найден." : "Выберите диалог, чтобы открыть переписку."}</section>}
  </div>;
}

type Pending = { requestId: string; body: string; failed: boolean };

function Conversation({ client, chat, userId, back }: {
  client: SupabaseClient; chat: ChatSummary; userId: string; back: () => void;
}) {
  const repository = useMemo(() => messengerRepository(client), [client]);
  const { refresh, revision: inboxRevision } = useMessengerInbox();
  const chatId = chat.conversation_id;
  const [firstCursor] = useState(() => chat.unread_count ? chat.read_seq : null);
  const [rows, setRows] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  const pinned = useRef(firstCursor === null);
  const preserve = useRef<{ height: number; top: number } | null>(null);
  const lifecycle = useRef<AbortController>(null);
  const seen = useRef(new Set<number>());
  const serverRead = useRef(chat.read_seq);
  const syncMessages = useRef<() => void>(() => {});
  const readInFlight = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let cursor: number | null = null;
    let syncing = false;
    let again = false;
    async function synchronize() {
      if (syncing) { again = true; return; }
      syncing = true;
      try {
        do {
          again = false;
          if (cursor === null) {
            const first = await repository.history(chatId, signal, firstCursor === null ? undefined : { after: firstCursor });
            if (signal.aborted) return;
            setMore(firstCursor === null ? first.length === historyPageSize : firstCursor > 0);
            if (firstCursor !== null && first[0]) setMore(first[0].seq > 1);
            setRows(current => mergeMessages(current, first));
            cursor = first.at(-1)?.seq ?? firstCursor ?? 0;
          }
          for (;;) {
            const page = await repository.history(chatId, signal, { after: cursor });
            if (signal.aborted) return;
            if (page.length) setRows(current => mergeMessages(current, page));
            cursor = page.at(-1)?.seq ?? cursor;
            if (page.length < historyPageSize) break;
          }
          setError(false);
          setLoading(false);
        } while (again && !signal.aborted);
      } catch {
        if (!signal.aborted) { setError(true); setLoading(false); }
      } finally {
        syncing = false;
      }
    }
    syncMessages.current = () => { if (!signal.aborted) void synchronize(); };
    void synchronize();
    return () => {
      controller.abort();
      syncMessages.current = () => {};
    };
  }, [repository, chatId, firstCursor, revision]);

  useEffect(() => syncMessages.current(), [inboxRevision]);

  useLayoutEffect(() => {
    const element = scroll.current;
    if (!element) return;
    if (preserve.current) {
      element.scrollTop = preserve.current.top + element.scrollHeight - preserve.current.height;
      preserve.current = null;
    } else if (pinned.current) element.scrollTop = element.scrollHeight;
  }, [rows, pending]);

  useEffect(() => {
    const element = scroll.current;
    const signal = lifecycle.current?.signal;
    if (!element || !signal || loading) return;
    serverRead.current = Math.max(serverRead.current, chat.read_seq);
    const markVisible = () => {
      if (signal.aborted || document.visibilityState !== "visible" || !document.hasFocus()) return;
      const bounds = element.getBoundingClientRect();
      const rendered = element.querySelectorAll<HTMLElement>("[data-chat-seq]");
      for (const node of rendered) {
        const rect = node.getBoundingClientRect();
        const visible = Math.min(rect.bottom, bounds.bottom) - Math.max(rect.top, bounds.top);
        if (visible >= Math.min(rect.height, bounds.height) * .6) seen.current.add(Number(node.dataset.chatSeq));
      }
      let through = serverRead.current;
      while (seen.current.has(through + 1) || (through < (rows.at(-1)?.seq ?? 0)
        && ownSequences.has(through + 1))) through++;
      if (through <= serverRead.current || readInFlight.current) return;
      readInFlight.current = true;
      void repository.read(chatId, through).then(() => {
        if (signal.aborted) return;
        serverRead.current = through;
        for (const seq of seen.current) if (seq <= through) seen.current.delete(seq);
        refresh();
      }).catch(() => {}).finally(() => { readInFlight.current = false; });
    };
    const ownSequences = new Set(rows.filter(row => row.sender_id === userId).map(row => row.seq));
    element.addEventListener("scroll", markVisible, { passive: true });
    window.addEventListener("focus", markVisible);
    document.addEventListener("visibilitychange", markVisible);
    const retry = window.setInterval(markVisible, 4000);
    markVisible();
    return () => {
      element.removeEventListener("scroll", markVisible);
      window.removeEventListener("focus", markVisible);
      document.removeEventListener("visibilitychange", markVisible);
      clearInterval(retry);
    };
  }, [rows, userId, repository, chatId, chat.read_seq, loading, refresh]);

  async function older() {
    const signal = lifecycle.current?.signal;
    if (!signal || !rows[0] || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await repository.history(chatId, signal, { before: rows[0].seq });
      if (signal.aborted) return;
      if (scroll.current) preserve.current = { height: scroll.current.scrollHeight, top: scroll.current.scrollTop };
      setRows(current => mergeMessages(current, page));
      setMore(page.length === historyPageSize);
      setError(false);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setLoadingOlder(false);
    }
  }

  async function send(item: Pending) {
    const signal = lifecycle.current?.signal;
    if (!signal) return;
    setPending(current => [...current.filter(row => row.requestId !== item.requestId), { ...item, failed: false }]);
    try {
      await repository.send(chatId, item.requestId, item.body);
      if (!signal.aborted) {
        syncMessages.current();
        refresh();
      }
    } catch {
      if (!signal.aborted) setPending(current => current.map(row => row.requestId === item.requestId ? { ...row, failed: true } : row));
    }
  }

  useEffect(() => {
    const confirmed = new Set(rows.filter(row => row.sender_id === userId).map(row => row.request_id));
    setPending(current => current.some(row => confirmed.has(row.requestId))
      ? current.filter(row => !confirmed.has(row.requestId)) : current);
  }, [rows, userId]);

  const confirmed = new Set(rows.filter(row => row.sender_id === userId).map(row => row.request_id));
  return <section className="feature-panel online-thread" aria-label="Переписка">
    <header>
      <button type="button" className="feature-button mobile-chat-back" aria-label="К списку диалогов" onClick={back}><ArrowLeft size={18}/></button>
      <CatalogAvatar name={chat.display_name} path={chat.avatar_path}/>
      <h2>{chat.display_name}</h2>
    </header>
    <div className="online-bubbles" ref={scroll} onScroll={event => {
      const target = event.currentTarget;
      pinned.current = target.scrollHeight - target.scrollTop - target.clientHeight < 45;
    }}>
      {loading && <p role="status">Загружаем переписку…</p>}
      {error && <p role="alert">Не удалось загрузить сообщения. <button className="feature-button" onClick={() => setRevision(value => value + 1)}>Повторить</button></p>}
      {more && <button type="button" className="feature-button older-messages" disabled={loadingOlder} onClick={() => void older()}>
        {loadingOlder ? "Загрузка…" : "Загрузить предыдущие"}
      </button>}
      {!loading && !error && !rows.length && !pending.length && <p>Здесь появятся ваши сообщения.</p>}
      {rows.map((row, index) => {
        const own = row.sender_id === userId;
        const date = formatDay(row.created_at);
        const read = row.seq <= chat.peer_read_seq;
        return <div key={row.id}>
          {(index === 0 || date !== formatDay(rows[index - 1].created_at)) && <p className="message-date">{date}</p>}
          <div data-chat-seq={row.seq} className={own ? "online-bubble own-message" : "online-bubble"}>
            <p>{row.body}</p>
            <small><time dateTime={row.created_at}>{formatTime(row.created_at)}</time>
              {own && (read ? <CheckCheck size={15} aria-label="Прочитано"/> : <Check size={15} aria-label="Отправлено"/>)}
            </small>
          </div>
        </div>;
      })}
      {pending.filter(row => !confirmed.has(row.requestId)).map(row => <div className="online-bubble own-message" key={row.requestId}>
        <p>{row.body}</p>
        {row.failed ? <small role="alert">Не отправлено <button type="button" onClick={() => void send(row)}>Повторить</button></small>
          : <small role="status">Отправляем…</small>}
      </div>)}
    </div>
    <form className="online-composer" onSubmit={event => {
      event.preventDefault();
      const body = draft.trim();
      if (!body || body.length > 4000) return;
      setDraft("");
      void send({ body, failed: false, requestId: crypto.randomUUID() });
    }}>
      <textarea aria-label="Сообщение" placeholder="Напишите сообщение" rows={2} maxLength={4000} value={draft}
        onChange={event => setDraft(event.target.value)}/>
      <button className="feature-button primary-feature-button" aria-label="Отправить" disabled={!draft.trim()}><Send size={18}/></button>
    </form>
  </section>;
}
