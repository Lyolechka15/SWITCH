"use client";

import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { messengerRepository } from "../lib/messengerRepository";
import { useAuth } from "./AuthState";
import { siteHref } from "./siteRoutes";

export function MessageMentorButton({ mentorId }: { mentorId: string }) {
  const { client, user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const disabled = busy || !client || !user || mentorId === user.id;

  return <div>
    <button type="button" className="feature-button public-message-button" disabled={disabled} onClick={async () => {
      if (disabled || !client) return;
      setBusy(true);
      setError(false);
      try {
        const id = await messengerRepository(client).open(mentorId);
        location.assign(siteHref(`/messages?conversation=${id}`, import.meta.env.BASE_URL));
      } catch {
        setError(true);
        setBusy(false);
      }
    }}><MessageCircle size={16} aria-hidden="true"/> {busy ? "Открываем диалог…" : "Написать сообщение"}</button>
    {error && <p className="message-open-error" role="alert">Не удалось открыть диалог. Повторите попытку.</p>}
  </div>;
}
