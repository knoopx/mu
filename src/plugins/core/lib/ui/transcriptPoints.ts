import type { TranscriptItem } from "../agent/transcriptState";
import { daySeparatorCount, dayStartIndexesOf } from "../session/days";

export const TRANSCRIPT_ROW_STRIDE = 2;

/** The probe the page stands after the log's last row, and reads for its end. */
export const TRANSCRIPT_TAIL_PROBE_ROWS = 1;

function isConversationPoint(item: TranscriptItem): boolean {
  return item.kind === "user" || item.kind === "assistant";
}

function beganAt(item: TranscriptItem): number | null {
  if (item.kind === "user") return item.ts ?? null;
  if (item.kind === "assistant")
    return item.startTs ?? item.usage?.startTs ?? null;
  return null;
}

function seamShiftOf(
  items: readonly TranscriptItem[],
): (index: number) => number {
  const starts = dayStartIndexesOf(items);
  let seen = 0;
  return (index: number): number => {
    while (seen < starts.length && (starts[seen] ?? -1) <= index) seen += 1;
    return seen;
  };
}

const rowOf = (
  items: readonly TranscriptItem[],
  index: number,
  seamsAbove: (index: number) => number,
): number => (index + seamsAbove(index)) * TRANSCRIPT_ROW_STRIDE;

export function transcriptPointRows(
  items: readonly TranscriptItem[],
): number[] {
  const seamsAbove = seamShiftOf(items);
  const rows: number[] = [];
  items.forEach((item, index) => {
    if (isConversationPoint(item)) rows.push(rowOf(items, index, seamsAbove));
  });

  return rows;
}

export function pointRowAt(
  items: readonly TranscriptItem[],
  moment: number,
): number | null {
  const seamsAbove = seamShiftOf(items);
  let landed: number | null = null;
  let first: number | null = null;

  items.forEach((item, index) => {
    if (!isConversationPoint(item)) return;

    const row = rowOf(items, index, seamsAbove);
    if (first === null) first = row;

    const at = beganAt(item);
    if (at !== null && at <= moment) landed = row;
  });

  return landed ?? first;
}

export function transcriptRowCount(items: readonly TranscriptItem[]): number {
  if (items.length === 0) return 0;
  return (
    (items.length + daySeparatorCount(items)) * TRANSCRIPT_ROW_STRIDE -
    1 +
    TRANSCRIPT_TAIL_PROBE_ROWS
  );
}
