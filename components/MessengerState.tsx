"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { messengerRepository, type ChatSummary } from "../lib/messengerRepository";
import { walletRepository, type Wallet } from "../lib/walletRepository";
import { useAuth } from "./AuthState";

type Inbox = {
  rows: ChatSummary[];
  loading: boolean;
  error: boolean;
  revision: number;
  notificationRevision: number;
  bookingRevision: number;
  wallet?: Wallet;
  walletRevision: number;
  walletError: boolean;
  refreshWallet: () => void;
  refreshBookings: () => void;
  refresh: () => void;
};
const Context = createContext<Inbox>({ rows: [], loading: false, error: false, revision: 0, notificationRevision: 0, bookingRevision: 0, walletRevision: 0, walletError: false, refreshWallet() {}, refreshBookings() {}, refresh() {} });

export function MessengerProvider({ children }: { children: ReactNode }) {
  const { user, client, sessionReady, recovery } = useAuth();
  if (!user || !client || !sessionReady || recovery) return children;
  return <OnlineInbox key={user.id} client={client} userId={user.id}>{children}</OnlineInbox>;
}

function OnlineInbox({ client, userId, children }: { client: SupabaseClient; userId: string; children: ReactNode }) {
  const repository = useMemo(() => messengerRepository(client), [client]);
  const [inbox, setInbox] = useState({ rows: [] as ChatSummary[], loading: true, error: false });
  const [revision, setRevision] = useState(0);
  const [notificationRevision, setNotificationRevision] = useState(0);
  const [bookingRevision, setBookingRevision] = useState(0);
  const [walletRevision, setWalletRevision] = useState(0);
  const [wallet, setWallet] = useState<Wallet>();
  const [walletError, setWalletError] = useState(false);
  const refreshWallet = useCallback(() => setWalletRevision(value => value + 1), []);
  const refreshBookings = useCallback(() => setBookingRevision(value => value + 1), []);
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    const refreshNotifications = () => setNotificationRevision(value => value + 1);
    const synchronize = () => { refresh(); refreshNotifications(); refreshBookings(); refreshWallet(); };
    const channel = client.channel("switch-chat:" + userId, { config: { private: true } })
      .on("broadcast", { event: "chat_changed" }, refresh)
      .on("broadcast", { event: "notification_changed" }, refreshNotifications)
      .on("broadcast", { event: "booking_changed" }, refreshBookings)
      .on("broadcast", { event: "wallet_changed" }, refreshWallet)
      .subscribe(status => { if (status === "SUBSCRIBED") synchronize(); });
    const timer = window.setInterval(synchronize, 20_000);
    window.addEventListener("online", synchronize);
    window.addEventListener("focus", synchronize);
    return () => {
      void client.removeChannel(channel);
      clearInterval(timer);
      window.removeEventListener("online", synchronize);
      window.removeEventListener("focus", synchronize);
    };
  }, [client, userId, refresh, refreshBookings, refreshWallet]);

  useEffect(() => {
    const controller = new AbortController();
    void repository.inbox(controller.signal).then(rows => {
      if (!controller.signal.aborted) setInbox({ rows, loading: false, error: false });
    }).catch(() => {
      if (!controller.signal.aborted) setInbox(current => ({ ...current, loading: false, error: true }));
    });
    return () => controller.abort();
  }, [repository, revision]);

  useEffect(() => {
    const controller = new AbortController();
    void walletRepository(client).balance(controller.signal).then(value => {
      if (!controller.signal.aborted) { setWallet(value); setWalletError(false); }
    }).catch(() => { if (!controller.signal.aborted) setWalletError(true); });
    return () => controller.abort();
  }, [client, walletRevision]);

  return <Context.Provider value={{ ...inbox, refresh, revision, notificationRevision, bookingRevision, refreshBookings, wallet, walletError, walletRevision, refreshWallet }}>{children}</Context.Provider>;
}

export function useMessengerInbox() {
  return useContext(Context);
}
