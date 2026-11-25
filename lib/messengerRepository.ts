import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const uuid = z.string().uuid();
const seq = z.number().int().nonnegative();
const messageRow = z.object({
  id: uuid, conversation_id: uuid, sender_id: uuid, request_id: uuid,
  seq, body: z.string(), created_at: z.string(),
});
const inboxRow = z.object({
  conversation_id: uuid, peer_id: uuid, display_name: z.string(), avatar_path: z.string().nullable(),
  last_body: z.string().nullable(), last_at: z.string(), last_seq: seq, read_seq: seq,
  peer_read_seq: seq, unread_count: seq,
});
export type ChatMessage = z.infer<typeof messageRow>;
export type ChatSummary = z.infer<typeof inboxRow>;
export const historyPageSize = 40;

export function mergeMessages(previous: readonly ChatMessage[], next: readonly ChatMessage[]) {
  const bySequence = new Map(previous.map(row => [row.seq, row]));
  for (const row of next) bySequence.set(row.seq, row);
  return [...bySequence.values()].sort((a, b) => a.seq - b.seq);
}

export function messengerRepository(client: SupabaseClient) {
  return {
    async open(peerId: string) {
      const { data, error } = await client.rpc("open_direct_conversation", { peer_id: uuid.parse(peerId) });
      if (error) throw error;
      return uuid.parse(data);
    },
    async inbox(signal: AbortSignal) {
      const rows: ChatSummary[] = [];
      let cursor: string | null = null;
      for (;;) {
        const { data, error } = await client.rpc("list_chat_inbox", { after_chat_id: cursor }).abortSignal(signal);
        if (error) throw error;
        const page = inboxRow.array().parse(data);
        if (!page.length) return rows.sort((a, b) => Date.parse(b.last_at) - Date.parse(a.last_at));
        rows.push(...page);
        cursor = page[page.length - 1].conversation_id;
      }
    },
    async history(chatId: string, signal: AbortSignal, cursor?: { after: number } | { before: number }) {
      const query = client.from("messages").select("id,conversation_id,sender_id,request_id,seq,body,created_at")
        .eq("conversation_id", chatId);
      if (cursor && "after" in cursor) query.gt("seq", cursor.after);
      if (cursor && "before" in cursor) query.lt("seq", cursor.before);
      const ascending = !!cursor && "after" in cursor;
      const { data, error } = await query.order("seq", { ascending }).limit(historyPageSize).abortSignal(signal);
      if (error) throw error;
      const rows = messageRow.array().parse(data);
      return ascending ? rows : rows.reverse();
    },
    async send(chatId: string, requestId: string, body: string) {
      const { data, error } = await client.rpc("send_chat_message", {
        chat_id: chatId, client_id: requestId, message_body: body,
      }).single();
      if (error) throw error;
      return messageRow.parse(data);
    },
    async read(chatId: string, seenSeq: number) {
      const { error } = await client.rpc("read_chat_through", { chat_id: chatId, seen_seq: seenSeq });
      if (error) throw error;
    },
  };
}
