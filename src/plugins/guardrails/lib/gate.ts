// The person gate: allow or block, this time, this session, or permanently.
//
// A guardrail rule states what mu refuses about a pipeline. This file holds what
// the person at the window decided about a thing that reaches outside mu — an
// external program today, and anything else that needs their yes. One question,
// six answers, and the answer is kept where it belongs: `this time` holds no row
// and is spent by the call it answered, `this session` holds a row that names its
// session and stops answering when that session ends, and `permanently` holds a
// row every later session reads until the person clears it.
//
// A block is a decision like an allow: it is written down, read again, and stops
// the call before it reaches the person a second time.
import { rowsOf } from "../../core/lib/utils/sql";
import type { AskQuestion } from "../../interaction/types";
import { guardrailsDbPath, openGuardrailsDb } from "./db";

export const GATE_QUESTION_ID = "guardrails-gate";

export type GateAction = "allow" | "block";
export type GateScope = "once" | "session" | "permanently";
export type KeptScope = "session" | "permanently";

export interface GateChoice {
  action: GateAction;
  scope: GateScope;
}

export interface GateEntry extends GateChoice {
  scope: KeptScope;
  key: string;
  pattern: string;
  flags: string;
  reversed: number;
  label: string;
  /** Where the row came from: a gate answer, or a migrated rule. */
  source?: string;
  writeReason: string;
  sessionId: string;
}

const SCOPES: readonly GateScope[] = ["once", "session", "permanently"];
const ACTIONS: readonly GateAction[] = ["allow", "block"];

const WORDS: Record<GateScope, string> = {
  once: "this time",
  session: "this session",
  permanently: "permanently",
};

/** The six words the person chooses from, every allow before every block. */
const CHOICES: readonly GateChoice[] = ACTIONS.flatMap((action) =>
  SCOPES.map((scope) => ({ action, scope })),
);

export const labelOf = (choice: GateChoice): string =>
  `${choice.action === "allow" ? "Allow" : "Block"} ${WORDS[choice.scope]}`;

/** The choice the person answered with, or nothing when the words are not theirs. */
export const choiceOfLabel = (words: string): GateChoice | null =>
  CHOICES.find((choice) => labelOf(choice) === words.trim()) ?? null;

const HOLDS: Record<GateScope, string> = {
  once: "One call only: the next call that asks is put to you again.",
  session: `Holds for ${WORDS.session}; a new session asks from the start.`,
  permanently:
    "Written to the guardrails store and read by every later session, until the person clears it.",
};

/** The question the composer holds: one subject, allow and block, three lengths. */
export function gateQuestionOf(
  subject: string,
  why: string,
  whatItReaches: string,
  heldBack = "",
): AskQuestion {
  const said = [
    why,
    whatItReaches,
    "Esc blocks this call and decides nothing. A block written for the session or for good stops the call before it reaches you again.",
  ];
  // An answer that could not be kept is said where the person stands: they
  // chose this session, and a store that refused it is news, not a reason to
  // ask as though nothing had been answered.
  if (heldBack !== "")
    said.push("An earlier answer could not be kept: " + heldBack);
  return {
    id: GATE_QUESTION_ID,
    question: `${subject}?`,
    context: said.join("\n\n"),
    options: CHOICES.map((choice) => ({
      label: labelOf(choice),
      description: `${choice.action === "allow" ? "The call goes through. " : "The call is refused. "}${HOLDS[choice.scope]}`,
    })),
    allowMultiple: false,
  };
}

/** A row, or nothing when it is not a decision this gate reads. */
const entryOfRow = (row: Record<string, unknown>): GateEntry | null => {
  const key = String(row.program ?? "");
  const action = String(row.action ?? "");
  const scope = String(row.scope ?? "");
  if (key === "") return null;
  if (action !== "allow" && action !== "block") return null;
  if (scope !== "session" && scope !== "permanently") return null;
  return {
    key,
    pattern: String(row.pattern ?? ""),
    flags: String(row.flags ?? ""),
    reversed: Number(row.reversed ?? 0),
    action: action as GateAction,
    scope: scope as KeptScope,
    label: String(row.message ?? ""),
    source: String(row.source ?? ""),
    writeReason: String(row.write_reason ?? ""),
    sessionId: String(row.session_id ?? ""),
  };
};

/** Every decision the store holds, by key. */
export function gateEntries(
  path: string = guardrailsDbPath(),
): GateEntry[] {
  const sqlite = openGuardrailsDb(path);
  if (sqlite.db === null) return [];
  return rowsOf(
    sqlite.db,
    "SELECT * FROM guardrail_programs ORDER BY program",
  )
    .map(entryOfRow)
    .filter((entry): entry is GateEntry => entry !== null);
}

/** Writes a decision down. `this session` names its session; `permanently` does not. */
export function keepGateEntry(
  entry: GateEntry,
  path: string = guardrailsDbPath(),
): string {
  const sqlite = openGuardrailsDb(path);
  if (sqlite.db === null) return sqlite.error;
  const at = Date.now();
  sqlite.db.run(
    "INSERT INTO guardrail_programs (program, pattern, flags, reversed, action, scope, message, query, session_id, source, write_reason, created_at, updated_at) VALUES (?, '', '', 0, ?, ?, ?, '', ?, 'gate', ?, ?, ?) ON CONFLICT(program, pattern) DO UPDATE SET action = excluded.action, scope = excluded.scope, message = excluded.message, session_id = excluded.session_id, write_reason = excluded.write_reason, updated_at = excluded.updated_at",
    [
      entry.key,
      entry.action,
      entry.scope,
      entry.label,
      entry.sessionId,
      entry.writeReason,
      at,
      at,
    ],
  );
  return "";
}

/** Takes a written decision away, so the next call is asked again. */
export function clearGateEntry(
  key: string,
  pattern = "",
  path: string = guardrailsDbPath(),
): string {
  const sqlite = openGuardrailsDb(path);
  if (sqlite.db === null) return sqlite.error;
  sqlite.db.run("DELETE FROM guardrail_programs WHERE program = ? AND pattern = ?", [key, pattern]);
  return "";
}

/** Why the store refuses, or nothing when it opens. A gate that cannot keep
 * an answer has to say so: an ask that can only ever be answered once is not a
 * decision the person made, it is a nag.
 */
export const gateStoreError = (path: string = guardrailsDbPath()): string =>
  openGuardrailsDb(path).error;

/** A `this time` answer: no row, spent by the one decision it answered. */
/** A `this time` answer: no row, spent by the one decision it answered. */
const granted = new Map<string, GateAction>();

export function decideOnce(key: string, action: GateAction): void {
  granted.set(key, action);
}

/** True when a row speaks about this call: its pattern is a regular expression
 * over the whole command line, the program and the words after it, and a
 * reversed row says the opposite of what its match says. A row that carries no
 * pattern speaks of the program itself, whatever its words are.
 */
const patternFits = (entry: GateEntry, line: string): boolean => {
  if (entry.pattern === "") return true;
  try {
    const hit = new RegExp(entry.pattern, entry.flags).test(line);
    return entry.reversed === 1 ? !hit : hit;
  } catch {
    return false;
  }
};

/** The answer that already stands for this key, and how long it holds. */
export function decisionFor(
  key: string,
  line: string,
  session: string,
  path: string = guardrailsDbPath(),
): GateChoice | null {
  const once = granted.get(key);
  if (once !== undefined) {
    granted.delete(key);
    return { action: once, scope: "once" };
  }
  const rows = gateEntries(path).filter((entry) => entry.key === key);
  // The most specific answer wins: a row that pins one shape of a program's
  // arguments before a row that speaks of the program itself.
  const row =
    rows.find((entry) => entry.pattern !== "" && patternFits(entry, line)) ??
    rows.find((entry) => entry.pattern === "");
  if (row === undefined) return null;
  if (row.scope === "session" && row.sessionId !== session) return null;
  return { action: row.action, scope: row.scope };
}

/** Keeps what the person answered, at the length they chose. */
export function keepChoice(
  key: string,
  choice: GateChoice,
  label: string,
  reason: string,
  session: string,
  path: string = guardrailsDbPath(),
): string {
  if (choice.scope === "once") {
    decideOnce(key, choice.action);
    return "";
  }
  return keepGateEntry(
    {
      key,
      action: choice.action,
      scope: choice.scope,
      // A gate answer speaks of the program itself, whatever words follow it:
      // the row carries no pattern.
      pattern: "",
      flags: "",
      reversed: 0,
      label,
      writeReason: reason,
      sessionId: session,
    },
    path,
  );
}
