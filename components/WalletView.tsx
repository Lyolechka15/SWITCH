"use client";

import { ArrowRight, Clock3, X } from "lucide-react";
import { useRef } from "react";
import { demoBalance } from "../data/members";
import { useAuth } from "./AuthState";
import { OnlineWallet } from "./OnlineWallet";
import { SiteLink } from "./SiteLink";
import { ProductFrame } from "./ProductFrame";

const operations = [
  ["+1.0", "Проведено занятие Python", "Сегодня", "earned"],
  ["−1.5", "Занятие по английскому языку", "18 сентября", "spent"],
  ["+8", "Награда за 1 место в рейтинге месяца", "1 сентября", "earned"],
  ["+1.0", "Проведено занятие C", "29 августа", "earned"],
] as const;

function OperationList({ limit = operations.length }: { limit?: number }) {
  return <ul className="operation-list wallet-operations">
    {operations.slice(0, limit).map(([amount, title, date, direction]) => (
      <li key={title} className="operation">
        <span className={`operation-icon ${direction}`} aria-hidden="true"><Clock3 size={18}/></span>
        <div className="operation-description">
          <h3>{title}</h3>
          <p>{date} · {direction === "earned" ? "Получено" : "Списано"}</p>
        </div>
        <b className={direction}>{amount} SWITCH {amount === "+1.0" ? "Hour" : "Hours"}</b>
      </li>
    ))}
  </ul>;
}

export function WalletView() {
  const auth = useAuth();
  if (auth.mode === "demo") return <DemoWallet/>;
  return <ProductFrame title="SWITCH Hours" kicker="Время — главная валюта" className="wallet-page">
    {auth.mode === "error" ? <p role="alert">{auth.authError}</p>
      : !auth.sessionReady || auth.mode === "loading" ? <p role="status">Открываем кошелёк…</p>
      : auth.client && auth.user && !auth.recovery ? <OnlineWallet key={auth.user.id} client={auth.client}/>
        : <SiteLink href="/account" className="feature-button">Войти в аккаунт</SiteLink>}
  </ProductFrame>;
}

function DemoWallet() {
  const history = useRef<HTMLDialogElement>(null);

  return <ProductFrame title="SWITCH Hours" kicker="Время — главная валюта" className="wallet-page">
    <div className="wallet-grid">
      <section className="wallet-hero wallet-balance" aria-label="Текущий баланс">
        <p className="wallet-balance-heading">Ваш доступный баланс</p>
        <div className="wallet-balance-summary">
          <strong>{demoBalance}</strong>
          <span>SWITCH Hours</span>
        </div>
        <p className="wallet-note">SWITCH Hours используются для оплаты занятий.</p>
      </section>
      <section className="feature-panel wallet-history">
        <h2>История операций</h2>
        <OperationList limit={3}/>
        <button type="button" className="feature-button wallet-history-link" aria-haspopup="dialog"
          onClick={() => history.current?.showModal()}>Смотреть все <ArrowRight size={17}/></button>
      </section>
    </div>
    <dialog className="feature-panel wallet-dialog" ref={history} aria-labelledby="wallet-history-title">
      <header>
        <h2 id="wallet-history-title">История операций</h2>
        <form method="dialog">
          <button type="submit" className="feature-button icon-button" aria-label="Закрыть историю"><X size={20}/></button>
        </form>
      </header>
      <OperationList/>
    </dialog>
  </ProductFrame>;
}
