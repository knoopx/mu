import { describe, expect, test } from "vitest";
import { heldUserMessages, type HeldUserMessages } from "./useUserMessages";
import type { TranscriptItem } from "../lib/agent/transcriptState";
import type { UserMessage } from "../lib/composer/userMessageHistory";

const user = (id: string, text: string, ts: number): TranscriptItem => ({
  kind: "user",
  id,
  text,
  ts,
});
const assistant = (id: string, text: string, streaming = false): TranscriptItem => ({
  kind: "assistant",
  id,
  text,
  streaming,
});
const tool = (id: string, output: string): TranscriptItem => ({
  kind: "tool",
  id,
  toolCallId: id,
  name: "read",
  args: {},
  status: "ok",
  output,
});

const walked = (
  held: HeldUserMessages | null,
  items: readonly TranscriptItem[],
  session = "this",
): { messages: UserMessage[]; held: HeldUserMessages } =>
  heldUserMessages(held, items, session);

describe("heldUserMessages", () => {
  test("the first walk reads the log and keeps what it read", () => {
    const items = [user("u1", "first", 1), assistant("a1", "answer"), user("u2", "second", 2)];
    const first = walked(null, items);
    expect(first.messages).toEqual([
      { id: "u1", text: "first", ts: 1, session: "this" },
      { id: "u2", text: "second", ts: 2, session: "this" },
    ]);
    expect(first.held.items).toBe(items);
  });

  test("an answer being written keeps the messages the last walk read", () => {
    // The rows that stand keep their place in the log: the streaming answer
    // hands over a new array for every piece it writes, and the rows above it
    // — the row that asked among them — are the rows it already held.
    const asked = user("u1", "question", 1);
    const items = [asked, assistant("a1", "half", true)];
    const first = walked(null, items);

    const second = walked(first.held, [asked, assistant("a1", "half more", true)]);
    expect(second.messages).toBe(first.messages);
    expect(second.held).toBe(first.held);
  });

  test("a user row arriving below the parting is read again", () => {
    const asked = user("u1", "question", 1);
    const first = walked(null, [asked, assistant("a1", "half", true)]);

    // A steering message joins the log while the answer is still being written:
    // the walk parts at the streaming row, and the row that asked arrives below
    // it — the walk reads the rows below the parting.
    const second = walked(first.held, [
      asked,
      assistant("a1", "half more", true),
      user("u2", "steering", 2),
    ]);
    expect(second.messages).not.toBe(first.messages);
    expect(second.messages.map((m) => m.id)).toEqual(["u1", "u2"]);
  });

  test("the streaming row parting the walks leaves the messages standing", () => {
    const asked = user("u1", "question", 1);
    const items = [asked, assistant("a1", "half", true)];
    const first = walked(null, items);

    // The walks part at the streaming row, above which stands the only row that
    // asked: the messages the last walk read are the messages the log gives.
    const second = walked(first.held, [asked, assistant("a1", "more", true)]);
    expect(second.messages).toBe(first.messages);
  });

  test("a log that was cleared is read again", () => {
    const items = [user("u1", "question", 1)];
    const first = walked(null, items);

    const second = walked(first.held, []);
    expect(second.messages).toEqual([]);
  });

  test("a session named anew is read again", () => {
    const items = [user("u1", "question", 1)];
    const first = walked(null, items, "old name");

    const second = walked(first.held, items, "new name");
    expect(second.messages.map((m) => m.session)).toEqual(["new name"]);
  });
});