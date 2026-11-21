import { PLAN_TOOL } from "../constants";
import type { PlanSnapshot, PlanStep, WorkWindow } from "../types";
import { emptyWork, entryStampOf, stampsOfEntries, windowOf } from "./work";
import { planOf } from "./steps";
import { planFigureOf } from "./toolView";

interface EntryLike {
  type?: unknown;
  timestamp?: unknown;
  message?: unknown;
}

interface MessageLike {
  role?: unknown;
  content?: unknown;
  details?: unknown;
  toolCallId?: unknown;
}

interface PartLike {
  type?: unknown;
  id?: unknown;
  name?: unknown;
  arguments?: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

interface CallRecord {
  id: string;
  at: number;
  args: unknown;
}

interface ResultRecord {
  at: number;
  details: unknown;
  hasDetails: boolean;
}

function* messagesOf(
  entries: readonly unknown[],
  role: string,
): Generator<{ entry: EntryLike; message: MessageLike }> {
  for (const raw of entries) {
    if (!isRecord(raw)) continue;
    const entry = raw as EntryLike;
    if (entry.type !== "message" || !isRecord(entry.message)) continue;
    const message = entry.message as MessageLike;
    if (message.role !== role) continue;
    yield { entry, message };
  }
}

function planCallsOf(entries: readonly unknown[]): CallRecord[] {
  const calls: CallRecord[] = [];

  for (const { entry, message } of messagesOf(entries, "assistant")) {
    if (!Array.isArray(message.content)) continue;

    const at = entryStampOf(entry);
    for (const part of message.content as PartLike[]) {
      if (!isRecord(part)) continue;
      if (part.type !== "toolCall" || !part.name) continue;
      if (String(part.name).toLowerCase() !== PLAN_TOOL) continue;
      calls.push({
        id:
          typeof part.id === "string"
            ? part.id
            : `plan-${String(calls.length)}`,
        at,
        args: part.arguments,
      });
    }
  }

  return calls;
}

function planResultsOf(
  entries: readonly unknown[],
  wanted: ReadonlySet<string>,
): Map<string, ResultRecord> {
  const results = new Map<string, ResultRecord>();

  for (const { entry, message } of messagesOf(entries, "toolResult")) {
    if (
      typeof message.toolCallId !== "string" ||
      !wanted.has(message.toolCallId)
    )
      continue;

    results.set(message.toolCallId, {
      at: entryStampOf(entry),
      details: message.details,
      hasDetails: message.details !== undefined && message.details !== null,
    });
  }

  return results;
}

function stepsFromArgs(args: unknown): PlanStep[] | null {
  if (!isRecord(args) || !Array.isArray(args.steps)) return null;
  const read = planOf({ steps: args.steps });
  return read.status === "ok" ? read.steps : null;
}

type CallReading =
  | { kind: "unreadable" }
  | { kind: "nothing" }
  | { kind: "cleared" }
  | { kind: "plan"; at: number; steps: PlanStep[] };

function readCall(
  call: CallRecord,
  results: ReadonlyMap<string, ResultRecord>,
): CallReading {
  const result = results.get(call.id);
  if (result === undefined) return { kind: "nothing" };

  const figure = result.hasDetails ? planFigureOf(result.details) : null;
  if (figure !== null && figure.status === "failed") return { kind: "nothing" };

  let steps = figure === null ? null : figure.steps;
  if (steps === null) steps = stepsFromArgs(call.args);
  if (steps === null) return { kind: "unreadable" };
  if (steps.length === 0) return { kind: "cleared" };

  return { kind: "plan", at: result.at !== 0 ? result.at : call.at, steps };
}

export function planSnapshotsOfEntries(entries: readonly unknown[]): {
  snapshots: PlanSnapshot[];
  pending: WorkWindow;
  unreadable: number;
} {
  const none = { snapshots: [], pending: emptyWork(), unreadable: 0 };
  if (!Array.isArray(entries)) return none;

  const calls = planCallsOf(entries);
  if (calls.length === 0) return none;

  const results = planResultsOf(entries, new Set(calls.map((call) => call.id)));
  const stamps = stampsOfEntries(entries);

  const snapshots: PlanSnapshot[] = [];
  let unreadable = 0;
  let lastStamp = 0;

  for (const call of calls) {
    const read = readCall(call, results);

    if (read.kind === "unreadable") {
      unreadable += 1;
      continue;
    }
    if (read.kind === "nothing") continue;
    if (read.kind === "cleared") {
      snapshots.length = 0;
      lastStamp = 0;
      continue;
    }

    const at = read.at !== 0 ? read.at : lastStamp;
    const previous =
      snapshots.length > 0 ? snapshots[snapshots.length - 1].at : 0;
    const work: WorkWindow = windowOf(stamps, previous, at);
    if (at > lastStamp) lastStamp = at;

    snapshots.push({ at, steps: read.steps, work });
  }

  const last = snapshots[snapshots.length - 1];
  const pending =
    last === undefined
      ? emptyWork()
      : windowOf(stamps, last.at, Number.POSITIVE_INFINITY);

  return { snapshots, pending, unreadable };
}
