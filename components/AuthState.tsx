"use client";

import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { avatarRepository } from "../lib/avatarRepository";
import { accountRedirect, authService } from "../lib/authService";
import { profileRepository, type ProfileEdit, type RemoteProfile } from "../lib/profileRepository";
import { getBrowserSupabase } from "../lib/supabase";

const demoPreference = "switch.auth.mode";
const recoveryPreference = "switch.auth.recovery";
type Mode = "loading" | "demo" | "real" | "error";
type ProfileState = { id: string; data?: RemoteProfile; error?: string };

function storage(kind: "localStorage" | "sessionStorage", key: string, value?: string) {
  try {
    if (value === undefined) return window[kind].getItem(key);
    if (value) window[kind].setItem(key, value);
    else window[kind].removeItem(key);
  } catch {
    // Mode and recovery preference are optional when browser storage is blocked.
  }
  return null;
}

function useAuthState() {
  const [mode, setMode] = useState<Mode>("loading");
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [recoveryId, setRecoveryId] = useState<string | null>(null);
  const [record, setRecord] = useState<ProfileState>();
  const [reload, setReload] = useState(0);
  const recoveryToken = useRef<string | null>(null);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    if (fragment.get("type") === "recovery") recoveryToken.current = fragment.get("access_token");
    const callbackError = fragment.has("error") || query.has("error");
    const callback = fragment.has("access_token") || query.has("code") || callbackError;
    if (callbackError) {
      setAuthError("Ссылка из письма недействительна или устарела. Запросите новое письмо.");
      const url = new URL(window.location.href);
      url.hash = "";
      for (const key of ["error", "error_code", "error_description"]) url.searchParams.delete(key);
      window.history.replaceState(null, "", url);
    }
    try {
      const configured = getBrowserSupabase();
      setClient(configured);
      const demo = !configured || (!callback && storage("localStorage", demoPreference) === "demo");
      if (callback && configured) storage("localStorage", demoPreference, "");
      setMode(demo ? "demo" : "real");
    } catch {
      setMode("error");
      setAuthError("Настройки подключения к Supabase некорректны.");
    }
  }, []);

  useEffect(() => {
    if (!client) return;
    let active = true;
    let receivedEvent = false;
    function restoreRecovery(next: Session, fromEvent = false) {
      if (fromEvent || (recoveryToken.current && next.access_token === recoveryToken.current)) {
        recoveryToken.current = null;
        storage("sessionStorage", recoveryPreference, next.user.id);
        setRecoveryId(next.user.id);
      } else if (storage("sessionStorage", recoveryPreference) === next.user.id) {
        setRecoveryId(next.user.id);
      }
    }
    const { data: { subscription } } = client.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      if (event !== "INITIAL_SESSION") receivedEvent = true;
      setSession(next);
      if (event === "SIGNED_OUT") {
        storage("sessionStorage", recoveryPreference, "");
        setRecoveryId(null);
      } else if (next) {
        restoreRecovery(next, event === "PASSWORD_RECOVERY");
      }
      if (event !== "INITIAL_SESSION") setSessionReady(true);
    });
    void client.auth.getSession().then(({ data, error }) => {
      if (!active || receivedEvent) return;
      if (error) setAuthError("Не удалось восстановить сессию. Попробуйте войти снова.");
      else {
        setSession(data.session);
        if (data.session) restoreRecovery(data.session);
      }
      setSessionReady(true);
    }).catch(() => {
      if (!active || receivedEvent) return;
      setAuthError("Не удалось восстановить сессию. Попробуйте войти снова.");
      setSessionReady(true);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [client]);

  const user = mode === "real" ? session?.user : undefined;
  const id = user?.id;
  const repository = useMemo(() => client ? profileRepository(client) : null, [client]);
  useEffect(() => {
    setRecord(undefined);
    if (!id || !repository) return;
    const controller = new AbortController();
    void repository.read(id, controller.signal).then(data => {
      if (!controller.signal.aborted) setRecord({ id, data });
    }).catch(() => {
      if (!controller.signal.aborted) setRecord({ id, error: "Не удалось загрузить профиль из Supabase. Повторите попытку." });
    });
    return () => controller.abort();
  }, [id, repository, reload]);

  const service = client ? authService(client, accountRedirect(window.location.origin, import.meta.env.BASE_URL)) : null;
  const recovery = !!id && recoveryId === id;
  return {
    mode, user, client, service, authError, sessionReady, recovery, repository,
    profile: record?.id === id ? record?.data : undefined,
    profileError: record?.id === id ? record?.error : undefined,
    retryProfile: () => setReload(value => value + 1),
    async saveProfile(input: ProfileEdit) {
      if (!id || !repository || recovery) throw new Error("SESSION_REQUIRED");
      const data = await repository.update(id, input);
      setRecord(current => ({
        id, data: { ...data, avatar_path: current?.id === id && current.data ? current.data.avatar_path : data.avatar_path },
      }));
      return data;
    },
    async changeAvatar(file: File | null) {
      if (!id || !client || !repository || recovery || record?.id !== id || !record.data) throw new Error("SESSION_REQUIRED");
      const avatars = avatarRepository(client);
      const previous = record.data.avatar_path;
      const next = file ? await avatars.upload(id, file) : null;
      let data: RemoteProfile;
      try {
        data = await repository.setAvatar(id, next, previous);
      } catch (error) {
        // A definitive conflict makes the new object safe to remove. On an ambiguous
        // network failure it might be referenced, so leave it for an orphan sweep.
        if (next && error instanceof Error && error.message === "AVATAR_CHANGED") await avatars.remove(next).catch(() => {});
        throw error;
      }
      setRecord(current => ({
        id, data: current?.id === id && current.data ? { ...current.data, avatar_path: data.avatar_path } : data,
      }));
      if (!previous) return true;
      try { await avatars.remove(previous); return true; } catch { return false; }
    },
    finishRecovery() {
      storage("sessionStorage", recoveryPreference, "");
      setRecoveryId(null);
    },
    selectMode(next: "real" | "demo") {
      if (next === "real" && !client) return;
      storage("localStorage", demoPreference, next === "demo" ? "demo" : "");
      setMode(next);
    },
  };
}

const AuthContext = createContext<ReturnType<typeof useAuthState> | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  return <AuthContext.Provider value={useAuthState()}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthProvider is required.");
  return auth;
}
