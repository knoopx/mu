import { counted } from "../../core/lib/agent/toolText";
import {
  MAX_TOOLSET_TOOLS,
  MAX_TOOLSETS,
  TOOLSET_LIST_TOOL,
} from "../constants";
import type {
  ToolsetRecord,
  ToolsetRow,
  ToolsetSource,
  ToolsetState,
} from "../types";

function stateOf(
  tools: readonly string[],
  active: readonly string[],
): ToolsetState {
  if (tools.length === 0) return "deferred";
  const live = tools.filter((tool) => active.includes(tool)).length;
  if (live === 0) return "deferred";
  return live === tools.length ? "loaded" : "partial";
}

function rowOf(record: ToolsetRecord, active: readonly string[]): ToolsetRow {
  return {
    name: record.name,
    summary: record.summary,
    tools: [...record.tools],
    size: record.size,
    state: stateOf(
      record.tools.map((tool) => tool.name),
      active,
    ),
  };
}

function boardOf(source: ToolsetSource): {
  records: ToolsetRecord[];
  active: string[];
} {
  return {
    records: [...source.toolsets()].sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
    active: source.active(),
  };
}

export function listOf(source: ToolsetSource) {
  const { records, active } = boardOf(source);

  if (records.length === 0)
    return {
      status: "none" as const,
      rows: [] as ToolsetRow[],
      total: 0,
      loaded: 0,
      toolsCut: 0,
    };

  const rows = records.map((record) => rowOf(record, active));
  const shown = rows.slice(0, MAX_TOOLSETS);
  const toolsCut = shown.reduce(
    (total, row) => total + Math.max(0, row.tools.length - MAX_TOOLSET_TOOLS),
    0,
  );
  return {
    status: "ok" as const,
    rows: shown,
    total: records.length,
    loaded: rows.filter((row) => row.state === "loaded").length,
    cut: rows.length - shown.length,
    toolsCut,
  };
}

export function indexLineOf(source: ToolsetSource): string {
  const { records, active } = boardOf(source);
  if (records.length === 0)
    return "No toolsets are declared: every tool this build registers is loaded.";

  const open = records.filter((record) =>
    record.tools.some((tool) => active.includes(tool.name)),
  ).length;
  const groups = records
    .map(
      (record) =>
        `${record.name} (${counted(record.tools.length, "tool")}${
          record.tools.some((tool) => active.includes(tool.name))
            ? ", loaded"
            : ""
        }): ${record.summary}`,
    )
    .join("\n");

  return `Toolsets are groups of tools the request does not carry. A tool in a group is registered and callable from a codemode script right now; \`${TOOLSET_LIST_TOOL}\` answers with every group's tools, by name and one line each.\n${String(records.length)} groups, ${String(open)} loaded.\n${groups}`;
}
