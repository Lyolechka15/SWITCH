"use client";

import { useEffect, useMemo, useState } from "react";
import { bookingRepository, type Booking } from "../lib/bookingRepository";
import { useAuth } from "./AuthState";
import { useMessengerInbox } from "./MessengerState";

export function useBookings(chatId?: string) {
  const { user, client, recovery, sessionReady } = useAuth();
  const { bookingRevision, refreshBookings } = useMessengerInbox();
  const repository = useMemo(() => client && user && sessionReady && !recovery ? bookingRepository(client) : null,
    [client, user?.id, sessionReady, recovery]);
  const scope = repository ? JSON.stringify([user?.id, chatId]) : "";
  const [state, setState] = useState<{ scope: string; rows: Booking[]; error: boolean }>();
  useEffect(() => {
    if (!repository || !scope) return;
    const controller = new AbortController();
    void repository.list(controller.signal, chatId).then(rows => {
      if (!controller.signal.aborted) setState({ scope, rows, error: false });
    }).catch(() => {
      if (!controller.signal.aborted) setState(current => ({
        scope, error: true, rows: current?.scope === scope ? current.rows : [],
      }));
    });
    return () => controller.abort();
  }, [repository, scope, chatId, bookingRevision]);

  const current = scope && state?.scope === scope ? state : undefined;
  return { repository, rows: current?.rows ?? [], error: current?.error ?? false,
    loading: !!repository && !current, refresh: refreshBookings, revision: bookingRevision };
}
