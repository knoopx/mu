// The value as text: one row per line for a list, `key: value` for a record, a
// small aligned table when every row is a record with the same columns.
//
// The words a cell carries follow the rules `table` lays down — the rules jake
// draws by: a nested value stands as its summary, a float stands at two
// places, and a cell's words never carry a return or a tab.
import {
  isCellPath,
  isList,
  isRecord,
  pathText,
  type NuValue,
} from "./values";

const CELL_CUT = 60;

export function renderValue(value: NuValue, limit: number): string {
  if (value === null) return "";
  if (typeof value === "string") return cut(value, limit);
  if (typeof value === "number") return numberOf(value);
  if (typeof value === "boolean") return String(value);
  if (isRecord(value))
    return value.entries
      .map(([key, item]) => `${key}: ${inlineOf(item)}`)
      .join("\n");
  if (!isList(value)) return "";

  const table = tableOf(value, limit);
  if (table !== undefined) return table;
  return value.items
    .slice(0, limit)
    .map((item) => inlineOf(item))
    .join("\n");
}

function tableOf(
  list: Extract<NuValue, { kind: "list" }>,
  limit: number,
): string | undefined {
  if (list.items.length === 0) return "";
  if (!list.items.every((item) => isRecord(item))) return undefined;
  const rows = list.items.slice(0, limit);
  const columns = list.items[0].entries.map(([key]) => key);
  const widths = columns.map((column, index) =>
    Math.max(
      column.length,
      ...rows.map((row) => inlineOf(cell(row, column)).length),
    ),
  );
  const line = (cells: string[]) =>
    cells
      .map((cellText, index) => cellText.padEnd(widths[index]))
      .join("  ")
      .trimEnd();
  const body = rows.map((row) =>
    line(columns.map((column) => inlineOf(cell(row, column)))),
  );
  return [line(columns), ...body].join("\n");
}

/**
 * The value as the words it reads as: a list one row per line, a record one
 * `key: value` per column, a scalar its own text. This is what `save` writes for a
 * file whose name carries no shape of its own, so the text a snippet writes to
 * disk is the text a band draws for the same value.
 */
export function textOf(value: NuValue): string {
  if (value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return numberOf(value);
  if (typeof value === "boolean") return String(value);
  if (isList(value)) return value.items.map(textOf).join("\n");
  if (isRecord(value))
    return value.entries
      .map(([key, item]) => `${key}: ${textOf(item)}`)
      .join("\n");
  return "";
}

function cell(record: NuValue, column: string): NuValue {
  if (!isRecord(record)) return null;
  return record.entries.find(([key]) => key === column)?.[1] ?? null;
}

export function inlineOf(value: NuValue): string {
  if (value === null) return "";
  if (typeof value === "string") return cut(value, CELL_CUT);
  if (typeof value === "number") return numberOf(value);
  if (typeof value === "boolean") return String(value);
  if (isRecord(value))
    return `{${value.entries.map(([key, item]) => `${key}: ${inlineOf(item)}`).join(", ")}}`;
  if (isList(value))
    return `[${value.items.slice(0, 6).map(inlineOf).join(", ")}]`;
  return "{closure}";
}

/** A number as Nushell prints it: a whole number stands as written, and a
 * float at `float_precision`'s two places — the words a cell shows. */
function numberOf(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** A cell's words as `table` cleans them: carriage returns dropped, and every
 * tab widened to a space, so no cell carries a return to the start of the line
 * or a tab that jumps the column. Text with neither comes back untouched. */
export function cleanCellText(text: string): string {
  if (!text.includes("\r") && !text.includes("\t")) return text;
  return text.replace(/\r/g, "").replace(/\t/g, " ");
}

/** The words a table cell shows, laid the way jake lays them: a nested list or
 * record stands as its summary — `[table 3 rows]`, `[list 4 items]`,
 * `{record 2 fields}` — and a plain value as its own text: a float at two
 * places, a cell's words cleaned of the returns and tabs it cannot carry. */
export function cellTextOf(value: NuValue): string {
  if (value === null) return "";
  if (typeof value === "string") return cleanCellText(value);
  if (typeof value === "number") return numberOf(value);
  if (typeof value === "boolean") return String(value);
  if (isList(value)) {
    const count = value.items.length;
    const rows = count > 0 && value.items.every((item) => isRecord(item));
    const plural = count === 1 ? "" : "s";
    return rows
      ? `[table ${String(count)} row${plural}]`
      : `[list ${String(count)} item${plural}]`;
  }
  if (isRecord(value)) {
    const count = value.entries.length;
    return `{record ${String(count)} field${count === 1 ? "" : "s"}}`;
  }
  if (isCellPath(value)) return pathText(value);
  return "{closure}";
}

function cut(text: string, limit: number): string {
  const flat = text.includes("\n") ? text.replace(/\s+/g, " ") : text;
  return flat.length <= limit ? flat : `${flat.slice(0, limit - 1)}…`;
}