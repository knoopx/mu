import {
  detailFlag,
  detailList,
  detailNumber,
  detailText,
  detailWord,
  detailsAs,
} from "../../core/lib/agent/toolDetails";
import { counted, partsLine, scopeLabel } from "../../core/lib/agent/toolText";
import type { ToolPaintRow } from "../../core/lib/ui/toolRowPaint";
import {
  SYMBOLS_DEPENDENCIES_TOOL,
  SYMBOLS_FIND_TOOL,
  SYMBOLS_OUTLINE_TOOL,
  SYMBOLS_REFERENCES_TOOL,
} from "../constants";
import type {
  DependencyRow,
  ReferenceRow,
  SymbolRow,
  SymbolsDependenciesDetails,
  SymbolsFindDetails,
  SymbolsOutlineDetails,
  SymbolsReferencesDetails,
  SymbolsStatus,
  SymbolsToolView,
} from "../types";

const STATUSES = [
  "ok",
  "empty",
  "unsupported",
  "failed",
] as const satisfies readonly SymbolsStatus[];

type Args = Record<string, unknown>;

const statusOf = (details: unknown): SymbolsStatus | "" =>
  detailWord(
    detailsAs<{ status: string }>(details)?.status ?? "",
    [...STATUSES],
    "",
  ) ?? "";

const asked = (args: Args, key: string): string => detailText(args[key]).trim();

export function symbolsToolViewOf(
  tool: string,
  args: Args,
  details: unknown,
): SymbolsToolView | null {
  const status = statusOf(details);
  if (status === "") return null;
  const name = tool.toLowerCase();

  if (name === SYMBOLS_OUTLINE_TOOL)
    return outlineView(args, detailsAs<SymbolsOutlineDetails>(details), status);
  if (name === SYMBOLS_FIND_TOOL)
    return findView(args, detailsAs<SymbolsFindDetails>(details), status);
  if (name === SYMBOLS_REFERENCES_TOOL)
    return referencesView(
      args,
      detailsAs<SymbolsReferencesDetails>(details),
      status,
    );
  if (name === SYMBOLS_DEPENDENCIES_TOOL)
    return dependenciesView(
      args,
      detailsAs<SymbolsDependenciesDetails>(details),
      status,
    );
  return null;
}

function outlineView(
  args: Args,
  details: SymbolsOutlineDetails | null,
  status: SymbolsStatus,
): SymbolsToolView {
  const file = scopeLabel(details?.file ?? asked(args, "path"));
  const counts = detailList<{ kind: string; count: number }>(details?.counts);
  const rows = detailList<SymbolRow>(details?.rows);
  const omitted = detailNumber(details?.omitted);

  return {
    tool: SYMBOLS_OUTLINE_TOOL,
    status,
    headline: partsLine(
      counted(detailNumber(details?.symbols), "definition"),
      counts.map((entry) => `${entry.kind} ${String(entry.count)}`).join(" "),
    ),
    cells: [
      { label: "file", value: file },
      { label: "language", value: detailText(details?.language, "—") },
      {
        label: "read",
        value: `${String(detailNumber(details?.elapsed_ms))}ms`,
      },
    ],
    rows: rows.map((row) => symbolRow(row, false)),
    omitted,
    note:
      detailText(details?.error) ||
      (detailFlag(details?.partial, false)
        ? "the file is bigger than one read: these are the definitions the parse reached"
        : ""),
  };
}

function findView(
  args: Args,
  details: SymbolsFindDetails | null,
  status: SymbolsStatus,
): SymbolsToolView {
  const rows = detailList<SymbolRow>(details?.rows);
  return {
    tool: SYMBOLS_FIND_TOOL,
    status,
    headline: partsLine(
      counted(detailNumber(details?.definitions), "definition"),
      counted(detailNumber(details?.files), "file"),
    ),
    cells: [
      { label: "name", value: detailText(details?.name, asked(args, "name")) },
      { label: "kind", value: detailText(details?.kind) || "any" },
      { label: "scope", value: detailText(details?.file_filter) || "project" },
      {
        label: "indexed",
        value: `${String(detailNumber(details?.indexed_files))} files`,
      },
    ],
    rows: rows.map((row) => symbolRow(row, true)),
    omitted: detailNumber(details?.omitted),
    note:
      detailText(details?.error) ||
      (detailFlag(details?.truncated, false)
        ? "the project is bigger than the index: the walk hit its file cap"
        : ""),
  };
}

function referencesView(
  args: Args,
  details: SymbolsReferencesDetails | null,
  status: SymbolsStatus,
): SymbolsToolView {
  const rows = detailList<ReferenceRow>(details?.rows);
  const declared = detailText(details?.declared_in);
  return {
    tool: SYMBOLS_REFERENCES_TOOL,
    status,
    headline: partsLine(
      counted(detailNumber(details?.sites), "site"),
      counted(detailNumber(details?.files), "file"),
      `fan-in ${String(detailNumber(details?.fan_in))}`,
    ),
    cells: [
      {
        label: "name",
        value: detailText(details?.name, asked(args, "name")),
      },
      {
        label: "declared",
        value:
          declared === ""
            ? "not found"
            : `${declared}:${String(detailNumber(details?.declared_at))}`,
      },
      { label: "scope", value: detailText(details?.scope) || "project" },
    ],
    rows: rows.map((row, index) => ({
      key: `${row.file}-${String(index)}`,
      primary: row.file,
      secondary: `${row.roles} · first at line ${String(row.first)} · via ${row.through}`,
      badge: counted(row.sites, "site"),
    })),
    omitted: detailNumber(details?.omitted),
    note: detailText(details?.error),
  };
}

function dependenciesView(
  args: Args,
  details: SymbolsDependenciesDetails | null,
  status: SymbolsStatus,
): SymbolsToolView {
  const rows = detailList<DependencyRow>(details?.rows);
  const cycle = detailList<string>(details?.cycle);
  const file = detailText(details?.file) || asked(args, "path");
  return {
    tool: SYMBOLS_DEPENDENCIES_TOOL,
    status,
    headline: partsLine(
      counted(detailNumber(details?.fan_in), "file"),
      counted(detailNumber(details?.fan_out), "reaches"),
    ),
    cells: [
      { label: "file", value: file === "" ? "whole project" : file },
      { label: "direction", value: detailText(details?.direction, "both") },
      {
        label: "fan",
        value: `${String(detailNumber(details?.fan_in))} in · ${String(
          detailNumber(details?.fan_out),
        )} out`,
      },
    ],
    rows: rows.map((row, index) => ({
      key: `${row.direction}-${row.file}-${String(index)}`,
      primary: row.file,
      secondary:
        row.names === ""
          ? `whole module · via ${row.via}`
          : `${row.names} · via ${row.via}`,
      badge: row.direction === "in" ? "reached by" : "reaches",
      tone: row.type_only ? "neutral" : undefined,
    })),
    omitted: detailNumber(details?.omitted),
    note:
      detailText(details?.error) ||
      (cycle.length > 0 ? `cycle: ${cycle.join(" → ")}` : ""),
  };
}

function symbolRow(row: SymbolRow, showFile: boolean): ToolPaintRow {
  const where =
    row.parent === ""
      ? `line ${String(row.at)}`
      : `${row.parent} · line ${String(row.at)}`;
  return {
    key: `${row.file}:${row.kind}:${row.name}:${String(row.at)}`,
    primary: row.name,
    secondary: showFile
      ? `${row.file} · ${where}`
      : `${where} · ${row.signature}`,
    badge: row.kind,
    trailing: row.files_touching > 0 ? `${String(row.files_touching)}f` : "",
  };
}
