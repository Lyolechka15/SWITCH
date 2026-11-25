import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const minutes = z.number().int().nonnegative();
const wallet = z.object({ available_minutes: minutes, reserved_minutes: minutes, earned_minutes: minutes });
const operation = z.object({
  id: z.string().uuid(),
  kind: z.enum(["welcome", "reserve", "refund", "spent", "earned", "purchase", "ad_reward"]),
  minutes, lesson_title: z.string().nullable(), created_at: z.iso.datetime({ offset: true }),
});
export type Wallet = z.infer<typeof wallet>;
export type HourOperation = z.infer<typeof operation>;
export const walletFilters = {
  all: "Все операции", credit: "Начисления", debit: "Списания", reserve: "Резервы", refund: "Возвраты",
} as const;
export type WalletFilter = keyof typeof walletFilters;
const types = { credit: ["welcome", "earned", "purchase", "ad_reward"], debit: ["spent"], reserve: ["reserve"], refund: ["refund"] };
const hours = new Intl.NumberFormat("ru", { maximumFractionDigits: 2 });
export const formatHours = (value?: number) => value === undefined ? "—" : hours.format(value / 60);

export function walletRepository(client: SupabaseClient) {
  return {
    async packages(signal: AbortSignal) {
      const { data, error } = await client.from("hour_packages").select("hours,price_minor").eq("active", true)
        .order("hours").abortSignal(signal);
      if (error) throw error;
      return z.object({ hours: minutes.positive(), price_minor: minutes.positive() }).array().parse(data);
    },
    async lastAdReward(signal: AbortSignal) {
      const { data, error } = await client.from("hour_transactions").select("created_at").eq("kind", "ad_reward")
        .order("created_at", { ascending: false }).limit(1).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return z.object({ created_at: z.iso.datetime({ offset: true }) }).nullable().parse(data)?.created_at;
    },
    async balance(signal: AbortSignal) {
      const { data, error } = await client.from("wallets")
        .select("available_minutes,reserved_minutes,earned_minutes").abortSignal(signal).single();
      if (error) throw error;
      return wallet.parse(data);
    },
    async history(filter: WalletFilter, signal: AbortSignal, offset = 0, count = 30) {
      const query = client.from("hour_transactions").select("id,kind,minutes,lesson_title,created_at");
      if (filter !== "all") query.in("kind", types[filter]);
      const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false })
        .range(offset, offset + count - 1).abortSignal(signal);
      if (error) throw error;
      return operation.array().parse(data);
    },
  };
}
