import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  blocks,
  counted,
  partsLine,
  tableOf,
  toolResult,
} from "../../core/lib/agent/toolText";
import { DEFAULT_ROW_LIMIT, FIND_MARK, SYMBOLS_FIND_TOOL } from "../constants";
import { ambiguityNote, caveatsOf, indexLine, rowOf } from "../lib/answer";
import {
  kindParam,
  limitParam,
  namedOf,
  openedScan,
  nameParam,
} from "../lib/params";
import { nameCrowd, searchSymbols } from "../lib/search";
import type {
  SymbolsFindDetails,
  SymbolsFindParams,
  SymbolsStatus,
} from "../types";
import { SYMBOLS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  name: nameParam(),
  kind: kindParam(),
  file: Type.Optional(
    Type.String({
      description:
        "Keep only the definitions in a file whose path contains this: a folder (`src/lib`) or part of a file name (`format`). Empty searches the whole project.",
    }),
  ),
  limit: limitParam("definitions"),
});

const blank = (
  name: string,
  status: SymbolsStatus,
  error: string,
): SymbolsFindDetails => ({
  status,
  error,
  name,
  kind: "",
  file_filter: "",
  files: 0,
  definitions: 0,
  ambiguous: false,
  rows: [],
  omitted: 0,
  indexed_files: 0,
  languages: [],
  skipped: 0,
  truncated: false,
  elapsed_ms: 0,
});

async function execute(
  params: SymbolsFindParams,
): Promise<AgentToolResult<SymbolsFindDetails>> {
  const opened = await openedScan(params.name, (name, problem) =>
    blank(name, "failed", problem),
  );
  if ("refused" in opened) return opened.refused;

  const { name, index, elapsedMs } = opened;
  const kind = namedOf(params.kind).toLowerCase();
  const file = namedOf(params.file);

  const found = searchSymbols(
    index,
    { name, kind, file },
    params.limit ?? DEFAULT_ROW_LIMIT,
  );
  const rows = found.hits.map(rowOf);
  const files = new Set(rows.map((row) => row.file)).size;
  const crowd =
    file === "" && kind === "" ? nameCrowd(index, name) : found.matched;
  const elapsed = elapsedMs();

  const head = "";

  if (rows.length === 0) {
    const why =
      index.files.length === 0
        ? `${indexLine(index)} — nothing in this folder is written in a language the app reads`
        : `no definition named ${name} in ${counted(index.files.length, "file")}${
            file === "" ? "" : ` filtered to ${JSON.stringify(file)}`
          }.`;
    return toolResult(blocks(head, why, caveatsOf(index)), {
      ...blank(name, "empty", ""),
      kind,
      file_filter: file,
      indexed_files: index.files.length,
      languages: index.languages,
      skipped: index.skipped.length,
      truncated: index.truncated,
      elapsed_ms: elapsed,
    });
  }

  return toolResult(
    blocks(
      head,
      tableOf(
        rows.map((row) => ({
          kind: row.kind,
          name: row.name,
          file: row.file,
          line: row.at,
          reach: row.files_touching > 0 ? String(row.files_touching) : "",
          signature: row.signature,
        })),
      ),
      partsLine(
        `${counted(found.matched, "definition")} of ${counted(files, "file")}`,
        indexLine(index),
      ),
      ambiguityNote(name, crowd),
      caveatsOf(index),
    ),
    {
      status: "ok",
      error: "",
      name,
      kind,
      file_filter: file,
      files,
      definitions: found.matched,
      ambiguous: crowd > 1,
      rows,
      omitted: found.kept,
      indexed_files: index.files.length,
      languages: index.languages,
      skipped: index.skipped.length,
      truncated: index.truncated,
      elapsed_ms: elapsed,
    },
  );
}

export const symbolsFindTool: PluginTool<
  typeof Parameters,
  SymbolsFindDetails
> = {
  name: SYMBOLS_FIND_TOOL,
  toolsets: [SYMBOLS_TOOLSET],
  icon: FIND_MARK,
  label: "Find a symbol",
  description:
    "Finds the definitions in the project that match a name, and ranks them: how the query " +
    "sits in the name, how many other files reach the definition, and whether the file that " +
    "holds it is imported at all. Each result gives the kind, name, file, line, and the first " +
    "line of the declaration, and the answer states how many results it left out and what it " +
    "could not read. `kind` and `file` narrow the search. When several definitions share a " +
    "name, the answer says the name is shared. The tool does not change anything.",
  promptSnippet:
    "Find which file declares a name, ranked by how the project uses it",
  promptGuidelines: [
    "Use symbols-find to ask where something is declared. It answers definitions, and symbols-references answers mentions.",
    "Names are matched exactly and with case, so an empty answer means the name is not declared anywhere. Use symbols-references to find mentions.",
    "When several definitions share a name, narrow with `file` instead of taking the first row.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return execute(params);
  },
};
