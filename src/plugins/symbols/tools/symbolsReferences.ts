import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  blocks,
  counted,
  partsLine,
  scopeLabel,
  tableOf,
  toolResult,
} from "../../core/lib/agent/toolText";
import {
  DEFAULT_ROW_LIMIT,
  REFERENCES_MARK,
  SYMBOLS_REFERENCES_TOOL,
} from "../constants";
import { caveatsOf, fanLine } from "../lib/answer";
import { fanOf } from "../lib/graph";
import { limitParam, namedOf, openedScan, nameParam } from "../lib/params";
import { readReferences } from "../lib/references";
import type { Declaration, ReferenceRead } from "../lib/references";
import type {
  ReferenceRow,
  SymbolsReferencesDetails,
  SymbolsReferencesParams,
  SymbolsStatus,
} from "../types";
import { SYMBOLS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  name: nameParam(),
  file: Type.Optional(
    Type.String({
      description:
        "The file that declares the name, when the name is shared, for example `src/lib/format.ts`. The search reports uses in every file; this says which declaration the read is about.",
    }),
  ),
  scope: Type.Optional(
    Type.String({
      description:
        "Look only under this folder or file prefix (`src/plugins`). Empty searches the whole project.",
    }),
  ),
  limit: limitParam("files"),
});

const blank = (
  name: string,
  status: SymbolsStatus,
  error: string,
): SymbolsReferencesDetails => ({
  status,
  error,
  name,
  file: "",
  declared_in: "",
  declared_at: 0,
  declared_kind: "",
  scope: "",
  sites: 0,
  files: 0,
  fan_in: 0,
  fan_out: 0,
  rows: [],
  omitted: 0,
  indexed_files: 0,
  candidates: 0,
  elapsed_ms: 0,
});

function declaredLabel(declared: Declaration | null, root: string): string {
  return declared === null
    ? "not found"
    : `${scopeLabel(declared.path, root)}:${String(declared.symbol.line)} ${declared.symbol.kind}`;
}

function nothingSaid(
  name: string,
  read: ReferenceRead,
  files: number,
  root: string,
): string {
  if (read.declared === null)
    return `nothing in ${counted(files, "file")} declares ${name}, and nothing says the word either.`;
  return `${scopeLabel(read.declared.path, root)} declares it and nothing else in the project says it — the name is private to its file, or reached through a re-export this scan does not follow.`;
}

function crowdNote(name: string, read: ReferenceRead): string {
  if (read.others.length === 0) return "";
  const where = read.others
    .slice(0, 6)
    .map((other) => `${other.path}:${String(other.symbol.line)}`)
    .join(", ");
  return `${String(read.others.length)} other ${counted(read.others.length, "file")} declare${read.others.length === 1 ? "s" : ""} ${name}: ${where}`;
}

const referenceRow = (row: ReferenceRow) => ({
  file: row.file,
  sites: row.sites,
  first: row.first,
  kinds: row.roles,
  through: row.through,
});

async function execute(
  params: SymbolsReferencesParams,
): Promise<AgentToolResult<SymbolsReferencesDetails>> {
  const opened = await openedScan(params.name, (name, problem) =>
    blank(name, "failed", problem),
  );
  if ("refused" in opened) return opened.refused;

  const { name, root, index, elapsedMs } = opened;
  const scope = namedOf(params.scope);
  const file = namedOf(params.file);

  const read = await readReferences(index, name, file, scope);
  const limit = params.limit ?? DEFAULT_ROW_LIMIT;
  const shown = read.rows.slice(0, limit);
  const declared = read.declared;
  const fan =
    declared === null ? { in: 0, out: 0 } : fanOf(index.edges, declared.path);

  const head = "";
  const figures = {
    file: declared?.path ?? "",
    declared_in: declared?.path ?? "",
    declared_at: declared?.symbol.line ?? 0,
    declared_kind: declared?.symbol.kind ?? "",
    scope,
    indexed_files: index.files.length,
    candidates: read.candidates,
    elapsed_ms: elapsedMs(),
  };

  if (read.rows.length === 0)
    return toolResult(
      blocks(
        head,
        nothingSaid(name, read, index.files.length, root),
        caveatsOf(index),
      ),
      { ...blank(name, "empty", ""), ...figures },
    );

  return toolResult(
    blocks(
      head,
      tableOf(shown.map(referenceRow)),
      partsLine(
        `${counted(read.sites, "site")} in ${counted(read.files, "file")}`,
        declared === null ? "" : fanLine(fan.in, fan.out),
      ),
      crowdNote(name, read),
      caveatsOf(index),
    ),
    {
      ...blank(name, "empty", ""),
      ...figures,
      status: "ok",
      sites: read.sites,
      files: read.files,
      fan_in: fan.in,
      fan_out: fan.out,
      rows: shown,
      omitted: read.rows.length - shown.length,
    },
  );
}

export const symbolsReferencesTool: PluginTool<
  typeof Parameters,
  SymbolsReferencesDetails
> = {
  name: SYMBOLS_REFERENCES_TOOL,
  toolsets: [SYMBOLS_TOOLSET],
  icon: REFERENCES_MARK,
  label: "Symbol references",
  description:
    "Answers who uses a name and what they do with it. Each row is a file, with the number of " +
    "uses, the kinds of use (call, type, write, member, import), the first line, and whether " +
    "the name is used bare or through a member access. A use is counted when the name is used " +
    "in code, so a comment or an unrelated name with the same letters does not count. `fan-in` " +
    "gives the number of files that import the file that declares the name. The tool does not " +
    "change anything.",
  promptSnippet: "Find every file that uses a name, and what each use is",
  promptGuidelines: [
    "Read symbols-references before changing or deleting a definition, and do not use a shell grep for the same question.",
    "The `kinds` column says what each use is, so act on the uses and not on a count of mentions.",
    "Nothing found does not mean nothing depends on it, because a re-export or a dynamic call is outside this read. Say that, and do not promise the name is unused.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return execute(params);
  },
};
