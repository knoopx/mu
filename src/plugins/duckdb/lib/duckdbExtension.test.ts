import { describe, expect, test } from "bun:test";

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { duckdbExtension } from "./duckdbExtension";

type Handler = (event: any, ctx: any) => unknown;

function load(): Map<string, Handler> {
  const handlers = new Map<string, Handler>();
  const pi = {
    on: (event: string, handler: Handler) => {
      handlers.set(event, handler);
      return () => handlers.delete(event);
    },
  } as unknown as ExtensionAPI;

  duckdbExtension(pi);
  return handlers;
}

const event = (type: "session_start" | "session_shutdown") => ({
  type,
  reason: "new",
});

describe("the database across a session", () => {
  test("the engine's session ends with the conversation, and on the way out", () => {
    const handlers = load();

    expect([...handlers.keys()].sort()).toEqual([
      "session_shutdown",
      "session_start",
    ]);

    handlers.get("session_start")?.(event("session_start"), {});
    handlers.get("session_shutdown")?.(event("session_shutdown"), {});
  });

  test("the extension clears no board: the grid was always read off the log, and a new conversation brings a new log", () => {
    const handlers = load();

    // Nothing else to reach for — the pane's state lives in the rows.
    expect(handlers.size).toBe(2);
  });
});
