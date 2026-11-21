import { MAX_CELL_CHARS, MAX_VALUE_DEPTH, MAX_VALUE_ITEMS } from "../constants";
import { isJsonText, jsonTextOf, kindOfColumn, NULL_TEXT } from "./cells";
import type { LoadedColumn, ResultColumn } from "../types";
import type * as engine from "@duckdb/duckdb-wasm/blocking";

export type ResultSet = ReturnType<engine.DuckDBConnection["query"]>;

interface ArrowColumn {
  toArray(): unknown[];

  nullCount: number;

  isValid(index: number): boolean;
}

interface VectorLike extends ArrowColumn {
  length: number;
}

const isVector = (value: unknown): value is VectorLike =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as VectorLike).toArray === "function" &&
  typeof (value as VectorLike).length === "number";

const DUCKDB_OF_ARROW: readonly (readonly [string, string])[] = [
  ["Int8", "TINYINT"],
  ["Int16", "SMALLINT"],
  ["Int32", "INTEGER"],
  ["Int64", "BIGINT"],
  ["Uint8", "UTINYINT"],
  ["Uint16", "USMALLINT"],
  ["Uint32", "UINTEGER"],
  ["Uint64", "UBIGINT"],
  ["Float16", "FLOAT"],
  ["Float32", "REAL"],
  ["Float64", "DOUBLE"],
  ["Decimal", "DECIMAL"],
  ["Bool", "BOOLEAN"],
  ["Utf8", "VARCHAR"],
  ["LargeUtf8", "VARCHAR"],
  ["Binary", "BLOB"],
  ["LargeBinary", "BLOB"],
  ["Date32", "DATE"],
  ["Date64", "TIMESTAMP"],
  ["Time32", "TIME"],
  ["Time64", "TIME"],
  ["Timestamp", "TIMESTAMP"],
  ["Interval", "INTERVAL"],
  ["Duration", "BIGINT"],
  ["List", "LIST"],
  ["LargeList", "LIST"],
  ["FixedSizeList", "LIST"],
  ["Struct", "STRUCT"],
  ["Map", "MAP"],
];

const familyOf = (arrowType: string): string =>
  /^[A-Za-z0-9]+/.exec(arrowType)?.[0] ?? "";

const duckTypeOf = (arrowType: string): string => {
  const family = familyOf(arrowType);
  for (const [arrow, duckdb] of DUCKDB_OF_ARROW) {
    if (family === arrow) return duckdb;
  }
  return arrowType;
};

function namesOf(fields: readonly { name: string }[]): string[] {
  const seen = new Map<string, number>();
  return fields.map((field, index) => {
    const written =
      field.name.trim() === ""
        ? `column_${String(index + 1)}`
        : field.name.trim();
    const times = seen.get(written) ?? 0;
    seen.set(written, times + 1);
    return times === 0 ? written : `${written}_${String(times + 1)}`;
  });
}

const columnValues = (table: ResultSet, index: number): readonly unknown[] => {
  const column = table.getChildAt(index) as ArrowColumn | undefined;
  if (column === undefined) return [];

  const raw = column.toArray();
  const values: unknown[] = [];

  for (let row = 0; row < raw.length; row += 1) {
    values.push(column.isValid(row) ? raw[row] : null);
  }
  return values;
};

export function columnsOf(table: ResultSet): LoadedColumn[] {
  const fields = table.schema.fields as readonly {
    name: string;
    type: unknown;
  }[];

  return namesOf(fields).map((name, index) => {
    const arrowType = String(fields[index]!.type);
    const type = duckTypeOf(arrowType);
    const values = columnValues(table, index);

    const json =
      type === "JSON" ||
      values.some((value) => typeof value === "string" && isJsonText(value));

    const cells = values.map((value) => cellOf(arrowType, value, 0, json));

    return {
      name,
      type,
      arrowType,
      json,
      kind: kindOfColumn(type, cells),
      values,
    };
  });
}

export const shapeOf = (columns: readonly LoadedColumn[]): ResultColumn[] =>
  columns.map(({ name, type, kind }) => ({ name, type, kind }));

export const rowCountOf = (columns: readonly LoadedColumn[]): number =>
  columns.reduce((most, column) => Math.max(most, column.values.length), 0);

const temporalOf = (
  arrowType: string,
): "date" | "datetime" | "time" | "interval" | "" => {
  if (arrowType.startsWith("Date32")) return "date";
  if (arrowType.startsWith("Date64") || arrowType.startsWith("Timestamp"))
    return "datetime";
  if (arrowType.startsWith("Time32") || arrowType.startsWith("Time64"))
    return "time";
  if (arrowType.startsWith("Interval")) return "interval";
  return "";
};

const pad = (value: number, width: number): string =>
  String(Math.trunc(value)).padStart(width, "0");

function dateText(millis: number): string {
  const at = new Date(millis);
  return `${pad(at.getUTCFullYear(), 4)}-${pad(at.getUTCMonth() + 1, 2)}-${pad(at.getUTCDate(), 2)}`;
}

function clockTextOf(at: Date): string {
  const clock = `${pad(at.getUTCHours(), 2)}:${pad(at.getUTCMinutes(), 2)}:${pad(at.getUTCSeconds(), 2)}`;
  const ms = at.getUTCMilliseconds();
  return ms === 0 ? clock : `${clock}.${pad(ms, 3)}`;
}

function dateTimeText(millis: number): string {
  const at = new Date(millis);
  return `${dateText(millis)}T${clockTextOf(at)}`;
}

function timeText(millis: number): string {
  return clockTextOf(new Date(millis));
}

function numberText(value: number): string {
  if (Number.isInteger(value)) return String(value);
  const shortest = String(value);
  return shortest.length <= 15
    ? shortest
    : String(Number(value.toPrecision(12)));
}

const numericOf = (value: unknown): number | null => {
  if (typeof value === "number") return value;
  if (typeof value === "bigint") return Number(value);
  return null;
};

function intervalText(value: unknown): string {
  const parts: number[] = [];
  if (isVector(value))
    parts.push(...value.toArray().map((entry) => numericOf(entry) ?? 0));
  else if (typeof value === "object" && value !== null) {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      const n = numericOf(entry);
      if (n !== null) parts.push(n);
    }
  }

  const months =
    parts.length >= 3 ? parts[0]! : parts.length === 2 ? parts[1]! : 0;
  return `${String(months)} mo`;
}

const cutItems = (parts: readonly string[]): string =>
  parts.length <= MAX_VALUE_ITEMS
    ? parts.join(", ")
    : `${parts.slice(0, MAX_VALUE_ITEMS).join(", ")}, … ${String(parts.length - MAX_VALUE_ITEMS)} more`;

function nestedText(value: unknown, depth: number): string {
  if (depth > MAX_VALUE_DEPTH) return "…";

  if (Array.isArray(value))
    return `[${cutItems(value.map((item) => cellOf("", item, depth + 1)))}]`;

  if (isVector(value))
    return `[${cutItems(value.toArray().map((item) => cellOf("", item, depth + 1)))}]`;

  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return "{}";
  return `{${cutItems(
    entries.map(([key, entry]) => `${key}: ${cellOf("", entry, depth + 1)}`),
  )}}`;
}

function temporalTextOf(arrowType: string, value: unknown): string | null {
  const temporal = temporalOf(arrowType);
  if (temporal === "interval") return intervalText(value);
  if (temporal === "") return null;

  const since = numericOf(value);
  if (since === null) return null;
  if (temporal === "date") return dateText(since);
  if (temporal === "datetime") return dateTimeText(since);
  return timeText(since);
}

function scalarTextOf(value: unknown): string | null {
  switch (typeof value) {
    case "string":
      return value;
    case "number":
      return Number.isFinite(value) ? numberText(value) : String(value);
    case "bigint":
      return String(value);
    case "boolean":
      return value ? "true" : "false";
    default:
      return null;
  }
}

export function cellOf(
  arrowType: string,
  value: unknown,
  depth = 0,
  json = false,
): string {
  if (value === null || value === undefined) return NULL_TEXT;

  const temporal = depth === 0 ? temporalTextOf(arrowType, value) : null;
  if (temporal !== null) return temporal;

  const scalar = scalarTextOf(value);
  if (scalar !== null) {
    return json && typeof scalar === "string" ? jsonTextOf(scalar) : scalar;
  }

  if (value instanceof Date) return dateTimeText(value.getTime());
  if (value instanceof Uint8Array) return `<${String(value.length)} bytes>`;
  if (depth > MAX_VALUE_DEPTH) return "…";

  return nestedText(value, depth);
}

export const clipCell = (text: string): string =>
  text.length <= MAX_CELL_CHARS
    ? text
    : `${text.slice(0, MAX_CELL_CHARS - 1).replace(/\s+$/, "")}…`;

export function gridOf(
  columns: readonly LoadedColumn[],
  limit: number,
): string[][] {
  const rows: string[][] = [];
  const taken = Math.min(limit, rowCountOf(columns));
  for (let row = 0; row < taken; row += 1) {
    rows.push(
      columns.map((column) =>
        clipCell(cellOf(column.arrowType, column.values[row], 0, column.json)),
      ),
    );
  }
  return rows;
}
