import type { DiffToken } from "adwaita-gpuix";

import { languageOfPath } from "../languages/source";
import { highlightLines } from "./parse";
import type { ToolPaintRow } from "../ui/toolRowPaint";

export const MAX_RUNS = 24;

export const MAX_RUN_LINES = 40;

export interface SourceRun {
  key: string;
  path: string;
  at: number;
  lines: readonly string[];
}

export function sourceRunsOf(rows: readonly ToolPaintRow[]): SourceRun[] {
  const runs: SourceRun[] = [];
  for (const row of rows) {
    if (runs.length >= MAX_RUNS) break;
    const source = row.source;
    const path = row.file?.path ?? "";
    if (source === undefined || path === "") continue;
    if (source.lines.length === 0 || source.lines.length > MAX_RUN_LINES)
      continue;
    if (languageOfPath(path) === null) continue;
    runs.push({
      key: row.key,
      path,
      at: source.at,
      lines: source.lines,
    });
  }
  return runs;
}

export type SourceRowTokens = Record<string, DiffToken[][]>;

export async function readRunsOf(
  runs: readonly SourceRun[],
): Promise<SourceRowTokens> {
  const tokens: SourceRowTokens = {};

  await Promise.all(
    runs.map(async (run) => {
      const language = languageOfPath(run.path);
      if (language === null) return;
      const lines = await highlightLines(run.lines.join("\n"), language);

      if (lines === null || lines.length !== run.lines.length) return;
      tokens[run.key] = lines;
    }),
  );

  return tokens;
}

export interface CodeLine {
  runs: DiffToken[];

  indent: number;
}

function cellsOf(whitespace: string): number {
  let cells = 0;
  for (const char of whitespace) cells += char === "\t" ? 2 : 1;
  return cells;
}

export function codeLineOf(runs: readonly DiffToken[] | undefined): CodeLine {
  if (runs === undefined || runs.length === 0) return { runs: [], indent: 0 };

  const out = runs.map((run) => ({ ...run }));
  let indent = 0;

  while (out.length > 0) {
    const first = out[0] as DiffToken;
    const rest = first.text.replace(/^[ \t\u00a0]+/, "");
    indent += cellsOf(first.text.slice(0, first.text.length - rest.length));
    if (rest === "") {
      out.shift();
      continue;
    }
    out[0] = { ...first, text: rest };
    break;
  }

  while (out.length > 0) {
    const last = out[out.length - 1] as DiffToken;
    const head = last.text.replace(/[ \t\u00a0]+$/, "");
    if (head === "") {
      out.pop();
      continue;
    }
    out[out.length - 1] = { ...last, text: head };
    break;
  }

  const kept = out.filter((run) => run.text !== "");
  return kept.length === 0 ? { runs: [], indent: 0 } : { runs: kept, indent };
}

export interface CodeLines {
  lead: CodeLine;

  members: readonly CodeLine[];
}

export function codeLinesOf(
  lines: DiffToken[][] | undefined,
  at: number,
): CodeLines | null {
  if (lines === undefined || lines.length === 0) return null;
  const lead = at >= 0 && at < lines.length ? at : 0;
  return {
    lead: codeLineOf(lines[lead]),
    members: [
      ...lines.slice(0, lead).map((runs) => codeLineOf(runs)),
      ...lines.slice(lead + 1).map((runs) => codeLineOf(runs)),
    ],
  };
}
