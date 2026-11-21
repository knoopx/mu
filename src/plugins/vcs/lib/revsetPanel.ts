import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import { revsetCandidates } from "./revsets";

export const REVSET_TARGET = "revset";

export const REVSET_CHOOSE = "show";

export const REVSET_EMPTY_TEXT = "No revset matches";

export function revsetPanelRows(
  query: string,
  currentRevset: string,
): ComposerPanelRow[] {
  return revsetCandidates(query).map((row) => ({
    kind: "option" as const,
    key: row.revset,
    label: row.label,
    icon: row.custom ? ("terminal" as const) : ("list" as const),
    picked: row.revset === currentRevset,
    tabular: !row.custom,
    figures: row.custom
      ? [{ text: "run this revset", ink: "row" as const, chip: true }]
      : [{ text: row.revset }],
  }));
}

export function revsetStatusText(rows: number, currentLabel: string): string {
  return `${rows} ${rows === 1 ? "revset" : "revsets"} · the stack points at ${currentLabel}`;
}
