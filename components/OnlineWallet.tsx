"use client";

import { ArrowRight, Clock3, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatHours, walletFilters, walletRepository, type HourOperation, type WalletFilter } from "../lib/walletRepository";
import { ReserveExplanation, WalletMonetization } from "./WalletMonetization";
import { useMessengerInbox } from "./MessengerState";

const descriptions = { welcome: "Приветственный бонус", reserve: "Зарезервировано", refund: "Возврат резерва",
  spent: "Оплата занятия", earned: "Начислено за занятие", purchase: "Покупка SWITCH Hours", ad_reward: "Еженедельный рекламный бонус" };
const date = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", year: "numeric" });

function Operations({ items }: { items: HourOperation[] }) {
  if (!items.length) return <p>Операций пока нет.</p>;
  return <ul className="operation-list wallet-operations">{items.map(item => {
    const credit = ["welcome", "refund", "earned", "purchase", "ad_reward"].includes(item.kind);
    const tone = item.kind === "reserve" ? "" : credit ? "earned" : "spent";
    return <li key={item.id} className="operation">
      <span className={`operation-icon ${tone}`} aria-hidden="true"><Clock3 size={18}/></span>
      <div className="operation-description">
        <h3>{descriptions[item.kind]}</h3>
        <p><time dateTime={item.created_at}>{date.format(new Date(item.created_at))}</time>
          {item.lesson_title && <> · {item.lesson_title}</>}</p>
      </div>
      <b className={tone}>{item.kind === "reserve" ? "" : credit ? "+" : "−"}{formatHours(item.minutes)} SWITCH {item.minutes === 60 ? "Hour" : "Hours"}</b>
    </li>;
  })}</ul>;
}

export function OnlineWallet({ client }: { client: SupabaseClient }) {
  const { wallet, walletError, walletRevision, refreshWallet } = useMessengerInbox();
  const repository = useMemo(() => walletRepository(client), [client]);
  const [recent, setRecent] = useState<HourOperation[]>([]);
  const [history, setHistory] = useState<HourOperation[]>([]);
  const [failed, setFailed] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [filter, setFilter] = useState<WalletFilter>("all");
  const [opened, setOpened] = useState(false);
  const [pages, setPages] = useState(1);
  const [more, setMore] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void repository.history("all", controller.signal, 0, 3).then(rows => {
      if (!controller.signal.aborted) { setRecent(rows); setFailed(false); }
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [repository, walletRevision]);

  useEffect(() => {
    if (!opened) return;
    const controller = new AbortController();
    async function load() {
      const results: HourOperation[] = [];
      for (let page = 0; page < pages; page++) {
        const rows = await repository.history(filter, controller.signal, page * 30, 30);
        results.push(...rows);
        if (rows.length < 30) break;
      }
      if (!controller.signal.aborted) {
        setHistory([...new Map(results.map(row => [row.id, row])).values()]);
        setMore(results.length === pages * 30);
        setHistoryError(false);
      }
    }
    void load().catch(() => { if (!controller.signal.aborted) setHistoryError(true); });
    return () => controller.abort();
  }, [repository, filter, walletRevision, opened, pages]);

  return <>
    <div className="wallet-grid">
      <section className="wallet-hero wallet-balance" aria-label="Доступный баланс">
        <p className="wallet-balance-heading">Ваш доступный баланс</p>
        {walletError ? <p role="alert">Не удалось загрузить баланс. <button className="feature-button" onClick={refreshWallet}>Повторить</button></p>
          : <div className="wallet-balance-summary"><strong>{formatHours(wallet?.available_minutes)}</strong><span>SWITCH Hours</span></div>}
        <div className="wallet-totals">
          <div><span>В резерве <ReserveExplanation/></span><b>{formatHours(wallet?.reserved_minutes)}</b></div>
          <div><span>Заработано преподаванием</span><b>{formatHours(wallet?.earned_minutes)}</b></div>
        </div>
        <WalletMonetization client={client}/>
      </section>
      <section className="feature-panel wallet-history">
        <h2>История операций</h2>
        {failed ? <p role="alert">Не удалось загрузить операции. <button className="feature-button" onClick={refreshWallet}>Повторить</button></p>
          : <Operations items={recent}/>}
        <button type="button" className="feature-button wallet-history-link" aria-haspopup="dialog"
          onClick={() => { setOpened(true); dialog.current?.showModal(); }}>Смотреть все <ArrowRight size={17}/></button>
      </section>
    </div>
    <dialog className="feature-panel wallet-dialog" ref={dialog} aria-labelledby="wallet-history-title" onClose={() => setOpened(false)}>
      <header><h2 id="wallet-history-title">История операций</h2><form method="dialog"><button className="feature-button icon-button"
        aria-label="Закрыть историю"><X size={20}/></button></form></header>
      <div className="wallet-filters" role="group" aria-label="Тип операции">
        {Object.entries(walletFilters).map(([key, label]) => <button key={key} className="feature-button" type="button"
          aria-pressed={key === filter} onClick={() => {
            if (key === filter) return;
            setFilter(key as WalletFilter); setPages(1); setHistory([]); setMore(false);
          }}>{label}</button>)}
      </div>
      {historyError ? <p role="alert">Не удалось загрузить операции. <button className="feature-button" onClick={refreshWallet}>Повторить</button></p>
        : <Operations items={history}/>}
      {more && <button className="feature-button" onClick={() => setPages(value => value + 1)}>Показать ещё</button>}
    </dialog>
  </>;
}
