"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { useAuth } from "./AuthState";
import { siteHref } from "./siteRoutes";

export function SettingsSignOut() {
  const { service } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return <div className="settings-signout">
    <button type="button" className="feature-button" disabled={busy || !service} onClick={async () => {
      if (!service || busy) return;
      setBusy(true); setError(false);
      try { await service.signOut(); window.location.replace(siteHref("/account", import.meta.env.BASE_URL)); }
      catch { setError(true); setBusy(false); }
    }}><LogOut size={16} aria-hidden="true"/><span>{busy ? "Выходим…" : "Выйти из аккаунта"}</span></button>
    {error && <p role="alert">Не удалось выйти. Повторите попытку.</p>}
  </div>;
}
