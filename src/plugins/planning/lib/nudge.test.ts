import { describe, expect, test } from "bun:test";

import {
  NUDGE_AFTER_CALLS,
  NUDGE_MAX_CALLS,
  NUDGE_MESSAGE_TYPE,
} from "../constants";
import { nudgeGapOf, nudgeMessageOf, nudgeTextOf, scanContext } from "./nudge";
import type { NudgePlan, NudgeScan } from "./nudge";

const MINUTE_MS = 60_000;
const NOW = 1_700_000_000_000;

const call = (name: string): Record<string, unknown> => ({
  role: "assistant",
  content: [
    {
      type: "toolCall",
      id: `call-${name}-${Math.random()}`,
      name,
      arguments: {},
    },
  ],
});

const calls = (...names: string[]): Record<string, unknown> => ({
  role: "assistant",
  content: names.map((name) => ({
    type: "toolCall",
    id: `call-${name}-${Math.random()}`,
    name,
    arguments: {},
  })),
});

const result = (name = "bash"): Record<string, unknown> => ({
  role: "toolResult",
  toolCallId: `call-${name}-${Math.random()}`,
  toolName: name,
  content: [{ type: "text", text: "ok" }],
  isError: false,
});

const prose = (
  text = "Done — the tree is clean.",
): Record<string, unknown> => ({
  role: "assistant",
  content: [{ type: "text", text }],
});

const run = (
  count: number,
  after: Record<string, unknown>[] = [],
): Record<string, unknown>[] => [
  call("plan"),
  result("plan"),
  ...Array.from({ length: count }, () => result()),
  ...after,
];

const plan = (
  steps: Array<[string, "pending" | "in_progress" | "completed"]>,
  updatedAt = NOW - 10 * MINUTE_MS,
): NudgePlan => ({
  updatedAt,
  steps: steps.map(([content, status], at) => ({
    at: at + 1,
    content,
    status,
  })),
});

const working = plan([
  ["Read the log's column heads", "completed"],
  ["Add the board store", "completed"],
  ["Fold the clock out of the write-downs", "in_progress"],
  ["Draw the lane in the pane", "pending"],
  ["Grade the lane in paint", "pending"],
]);

const adrift = (count: number): Record<string, unknown>[] =>
  Array.from({ length: count }, () => result());

const scan = (messages: readonly unknown[]): NudgeScan => scanContext(messages);

describe("the read of a request", () => {
  test("counts the results that landed after the newest plan call", () => {
    expect(scan(run(4)).sinceCalls).toBe(5);
  });

  test("an older write-down does not count once a newer one stands", () => {
    const messages = [
      ...run(30),
      call("plan"),
      result("plan"),
      ...Array.from({ length: 3 }, () => result()),
    ];
    expect(scan(messages).sinceCalls).toBe(4);
  });

  test("no plan call in the request is a different fact from a fresh one", () => {
    expect(scan(adrift(9)).sinceCalls).toBeNull();
  });

  test("a request that ends on prose is not a decision point", () => {
    expect(scan(run(20, [prose()])).atDecision).toBe(false);
  });

  test("a request that ends on a tool result is one", () => {
    expect(scan(run(2)).atDecision).toBe(true);
  });
});

describe("what the nudge says", () => {
  const told = (input: {
    plan: NudgePlan | null;
    messages: readonly unknown[];
    now?: number;
  }) =>
    nudgeTextOf({
      plan: input.plan,
      scan: scan(input.messages),
      now: input.now ?? NOW,
    });

  test("a plan written a moment ago is left alone", () => {
    expect(told({ plan: working, messages: run(2) })).toBe("");
  });

  test("the threshold is a run of calls, not one call", () => {
    const justUnder = Array.from({ length: NUDGE_AFTER_CALLS - 2 }, () =>
      result(),
    );
    expect(
      told({
        plan: working,
        messages: [call("plan"), result("plan"), ...justUnder],
      }),
    ).toBe("");

    const at = Array.from({ length: NUDGE_AFTER_CALLS - 1 }, () => result());
    expect(
      told({ plan: working, messages: [call("plan"), result("plan"), ...at] }),
    ).not.toBe("");
  });

  test("a plan that has fallen behind the work is named with its figures", () => {
    const text = told({ plan: working, messages: run(20) });

    expect(text).toContain("stood unchanged for 21 tool calls");
    expect(text).toContain("2 completed, 1 in_progress, 2 pending");
    expect(text).toContain('"Fold the clock out of the write-downs"');
    expect(text).toContain("re-send the whole list now");
  });

  test("a plan that shows nothing started says so in those words", () => {
    const none = plan([
      ["Read the panel state", "pending"],
      ["Add the surface", "pending"],
    ]);

    expect(told({ plan: none, messages: run(20) })).toContain(
      "nothing has started",
    );
  });

  test("a finished plan is the one list that should stop changing", () => {
    const done = plan([
      ["Add the board store", "completed"],
      ["Draw the lane", "completed"],
    ]);

    expect(told({ plan: done, messages: run(200) })).toBe("");
  });

  test("no plan at all is silence, not a complaint", () => {
    expect(told({ plan: null, messages: run(200) })).toBe("");
  });

  test("a model writing the close of a turn is not interrupted", () => {
    expect(told({ plan: working, messages: run(200, [prose()]) })).toBe("");
  });

  test("a plan the request no longer carries is asked for once it has aged", () => {
    const aged = told({
      plan: working,
      messages: adrift(200),
      now: NOW + 4 * MINUTE_MS,
    });
    expect(aged).toContain("no longer in the model's context");
    expect(aged).toContain("4m");

    const fresh = told({
      plan: { ...working, updatedAt: NOW },
      messages: adrift(200),
      now: NOW + 30_000,
    });
    expect(fresh).toBe("");
  });

  test("an unstamped write-down is never aged", () => {
    expect(
      told({
        plan: plan([["Draw the lane", "pending"]], 0),
        messages: adrift(200),
        now: NOW + MINUTE_MS * 60,
      }),
    ).toBe("");
  });

  test("a long step is quoted as a line, not as a paragraph", () => {
    const long = plan([
      [
        "Rewrite the whole composer band so the panel table measures its columns before any row renders, which is a lot of sentence for one step of a plan",
        "in_progress",
      ],
    ]);

    const line = told({ plan: long, messages: run(20) });
    expect(line).toContain("…");
    expect(line.split("\n").some((row) => row.length > 400)).toBe(false);
  });
});

describe("how much the nudge backs off", () => {
  test("the first reminder comes after a short run of calls", () => {
    expect(nudgeGapOf(0)).toBe(NUDGE_AFTER_CALLS);
  });

  test("each unanswered reminder costs the next one more drift", () => {
    expect(nudgeGapOf(1)).toBe(24);
    expect(nudgeGapOf(2)).toBe(56);
    expect(nudgeGapOf(3)).toBe(120);
  });

  test("the steps grow to a width and stay there", () => {
    expect(nudgeGapOf(3) - nudgeGapOf(2)).toBe(64);
    expect(nudgeGapOf(4) - nudgeGapOf(3)).toBe(NUDGE_MAX_CALLS);
    expect(nudgeGapOf(5) - nudgeGapOf(4)).toBe(NUDGE_MAX_CALLS);
    expect(nudgeGapOf(9) - nudgeGapOf(8)).toBe(NUDGE_MAX_CALLS);
    expect(nudgeGapOf(40) - nudgeGapOf(39)).toBe(NUDGE_MAX_CALLS);
  });

  test("a second request after the first is silent at the same drift", () => {
    const first = nudgeTextOf({ plan: working, scan: scan(run(10)), now: NOW });
    const second = nudgeTextOf({
      plan: working,
      scan: scan(run(10)),
      now: NOW,
      nudges: 1,
    });

    expect(first).not.toBe("");
    expect(second).toBe("");
  });

  test("a run far past its plan is heard from once per wide step, not once a request", () => {
    const six = { plan: working, now: NOW, nudges: 6 } as const;

    expect(nudgeTextOf({ ...six, scan: scan(run(400)) })).toBe("");
    expect(nudgeTextOf({ ...six, scan: scan(run(406)) })).toBe("");
    expect(nudgeTextOf({ ...six, scan: scan(run(407)) })).not.toBe("");
  });
});

describe("the message it arrives as", () => {
  test("is pi's custom message, hidden from the human's side of the app", () => {
    const message = nudgeMessageOf("re-send the list", NOW);

    expect(message.role).toBe("custom");
    expect(message.customType).toBe(NUDGE_MESSAGE_TYPE);
    expect(message.display).toBe(false);
    expect(message.timestamp).toBe(NOW);
    expect(message.content).toEqual([
      { type: "text", text: "re-send the list" },
    ]);
  });
});
