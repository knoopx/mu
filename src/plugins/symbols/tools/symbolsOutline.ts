import { statSync } from "node:fs";

import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  blocks,
  counted,
  missing,
  partsLine,
  scopeLabel,
  tableOf,
  toolResult,
} from "../../core/lib/agent/toolText";
import {
  DEFAULT_ROW_LIMIT,
  OUTLINE_MARK,
  SYMBOLS_OUTLINE_TOOL,
} from "../constants";
import { countsLine, fileLine, rowOfDef } from "../lib/answer";
import { kindCounts } from "../lib/search";
import { readFile } from "../lib/trees";
import {
  kindParam,
  limitParam,
  namedOf,
  openScan,
  pathParam,
} from "../lib/params";
import type {
  SymbolRow,
  SymbolsOutlineDetails,
  SymbolsOutlineParams,
  SymbolsStatus,
} from "../types";
import { SYMBOLS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  path: pathParam(""),
  kind: kindParam(),
  limit: limitParam("definitions"),
});

const blank = (
  file: string,
  status: SymbolsStatus,
  error: string,
): SymbolsOutlineDetails => ({
  status,
  error,
  file,
  language: "",
  symbols: 0,
  counts: [],
  rows: [],
  omitted: 0,
  partial: false,
  elapsed_ms: 0,
});

function fileFaultOf(absolute: string, path: string): string | null {
  try {
    return statSync(absolute).isDirectory()
      ? `${path} is a folder: name one file`
      : null;
  } catch {
    return `no such file: ${path}`;
  }
}

function unreadable(path: string, reason: string): string {
  if (reason === "no-grammar")
    return `no grammar for ${path}: the app reads typescript, tsx, javascript, python, go, rust, java, ruby, php, csharp, cpp and bash`;
  if (reason === "too-large") return `${path} is bigger than one read`;
  if (reason === "binary") return `${path} is not text`;
  return `could not read ${path} (${reason})`;
}

const outlineRow = (row: SymbolRow) => ({
  kind: row.kind,
  name: row.name,
  line: row.at,
  in: row.parent,
  exported: row.exported ? "yes" : "",
  signature: row.signature,
});

async function execute(
  params: SymbolsOutlineParams,
): Promise<AgentToolResult<SymbolsOutlineDetails>> {
  const { root, elapsedMs } = openScan();
  const asked = namedOf(params.path);
  if (asked === "")
    return toolResult(missing("path"), blank("", "failed", missing("path")));

  const path = scopeLabel(asked, root);
  const fault = fileFaultOf(
    path.startsWith("/") ? path : `${root}/${path}`,
    path,
  );
  if (fault !== null) return toolResult(fault, blank(path, "failed", fault));

  const read = await readFile(root, path);
  if (!read.ok) {
    const reason = unreadable(path, read.reason);
    return toolResult(
      reason,
      blank(
        path,
        read.reason === "no-grammar" ? "unsupported" : "failed",
        reason,
      ),
    );
  }

  const file = read.file;
  const kind = (params.kind ?? "").trim().toLowerCase();
  const limit = params.limit ?? DEFAULT_ROW_LIMIT;
  const kept = file.symbols.filter(
    (symbol) => kind === "" || symbol.kind === kind,
  );
  const rows = kept.slice(0, limit).map((symbol) => rowOfDef(path, symbol));
  const counts = kindCounts(file.symbols.map((symbol) => symbol.kind));

  const head = "";
  const figures = {
    language: file.language,
    symbols: file.symbols.length,
    counts,
    elapsed_ms: elapsedMs(),
  };

  if (kept.length === 0 && file.symbols.length > 0)
    return toolResult(
      blocks(head, `no ${kind} definitions in ${path}.`, countsLine(counts)),
      { ...blank(path, "empty", ""), ...figures },
    );

  if (file.symbols.length === 0)
    return toolResult(
      blocks(
        head,
        `${path} holds no definitions: it is ${fileLine(file)} of top-level statements, not declarations`,
      ),
      { ...blank(path, "empty", ""), ...figures },
    );

  return toolResult(
    blocks(
      head,
      tableOf(rows.map(outlineRow)),
      kind === ""
        ? partsLine(
            `${counted(file.symbols.length, "definition")} in ${path}`,
            countsLine(counts),
          )
        : `${counted(kept.length, "definition")} of kind ${kind}`,
      file.partial
        ? "the file is bigger than one read: these are the definitions the parse reached before its budget ran out"
        : "",
    ),
    {
      ...blank(path, "empty", ""),
      ...figures,
      status: "ok",
      rows,
      omitted: kept.length - rows.length,
      partial: file.partial,
    },
  );
}

export const symbolsOutlineTool: PluginTool<
  typeof Parameters,
  SymbolsOutlineDetails
> = {
  name: SYMBOLS_OUTLINE_TOOL,
  toolsets: [SYMBOLS_TOOLSET],
  icon: OUTLINE_MARK,
  label: "Symbol outline",
  description:
    "Lists the definitions one file holds: the kind, name, and line of each, what encloses " +
    "it, whether the language marks it visible outside the file, and the first line of the " +
    "declaration, with a count per kind. `kind` keeps one kind of definition. A file with no " +
    "definitions is reported as empty, and a file in a language the tool cannot read says so. " +
    "The tool does not change anything.",
  promptSnippet: "List the definitions one file holds, by kind and line",
  promptGuidelines: [
    "Read symbols-outline before editing a file you did not write, and do not use a shell grep for the same question.",
    "An empty outline means the file has no definitions. A language the tool cannot read says so.",
    "The outline gives 1-based line numbers, which you can pass to `read` as an offset.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return execute(params);
  },
};
