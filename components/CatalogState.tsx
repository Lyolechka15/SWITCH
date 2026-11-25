"use client";

import { useAuth } from "./AuthState";
import { SiteLink } from "./SiteLink";
import type { usePublicCatalog } from "./usePublicCatalog";

export function CatalogState({ catalog }: { catalog: ReturnType<typeof usePublicCatalog> }) {
  const auth = useAuth();
  if (auth.mode === "error") return <p role="alert">{auth.authError}</p>;
  if (auth.mode === "loading" || !auth.sessionReady) return <p role="status">Загружаем каталог…</p>;
  if (!auth.user || auth.recovery) return <SiteLink className="feature-button" href="/account">
    {auth.recovery ? "Завершить восстановление пароля" : "Войти в аккаунт"}
  </SiteLink>;
  if (catalog.result && "error" in catalog.result) return <div className="catalog-empty">
    <p role="alert">{catalog.result.error}</p>
    <button type="button" className="feature-button" onClick={catalog.retry}>Повторить</button>
  </div>;
  return <p role="status">Загружаем каталог…</p>;
}
