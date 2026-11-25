"use client";

import { useEffect, useState } from "react";
import { catalogErrorMessage, catalogRepository, type PublicSkill } from "../lib/catalogRepository";
import { skillsRepository, type SkillCategory } from "../lib/skillsRepository";
import { useAuth } from "./AuthState";

type Result = { rows: PublicSkill[]; categories: SkillCategory[] } | { error: string };

export function usePublicCatalog(enabled = true, mentorId?: string) {
  const { client, user, sessionReady, recovery } = useAuth();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; value: Result }>();
  const key = enabled && sessionReady && !recovery && user && client ? JSON.stringify([user.id, mentorId, revision]) : "";
  useEffect(() => {
    if (!key || !client) return;
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.all([
      catalogRepository(client).list(signal, mentorId),
      skillsRepository(client).categories(signal),
    ]).then(([rows, categories]) => {
      if (!signal.aborted) setResult({ key, value: { rows, categories } });
    }).catch(error => {
      if (!signal.aborted) setResult({ key, value: { error: catalogErrorMessage(error) } });
    });
    return () => controller.abort();
  }, [client, key, mentorId]);

  return { result: key && result?.key === key ? result.value : undefined, retry: () => setRevision(value => value + 1) };
}
