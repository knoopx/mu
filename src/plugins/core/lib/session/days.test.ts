import { describe, expect, test } from "bun:test";

import {
  dayLabelOf,
  dayMarksOf,
  dayNumberOf,
  daySeparatorCount,
  dayStartIndexesOf,
  isSameDay,
  latestStampOf,
  separatorsBeforeOf,
  type StampedRow,
} from "./days";

const at = (
  year: number,
  month: number,
  day: number,
  hour = 12,
  minute = 0,
): number => new Date(year, month - 1, day, hour, minute, 0, 0).getTime();

const MON_16_EVENING = at(2026, 11, 16, 21, 40);
const MON_16_LATE = at(2026, 11, 16, 23, 55);
const TUE_17_MORNING = at(2026, 11, 17, 9, 5);
const TUE_17_NIGHT = at(2026, 11, 17, 23, 58);
const WED_18_MORNING = at(2026, 11, 18, 8, 12);
const NOV_2025 = at(2025, 11, 18, 8, 12);

const asked = (ts: number): StampedRow => ({ kind: "user", ts });
const said = (ts: number): StampedRow => ({ kind: "assistant", startTs: ts });
const ran = (ts: number): StampedRow => ({ kind: "tool", startTs: ts, ts });
const undated = (): StampedRow => ({ kind: "assistant" });

describe("the day a moment falls on", () => {
  test("the last minute of a day and the first of the next are different days", () => {
    expect(isSameDay(MON_16_LATE, MON_16_EVENING)).toBe(true);
    expect(isSameDay(MON_16_LATE, TUE_17_MORNING)).toBe(false);
    expect(dayNumberOf(TUE_17_MORNING)).toBe(dayNumberOf(MON_16_LATE) + 1);
  });

  test("a day that springs forward is still one day", () => {
    const spring = at(2026, 3, 29, 1);
    const springNight = at(2026, 3, 29, 4);
    expect(isSameDay(spring, springNight)).toBe(true);
    expect(dayNumberOf(at(2026, 3, 30, 1))).toBe(dayNumberOf(spring) + 1);
  });
});

describe("the words a seam prints", () => {
  test("today and yesterday are named as the two days a log is mostly made of", () => {
    const now = TUE_17_MORNING;
    expect(dayLabelOf(TUE_17_MORNING, now)).toBe("Today");
    expect(dayLabelOf(MON_16_EVENING, now)).toBe("Yesterday");
    expect(dayLabelOf(MON_16_LATE, now)).toBe("Yesterday");
  });

  test("further back the weekday carries the distance, and the year only when it must", () => {
    const now = WED_18_MORNING;
    expect(dayLabelOf(MON_16_EVENING, now)).toBe("Monday 16 November");
    expect(dayLabelOf(NOV_2025, now)).toBe("Tuesday 18 November 2025");
  });

  test("a moment ahead of the log prints its own day, not an empty word", () => {
    expect(dayLabelOf(WED_18_MORNING, TUE_17_MORNING)).toBe(
      "Wednesday 18 November",
    );
  });
});

describe("where the seams stand", () => {
  test("a conversation inside one day has no seam at all", () => {
    const rows = [
      asked(MON_16_EVENING),
      ran(MON_16_EVENING),
      said(MON_16_LATE),
    ];
    expect(dayStartIndexesOf(rows)).toEqual([]);
    expect(daySeparatorCount(rows)).toBe(0);
  });

  test("the first row is never a seam", () => {
    expect(dayStartIndexesOf([asked(MON_16_EVENING)])).toEqual([]);
  });

  test("crossing midnight puts one seam above the row that begins the new day", () => {
    const rows = [
      asked(MON_16_EVENING),
      said(MON_16_LATE),
      asked(TUE_17_MORNING),
      said(TUE_17_MORNING),
    ];

    expect(dayStartIndexesOf(rows)).toEqual([2]);
    expect(daySeparatorCount(rows)).toBe(1);
    expect(dayMarksOf(rows, TUE_17_MORNING)).toEqual([
      { index: 2, label: "Today" },
    ]);
  });

  test("a tool row's stamp never opens a day of its own", () => {
    const rows = [
      asked(MON_16_EVENING),
      ran(at(2026, 11, 17, 2, 30)),
      said(TUE_17_MORNING),
    ];

    expect(dayStartIndexesOf(rows)).toEqual([2]);
  });

  test("a row with no stamp of its own is placed on the day above it", () => {
    const rows = [
      asked(MON_16_EVENING),
      undated(),
      undated(),
      asked(TUE_17_MORNING),
    ];

    expect(dayStartIndexesOf(rows)).toEqual([3]);
  });

  test("a week between two rows is one seam, not seven", () => {
    const rows = [asked(MON_16_EVENING), asked(at(2026, 11, 23, 10))];
    expect(dayStartIndexesOf(rows)).toEqual([1]);
    expect(dayMarksOf(rows, at(2026, 11, 23, 10))).toEqual([
      { index: 1, label: "Today" },
    ]);
  });

  test("a session over three nights gets two seams", () => {
    const rows = [
      asked(MON_16_EVENING),
      asked(TUE_17_MORNING),
      asked(TUE_17_NIGHT),
      asked(WED_18_MORNING),
    ];

    expect(dayStartIndexesOf(rows)).toEqual([1, 3]);

    expect(dayMarksOf(rows, WED_18_MORNING)).toEqual([
      { index: 1, label: "Yesterday" },
      { index: 3, label: "Today" },
    ]);
  });

  test("a longer log is walked again, and the shorter one keeps its own answer", () => {
    const oneNight = [asked(MON_16_EVENING), said(MON_16_LATE)];
    expect(dayStartIndexesOf(oneNight)).toEqual([]);

    const crossed = [...oneNight, asked(TUE_17_MORNING)];
    expect(dayStartIndexesOf(crossed)).toEqual([2]);
    expect(separatorsBeforeOf(crossed, 1)).toBe(0);
    expect(separatorsBeforeOf(crossed, 2)).toBe(1);

    expect(dayStartIndexesOf(oneNight)).toEqual([]);
  });

  test("the count above every row agrees with the seams that stand above it", () => {
    const rows = [
      asked(MON_16_EVENING),
      asked(TUE_17_MORNING),
      asked(WED_18_MORNING),
    ];
    const starts = dayStartIndexesOf(rows);

    for (let index = 0; index < rows.length + 3; index += 1) {
      expect(separatorsBeforeOf(rows, index)).toBe(
        starts.filter((start) => start <= index).length,
      );
    }
  });

  test("the count above a row is what a jump target has to carry", () => {
    const rows = [
      asked(MON_16_EVENING),
      asked(TUE_17_MORNING),
      asked(WED_18_MORNING),
    ];

    expect(separatorsBeforeOf(rows, 0)).toBe(0);
    expect(separatorsBeforeOf(rows, 1)).toBe(1);
    expect(separatorsBeforeOf(rows, 2)).toBe(2);
    expect(separatorsBeforeOf(rows, 99)).toBe(2);
  });
});

describe("the log's own clock", () => {
  test("the newest stamp is the day the labels are read against", () => {
    const rows = [
      asked(MON_16_EVENING),
      said(TUE_17_MORNING),
      ran(TUE_17_NIGHT),
    ];

    expect(latestStampOf(rows)).toBe(TUE_17_MORNING);
  });

  test("a log with no stamp in it answers null", () => {
    expect(latestStampOf([undated(), undated()])).toBeNull();
    expect(latestStampOf([])).toBeNull();
  });
});
