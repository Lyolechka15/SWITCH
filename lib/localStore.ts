import type { ZodType } from "zod";

export function localStore<T>(key: string, schema: ZodType<T>, initial: T) {
  return {
    initial,
    read(storage: Pick<Storage, "getItem">): T {
      try {
        const raw = storage.getItem(key);
        if (raw === null) return initial;
        const parsed = schema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : initial;
      } catch {
        return initial;
      }
    },
    write(storage: Pick<Storage, "setItem">, value: T) {
      storage.setItem(key, JSON.stringify(schema.parse(value)));
    },
  };
}
