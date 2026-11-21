import { describe, expect, test } from "bun:test";

import { planOf } from "./steps";
import { planSnapshotsOfEntries } from "./entries";

const moment = (minutes: number): string =>
  new Date(1_700_000_000_000 + minutes * 60_000).toISOString();

const callEntry = (
  id: string,
  minutes: number,
  name: string,
  args: unknown,
): Record<string, unknown> => ({
  type: "message",
  id: `entry-call-${id}`,
  parentId: null,
  timestamp: moment(minutes),
  message: {
    role: "assistant",
    content: [{ type: "toolCall", id, name, arguments: args }],
  },
});

const resultEntry = (
  id: string,
  minutes: number,
  details: unknown,
): Record<string, unknown> => ({
  type: "message",
  id: `entry-result-${id}`,
  parentId: null,
  timestamp: moment(minutes),
  message: { role: "toolResult", toolCallId: id, content: [], details },
});

const planCall = (
  id: string,
  minutes: number,
  params: { steps: readonly unknown[] },
): Record<string, unknown>[] => {
  const figure = planOf(params);
  return [
    callEntry(id, minutes, "plan", params),
    resultEntry(id, minutes + 0.02, figure),
  ];
};

const statuses = (entries: readonly unknown[]): string[][] =>
  planSnapshotsOfEntries(entries).snapshots.map((snapshot) =>
    snapshot.steps.map((step) => step.status),
  );

describe("a session's plan calls, read from its file", () => {
  test("the write-downs come back in order, with the moment each landed", () => {
    const entries = [
      ...planCall("a", 0, { steps: ["read the rows", "write the contract"] }),
      ...planCall("b", 5, {
        steps: [
          { content: "read the rows", status: "completed" },
          { content: "write the contract", status: "in_progress" },
        ],
      }),
    ];

    const read = planSnapshotsOfEntries(entries);
    expect(read.unreadable).toBe(0);
    expect(read.snapshots).toHaveLength(2);
    expect(statuses(entries)).toEqual([
      ["pending", "pending"],
      ["completed", "in_progress"],
    ]);
    expect(read.snapshots[1].at).toBe(
      new Date(1_700_000_000_000 + 5.02 * 60_000).getTime(),
    );
  });

  test("the log between two write-downs comes back as the interval's activity", () => {
    const entries = [
      ...planCall("a", 0, {
        steps: [{ content: "read the rows", status: "in_progress" }],
      }),
      callEntry("x", 2, "bash", { command: "bun test" }),
      resultEntry("x", 4, { status: "ok" }),
      ...planCall("b", 6, {
        steps: [{ content: "read the rows", status: "completed" }],
      }),
    ];

    const read = planSnapshotsOfEntries(entries);
    const [, second] = read.snapshots;

    expect(second.work.notes).toBe(4);
    expect(second.work.first).toBe(
      new Date(1_700_000_000_000 + 2 * 60_000).getTime(),
    );
    expect(second.work.last).toBe(
      new Date(1_700_000_000_000 + 6.02 * 60_000).getTime(),
    );
  });

  test("what ran after the newest write-down comes back as the open stretch", () => {
    const entries = [
      ...planCall("a", 0, {
        steps: [{ content: "still working", status: "in_progress" }],
      }),
      callEntry("x", 3, "bash", { command: "bun test" }),
      resultEntry("x", 5, { status: "ok" }),
    ];

    const read = planSnapshotsOfEntries(entries);

    expect(read.pending.notes).toBe(2);
    expect(read.pending.first).toBe(
      new Date(1_700_000_000_000 + 3 * 60_000).getTime(),
    );
    expect(read.pending.last).toBe(
      new Date(1_700_000_000_000 + 5 * 60_000).getTime(),
    );
  });

  test("a call that is not `plan` is not a plan", () => {
    const entries = [
      callEntry("x", 0, "read", { path: "src/main.ts" }),
      resultEntry("x", 0, { status: "ok", steps: [{ content: "not a step" }] }),
    ];

    expect(planSnapshotsOfEntries(entries).snapshots).toEqual([]);
  });

  test("a refused call leaves the plan the session was working alone", () => {
    const refused = planOf({ steps: [{ status: "in_progress" }] });
    const entries = [
      ...planCall("a", 0, { steps: ["read the rows"] }),
      callEntry("b", 4, "plan", { steps: [{ status: "in_progress" }] }),
      resultEntry("b", 4, refused),
    ];

    expect(statuses(entries)).toEqual([["pending"]]);
  });

  test("a cleared plan starts the history over", () => {
    const entries = [
      ...planCall("a", 0, { steps: ["first plan"] }),
      ...planCall("b", 3, { steps: [] }),
      ...planCall("c", 6, { steps: ["second plan", "after the clear"] }),
    ];

    const read = planSnapshotsOfEntries(entries);
    expect(read.snapshots).toHaveLength(1);
    expect(read.snapshots[0].steps.map((step) => step.content)).toEqual([
      "second plan",
      "after the clear",
    ]);
  });

  test("a call still running when the session was written is not a plan", () => {
    const entries = [
      ...planCall("a", 0, { steps: ["settled"] }),
      callEntry("b", 5, "plan", { steps: ["still streaming"] }),
    ];

    expect(planSnapshotsOfEntries(entries).snapshots).toHaveLength(1);
  });

  test("a call with no details falls back to what it asked for", () => {
    const entries = [
      callEntry("a", 0, "plan", { steps: ["an older build wrote this"] }),
      {
        type: "message",
        id: "entry-result-a",
        parentId: null,
        timestamp: moment(0.02),
        message: { role: "toolResult", toolCallId: "a", content: [] },
      },
    ];

    const read = planSnapshotsOfEntries(entries);
    expect(read.snapshots).toHaveLength(1);
    expect(read.snapshots[0].steps[0].content).toBe(
      "an older build wrote this",
    );
  });

  test("an unreadable entry is skipped, and a stamp the file lacks does not invent a clock", () => {
    const entries = [
      {
        type: "message",
        id: "no-stamp",
        parentId: null,
        message: {
          role: "assistant",
          content: [
            {
              type: "toolCall",
              id: "a",
              name: "plan",
              arguments: { steps: ["undated"] },
            },
          ],
        },
      },
      {
        type: "message",
        id: "no-stamp-result",
        parentId: null,
        message: {
          role: "toolResult",
          toolCallId: "a",
          content: [],
          details: planOf({ steps: ["undated"] }),
        },
      },
      "not an entry at all",
      null,
    ];

    const read = planSnapshotsOfEntries(entries);
    expect(read.snapshots).toHaveLength(1);
    expect(Number.isNaN(read.snapshots[0].at)).toBe(false);
    expect(read.snapshots[0].at).toBe(0);
  });
});
