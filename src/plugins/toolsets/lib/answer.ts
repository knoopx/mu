import { blocks, counted, partsLine } from "../../core/lib/agent/toolText";
import { MAX_TOOLSET_TOOLS } from "../constants";
import { sizeFigureOf } from "./size";
import type { ToolsetRow, ToolsetsFigure } from "../types";

const stateOf = (row: ToolsetRow): string =>
  row.state === "loaded"
    ? "loaded"
    : row.state === "partial"
      ? "partly loaded"
      : "";

const rowLineOf = (row: ToolsetRow): string =>
  partsLine(
    `${row.name} — ${row.summary}`,
    counted(row.tools.length, "tool"),
    sizeFigureOf(row.size),
    stateOf(row),
  );

const toolLineOf = (tool: { name: string; summary: string }): string =>
  `  ${tool.name} — ${tool.summary}`;

const groupBlockOf = (row: ToolsetRow): string => {
  const shown = row.tools.slice(0, MAX_TOOLSET_TOOLS);
  return [rowLineOf(row), ...shown.map(toolLineOf)].join("\n");
};

export function listAnswerOf(figure: ToolsetsFigure): string {
  if (figure.status === "none")
    return "No toolset is declared: every tool this build registers is core, and core is declared by default.";

  return blocks(figure.rows.map(groupBlockOf).join("\n\n"));
}
