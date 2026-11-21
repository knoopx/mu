import { describe, expect, test } from "bun:test";

import { LIVE_TAIL_CAP_MS } from "../constants";
import type { PlanSnapshot, PlanStep, StepClock, WorkWindow } from "../types";
import { emptyWork, windowOf } from "./work";
import {
  axisMsOf,
  clockOf,
  durationLabel,
  elapsedMsOf,
  planClockOf,
  runMsOf,
  stepTimeOf,
} from "./clock";

const step = (
  content: string,
  status: PlanStep["status"],
  at: number,
): PlanStep => ({
  at,
  content,
  status,
});

const at = (minutes: number): number => 1_700_000_000_000 + minutes * 60_000;
const minute = (minutes: number): number => minutes * 60_000;

const busy = (
  from: number,
  to: number,
  ...stampMinutes: number[]
): WorkWindow => windowOf(stampMinutes.map(at), at(from), at(to));

const working = (from: number, to: number): WorkWindow => ({
  first: at(from),
  last: at(to),
  notes: 3,
});

const write = (
  minutes: number,
  steps: PlanStep[],
  work: WorkWindow = emptyWork(),
): PlanSnapshot => ({ at: at(minutes), steps, work });

const named = (steps: StepClock[], content: string): StepClock => {
  const found = steps.find((row) => row.content === content);
  if (found === undefined) throw new Error(`no step named ${content}`);
  return found;
};

const PLAN = [
  step("read how a plugin's tool rows are drawn", "completed", 1),
  step("write the plan contract in lib/steps.ts", "in_progress", 2),
  step("draw the plan rows in the log", "pending", 3),
];

describe("a plan worked one step at a time", () => {
  test("a step keeps its clock when the whole list is sent again", () => {
    const clock = planClockOf([
      write(0, [
        step("read the rows", "in_progress", 1),
        step("write the contract", "pending", 2),
      ]),
      write(4, [
        step("read the rows", "completed", 1),
        step("write the contract", "in_progress", 2),
      ]),
      write(9, [
        step("read the rows", "completed", 1),
        step("write the contract", "completed", 2),
      ]),
    ]);

    const [first, second] = clock.steps;
    expect(runMsOf(clock, first, at(20))).toBe(4 * 60_000);
    expect(runMsOf(clock, second, at(20))).toBe(5 * 60_000);
    expect(stepTimeOf(clock, first, at(20))).toBe("4m");
    expect(clock.done).toBe(true);
  });

  test("inserting a step does not hand its clock to its neighbour", () => {
    const clock = planClockOf([
      write(0, [step("first", "in_progress", 1), step("second", "pending", 2)]),
      write(2, [
        step("first", "completed", 1),
        step("inserted", "pending", 2),
        step("second", "in_progress", 3),
      ]),
    ]);

    const second = named(clock.steps, "second");
    const inserted = named(clock.steps, "inserted");

    expect(runMsOf(clock, second, at(10))).toBe(8 * 60_000);
    expect(inserted.startedAt).toBeNull();
    expect(stepTimeOf(clock, inserted, at(10))).toBe("");
  });

  test("a step put back to pending loses the run it was credited with", () => {
    const clock = planClockOf([
      write(0, [step("the migration", "in_progress", 1)]),
      write(3, [step("the migration", "completed", 1)]),
      write(5, [step("the migration", "pending", 1)]),
    ]);

    const [only] = clock.steps;
    expect(only.startedAt).toBeNull();
    expect(only.doneAt).toBeNull();
    expect(only.workMs).toBe(0);
    expect(only.firstSeenAt).toBe(at(0));
  });

  test("two steps that read alike keep two clocks", () => {
    const clock = planClockOf(
      [
        write(0, [step("review", "pending", 1), step("review", "pending", 2)]),
        write(1, [
          step("review", "in_progress", 1),
          step("review", "pending", 2),
        ]),
        write(6, [
          step("review", "completed", 1),
          step("review", "in_progress", 2),
        ]),
      ],
      working(6, 20),
    );

    expect(clock.steps).toHaveLength(2);
    expect(runMsOf(clock, clock.steps[0], at(20))).toBe(5 * 60_000);

    expect(runMsOf(clock, clock.steps[1], at(20))).toBe(14 * 60_000);
  });

  test("a step the plan never saw at all leaves the clock with it", () => {
    const clock = planClockOf([
      write(0, [step("kept", "in_progress", 1), step("dropped", "pending", 2)]),
      write(6, [step("kept", "completed", 1)]),
    ]);

    expect(clock.steps.map((row) => row.content)).toEqual(["kept"]);
  });
});

describe("an interval is owned by the steps that moved during it", () => {
  test("a step nobody wrote `in_progress` still takes its share of the interval", () => {
    const clock = planClockOf([
      write(0, [
        step("read the rows", "in_progress", 1),
        step("write the contract", "pending", 2),
      ]),
      write(
        9,
        [
          step("read the rows", "completed", 1),
          step("write the contract", "completed", 2),
        ],
        busy(0, 9, 1, 3, 5, 7),
      ),
    ]);

    const [first, second] = clock.steps;

    expect(runMsOf(clock, first, at(20))).toBe(3 * 60_000);
    expect(runMsOf(clock, second, at(20))).toBe(3 * 60_000);
    expect(stepTimeOf(clock, second, at(20))).toBe("3m");
    expect(second.startedAt).toBe(at(1));
    expect(second.doneAt).toBe(at(7));
  });

  test("batched completions share one interval instead of each claiming all of it", () => {
    const clock = planClockOf([
      write(0, [
        step("first", "in_progress", 1),
        step("second", "pending", 2),
        step("third", "pending", 3),
      ]),
      write(
        30,
        [
          step("first", "completed", 1),
          step("second", "completed", 2),
          step("third", "completed", 3),
        ],
        busy(0, 30, 1, 29),
      ),
    ]);

    const runs = clock.steps.map((row) => runMsOf(clock, row, at(40)));

    expect(runs.every((ms) => Math.abs(ms - (28 * 60_000) / 3) <= 1_000)).toBe(
      true,
    );
    expect(runs.reduce((total, ms) => total + ms, 0)).toBeCloseTo(
      28 * 60_000,
      -3,
    );
  });

  test("a step left `in_progress` while the work moved on stops eating the later steps' time", () => {
    const clock = planClockOf([
      write(0, [
        step("the reader", "in_progress", 1),
        step("the lens", "pending", 2),
      ]),
      write(
        10,
        [
          step("the reader", "in_progress", 1),
          step("the lens", "in_progress", 2),
        ],
        busy(0, 10, 1, 9),
      ),
      write(
        20,
        [step("the reader", "completed", 1), step("the lens", "completed", 2)],
        busy(10, 20, 11, 19),
      ),
    ]);

    const reader = named(clock.steps, "the reader");
    const lens = named(clock.steps, "the lens");

    expect(runMsOf(clock, reader, at(30))).toBe(12 * 60_000);
    expect(runMsOf(clock, lens, at(30))).toBe(4 * 60_000);
  });

  test("an interval the plan says nobody was working credits nobody", () => {
    const clock = planClockOf([
      write(0, [step("waiting", "pending", 1)]),
      write(30, [step("waiting", "pending", 1)]),
    ]);

    expect(clock.steps[0].workMs).toBe(0);
    expect(stepTimeOf(clock, clock.steps[0], at(40))).toBe("");
  });

  test("an interval the log said nothing about stands whole", () => {
    const clock = planClockOf([
      write(0, [step("one step", "in_progress", 1)]),
      write(6, [step("one step", "completed", 1)]),
    ]);

    expect(clock.steps[0].workMs).toBe(6 * 60_000);
  });
});

describe("a run's edges are where the log moved", () => {
  test("a write-down written late does not lengthen the step it closed", () => {
    const clock = planClockOf([
      write(0, [step("the reader", "in_progress", 1)]),
      write(10, [step("the reader", "completed", 1)], busy(0, 10, 1, 2, 3)),
    ]);

    const [only] = clock.steps;
    expect(runMsOf(clock, only, at(60))).toBe(2 * 60_000);
    expect(only.startedAt).toBe(at(1));
    expect(only.doneAt).toBe(at(3));
  });

  test("a step still running is measured only as far as the log still agrees", () => {
    const pending = busy(0, 2, 1, 2);
    const clock = planClockOf(
      [write(0, [step("still going", "in_progress", 1)])],
      pending,
    );

    const [only] = clock.steps;
    expect(only.startedAt).toBe(at(1));

    expect(runMsOf(clock, only, at(120))).toBe(
      minute(2) - minute(1) + LIVE_TAIL_CAP_MS,
    );
  });

  test("a step that began this second has no figure to print", () => {
    const clock = planClockOf([
      write(0, [step("just begun", "in_progress", 1)]),
    ]);

    expect(stepTimeOf(clock, clock.steps[0], at(0))).toBe("");
  });
});

describe("what the plan adds up to", () => {
  const clock = planClockOf([write(0, PLAN), write(3, PLAN)]);

  test("the counts follow the steps the pane is shown", () => {
    expect(clock.counts.total).toBe(3);
    expect(clock.counts.completed).toBe(1);
    expect(clock.counts.inProgress).toBe(1);
    expect(clock.counts.pending).toBe(1);
  });

  test("a running plan's axis runs to the second it is drawn at", () => {
    const live = planClockOf([write(0, [step("one step", "in_progress", 1)])]);

    expect(axisMsOf(live, at(9))).toBe(9 * 60_000);
    expect(axisMsOf(live, at(40))).toBe(40 * 60_000);
  });

  test("a plan with nothing running stops its axis at the last report", () => {
    const finished = planClockOf([
      write(0, [step("one step", "in_progress", 1)]),
      write(4, [step("one step", "completed", 1)]),
    ]);

    expect(axisMsOf(finished, at(120))).toBe(4 * 60_000);
    expect(elapsedMsOf(finished, at(120))).toBe(4 * 60_000);
  });

  test("the active step is the live one, and elapsed runs from the first write-down", () => {
    expect(clock.active?.content).toBe(
      "write the plan contract in lib/steps.ts",
    );
    expect(elapsedMsOf(clock, at(10))).toBe(10 * 60_000);
    expect(clock.revisions).toBe(2);
  });

  test("a plan the board never saw is a plan with no clock", () => {
    const empty = planClockOf([]);
    expect(empty.steps).toEqual([]);
    expect(empty.beganAt).toBe(0);
    expect(elapsedMsOf(empty, at(10))).toBe(0);
    expect(empty.live).toBeNull();
  });

  test("the open stretch belongs to the steps the plan says are running, and only them", () => {
    const clock = planClockOf(
      [
        write(0, [
          step("running", "in_progress", 1),
          step("waiting", "pending", 2),
        ]),
      ],
      working(0, 4),
    );

    expect(clock.live?.claimants).toEqual(["running"]);

    const [running, waiting] = clock.steps;
    expect(stepTimeOf(clock, running, at(4))).toBe("4m");
    expect(runMsOf(clock, waiting, at(4))).toBe(0);
    expect(stepTimeOf(clock, waiting, at(4))).toBe("");
  });

  test("a running step shares the open stretch with the others the plan names", () => {
    const clock = planClockOf(
      [
        write(0, [
          step("first", "in_progress", 1),
          step("second", "in_progress", 2),
        ]),
      ],
      working(0, 10),
    );

    expect(clock.live?.claimants).toEqual(["first", "second"]);
    expect(clock.steps.map((row) => stepTimeOf(clock, row, at(10)))).toEqual([
      "5m",
      "5m",
    ]);
  });

  test("a dropped write-down costs a gap, not the plan's start", () => {
    const folded = clockOf([write(0, PLAN), write(7, PLAN)]);
    expect(folded.beganAt).toBe(at(0));
    expect(folded.updatedAt).toBe(at(7));
  });
});

describe("a run time, said in the shortest form that still says it", () => {
  test("seconds, then minutes, then hours", () => {
    expect(durationLabel(8_400)).toBe("8s");
    expect(durationLabel(0)).toBe("0s");
    expect(durationLabel(4 * 60_000)).toBe("4m");
    expect(durationLabel(4 * 60_000 + 5_000)).toBe("4m 05s");
    expect(durationLabel(2 * 3_600_000 + 4 * 60_000)).toBe("2h 04m");
  });

  test("the figure never runs past two parts however long the plan ran", () => {
    expect(durationLabel(40 * 24 * 3_600_000)).toBe("960h 00m");
    expect(durationLabel(-5_000)).toBe("0s");
  });
});
