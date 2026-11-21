import { describe, expect, test } from "bun:test";

import type { TranscriptItem } from "../agent/transcriptState";
import {
  TRANSCRIPT_ROW_STRIDE,
  TRANSCRIPT_TAIL_PROBE_ROWS,
  pointRowAt,
  transcriptPointRows,
  transcriptRowCount,
} from "./transcriptPoints";

const T0 = 1_700_000_000_000;
const at = (seconds: number): number => T0 + seconds * 1_000;

const asked = (text: string, seconds: number): TranscriptItem => ({
  kind: "user",
  id: `u-${text}`,
  text,
  ts: at(seconds),
});

const said = (text: string, seconds: number): TranscriptItem => ({
  kind: "assistant",
  id: `a-${text}`,
  text,
  streaming: false,
  startTs: at(seconds),
});

const ran = (name: string, seconds: number): TranscriptItem => ({
  kind: "tool",
  id: `t-${name}`,
  toolCallId: `c-${name}`,
  name,
  args: {},
  status: "ok",
  output: "",
  startTs: at(seconds),
});

const saidWithoutAClock = (text: string): TranscriptItem => ({
  kind: "assistant",
  id: `a-${text}`,
  text,
  streaming: false,
});

const oneTurn = (): TranscriptItem[] => [
  asked("time the plan's steps", 0),
  said("reading the clock first", 60),
  ran("plan", 90),
  ran("bash", 120),
  said("folded it into the lane", 180),
  ran("edit", 210),
];

describe("the point a moment belongs to", () => {
  test("a moment inside a turn lands on that turn, not on the call inside it", () => {
    expect(pointRowAt(oneTurn(), at(100))).toBe(2);
    expect(pointRowAt(oneTurn(), at(150))).toBe(2);
  });

  test("the point rows the log walks are the same rows, in the same order", () => {
    expect(transcriptPointRows(oneTurn())).toEqual([0, 2, 8]);
    expect(pointRowAt(oneTurn(), at(200))).toBe(8);
  });

  test("a moment before every turn lands on the first of them", () => {
    expect(pointRowAt(oneTurn(), at(-600))).toBe(0);
  });

  test("a moment after everything lands on the last turn", () => {
    expect(pointRowAt(oneTurn(), at(3_600))).toBe(8);
  });

  test("a turn the log never stamped is never read as the match", () => {
    const items: TranscriptItem[] = [
      saidWithoutAClock("an old answer"),
      asked("and now this", 60),
      said("working", 90),
    ];

    expect(pointRowAt(items, at(75))).toBe(2);
    expect(pointRowAt(items, at(75)) !== 0).toBe(true);
  });

  test("a log with no turn in it has no point to reveal", () => {
    expect(pointRowAt([ran("plan", 0), ran("bash", 30)], at(20))).toBeNull();
    expect(pointRowAt([], at(20))).toBeNull();
  });

  test("a user message with no stamp still opens the log when nothing else does", () => {
    const items: TranscriptItem[] = [
      { kind: "user", id: "u-1", text: "no stamp on this one" },
      ran("plan", 0),
    ];

    expect(pointRowAt(items, at(10))).toBe(0);
  });
});

describe("the rows the log's list holds", () => {
  test("n items are 2n−1 rows: every item's row and the air before it", () => {
    expect(transcriptRowCount(oneTurn())).toBe(
      oneTurn().length * TRANSCRIPT_ROW_STRIDE - 1 + TRANSCRIPT_TAIL_PROBE_ROWS,
    );
    expect(transcriptRowCount(oneTurn())).toBe(11 + TRANSCRIPT_TAIL_PROBE_ROWS);
  });

  test("a log of one row has no end past its first row, and an empty one has no rows", () => {
    expect(transcriptRowCount([ran("plan", 0)])).toBe(
      1 + TRANSCRIPT_TAIL_PROBE_ROWS,
    );
    expect(transcriptRowCount([])).toBe(0);
  });

  test("every point the chord walks is a row the list holds", () => {
    const items = oneTurn();
    const rows = transcriptRowCount(items);
    for (const row of transcriptPointRows(items)) {
      expect(row < rows).toBe(true);
    }
  });
});

describe("a conversation over a night", () => {
  const localAt = (
    year: number,
    month: number,
    day: number,
    hour: number,
  ): number => new Date(year, month - 1, day, hour, 0, 0, 0).getTime();

  const MON_EVENING = localAt(2026, 11, 16, 21);
  const TUE_MORNING = localAt(2026, 11, 17, 9);

  const user = (id: string, ts: number): TranscriptItem => ({
    kind: "user",
    id,
    text: id,
    ts,
  });

  const reply = (id: string, ts: number): TranscriptItem => ({
    kind: "assistant",
    id,
    text: id,
    streaming: false,
    startTs: ts,
  });

  const crossed = (): TranscriptItem[] => [
    user("mon-ask", MON_EVENING),
    reply("mon-answer", MON_EVENING),
    user("tue-ask", TUE_MORNING),
    reply("tue-answer", TUE_MORNING),
  ];

  test("the seam is a row, so the count carries it", () => {
    expect(transcriptRowCount(crossed())).toBe(
      5 * TRANSCRIPT_ROW_STRIDE - 1 + TRANSCRIPT_TAIL_PROBE_ROWS,
    );
  });

  test("a point below the seam stands two rows lower than its index says", () => {
    const items = crossed();
    const rows = transcriptPointRows(items);

    expect(rows[0]).toBe(0);
    expect(rows[1]).toBe(2);

    expect(rows[2]).toBe(6);
    expect(rows[3]).toBe(8);
  });

  test("a log over two nights shifts each point row by the seams above it", () => {
    const WED_MORNING = localAt(2026, 11, 18, 8);
    const items: TranscriptItem[] = [
      user("mon-ask", MON_EVENING),
      reply("mon-answer", MON_EVENING),
      {
        kind: "tool",
        id: "mon-call",
        toolCallId: "mon-call",
        name: "read",
        args: {},
        status: "ok",
        output: "",
        startTs: MON_EVENING,
      },
      user("tue-ask", TUE_MORNING),
      reply("tue-answer", TUE_MORNING),
      user("wed-ask", WED_MORNING),
    ];

    expect(transcriptPointRows(items)).toEqual([0, 2, 8, 10, 14]);
    expect(transcriptRowCount(items)).toBe(15 + TRANSCRIPT_TAIL_PROBE_ROWS);
    expect(pointRowAt(items, WED_MORNING)).toBe(14);
    expect(pointRowAt(items, TUE_MORNING)).toBe(10);
  });

  test("a moment of the new day lands on the turn it fell inside, seam included", () => {
    const items = crossed();

    expect(pointRowAt(items, TUE_MORNING)).toBe(8);

    expect(pointRowAt(items, MON_EVENING)).toBe(2);
  });

  test("the walk and the end are read off the same grid", () => {
    const items = crossed();
    const rows = transcriptRowCount(items);
    for (const row of transcriptPointRows(items)) expect(row < rows).toBe(true);
  });
});
