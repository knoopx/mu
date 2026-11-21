import type { DiffRow, DiffToken } from "adwaita-gpuix";
import { diffHunkRows } from "adwaita-gpuix";

import { languageOfPath } from "../languages/source";
import { highlightLines } from "./parse";

export type PatchTokens = Record<string, DiffToken[]>;

const MAX_HUNKS = 64;

const READ_BUDGET_MS = 250;

const sidesOf = (rows: readonly DiffRow[], side: "old" | "new"): DiffRow[] =>
  rows.filter(
    (row) =>
      row.kind === "ctx" ||
      (side === "old" ? row.kind === "del" : row.kind === "add"),
  );

async function readSide(
  rows: readonly DiffRow[],
  path: string,
  tokens: PatchTokens,
): Promise<void> {
  const language = languageOfPath(path);
  if (language === null || rows.length === 0) return;

  const lines = await highlightLines(
    rows.map((row) => row.text).join("\n"),
    language,
  );
  if (lines === null) return;

  for (let i = 0; i < rows.length; i++) {
    const runs = lines[i];
    const row = rows[i];
    if (row === undefined || runs === undefined || runs.length === 0) continue;
    tokens[row.id] = runs;
  }
}

export async function diffTokensOf(
  rows: readonly DiffRow[],
): Promise<PatchTokens> {
  const tokens: PatchTokens = {};
  const hunks = [...diffHunkRows(rows).values()].slice(0, MAX_HUNKS);
  const deadline = Date.now() + READ_BUDGET_MS;

  for (const hunk of hunks) {
    if (Date.now() > deadline) break;
    const path = hunk[0]?.path ?? "";
    await readSide(sidesOf(hunk, "new"), path, tokens);
    await readSide(sidesOf(hunk, "old"), path, tokens);
  }

  return tokens;
}
