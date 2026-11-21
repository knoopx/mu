import {
  detailFlag,
  detailList,
  detailNumber,
  detailText,
  detailWord,
  detailsAs,
} from "../../core/lib/agent/toolDetails";
import type {
  ToolPaintRow,
  ToolPaintSection,
  ToolRowCell,
} from "../../core/lib/ui/toolRowPaint";
import {
  DROP_IMPORTS_TOOL,
  EXTRACT_COMMAND,
  FIX_IMPORTS_TOOL,
  RENAME_COMMAND,
} from "../constants";
import type { RefactorFileRow, RefactorNoteRow } from "../types";

const STATUSES: readonly string[] = [
  "written",
  "preview",
  "nothing",
  "refused",
];

export interface RefactorToolView {
  tool: string;
  status: string;
  error: string;

  scope: string;

  files: number;
  sites: number;
  held: number;
  unreadable: number;
  elapsedMs: number;

  members: boolean;
  preview: boolean;

  carries: string[];

  rows: RefactorFileRow[];
  notes: RefactorNoteRow[];

  omitted: number;
}

interface Args extends Record<string, unknown> {}

const figureOf = (details: unknown): Record<string, unknown> | null =>
  detailsAs<Record<string, unknown>>(details);

const fileRowOf = (entry: unknown): RefactorFileRow | null => {
  const row = detailsAs<Record<string, unknown>>(entry);
  if (row === null) return null;
  return {
    file: detailText(row["file"]),
    sites: detailNumber(row["sites"]),
    note: detailText(row["note"]),
  };
};

const noteRowOf = (entry: unknown): RefactorNoteRow | null => {
  const row = detailsAs<Record<string, unknown>>(entry);
  if (row === null) return null;
  return {
    file: detailText(row["file"]),
    at: detailNumber(row["at"]),
    why: detailText(row["why"]),
  };
};

export function refactorToolViewOf(
  tool: string,
  args: Args,
  details: unknown,
): RefactorToolView | null {
  const figure = figureOf(details);
  if (figure === null) return null;

  const status = detailWord(detailText(figure["status"]), STATUSES);
  if (status === null) return null;

  const name = tool.toLowerCase();

  return {
    tool: name,
    status,
    error: detailText(figure["error"]),

    scope: scopeLineOf(name, args, figure),

    files: detailNumber(figure["files"]),
    sites: detailNumber(figure["sites"]),
    held: detailList<unknown>(figure["notes"]).length,
    unreadable: detailList<unknown>(figure["skipped"]).length,
    elapsedMs: detailNumber(figure["elapsed_ms"]),

    members: detailFlag(figure["members"], false),
    preview: detailFlag(figure["preview"], false),

    carries: detailList<unknown>(figure["carries"]).map((one) =>
      detailText(one),
    ),

    rows: detailList<unknown>(figure["rows"])
      .map(fileRowOf)
      .filter((one): one is RefactorFileRow => one !== null),

    notes: detailList<unknown>(figure["notes"])
      .map(noteRowOf)
      .filter((one): one is RefactorNoteRow => one !== null),

    omitted: detailNumber(figure["omitted"]),
  };
}

function scopeLineOf(
  tool: string,
  args: Args,
  figure: Record<string, unknown>,
): string {
  if (tool === RENAME_COMMAND)
    return `${detailText(figure["name"], detailText(args["name"]))} → ${detailText(figure["to"], detailText(args["to"]))}`;

  if (tool === EXTRACT_COMMAND)
    return `${detailText(figure["name"], detailText(args["name"]))} → ${detailText(figure["into"])}`;

  const scope = detailText(figure["scope"]);
  if (scope !== "") return scope;
  const file = detailText(args["file"]);
  return file === "" ? "the project" : file;
}

export function refactorChipsOf(
  view: RefactorToolView,
): readonly ToolRowCell[] {
  const cells: ToolRowCell[] = [];

  if (view.status === "refused")
    return [{ label: "not done", value: view.error === "" ? "" : "see below" }];

  cells.push({
    label: view.tool === FIX_IMPORTS_TOOL ? "paths" : "files",
    value: String(view.files),
  });

  if (view.tool === RENAME_COMMAND)
    cells.push({ label: "spellings", value: String(view.sites) });
  if (view.tool === DROP_IMPORTS_TOOL)
    cells.push({ label: "names", value: String(view.sites) });
  if (view.tool === FIX_IMPORTS_TOOL)
    cells.push({ label: "spellings", value: String(view.sites) });

  if (view.carries.length > 0)
    cells.push({ label: "carried", value: String(view.carries.length) });

  if (view.held > 0) cells.push({ label: "held", value: String(view.held) });
  if (view.members) cells.push({ label: "members", value: "open" });
  if (view.preview) cells.push({ label: "written", value: "not yet" });

  return cells;
}

const paintOf = (row: RefactorFileRow, key: string): ToolPaintRow => ({
  key: `${key}:${row.file}`,
  primary: row.file,
  secondary: row.note,
  badge: row.sites > 0 ? String(row.sites) : "",
});

export function refactorRowsOf(
  view: RefactorToolView,
): readonly ToolPaintRow[] {
  return view.rows.map((row) => paintOf(row, "file"));
}

export function refactorSectionsOf(
  view: RefactorToolView,
): readonly ToolPaintSection[] {
  if (view.notes.length === 0) return [];

  return [
    {
      title: "left alone, and why",
      rows: view.notes.map((note) => ({
        key: `held:${note.file}:${String(note.at)}`,
        primary: note.file,
        secondary: note.why,
        badge: note.at > 0 ? String(note.at) : "",
        tone: "warn" as const,
      })),
    },
  ];
}
