import { expect, test } from "bun:test";
import type { TranscriptItem } from "../src/plugins/core/lib/agent/transcriptState";
import { clockOf, T0 } from "./fixtures/turn";

export interface StagedLog {
  name: string;
  items: TranscriptItem[];
}

const SESSION = 2 * 3_600_000;

const READ_AT = 1_500;

const stampsOf = (item: TranscriptItem): number[] => {
  const record = item as unknown as Record<string, unknown>;
  const found: number[] = [];
  for (const key of ["ts", "timestamp", "startTs", "endTs"]) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) found.push(value);
  }
  const usage = record.usage as
    | { startTs?: number; endTs?: number }
    | undefined;
  if (usage?.startTs !== undefined) found.push(usage.startTs);
  if (usage?.endTs !== undefined) found.push(usage.endTs);
  return found;
};

const openingQuestion = (items: TranscriptItem[]): string => {
  const first = items.find((item) => item.kind === "user");
  return first === undefined
    ? ""
    : String((first as unknown as { text?: string }).text ?? "");
};

const fingerprint = (items: TranscriptItem[]): string =>
  items
    .map((item) => {
      const record = item as unknown as Record<string, unknown>;
      return `${String(record.kind)}:${String(record.id)}`;
    })
    .join("|");

export const checkStagedLogs = (logs: StagedLog[]): void => {
  test("a staged log is never an empty conversation", () => {
    for (const log of logs) {
      expect(log.items.length, log.name).toBeGreaterThan(1);
      expect(
        log.items.some((item) => item.kind === "user"),
        `${log.name} says nothing was asked`,
      ).toBe(true);
    }
  });

  test("a staged log is one sitting: its rows are its own, and its clock is its own", () => {
    for (const log of logs) {
      const ids = log.items.map((item) =>
        String((item as { id?: string }).id ?? ""),
      );
      expect(new Set(ids).size, `${log.name} repeats a row id`).toBe(
        ids.length,
      );
      for (const id of ids)
        expect(id, `${log.name} has an unnamed row`).not.toBe("");

      const stamps = log.items.flatMap(stampsOf).filter(Number.isFinite);
      for (const stamp of stamps) {
        expect(
          stamp,
          `${log.name} has a row outside its session`,
        ).toBeGreaterThanOrEqual(T0);
        expect(stamp, `${log.name} has a row outside its session`).toBeLessThan(
          T0 + SESSION,
        );
      }

      for (const item of log.items) {
        const record = item as unknown as Record<string, unknown>;
        const where = `${log.name} · ${String(record.id)}`;
        const use = record.usage as
          | { startTs?: number; endTs?: number }
          | undefined;
        if (use?.startTs !== undefined && use.endTs !== undefined)
          expect(use.endTs, `${where} runs backwards`).toBeGreaterThanOrEqual(
            use.startTs,
          );
        if (
          typeof record.startTs === "number" &&
          typeof record.endTs === "number"
        )
          expect(
            record.endTs,
            `${where} runs backwards`,
          ).toBeGreaterThanOrEqual(record.startTs);
      }

      const asked = log.items
        .filter((item) => item.kind === "user")
        .flatMap((item) => stampsOf(item));
      for (let i = 1; i < asked.length; i++)
        expect(
          asked[i]!,
          `${log.name} asks out of order`,
        ).toBeGreaterThanOrEqual(asked[i - 1]!);
    }
  });

  test("every staged log names the moment it is read at", () => {
    for (const log of logs) {
      const stamps = log.items.flatMap(stampsOf).filter((stamp) => stamp >= T0);
      if (stamps.length === 0) continue;
      const last = Math.max(...stamps);
      expect(clockOf(log.items) - last, log.name).toBe(READ_AT);
    }
  });
};

export const logIdentity = (log: StagedLog): string[] => [
  fingerprint(log.items),
  openingQuestion(log.items),
];
