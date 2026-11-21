import { isAbsolute, resolve } from "node:path";

import type { WrittenCall } from "./types";

// The tools that change project source themselves, rather than handing the
// change to the agent: what they touched goes through the same checks.
export const FILE_WRITERS: readonly string[] = [
  "write",
  "edit",
  "refactor-rename",
  "refactor-extract",
  "refactor-drop-imports",
  "refactor-fix-imports",
];

export const writesAFile = (toolName: string): boolean =>
  FILE_WRITERS.includes(toolName.toLowerCase());

const argumentPaths = (call: WrittenCall): string[] => {
  const path = call.input["path"];
  return typeof path === "string" && path.trim() !== "" ? [path] : [];
};

function detailPaths(details: unknown): string[] {
  if (details === null || typeof details !== "object") return [];
  const record = details as Record<string, unknown>;

  const listed = record["paths"];
  if (typeof listed === "string") return listed.trim() === "" ? [] : [listed];
  if (Array.isArray(listed))
    return listed.filter((path): path is string => typeof path === "string");

  const found: string[] = [];
  for (const value of Object.values(record)) {
    if (!Array.isArray(value)) continue;
    if (!value.every((entry): entry is string => typeof entry === "string"))
      continue;
    found.push(...(value as string[]));
  }
  return found;
}

export function touchedPaths(call: WrittenCall, cwd: string): string[] {
  const named = [...argumentPaths(call), ...detailPaths(call.details)];
  const seen = new Set<string>();
  for (const path of named) {
    if (typeof path !== "string") continue;
    seen.add(isAbsolute(path) ? path : resolve(cwd, path));
  }
  return [...seen];
}
