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
  DEPENDENCIES_MARK,
  SYMBOLS_DEPENDENCIES_TOOL,
} from "../constants";
import { caveatsOf, fanLine, indexLine } from "../lib/answer";
import {
  couplingOf,
  cycleThrough,
  edgesInto,
  edgesOutOf,
  fanOf,
} from "../lib/graph";
import { buildIndex } from "../lib/index";
import { limitParam, namedOf, openScan } from "../lib/params";
import { entryOf } from "../lib/references";
import type {
  DependencyRow,
  SymbolsDependenciesDetails,
  SymbolsDependenciesParams,
  SymbolsStatus,
} from "../types";
import { SYMBOLS_TOOLSET } from "../constants";

const Parameters = Type.Object({
  path: Type.Optional(
    Type.String({
      description:
        "The file to read the graph around, project-relative. Empty answers the whole project: the most coupled files first.",
    }),
  ),
  direction: Type.Optional(
    Type.String({
      description:
        "`in` for the files that reach this one, `out` for the files it reaches, `both` (the default) for both lists.",
    }),
  ),
  limit: limitParam("edges"),
});

const blank = (
  file: string,
  status: SymbolsStatus,
  error: string,
): SymbolsDependenciesDetails => ({
  status,
  error,
  file,
  direction: "both",
  fan_in: 0,
  fan_out: 0,
  cycle: [],
  files: 0,
  edges: 0,
  rows: [],
  omitted: 0,
  indexed_files: 0,
  truncated: false,
  elapsed_ms: 0,
});

async function execute(
  params: SymbolsDependenciesParams,
): Promise<AgentToolResult<SymbolsDependenciesDetails>> {
  const { root, elapsedMs } = openScan();
  const index = await buildIndex(root);
  const asked = namedOf(params.path);
  const direction = namedOf(params.direction).toLowerCase() || "both";
  const limit = params.limit ?? DEFAULT_ROW_LIMIT;
  const elapsed = elapsedMs();

  if (asked === "") return projectView(index, direction, limit, elapsed);

  const entry = entryOf(index, asked);
  if (entry === undefined)
    return toolResult(
      `no file of this project is ${asked} — the index holds ${counted(index.files.length, "file")}`,
      blank(asked, "failed", `no such file in the index: ${asked}`),
    );

  const inward = direction === "out" ? [] : edgesInto(index.edges, entry.path);
  const outward = direction === "in" ? [] : edgesOutOf(index.edges, entry.path);
  const fan = fanOf(index.edges, entry.path);
  const cycle = cycleThrough(index.edges, entry.path);

  const rows: DependencyRow[] = [
    ...inward.map((edge) => ({
      direction: "in",
      file: edge.from,
      names: edge.names.join(" "),
      via: edge.specifier,
      type_only: edge.type_only,
    })),
    ...outward.map((edge) => ({
      direction: "out",
      file: edge.to,
      names: edge.names.join(" "),
      via: edge.specifier,
      type_only: edge.type_only,
    })),
  ];
  const shown = rows.slice(0, limit);

  const head = "";

  if (rows.length === 0)
    return toolResult(
      blocks(
        head,
        `${entry.path} imports nothing in this project and no file of this project imports it.`,
        caveatsOf(index),
      ),
      {
        ...blank(entry.path, "empty", ""),
        direction,
        fan_in: fan.in,
        fan_out: fan.out,
        indexed_files: index.files.length,
        truncated: index.truncated,
        elapsed_ms: elapsed,
      },
    );

  return toolResult(
    blocks(
      head,
      tableOf(
        shown.map((row) => ({
          dir: row.direction,
          file: row.file,
          names: row.names === "" ? "(whole module)" : row.names,
          via: row.via,
          type: row.type_only ? "type only" : "",
        })),
      ),
      partsLine(
        fanLine(fan.in, fan.out),
        counted(index.edges.length, "edge"),
        indexLine(index),
      ),
      cycle.length > 0
        ? `this file sits in an import cycle: ${cycle.join(" → ")}`
        : "",
      caveatsOf(index),
    ),
    {
      status: "ok",
      error: "",
      file: entry.path,
      direction,
      fan_in: fan.in,
      fan_out: fan.out,
      cycle,
      files: new Set([
        ...inward.map((edge) => edge.from),
        ...outward.map((edge) => edge.to),
      ]).size,
      edges: rows.length,
      rows: shown,
      omitted: rows.length - shown.length,
      indexed_files: index.files.length,
      truncated: index.truncated,
      elapsed_ms: elapsed,
    },
  );
}

function projectView(
  index: Awaited<ReturnType<typeof buildIndex>>,
  direction: string,
  limit: number,
  elapsed: number,
): AgentToolResult<SymbolsDependenciesDetails> {
  const coupled = couplingOf(index.files, index.edges);
  const shown = coupled.slice(0, limit);
  const unresolved = index.edges.filter((edge) => !edge.resolved).length;

  const head = "";

  if (shown.length === 0)
    return toolResult(
      blocks(
        head,
        "no file of this project imports another one.",
        caveatsOf(index),
      ),
      {
        ...blank("", "empty", ""),
        direction,
        files: index.files.length,
        edges: index.edges.length,
        indexed_files: index.files.length,
        truncated: index.truncated,
        elapsed_ms: elapsed,
      },
    );

  return toolResult(
    blocks(
      head,
      tableOf(
        shown.map((row) => ({
          coupling: String(row.fan.in + row.fan.out),
          file: row.path,
          reached_by: String(row.fan.in),
          reaches: String(row.fan.out),
        })),
      ),
      partsLine(
        counted(index.edges.length, "edge"),
        `${String(unresolved)} reach outside the project`,
        indexLine(index),
      ),
      caveatsOf(index),
    ),
    {
      status: "ok",
      error: "",
      file: "",
      direction,
      fan_in: shown.reduce((sum, row) => sum + row.fan.in, 0),
      fan_out: shown.reduce((sum, row) => sum + row.fan.out, 0),
      cycle: [],
      files: index.files.length,
      edges: index.edges.length,
      rows: shown.map((row) => ({
        direction: "coupled",
        file: row.path,
        names: `${String(row.fan.in)} reached by · ${String(row.fan.out)} reaches`,
        via: "",
        type_only: false,
      })),
      omitted: coupled.length - shown.length,
      indexed_files: index.files.length,
      truncated: index.truncated,
      elapsed_ms: elapsed,
    },
  );
}

export const symbolsDependenciesTool: PluginTool<
  typeof Parameters,
  SymbolsDependenciesDetails
> = {
  name: SYMBOLS_DEPENDENCIES_TOOL,
  toolsets: [SYMBOLS_TOOLSET],
  icon: DEPENDENCIES_MARK,
  label: "File dependencies",
  description:
    "Answers what reaches a file and what the file reaches. Each link names the files and the " +
    "names carried along it, and says whether the link is type-only. The answer gives the " +
    "fan-in and fan-out counts, and names the import cycle when the file sits in one, counting " +
    "only the links that run at runtime. With no file, the answer lists the most coupled files " +
    "first. Links that leave the project are counted separately, and a link carried only by " +
    "types says so. The tool does not change anything.",
  promptSnippet: "See what depends on a file, and what it depends on",
  promptGuidelines: [
    "Read symbols-dependencies before a change that moves a file or changes an interface, because fan-in measures how much will notice.",
    "`reached_by` counts files that import it, so use symbols-references when the question is about one definition.",
    "A link with no names is a whole-module import, so the dependency exists with no name to point at.",
    "The row list has a stated limit, so a file missing from the rows is past it — the fan-in and fan-out counts are the whole graph.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params) {
    return execute(params);
  },
};
