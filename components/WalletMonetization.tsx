"use client";

import { Gift, Info, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { approvedPackages, packageSavings, weeklyCooldownMs } from "../lib/walletMonetization";
import { walletRepository } from "../lib/walletRepository";
import { useMessengerInbox } from "./MessengerState";

const rubles = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 0 });
const appointment = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "short" });

export function ReserveExplanation() {
  const id = useId();
  const [hover, setHover] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const visible = hover || expanded;
  useEffect(() => {
    if (!visible) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setExpanded(false);
      setHover(false);
    };
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || root.current?.contains(event.target)) return;
      setExpanded(false);
      setHover(false);
    };
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", dismiss);
      document.removeEventListener("pointerdown", outside);
    };
  }, [visible]);
  return <span ref={root} className="wallet-reserve-tip" onPointerEnter={event => {
    if (event.pointerType === "mouse") setHover(true);
  }} onPointerLeave={() => setHover(false)}>
    <button type="button" aria-label="Что означает резерв" aria-controls={id} aria-expanded={visible}
      aria-describedby={visible ? id : undefined} onClick={() => setExpanded(value => !value)}
      onBlur={() => setExpanded(false)}><Info size={15} aria-hidden="true"/></button>
    <span id={id} className="wallet-reserve-popover" hidden={!visible}>Часы, временно зарезервированные для оплаты забронированных занятий. При отмене занятия возвращаются на доступный баланс</span>
  </span>;
}

export function WalletMonetization({ client }: { client: SupabaseClient }) {
  const { walletRevision } = useMessengerInbox();
  const [packages, setPackages] = useState(approvedPackages);
  const [selected, setSelected] = useState<number>();
  const [nextView, setNextView] = useState<number>();
  const purchase = useRef<HTMLDialogElement>(null);
  const reward = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void walletRepository(client).packages(controller.signal).then(rows => {
      if (!controller.signal.aborted && rows.length && rows.some(row => row.hours === 1)) setPackages(rows);
    }).catch(() => {}); // The approved local prices are only a preview while checkout is offline.
    return () => controller.abort();
  }, [client]);

  useEffect(() => {
    const controller = new AbortController();
    void walletRepository(client).lastAdReward(controller.signal).then(last => {
      if (!controller.signal.aborted) setNextView(last ? Date.parse(last) + weeklyCooldownMs : undefined);
    }).catch(() => {});
    return () => controller.abort();
  }, [client, walletRevision]);

  const unit = packages.find(row => row.hours === 1)?.price_minor ?? approvedPackages[0].price_minor;
  const availableAt = nextView && nextView > Date.now() ? appointment.format(nextView) : undefined;

  return <>
    <div className="wallet-buy-actions">
      <button className="feature-button primary-feature-button" type="button" onClick={() => {
        setSelected(undefined);
        purchase.current?.showModal();
      }}>Купить Hours</button>
    </div>
    <section className="wallet-weekly" aria-labelledby="wallet-weekly-title">
      <div className="wallet-weekly-icon"><Gift size={20} aria-hidden="true"/></div>
      <div>
        <h3 id="wallet-weekly-title">Еженедельный бонус <span>+1 Hour</span></h3>
        <p>{availableAt ? `Следующий просмотр · ${availableAt}` : "За подтверждённый просмотр · раз в 7 суток"}</p>
      </div>
      <button className="feature-button" type="button" onClick={() => reward.current?.showModal()}>Смотреть рекламу</button>
    </section>
    <dialog className="feature-panel wallet-dialog wallet-package-dialog" ref={purchase} aria-labelledby="wallet-package-title">
      <header><h2 id="wallet-package-title">Купить Hours</h2><form method="dialog"><button className="feature-button icon-button"
        aria-label="Закрыть покупку"><X size={20}/></button></form></header>
      <div className="wallet-packages" role="group" aria-label="Пакеты SWITCH Hours">
        {packages.map(row => <button type="button" className={row.hours === 10 ? "wallet-package wallet-package-best" : "wallet-package"}
          key={row.hours} aria-pressed={selected === row.hours} onClick={() => setSelected(row.hours)}>
          <strong>{row.hours} {row.hours === 1 ? "Hour" : "Hours"}</strong>
          <b>{rubles.format(row.price_minor / 100)}</b>
          <small>Экономия {packageSavings(row.hours, row.price_minor, unit)}%</small>
          {row.hours === 10 && <small className="wallet-best-label">Самый выгодный</small>}
        </button>)}
      </div>
      <p className="wallet-provider-status">Оплата станет доступна после подключения платёжного сервиса.</p>
    </dialog>
    <dialog className="feature-panel wallet-dialog wallet-package-dialog" ref={reward} aria-labelledby="wallet-reward-title">
      <header><h2 id="wallet-reward-title">Еженедельный бонус</h2><form method="dialog"><button className="feature-button icon-button"
        aria-label="Закрыть бонус"><X size={20}/></button></form></header>
      <p><strong>+1 SWITCH Hour</strong> за полностью просмотренный и подтверждённый ролик.</p>
      <p>{availableAt ? `Следующий просмотр · ${availableAt}` : "Бонус доступен раз в 7 суток с момента начисления."}</p>
      <p className="wallet-provider-status">Просмотр станет доступен после подключения рекламного сервиса.</p>
    </dialog>
  </>;
}
