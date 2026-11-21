import { homedir } from "node:os";
import { isAbsolute, relative } from "node:path";

import type { AgentToolResult } from "@earendil-works/pi-coding-agent";

import { reportTable } from "../../../guardrails/lib/report";

export function toolResult<T>(text: string, details: T): AgentToolResult<T> {
  return { content: [{ type: "text", text }], details };
}

export const blocks = (...parts: readonly (string | undefined)[]): string =>
  parts
    .map((part) => part?.trim() ?? "")
    .filter((part) => part.length > 0)
    .join("\n\n");

export function tableOf(
  rows: readonly Record<string, string | number | boolean | undefined>[],
): string {
  const columns = Object.keys(rows[0] ?? {});
  if (columns.length === 0) return "";
  return reportTable(
    columns,
    rows.map((row) => columns.map((column) => String(row[column] ?? ""))),
  );
}

export const statusTable = (
  cells: Record<string, string | number | undefined | null>,
): string => {
  const resolved: Record<string, string | number> = {};
  for (const [label, value] of Object.entries(cells)) {
    if (value === undefined || value === null) continue;
    if (String(value).trim() === "") continue;
    resolved[label] = value;
  }
  return tableOf([resolved]);
};

export const missing = (name: string): string =>
  `missing required parameter: ${name}`;

export const counted = (count: number, one: string): string =>
  `${String(count)} ${count === 1 ? one : `${one}s`}`;

export const countedAs = (count: number, one: string, many: string): string =>
  `${String(count)} ${count === 1 ? one : many}`;

// What a call that changes something did: how many of its changes landed and how
// many were held back. The row under the call says it in these words.
export interface ChangeFigures {
  applied: number;
  refused: number;
}

export const changesWordsOf = (figures: ChangeFigures): string =>
  `${String(figures.applied)} applied, ${String(figures.refused)} refused`;

export const partsLine = (...parts: readonly (string | number)[]): string =>
  parts
    .map((part) => String(part).trim())
    .filter((part) => part !== "")
    .join(" · ");

export const scopeLabel = (
  path: string,
  cwd: string = process.cwd(),
): string => {
  const clean = path.trim();
  if (clean === "") return "(cwd)";
  if (!isAbsolute(clean)) return clean;
  const rel = relative(cwd, clean);
  if (rel === "") return "(cwd)";
  return rel.startsWith("..") || isAbsolute(rel) ? clean : rel;
};

export const homeLabel = (path: string, home: string = homedir()): string => {
  const clean = path.trim();
  if (clean === home) return "~";
  return clean.startsWith(`${home}/`)
    ? `~/${clean.slice(home.length + 1)}`
    : clean;
};

export const clipText = (text: string, max: number): string =>
  text.length <= max ? text : `${text.slice(0, max)}…`;

export const rowLineOf = (text: string, max = 120): string =>
  clipText(text.replace(/\s+/g, " ").trim(), max);
