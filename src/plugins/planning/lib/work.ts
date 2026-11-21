import { LIVE_TAIL_CAP_MS } from "../constants";
import type { WorkWindow } from "../types";

const WORK_ENTRY_TYPES = new Set(["message", "compaction", "branch_summary"]);

export const emptyWork = (): WorkWindow => ({ first: 0, last: 0, notes: 0 });

export const logged = (work: WorkWindow): boolean =>
  work.notes > 0 && work.last >= work.first && work.first > 0;

export const noted = (work: WorkWindow, at: number): WorkWindow => ({
  first: work.first === 0 ? at : Math.min(work.first, at),
  last: Math.max(work.last, at),
  notes: work.notes + 1,
});

export function workedMsOf(from: number, to: number, work: WorkWindow): number {
  if (to <= from) return 0;
  if (!logged(work)) return to - from;
  return Math.max(0, Math.min(to, work.last) - Math.max(from, work.first));
}

export function liveMsOf(from: number, now: number, work: WorkWindow): number {
  if (now <= from) return 0;
  const anchor = logged(work) ? work.last : from;
  const start = logged(work) ? Math.max(from, work.first) : from;
  return Math.max(0, Math.min(now, anchor + LIVE_TAIL_CAP_MS) - start);
}

export function entryStampOf(entry: {
  timestamp?: unknown;
  message?: unknown;
}): number {
  const raw = entry.timestamp;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return parsed;
  }

  const message = entry.message;
  if (
    typeof message === "object" &&
    message !== null &&
    !Array.isArray(message)
  ) {
    const own = (message as { timestamp?: unknown }).timestamp;
    if (typeof own === "number" && Number.isFinite(own)) return own;
  }
  return 0;
}

export function stampsOfEntries(entries: readonly unknown[]): number[] {
  const stamps: number[] = [];
  if (!Array.isArray(entries)) return stamps;

  for (const raw of entries) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) continue;
    const entry = raw as Record<string, unknown>;
    if (typeof entry.type !== "string" || !WORK_ENTRY_TYPES.has(entry.type))
      continue;
    const at = entryStampOf(entry);
    if (at > 0) stamps.push(at);
  }

  return stamps.sort((left, right) => left - right);
}

export function windowOf(
  stamps: readonly number[],
  from: number,
  to: number,
): WorkWindow {
  let work = emptyWork();

  for (const at of stamps) {
    if (at <= from) continue;
    if (at > to) break;
    work = noted(work, at);
  }

  return work;
}
