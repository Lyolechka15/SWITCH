"use client";

import { useEffect, useState } from "react";
import type { localStore } from "../lib/localStore";

export function useLocalRecord<T>(store: ReturnType<typeof localStore<T>>) {
  const [value, setValue] = useState(store.initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setValue(store.read(window.localStorage));
    } catch {
      // Access to browser storage can be blocked by browser preferences.
    }
    setReady(true);
  }, [store]);

  const save = (next: T) => {
    store.write(window.localStorage, next);
    setValue(next);
  };

  return { value, ready, save };
}
