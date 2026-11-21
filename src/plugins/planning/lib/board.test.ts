import { afterEach, describe, expect, test } from "bun:test";

import { MAX_SNAPSHOTS } from "../constants";
import type { PlanFigure } from "../types";
import { planBoard } from "./board";
import { planOf } from "./steps";
import { emptyWork } from "./work";

const write = (...steps: unknown[]): PlanFigure => planOf({ steps });

const fresh = (): typeof planBoard => {
  planBoard.clear();
  return planBoard;
};

afterEach(() => {
  planBoard.clear();
});

describe("a board of write-downs", () => {
  test("a plan lands with the moment it landed", () => {
    const board = fresh();
    const start = 1_700_000_000_000;

    board.record(start, write("read the rows", "write the contract"));
    board.record(
      start + 60_000,
      write({ content: "read the rows", status: "completed" }),
    );

    expect(board.current.snapshots).toHaveLength(2);
    expect(board.current.snapshots[1].at).toBe(start + 60_000);
    expect(board.latest?.steps.map((step) => step.status)).toEqual([
      "completed",
    ]);
  });

  test("a refused call does not touch the plan the session is working", () => {
    const board = fresh();
    board.record(1, write("read the rows", "write the contract"));

    board.record(2, write({ status: "in_progress" }));

    expect(board.current.snapshots).toHaveLength(1);
    expect(board.current.snapshots[0].steps).toHaveLength(2);
  });

  test("an identical re-send is not a new state of the plan", () => {
    const board = fresh();
    const plan = write({ content: "read the rows", status: "completed" });

    board.record(1, plan);
    board.record(2, plan);
    board.record(3, plan);

    expect(board.current.snapshots).toHaveLength(1);
  });

  test("an empty list clears the board, and clearing it twice says so once", () => {
    const board = fresh();
    board.record(1, write("read the rows"));

    let notified = 0;
    const unsubscribe = board.subscribe(() => {
      notified += 1;
    });

    board.record(2, planOf({ steps: [] }));
    expect(board.empty).toBe(true);
    expect(notified).toBe(1);

    board.clear();
    expect(notified).toBe(1);
    unsubscribe();
  });
});

describe("the bound, spent where it costs least", () => {
  test("the first write-down survives a hundred and twenty-one of them", () => {
    const board = fresh();

    for (let at = 0; at <= MAX_SNAPSHOTS; at += 1) {
      board.record(at, write(`step ${String(at)}`, "read the rows"));
    }

    const { snapshots } = board.current;
    expect(snapshots).toHaveLength(MAX_SNAPSHOTS);
    expect(snapshots[0].at).toBe(0);
    expect(snapshots[snapshots.length - 1].at).toBe(MAX_SNAPSHOTS);
  });

  test("the log's activity rides on the write-down that follows it", () => {
    const board = fresh();
    const start = 1_700_000_000_000;

    board.record(start, write("read the rows"));
    board.noteWork(start + 60_000);
    board.noteWork(start + 120_000);
    board.record(
      start + 180_000,
      write({ content: "read the rows", status: "completed" }),
    );

    const [, second] = board.current.snapshots;
    expect(second.work.notes).toBe(2);
    expect(second.work.first).toBe(start + 60_000);
    expect(second.work.last).toBe(start + 120_000);

    expect(board.current.pending.notes).toBe(0);
  });

  test("a write-down the board skips leaves the logged work for the one that lands", () => {
    const board = fresh();
    const plan = write({ content: "read the rows", status: "completed" });

    board.record(10, plan);
    board.noteWork(20);
    board.record(30, plan);
    board.noteWork(40);
    board.record(
      50,
      write({ content: "read the rows", status: "in_progress" }),
    );

    expect(board.current.snapshots).toHaveLength(2);
    expect(board.current.snapshots[1].work).toEqual({
      first: 20,
      last: 40,
      notes: 2,
    });
  });

  test("a log update wakes the pane, and a refused call does not", () => {
    const board = fresh();
    board.record(1, write("read the rows"));

    let notified = 0;
    const unsubscribe = board.subscribe(() => {
      notified += 1;
    });

    board.noteWork(2);
    board.record(3, write({ status: "in_progress" }));

    expect(notified).toBe(1);
    expect(board.current.pending.notes).toBe(1);
    unsubscribe();
  });

  test("a session with no plan logs nothing, and wakes nothing", () => {
    const board = fresh();

    let notified = 0;
    const unsubscribe = board.subscribe(() => {
      notified += 1;
    });

    board.noteWork(10);
    board.noteWork(20);

    expect(board.current.pending.notes).toBe(0);
    expect(notified).toBe(0);
    unsubscribe();
  });

  test("a replay replaces the board rather than adding to it", () => {
    const board = fresh();
    board.record(1, write("the live plan"));
    board.replay([
      {
        at: 10,
        steps: planOf({ steps: ["carried across the resume"] }).steps,
        work: emptyWork(),
      },
    ]);

    expect(board.current.snapshots).toHaveLength(1);
    expect(board.current.snapshots[0].steps[0].content).toBe(
      "carried across the resume",
    );
  });
});
