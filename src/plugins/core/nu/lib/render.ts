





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







export function textOf(value: NuValue): string {
  if (value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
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


function numberOf(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}


export function cleanCellText(text: string): string {
  if (!text.includes("\r") && !text.includes("\t")) return text;
  return text.replace(/\r/g, "").replace(/\t/g, " ");
}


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