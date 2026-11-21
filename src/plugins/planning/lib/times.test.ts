import { afterEach, describe, expect, test } from "bun:test";

import { planBoard } from "./board";
import { planOf } from "./steps";
import { laneTimesFor, planLaneRowsOf } from "./times";

const minute = (m: number) => m * 60_000;
const ago = (m: number) => Date.now() - m * minute(1);

const first = planOf({
  steps: [
    { content: "read the layout", status: "in_progress" },
    "fold the clock",
    "draw the lane",
  ],
});

const second = planOf({
  steps: [
    { content: "read the layout", status: "completed" },
    { content: "fold the clock", status: "in_progress" },
    "draw the lane",
  ],
});

const third = planOf({
  steps: [
    { content: "read the layout", status: "completed" },
    { content: "fold the clock", status: "completed" },
    { content: "draw the lane", status: "in_progress" },
  ],
});

afterEach(() => {
  planBoard.clear();
});

describe("the timings a plan row is allowed to print", () => {
  test("the newest write-down carries the durations the pane is drawing", () => {
    planBoard.record(ago(30), first);
    planBoard.record(ago(24), second);
    planBoard.record(ago(18), third);

    for (const at of [ago(17), ago(10), ago(4), ago(1)]) planBoard.noteWork(at);

    const rows = planLaneRowsOf(third, Date.now());

    expect(rows.rows.map((row) => row.duration)).toEqual(["6m", "6m", "17m"]);
    expect(rows.live).toBe(true);
  });

  test("a running step the log has gone quiet on is not measured past the silence", () => {
    planBoard.record(ago(30), first);
    planBoard.record(ago(24), second);
    planBoard.record(ago(18), third);

    const rows = planLaneRowsOf(third, Date.now());

    expect(rows.rows[2].duration).toBe("10m");
    expect(rows.rows[0].duration).toBe("6m");
  });

  test("a call the board has moved past prints no durations at all", () => {
    planBoard.record(ago(30), first);
    planBoard.record(ago(24), second);
    planBoard.record(ago(18), third);

    const older = planLaneRowsOf(second, Date.now());

    expect(older.live).toBe(false);
    expect(older.rows.map((row) => row.duration)).toEqual(["", "", ""]);
    expect(laneTimesFor(second, Date.now())).toEqual([]);
  });

  test("a step nobody began prints nothing even in the newest row", () => {
    planBoard.record(ago(10), first);

    const rows = planLaneRowsOf(first, Date.now());

    expect(rows.rows.map((row) => row.duration)).toEqual(["10m", "", ""]);
  });

  test("a step the plan only ever says `completed` still takes its interval", () => {
    const batched = planOf({
      steps: [
        { content: "read the layout", status: "completed" },
        { content: "fold the clock", status: "completed" },
        "draw the lane",
      ],
    });

    planBoard.record(ago(10), first);
    planBoard.record(ago(4), batched);

    const rows = planLaneRowsOf(batched, Date.now());

    expect(rows.rows.map((row) => row.duration)).toEqual(["3m", "3m", ""]);
  });

  test("an empty board gives a row its lane with no figures", () => {
    const rows = planLaneRowsOf(first, Date.now());

    expect(rows.rows).toHaveLength(3);
    expect(rows.rows.every((row) => row.duration === "")).toBe(true);
    expect(rows.live).toBe(false);
  });

  test("the row draws the answer's own budget, and no more", () => {
    const long = planOf({
      steps: Array.from({ length: 30 }, (_unused, at) => ({
        content: `step ${String(at + 1)}`,
        status: at === 0 ? "in_progress" : "pending",
      })),
    });
    planBoard.record(ago(4), long);

    const rows = planLaneRowsOf(long, Date.now());

    expect(rows.rows.length).toBeLessThanOrEqual(20);
    expect(rows.rows.length).toBe(long.shown);
    expect(rows.rows[0].duration).not.toBe("");
  });
});
