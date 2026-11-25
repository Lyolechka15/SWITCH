"use client";

import { useEffect, useMemo, useState } from "react";
import { avatarRepository, avatarUrlSeconds } from "../lib/avatarRepository";
import { useAuth } from "./AuthState";

export function useAvatarUrl(path?: string | null) {
  const { client, user } = useAuth();
  const avatars = useMemo(() => client ? avatarRepository(client) : null, [client]);
  const [result, setResult] = useState<{ path: string; userId: string; url: string }>();
  const userId = user?.id;
  useEffect(() => {
    if (!path || !userId || !avatars) return;
    let active = true;
    const refresh = async () => {
      try {
        const url = await avatars.signedUrl(path);
        if (active) setResult({ path, userId, url });
      } catch {
        if (active) setResult(undefined);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), (avatarUrlSeconds - 10) * 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, [path, userId, avatars]);
  return result?.path === path && result?.userId === userId ? result?.url : undefined;
}
