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

const seamCache = new WeakMap<readonly StampedRow[], number[]>();

export function dayStartIndexesOf(rows: readonly StampedRow[]): number[] {
  const remembered = seamCache.get(rows);
  if (remembered !== undefined) return remembered;

  const starts: number[] = [];
  let last: number | null = null;

  rows.forEach((row, index) => {
    const at = beganAt(row);
    if (at === null) return;

    const day = dayNumberOf(at);
    if (last === null) {
      last = day;
      return;
    }
    if (day === last) return;

    starts.push(index);
    last = day;
  });

  seamCache.set(rows, starts);
  return starts;
}

export const latestStampOf = (rows: readonly StampedRow[]): number | null => {
  let latest: number | null = null;
  for (const row of rows) {
    const at = beganAt(row);
    if (at === null) continue;
    if (latest === null || at > latest) latest = at;
  }
  return latest;
};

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
