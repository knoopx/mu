import type { CompactionEntryDraft } from "@earendil-works/pi-coding-agent";

import type { PlanSnapshot, PlanStep } from "../types";

const GOAL_CHARS = 300;

const ENTRY_MESSAGE = "message";
const ENTRY_COMPACTION = "compaction";

interface EntryLike {
  type?: unknown;
  id?: unknown;
  message?: unknown;
  summary?: unknown;
}

interface MessageLike {
  role?: unknown;
  content?: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function entryOf(raw: unknown): EntryLike | null {
  if (!isRecord(raw)) return null;
  return raw as EntryLike;
}

function roleOf(entry: EntryLike): string {
  const message = entry.message;
  if (!isRecord(message)) return "";
  return typeof (message as MessageLike).role === "string"
    ? String((message as MessageLike).role)
    : "";
}

function idOf(entry: EntryLike): string {
  return typeof entry.id === "string" ? entry.id : "";
}

/** The text a session entry carries, however the blocks are shaped. */
function textOf(entry: EntryLike): string {
  const content = isRecord(entry.message)
    ? (entry.message as MessageLike).content
    : undefined;

  if (typeof content === "string") return content.trim();

  if (!Array.isArray(content)) return "";

  return content
    .filter(isRecord)
    .map((block) =>
      block["type"] === "text" && typeof block["text"] === "string"
        ? block["text"]
        : "",
    )
    .join(" ")
    .trim();
}

function oneLine(text: string, maxChars: number): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= maxChars ? line : `${line.slice(0, maxChars)}…`;
}

/** The entries the branch holds, oldest first. */
function entriesOfType(entries: readonly unknown[], type: string): EntryLike[] {
  return entries
    .map(entryOf)
    .filter((entry): entry is EntryLike => entry !== null)
    .filter((entry) => entry.type === type);
}

function userEntriesOf(entries: readonly unknown[]): EntryLike[] {
  return entriesOfType(entries, ENTRY_MESSAGE).filter(
    (entry) => roleOf(entry) === "user",
  );
}

/**
 * The entry the kept context starts at: the prompt that started this run, so
 * the step keeps the instruction it is following, and the finished turn when
 * the branch holds no prompt for it.
 */
export function keptEntryIdOf(
  entries: readonly unknown[],
  turnEntryId: string,
): string {
  const at = entries.findIndex(
    (raw) => idOf(entryOf(raw) ?? {}) === turnEntryId,
  );
  const upto = at < 0 ? entries.length : at + 1;

  const prompt = userEntriesOf(entries.slice(0, upto))
    .map(idOf)
    .filter((id) => id !== "")
    .pop();

  return prompt ?? turnEntryId;
}

/** The summary the last compaction left, so it is not dropped twice. */
export function previousSummaryOf(entries: readonly unknown[]): string {
  const last = entriesOfType(entries, ENTRY_COMPACTION).pop();
  if (last === undefined) return "";
  return typeof last.summary === "string" ? last.summary.trim() : "";
}

/** The first prompt of the session, which is the goal the plan serves. */
export function goalOf(entries: readonly unknown[]): string {
  const [first] = userEntriesOf(entries);
  if (first === undefined) return "";
  return oneLine(textOf(first), GOAL_CHARS);
}

export interface StepDigest {
  readonly plan: readonly PlanStep[];
  readonly total: number;
  readonly started: readonly PlanStep[];
  readonly dropped: number;
  readonly goal: string;
  readonly previous: string;
}

function stepLine(step: PlanStep): string {
  return `${String(step.at)}. ${step.status} — ${step.content}`;
}

/** What the model reads in place of the turns the compaction dropped. */
export function stepSummaryOf(digest: StepDigest): string {
  const started =
    digest.started.length === 1
      ? `The work is on step ${String(digest.started[0].at)} of ${String(digest.total)}: ${digest.started[0].content}.`
      : `The work started ${String(digest.started.length)} steps: ${digest.started
          .map((step) => step.content)
          .join(", ")}.`;

  const lines = [
    "Context compacted when the work moved to a new step.",
    "",
    started,
    "",
    "The plan:",
    ...digest.plan.map(stepLine),
    "",
    `${String(digest.dropped)} entries from before this step left the context. The plan, this step, and the files on disk carry the work.`,
  ];

  if (digest.goal !== "")
    lines.push("", `The goal of the session: ${digest.goal}`);

  if (digest.previous !== "")
    lines.push("", "What the earlier compaction kept:", digest.previous);

  return lines.join("\n");
}

export interface StepDraftArgs {
  readonly entries: readonly unknown[];
  readonly turnEntryId: string;
  readonly snapshot: PlanSnapshot | null;
  readonly started: readonly PlanStep[];
}

/**
 * The compaction a step start asks for at the turn boundary. Nothing comes
 * back when the branch has no older entry to drop, because then the step
 * already has the whole context.
 */
export function stepCompactionDraft(
  args: StepDraftArgs,
): CompactionEntryDraft | null {
  const snapshot = args.snapshot;
  if (snapshot === null || args.started.length === 0) return null;

  const firstKeptEntryId = keptEntryIdOf(args.entries, args.turnEntryId);
  const at = args.entries.findIndex(
    (raw) => idOf(entryOf(raw) ?? {}) === firstKeptEntryId,
  );
  if (at <= 0) return null;

  return {
    type: "compaction",

    summary: stepSummaryOf({
      plan: snapshot.steps,
      total: snapshot.steps.length,
      started: args.started,
      dropped: at,
      goal: goalOf(args.entries),
      previous: previousSummaryOf(args.entries),
    }),

    firstKeptEntryId,
  };
}
