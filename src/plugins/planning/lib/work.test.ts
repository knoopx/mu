import { describe, expect, test } from "bun:test";

import { LIVE_TAIL_CAP_MS } from "../constants";
import {
  emptyWork,
  liveMsOf,
  logged,
  noted,
  stampsOfEntries,
  windowOf,
  workedMsOf,
} from "./work";

const minute = (m: number): number => m * 60_000;
const at = (m: number): number => 1_700_000_000_000 + minute(m);

const entry = (
  minutes: number | null,
  type = "message",
): Record<string, unknown> => ({
  type,
  id: `entry-${String(minutes)}-${type}`,
  parentId: null,
  ...(minutes === null
    ? {}
    : { timestamp: new Date(at(minutes)).toISOString() }),
  message: { role: "toolResult", toolCallId: "x", content: [] },
});

describe("the window a run of log updates leaves", () => {
  test("the first and last moment of activity, and how much there was", () => {
    const stamps = [at(1), at(2), at(3.5)];

    const work = windowOf(stamps, at(0), at(4));

    expect(logged(work)).toBe(true);
    expect(work.first).toBe(at(1));
    expect(work.last).toBe(at(3.5));
    expect(work.notes).toBe(3);
  });

  test("activity outside the interval is not this interval's work", () => {
    const stamps = [at(0), at(0.5), at(9), at(20)];

    const work = windowOf(stamps, at(4), at(10));

    expect(work.first).toBe(at(9));
    expect(work.last).toBe(at(9));
    expect(work.notes).toBe(1);
  });

  test("an interval the log says nothing about is logged as nothing", () => {
    const work = windowOf([at(1), at(2)], at(5), at(8));

    expect(logged(work)).toBe(false);
    expect(work.notes).toBe(0);
  });

  test("folding notes in one at a time answers the same as the whole run", () => {
    let work = emptyWork();
    for (const m of [4, 6, 9]) work = noted(work, at(m));

    expect(work).toEqual(
      windowOf([at(2), at(4), at(6), at(9), at(12)], at(3), at(10)),
    );
  });
});

describe("what an interval was worked for", () => {
  test("the dead air at either edge falls off", () => {
    const work = windowOf([at(1), at(2), at(3)], at(0), at(4));

    expect(workedMsOf(at(0), at(4), work)).toBe(2 * 60_000);
  });

  test("a gap inside the interval stands as work", () => {
    const work = windowOf([at(0.5), at(9.5)], at(0), at(10));

    expect(workedMsOf(at(0), at(10), work)).toBe(9 * 60_000);
  });

  test("an interval with nothing logged stands whole", () => {
    expect(workedMsOf(at(0), at(3), emptyWork())).toBe(3 * 60_000);
  });

  test("an interval that has not happened yet measures nothing", () => {
    expect(workedMsOf(at(5), at(5), emptyWork())).toBe(0);
    expect(workedMsOf(at(6), at(5), emptyWork())).toBe(0);
  });
});

describe("a step still being worked", () => {
  test("the figure runs to this second while the log keeps moving", () => {
    const work = windowOf([at(1), at(3)], at(0), at(3));

    expect(liveMsOf(at(0), at(5), work)).toBe(4 * 60_000);
  });

  test("it stops growing once the log has gone quiet", () => {
    const work = windowOf([at(1), at(3)], at(0), at(3));

    expect(liveMsOf(at(0), at(120), work)).toBe(
      3 * 60_000 - 1 * 60_000 + LIVE_TAIL_CAP_MS,
    );
  });

  test("a step with nothing logged yet counts from its write-down, and holds there too", () => {
    expect(liveMsOf(at(0), at(1), emptyWork())).toBe(60_000);
    expect(liveMsOf(at(0), at(600), emptyWork())).toBe(LIVE_TAIL_CAP_MS);
  });

  test("a run that has not started yet has no figure", () => {
    expect(liveMsOf(at(10), at(4), windowOf([at(11)], at(10), at(12)))).toBe(0);
  });
});

describe("the moments a session file recorded", () => {
  test("messages and run boundaries count; the rest do not", () => {
    const entries = [
      entry(0),
      entry(2),
      entry(4, "compaction"),
      {
        type: "model_change",
        id: "m",
        parentId: null,
        timestamp: "2020-01-01T00:00:00Z",
      },
    ];

    expect(stampsOfEntries(entries)).toEqual([at(0), at(2), at(4)]);
  });

  test("an entry with no stamp, and an entry that is not an entry, are skipped", () => {
    const entries = [entry(null), null, "not an entry", [], entry(7)];

    expect(stampsOfEntries(entries)).toEqual([at(7)]);
  });

  test("a list that is not a list is a session with no clock", () => {
    expect(stampsOfEntries("nope" as unknown as unknown[])).toEqual([]);
  });
});
