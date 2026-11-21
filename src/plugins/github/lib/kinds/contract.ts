import type { GithubCall, GithubRow } from "../../types";

export type GithubBodyKind = "code" | "prose" | "none";

export interface GithubState {
  word: string;
  tone: "good" | "bad" | "warn" | "plain";
}

export interface GithubFact {
  label: string;
  value: string;

  figure?: boolean;

  tone?: "good" | "bad" | "warn";
}

export interface GithubKindWords {
  unit: string;

  target: string;

  running: string;

  emptyShort: string;

  emptyNote(call: GithubCall): string;

  columns(call: GithubCall, row: GithubRow): Record<string, string>;

  title(call: GithubCall): string;

  facts(call: GithubCall): GithubFact[];

  headerFacts(call: GithubCall): string[];

  state(call: GithubCall): GithubState | null;

  body: GithubBodyKind;
}

export const fieldNamed = (call: GithubCall, label: string): string =>
  call.fields.find((field) => field.label === label)?.value ?? "";

export const fact = (
  label: string,
  value: string,
  opts: { figure?: boolean; tone?: "good" | "bad" | "warn" } = {},
): GithubFact => ({ label, value, ...opts });

export const factsShown = (facts: readonly GithubFact[]): GithubFact[] =>
  facts.filter((item) => item.value !== "");

export const stateOf = (
  call: GithubCall,
  label: string = "state",
): GithubState | null => {
  const word = fieldNamed(call, label);
  return word === "" ? null : { word, tone: stateTone(word) };
};

const stateTone = (state: string): "good" | "bad" | "warn" | "plain" => {
  const word = state.trim().toLowerCase();
  if (
    word.startsWith("merged") ||
    word.startsWith("open") ||
    word.startsWith("released")
  )
    return "good";
  if (
    word.startsWith("closed") ||
    word.startsWith("archived") ||
    word.startsWith("disabled")
  )
    return "bad";
  if (word.startsWith("draft") || word.startsWith("prerelease")) return "warn";
  return "plain";
};

export function cells(
  row: GithubRow,
  entries: readonly (readonly [string, string])[],
): Record<string, string> {
  const out: Record<string, string> = {};
  if (row.rank > 0) out["rank"] = String(row.rank);
  for (const [column, value] of entries) if (value !== "") out[column] = value;
  return out;
}

export const recordColumns = (
  _call: GithubCall,
  row: GithubRow,
): Record<string, string> =>
  cells(row, [
    ["name", row.name],
    ["detail", row.detail],
    ["state", row.state],
    ["figure", row.figure],
  ]);

export const changesetColumns = (
  _call: GithubCall,
  row: GithubRow,
): Record<string, string> =>
  cells(row, [
    ["file", row.name],
    ["status", row.state],
    ["changes", row.figure],
    ["was", row.detail],
  ]);
