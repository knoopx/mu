import { sharedPrefixOf } from "../utils/sharedPrefix";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DAY_MS = 86_400_000;

export const dayStartOf = (ts: number): number => {
  const day = new Date(ts);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
};

export const dayNumberOf = (ts: number): number =>
  Math.round(dayStartOf(ts) / DAY_MS);

export const isSameDay = (a: number, b: number): boolean =>
  dayNumberOf(a) === dayNumberOf(b);

export function dayLabelOf(ts: number, now: number): string {
  const before = dayNumberOf(now) - dayNumberOf(ts);
  const day = new Date(ts);

  if (before === 0) return "Today";
  if (before === 1) return "Yesterday";

  const date = `${WEEKDAYS[day.getDay()]} ${String(day.getDate())} ${
    MONTHS[day.getMonth()]
  }`;

  return day.getFullYear() === new Date(now).getFullYear()
    ? date
    : `${date} ${String(day.getFullYear())}`;
}

export interface StampedRow {
  kind: string;
  ts?: number;
  startTs?: number;
  usage?: { startTs?: number };
}

const beganAt = (row: StampedRow): number | null => {
  if (row.kind === "user") return row.ts ?? null;
  if (row.kind === "assistant")
    return row.startTs ?? row.usage?.startTs ?? null;
  return null;
};

interface SeamWalk {
  rows: readonly StampedRow[];
  starts: number[];
}

// The walk that marked the seams last time. A cache keyed on the rows themselves
// never hit while an answer streamed: the log handed over a new array per piece,
// so every piece walked the whole log again and opened a Date for every row in it.
let seamWalk: SeamWalk | null = null;

export function dayStartIndexesOf(rows: readonly StampedRow[]): number[] {
  const kept = seamWalk === null ? 0 : sharedPrefixOf(seamWalk.rows, rows);
  const starts =
    seamWalk === null ? [] : seamWalk.starts.filter((at) => at < kept);

  // The kept rows ended on some day; the walk carries on from there, so a seam is
  // still told by the row above it and not by the piece that just arrived.
  let last: number | null = null;
  for (let at = kept - 1; at >= 0 && last === null; at -= 1) {
    const began = beganAt(rows[at]!);
    if (began !== null) last = dayNumberOf(began);
  }

  for (let index = kept; index < rows.length; index += 1) {
    const began = beganAt(rows[index]!);
    if (began === null) continue;

    const day = dayNumberOf(began);
    if (last === null) {
      last = day;
      continue;
    }
    if (day === last) continue;

    starts.push(index);
    last = day;
  }

  seamWalk = { rows, starts };
  return starts;
}

// The rows stand in the order they happened, so the newest stamp is the last row
// that carries one: the walk starts at the end and stops at the first answer.
export function latestStampOf(rows: readonly StampedRow[]): number | null {
  for (let at = rows.length - 1; at >= 0; at -= 1) {
    const began = beganAt(rows[at]!);
    if (began !== null) return began;
  }
  return null;
}

export const daySeparatorCount = (rows: readonly StampedRow[]): number =>
  dayStartIndexesOf(rows).length;

export function separatorsBeforeOf(
  rows: readonly StampedRow[],
  index: number,
): number {
  const starts = dayStartIndexesOf(rows);
  let low = 0;
  let high = starts.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if ((starts[mid] ?? 0) <= index) low = mid + 1;
    else high = mid;
  }
  return low;
}

export function dayMarksOf(
  rows: readonly StampedRow[],
  now: number,
): { index: number; label: string }[] {
  return dayStartIndexesOf(rows).map((index) => {
    const at = beganAt(rows[index]!);
    return { index, label: dayLabelOf(at ?? now, now) };
  });
}
