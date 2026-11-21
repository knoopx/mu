export type CodemodeCallStatus = "running" | "ok" | "error" | "cancelled";

export interface CodemodeCall {
  name: string;

  args: string;

  status: CodemodeCallStatus;

  durationMs: number | null;

  cost: number | null;

  error: string;
}

export interface CodemodeCalls {
  calls: CodemodeCall[];

  fullOutputPath: string;
}

const STATUSES: readonly CodemodeCallStatus[] = [
  "running",
  "ok",
  "error",
  "cancelled",
];

const statusOf = (value: unknown): CodemodeCallStatus =>
  STATUSES.find((status) => status === value) ?? "ok";

const asString = (value: unknown): string =>
  typeof value === "string" ? value : "";

const asNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function callOf(record: Record<string, unknown>): CodemodeCall {
  return {
    name: asString(record.name),
    args: asString(record.args),
    status: statusOf(record.status),
    durationMs: asNumber(record.durationMs),
    cost: asNumber(record.cost),
    error: asString(record.error),
  };
}

export function codemodeCallsOf(details: unknown): CodemodeCalls {
  if (typeof details !== "object" || details === null)
    return { calls: [], fullOutputPath: "" };

  const records = (details as { calls?: unknown }).calls;
  return {
    calls: Array.isArray(records)
      ? records
          .filter(
            (call): call is Record<string, unknown> =>
              typeof call === "object" && call !== null,
          )
          .map(callOf)
      : [],
    fullOutputPath: asString(
      (details as { fullOutputPath?: unknown }).fullOutputPath,
    ),
  };
}
