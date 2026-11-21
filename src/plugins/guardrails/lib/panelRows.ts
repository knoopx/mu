// The rows the guardrails panel draws, and the writes its keys make.
//
// One row is one decision: a program, the words of that program a pattern
// covers, whether the person allows or refuses it, and how long the answer
// stands. There is no level above it and no history beside it.

import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import { clearGateEntry, keepGateEntry, type GateEntry } from "./gate";
import { guardrailsStore } from "./store";

/** A row stands for one program and one pattern of its words. */
export const decisionKeyOf = (entry: GateEntry): string =>
  `${entry.key}|${entry.pattern}`;

const programOf = (key: string): string => {
  const at = key.indexOf("|");
  return at < 0 ? key : key.slice(0, at);
};

const patternOf = (key: string): string => {
  const at = key.indexOf("|");
  return at < 0 ? "" : key.slice(at + 1);
};

const clipped = (text: string, max: number): string =>
  text.length <= max ? text : `${text.slice(0, max - 1)}...`;

export function decisionRowsOf(
  entries: readonly GateEntry[],
  query: string,
): ComposerPanelRow[] {
  const words = query.trim().toLowerCase();
  return entries
    .filter(
      (entry) =>
        words === "" ||
        `${entry.key} ${entry.pattern} ${entry.label}`
          .toLowerCase()
          .includes(words),
    )
    .sort((left, right) =>
      left.key === right.key
        ? left.pattern.localeCompare(right.pattern)
        : left.key.localeCompare(right.key),
    )
    .map((entry) => ({
      kind: "option" as const,
      key: decisionKeyOf(entry),
      label: entry.key,
      caption:
        entry.pattern === "" ? "any words" : clipped(entry.pattern, 120),
      place: `${entry.action} of ${entry.scope}`,
      picked: entry.action === "allow",
      icon: "terminal" as const,
    }));
}

export const decisionOf = (
  entries: readonly GateEntry[],
  key: string,
): GateEntry | undefined =>
  entries.find((entry) => decisionKeyOf(entry) === key);

/** Turns an allow into a block, or a block into an allow, at the same length. */
export function flipDecision(key: string): string {
  const entry = decisionOf(guardrailsStore.getSnapshot().entries, key);
  if (entry === undefined) return "no decision stands under that row";
  const wrote = keepGateEntry({
    ...entry,
    action: entry.action === "allow" ? "block" : "allow",
    writeReason: "flipped in the guardrails panel",
  });
  guardrailsStore.refresh();
  return wrote === ""
    ? `${entry.key} now ${entry.action === "allow" ? "blocked" : "allowed"}`
    : wrote;
}

/** Takes an answer away, so the next call is asked again. */
export function clearDecision(key: string): string {
  const cleared = clearGateEntry(programOf(key), patternOf(key));
  guardrailsStore.refresh();
  return cleared === ""
    ? `no answer stands for ${programOf(key)}: the next call asks`
    : cleared;
}

export function decisionStatusOf(
  entries: readonly GateEntry[],
  shown: number,
): string {
  const allowed = entries.filter((entry) => entry.action === "allow").length;
  return `${String(shown)} of ${String(entries.length)} decisions - ${String(
    allowed,
  )} allow, ${String(entries.length - allowed)} block`;
}

export function decisionEmptyOf(
  entries: readonly GateEntry[],
  query: string,
): string {
  if (entries.length === 0)
    return "nothing stands yet: mu asks the first time a pipeline starts a program";
  return query.trim() === ""
    ? "nothing stands yet"
    : "no decision matches the words you typed";
}
