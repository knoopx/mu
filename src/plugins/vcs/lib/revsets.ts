import { labeledCandidates } from "adwaita-gpuix";
import { REVSETS } from "../constants";
import type { RevsetDef } from "../types";

export interface RevsetChoice extends RevsetDef {
  custom: boolean;
}

const known = (defs: readonly RevsetDef[]): RevsetChoice[] =>
  defs.map((def) => ({ ...def, custom: false }));

const askedExactly = (rows: readonly RevsetChoice[], typed: string): boolean =>
  rows.some(
    (row) =>
      row.revset === typed || row.label.toLowerCase() === typed.toLowerCase(),
  );

export function revsetCandidates(query: string): RevsetChoice[] {
  const matching = known(labeledCandidates(REVSETS, query));
  const typed = query.trim();
  if (typed.length === 0 || askedExactly(matching, typed)) return matching;
  return [...matching, { label: typed, revset: typed, custom: true }];
}
