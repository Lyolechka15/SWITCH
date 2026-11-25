import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mergeMessages, messengerRepository, type ChatMessage } from "../lib/messengerRepository";

const user = "30000000-0000-4000-8000-000000000001";
const peer = "30000000-0000-4000-8000-000000000002";
const chat = "30000000-0000-4000-8000-000000000003";
const request = "30000000-0000-4000-8000-000000000004";
const message: ChatMessage = {
  id: "30000000-0000-4000-8000-000000000005", sender_id: user, conversation_id: chat,
  request_id: request, body: "Hello", seq: 1, created_at: "2026-11-25T12:00:00Z",
};

test("opening a chat and retrying a send use public RPCs with a stable request ID and no sender override", async () => {
  let retry = false;
  const client = { rpc(name: string, args: Record<string, unknown>) {
    if (name === "open_direct_conversation") {
      assert.deepEqual(args, { peer_id: peer });
      return Promise.resolve({ data: chat, error: null });
    }
    assert.equal(name, "send_chat_message");
    assert.deepEqual(args, { chat_id: chat, client_id: request, message_body: "Hello" });
    return { single: async () => retry ? { data: message, error: null }
      : { error: new Error("Connection interrupted") } };
  } } as unknown as SupabaseClient;
  const repository = messengerRepository(client);
  assert.equal(await repository.open(peer), chat);
  assert.equal(await repository.open(peer), chat);
  await assert.rejects(repository.send(chat, request, "Hello"), /interrupted/);
  retry = true;
  assert.deepEqual(await repository.send(chat, request, "Hello"), message);
});

test("overlapping history and reconnect batches deduplicate and preserve server sequence", () => {
  const second = { ...message, seq: 2, sender_id: peer, body: "Reply" };
  const third = { ...message, seq: 3, body: "New message" };
  assert.deepEqual(mergeMessages([second], [message, third, second]), [message, second, third]);
});
