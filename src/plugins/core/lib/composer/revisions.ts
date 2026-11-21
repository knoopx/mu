import type { IconName } from "adwaita-gpuix";
import type { ComposerPanelRow } from "../../components/composer/Composer";
import { rowLineOf } from "../agent/toolText";
import { relativeAge } from "../utils/time";
import type { ListStep } from "../ui/listNav";
import type { BandCursor, BandKeys } from "./panelCursor";

// A stored thing keeps its past: a memory record — page or fact — and a guardrail
// rule each hold versions. The list beside the pane reads them the same way, so
// the reading lives here once and each plugin keeps only its own words.

export interface RevisionBandRow {
  key: string;

  version: number;

  label: string;

  icon: IconName;

  reason: string;

  age: string;
}

export interface RevisionShape {
  version: number;

  word: string;

  icon: IconName;

  reason: string;

  at: number;
}

export interface RevisionWords {
  lineChars: number;
}

export function revisionBandOf(
  shape: RevisionShape,
  words: RevisionWords,
): RevisionBandRow {
  return {
    key: String(shape.version),
    version: shape.version,
    label: `v${String(shape.version)} · ${shape.word}`,
    icon: shape.icon,
    reason: rowLineOf(shape.reason, words.lineChars),
    age: relativeAge(new Date(shape.at)),
  };
}

export const listedRevisions = <R extends { version: number }>(
  revisions: readonly R[],
  rows: number,
): readonly R[] => revisions.slice(0, rows);

export function revisionCursorAt(
  listed: readonly { version: number }[],
  picked: { version: number } | null,
): number {
  if (listed.length === 0) return -1;
  const at = listed.findIndex((row) => row.version === picked?.version);
  return at === -1 ? 0 : at;
}

export function revisionStepIndex(
  at: number,
  step: ListStep,
  rows: number,
): number {
  if (rows === 0) return -1;
  const last = rows - 1;
  switch (step) {
    case "up":
      return Math.max(0, at - 1);
    case "down":
      return Math.min(last, at + 1);
    case "page-up":
      return Math.max(0, at - rows);
    case "page-down":
      return Math.min(last, at + rows);
    case "first":
      return 0;
    case "last":
      return last;
  }
}

export interface RevisionWindow<R> {
  listed: readonly R[];

  at: number;

  chosen: number;

  entry: R | undefined;
}

export function revisionWindowOf<R extends { version: number }>(
  revisions: readonly R[],
  picked: { version: number } | null,
  live: number,
  rows: number,
): RevisionWindow<R> {
  const listed = listedRevisions(revisions, rows);
  const at = revisionCursorAt(listed, picked);
  const chosen = listed[at]?.version ?? live;
  const entry = listed[at] ?? revisions.find((row) => row.version === chosen);
  return { listed, at, chosen, entry };
}

export function revisionBandCursor<R extends { version: number }>(options: {
  listed: readonly R[];

  held: boolean;

  picked: { version: number } | null;

  focus(target: BandKeys): void;

  pick(version: number): void;
}): BandCursor {
  const { listed, held, picked, focus, pick } = options;
  return {
    rows: listed.length,
    held,
    focus,
    step: (step: ListStep) => {
      const at = revisionCursorAt(listed, picked);
      const next = revisionStepIndex(at, step, listed.length);
      const row = listed[next];
      if (row === undefined) return;
      pick(row.version);
    },
  };
}

export function revisionPanelRows(
  rows: readonly RevisionBandRow[],
): ComposerPanelRow[] {
  return rows.map((row) => ({
    kind: "option" as const,

    key: row.key,
    label: row.label,
    icon: row.icon,
    description: row.reason,
    figures: [{ icon: "history", text: row.age }],
  }));
}

export function revisionBarOf(facts: {
  chosen: number;

  total: number;

  live: number;

  standing: boolean;

  suffix?: string;
}): string {
  const standing = facts.standing
    ? "as it stands"
    : `as it stood · live is v${String(facts.live)}`;
  return `v${String(facts.chosen)} of ${String(facts.total)} · ${standing}${
    facts.suffix ?? ""
  }`;
}
