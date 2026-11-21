import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { NUDGE_MESSAGE_TYPE } from "../constants";
import { planBoard } from "./board";
import { stepCompaction } from "./planCompact";
import { planExtension } from "./planExtension";
import { planOf } from "./steps";

type Handler = (event: any, ctx: any) => unknown;

function load(): Map<string, Handler> {
  const handlers = new Map<string, Handler>();
  const pi = {
    on: (event: string, handler: Handler) => {
      handlers.set(event, handler);
      return () => handlers.delete(event);
    },
  } as unknown as ExtensionAPI;

  planExtension(pi);
  return handlers;
}

const MINUTE_MS = 60_000;
const NOW = 1_700_000_000_000;

const written = (steps: readonly unknown[]) => planOf({ steps });

const results = (count: number): Record<string, unknown>[] =>
  Array.from({ length: count }, (_, at) => ({
    role: "toolResult",
    toolCallId: `call-${String(at)}`,
    toolName: "bash",
    content: [{ type: "text", text: "ok" }],
    isError: false,
  }));

const run = (count: number): Record<string, unknown>[] => [
  {
    role: "assistant",
    content: [
      { type: "toolCall", id: "call-plan", name: "plan", arguments: {} },
    ],
  },
  {
    role: "toolResult",
    toolCallId: "call-plan",
    toolName: "plan",
    content: [],
    isError: false,
  },
  ...results(count),
];

const contextOf = (
  handlers: Map<string, Handler>,
  messages: readonly unknown[],
) =>
  handlers.get("context")?.({ type: "context", messages }, {}) as
    | { messages?: unknown[] }
    | undefined;

const wroteAStep = (
  handlers: Map<string, Handler>,
  toolName = "plan",
): void => {
  handlers.get("tool_result")?.(
    { type: "tool_result", toolName, isError: false },
    {},
  );
};

const branchOfFixture = (older: number): Record<string, unknown>[] => [
  {
    type: "message",
    id: "e-goal",
    message: {
      role: "user",
      content: [{ type: "text", text: "Build the pane" }],
    },
  },
  ...Array.from({ length: older }, (_, at) => ({
    type: "message",
    id: `e-old-${String(at)}`,
    message: {
      role: "assistant",
      content: [{ type: "text", text: "working" }],
    },
  })),
  {
    type: "message",
    id: "e-prompt",
    message: {
      role: "user",
      content: [{ type: "text", text: "Now draw the lane" }],
    },
  },
  {
    type: "message",
    id: "e-turn",
    message: {
      role: "assistant",
      content: [{ type: "toolCall", id: "c1", name: "plan", arguments: {} }],
    },
  },
  {
    type: "message",
    id: "e-result",
    message: { role: "toolResult", toolCallId: "c1", toolName: "plan" },
  },
];

const compactionsOf = (
  handlers: Map<string, Handler>,
  args: {
    older?: number;
    outcome?: string;
    toolResults?: unknown[];
    turnEntryId?: string;
    branch?: Record<string, unknown>[];
  } = {},
): Record<string, unknown>[] => {
  const answer = handlers.get("turn_end")?.(
    {
      type: "turn_end",
      turnIndex: 1,
      message: { role: "assistant", content: [] },
      toolResults: args.toolResults ?? [{ role: "toolResult" }],
      messageEntryId: args.turnEntryId ?? "e-turn",
      toolResultEntryIds: ["e-result"],
      outcome: args.outcome ?? "completed",
      entries: [],
      continue: false,
      context: { canContinue: true },
    },
    {
      sessionManager: {
        getBranch: () => args.branch ?? branchOfFixture(args.older ?? 3),
      },
    },
  ) as { entries?: Record<string, unknown>[] } | undefined;

  return answer?.entries ?? [];
};

beforeEach(() => {
  planBoard.clear();
  stepCompaction.startFrom(false);
});

afterEach(() => {
  planBoard.clear();
  stepCompaction.startFrom(false);
});

describe("the plan extension", () => {
  test("registers the board's lifecycle, the log's activity, and the request's nudge", () => {
    const handlers = load();

    expect([...handlers.keys()].sort()).toEqual([
      "context",
      "message_end",
      "session_shutdown",
      "session_start",
      "tool_result",
      "turn_end",
    ]);
  });

  test("every message the session writes is folded into the open stretch", () => {
    const handlers = load();
    planBoard.record(
      NOW,
      written([
        "Read the state",
        { content: "Add the surface", status: "in_progress" },
      ]),
    );

    handlers.get("message_end")?.(
      { type: "message_end", message: { role: "assistant" } },
      {},
    );
    handlers.get("message_end")?.(
      { type: "message_end", message: { role: "toolResult" } },
      {},
    );

    expect(planBoard.current.pending.notes).toBe(2);
    expect(planBoard.current.pending.first).toBeLessThanOrEqual(
      planBoard.current.pending.last,
    );
  });

  test("a resumed session carries its log's activity back with its plan", () => {
    const handlers = load();
    const worked = new Date(Date.now() - 25 * MINUTE_MS).toISOString();
    const closed = new Date(Date.now() - 20 * MINUTE_MS).toISOString();

    const message = (at: string, message: Record<string, unknown>) => ({
      type: "message",
      id: `entry-${at}`,
      parentId: null,
      timestamp: at,
      message,
    });

    handlers.get("session_start")?.(
      { type: "session_start" },
      {
        cwd: "/work",
        sessionManager: {
          getBranch: () => [
            message(worked, {
              role: "assistant",
              content: [{ type: "text", text: "working" }],
            }),
            message(closed, {
              role: "assistant",
              content: [
                {
                  type: "toolCall",
                  id: "c2",
                  name: "plan",
                  arguments: {
                    steps: [{ content: "Read the state", status: "completed" }],
                  },
                },
              ],
            }),
            message(closed, {
              role: "toolResult",
              toolCallId: "c2",
              toolName: "plan",
              content: [],
              details: written([
                { content: "Read the state", status: "completed" },
              ]),
              isError: false,
            }),
          ],
        },
      },
    );

    const [first] = planBoard.current.snapshots;
    expect(first.work.notes).toBe(3);
    expect(first.work.first).toBe(Date.parse(worked));
  });

  test("a plan left behind while the work ran is put in front of the model", () => {
    const handlers = load();
    planBoard.record(
      NOW - 9 * MINUTE_MS,
      written(["Read the state", "Add the surface"]),
    );

    const result = contextOf(handlers, run(30));
    const messages = result?.messages ?? [];

    expect(messages).toHaveLength(33);
    expect(messages[32]).toMatchObject({
      role: "custom",
      customType: NUDGE_MESSAGE_TYPE,
      display: false,
    });
  });

  test("the request is returned untouched when the plan was written this turn", () => {
    const handlers = load();
    planBoard.record(NOW, written(["Read the state", "Add the surface"]));

    const messages = [
      {
        role: "assistant",
        content: [{ type: "toolCall", id: "c1", name: "plan", arguments: {} }],
      },
      ...results(3),
    ];

    expect(contextOf(handlers, messages)).toBeUndefined();
  });

  test("an unanswered reminder is not repeated on the next request", () => {
    const handlers = load();
    planBoard.record(NOW, written(["Read the state", "Add the surface"]));

    expect(contextOf(handlers, run(10))).toBeDefined();
    expect(contextOf(handlers, run(10))).toBeUndefined();
  });

  test("a write-down puts the session back on the short leash", () => {
    const handlers = load();
    planBoard.record(NOW, written(["Read the state", "Add the surface"]));

    expect(contextOf(handlers, run(10))).toBeDefined();
    expect(contextOf(handlers, run(10))).toBeUndefined();

    planBoard.record(
      NOW + 1,
      written([
        { content: "Read the state", status: "completed" },
        { content: "Add the surface", status: "in_progress" },
      ]),
    );

    expect(contextOf(handlers, run(12))).toBeDefined();
  });

  test("a session with no plan gets no message", () => {
    const handlers = load();

    expect(contextOf(handlers, results(40))).toBeUndefined();
  });

  test("a plan whose steps are all done is left alone", () => {
    const handlers = load();
    planBoard.record(
      NOW - 20 * MINUTE_MS,
      written([{ content: "Read the state", status: "completed" }]),
    );

    expect(contextOf(handlers, results(40))).toBeUndefined();
  });

  test("shutdown empties the board, and the next session is asked nothing", () => {
    const handlers = load();
    planBoard.record(NOW - 9 * MINUTE_MS, written(["Read the state"]));

    handlers.get("session_shutdown")?.({ type: "session_shutdown" }, {});

    expect(planBoard.empty).toBe(true);
    expect(contextOf(handlers, results(40))).toBeUndefined();
  });

  test("a resumed session rebuilds its board from its own entries", () => {
    const handlers = load();
    const at = new Date(Date.now() - 20 * MINUTE_MS).toISOString();

    handlers.get("session_start")?.(
      { type: "session_start" },
      {
        cwd: "/work",
        sessionManager: {
          getBranch: () => [
            {
              type: "message",
              timestamp: at,
              message: {
                role: "assistant",
                content: [
                  {
                    type: "toolCall",
                    id: "c1",
                    name: "plan",
                    arguments: { steps: ["Read the state", "Add the surface"] },
                  },
                ],
              },
            },
            {
              type: "message",
              timestamp: at,
              message: {
                role: "toolResult",
                toolCallId: "c1",
                toolName: "plan",
                content: [{ type: "text", text: "ok" }],
                details: written(["Read the state", "Add the surface"]),
                isError: false,
              },
            },
          ],
        },
      },
    );

    expect(planBoard.latest?.steps).toHaveLength(2);
    expect(contextOf(handlers, results(40))).toBeDefined();
  });

  test("a write-down that starts a step compacts at the end of that turn", () => {
    const handlers = load();
    stepCompaction.startFrom(true);

    planBoard.record(
      NOW,
      written([
        { content: "Read the state", status: "in_progress" },
        "Add the surface",
      ]),
    );
    wroteAStep(handlers);

    const [draft] = compactionsOf(handlers);

    expect(draft).toMatchObject({
      type: "compaction",
      firstKeptEntryId: "e-prompt",
    });
    expect(String(draft?.summary)).toContain("Read the state");
    expect(String(draft?.summary)).toContain("Build the pane");
  });

  test("the switch off leaves the context alone", () => {
    const handlers = load();

    planBoard.record(
      NOW,
      written([{ content: "Read the state", status: "in_progress" }]),
    );
    wroteAStep(handlers);

    expect(compactionsOf(handlers)).toEqual([]);
  });

  test("a write-down that only finishes a step asks for nothing", () => {
    const handlers = load();
    stepCompaction.startFrom(true);

    planBoard.record(
      NOW,
      written([{ content: "Read the state", status: "in_progress" }]),
    );
    wroteAStep(handlers);
    compactionsOf(handlers);

    planBoard.record(
      NOW + MINUTE_MS,
      written([{ content: "Read the state", status: "completed" }]),
    );
    wroteAStep(handlers);

    expect(compactionsOf(handlers)).toEqual([]);
  });

  test("an interrupted turn leaves the context alone", () => {
    const handlers = load();
    stepCompaction.startFrom(true);

    planBoard.record(
      NOW,
      written([{ content: "Read the state", status: "in_progress" }]),
    );
    wroteAStep(handlers);

    expect(compactionsOf(handlers, { outcome: "aborted" })).toEqual([]);
  });

  test("a turn with no tool call behind it leaves the context alone", () => {
    const handlers = load();
    stepCompaction.startFrom(true);

    planBoard.record(
      NOW,
      written([{ content: "Read the state", status: "in_progress" }]),
    );
    wroteAStep(handlers);

    expect(compactionsOf(handlers, { toolResults: [] })).toEqual([]);
  });

  test("one write-down compacts once, not on every later turn", () => {
    const handlers = load();
    stepCompaction.startFrom(true);

    planBoard.record(
      NOW,
      written([{ content: "Read the state", status: "in_progress" }]),
    );
    wroteAStep(handlers);

    expect(compactionsOf(handlers)).toHaveLength(1);
    expect(compactionsOf(handlers)).toEqual([]);
  });

  test("a turn the branch cannot drop anything from asks for nothing", () => {
    const handlers = load();
    stepCompaction.startFrom(true);

    planBoard.record(
      NOW,
      written([{ content: "Read the state", status: "in_progress" }]),
    );
    wroteAStep(handlers);

    expect(
      compactionsOf(handlers, {
        branch: branchOfFixture(0).filter((entry) => entry["id"] !== "e-goal"),
      }),
    ).toEqual([]);
  });

  test("a call to another tool starts no compaction", () => {
    const handlers = load();
    stepCompaction.startFrom(true);

    planBoard.record(
      NOW,
      written([{ content: "Read the state", status: "in_progress" }]),
    );
    wroteAStep(handlers, "bash");

    expect(compactionsOf(handlers)).toEqual([]);
  });

  test("clearing the plan takes the armed compaction away", () => {
    const handlers = load();
    stepCompaction.startFrom(true);

    planBoard.record(
      NOW,
      written([{ content: "Read the state", status: "in_progress" }]),
    );
    wroteAStep(handlers);

    planBoard.clear();
    wroteAStep(handlers);

    expect(compactionsOf(handlers)).toEqual([]);
  });

  test("a refused write-down starts no compaction", () => {
    const handlers = load();
    stepCompaction.startFrom(true);

    planBoard.record(
      NOW,
      written([{ content: "Read the state", status: "in_progress" }]),
    );
    handlers.get("tool_result")?.(
      { type: "tool_result", toolName: "plan", isError: true },
      {},
    );

    expect(compactionsOf(handlers)).toEqual([]);
  });

  test("a new session drops what the last run armed", () => {
    const handlers = load();
    stepCompaction.startFrom(true);

    planBoard.record(
      NOW,
      written([{ content: "Read the state", status: "in_progress" }]),
    );
    wroteAStep(handlers);

    handlers.get("session_start")?.(
      { type: "session_start" },
      { cwd: "/work", sessionManager: { getBranch: () => [] } },
    );

    expect(compactionsOf(handlers)).toEqual([]);
  });
});
