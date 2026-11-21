import type { ResultColumn } from "../types";

export type CellKind =
  | "integer"
  | "decimal"
  | "bool"
  | "date"
  | "datetime"
  | "time"
  | "interval"
  | "json"
  | "nested"
  | "bytes"
  | "text";

const familyOf = (type: string): string =>
  type
    .trim()
    .toUpperCase()
    .split(/[^A-Z0-9]/)[0] ?? "";

const INTEGER_TYPES: readonly string[] = [
  "TINYINT",
  "SMALLINT",
  "INT",
  "INTEGER",
  "BIGINT",
  "HUGEINT",
  "UTINYINT",
  "USMALLINT",
  "UINTEGER",
  "UBIGINT",
  "UHOGEINT",
];

const DECIMAL_TYPES: readonly string[] = ["FLOAT", "REAL", "DOUBLE", "DECIMAL"];

export function kindOfType(type: string): CellKind {
  const family = familyOf(type);
  if (INTEGER_TYPES.includes(family)) return "integer";
  if (DECIMAL_TYPES.includes(family)) return "decimal";
  if (family === "BOOL" || family === "BOOLEAN") return "bool";
  if (family === "DATE") return "date";
  if (family.startsWith("TIMESTAMP")) return "datetime";
  if (family.startsWith("TIME")) return "time";
  if (family === "INTERVAL") return "interval";
  if (family === "JSON") return "json";
  if (family === "BLOB" || family === "BYTEA") return "bytes";
  if (
    family === "LIST" ||
    family === "STRUCT" ||
    family === "MAP" ||
    family === "ARRAY"
  )
    return "nested";
  return "text";
}

export const isFigure = (kind: CellKind): boolean =>
  kind === "integer" || kind === "decimal";

export const isMono = (kind: CellKind): boolean => kind !== "text";

export const isJsonText = (text: string): boolean => {
  const lead = text.trim()[0];
  return lead === '"' || lead === "{" || lead === "[";
};

export const cellKindOf = (
  column: Pick<ResultColumn, "name" | "type" | "kind">,
): CellKind => column.kind ?? kindOfType(column.type);

export function kindOfColumn(type: string, cells: readonly string[]): CellKind {
  const declared = kindOfType(type);
  if (declared === "json") return jsonKindOf(cells);
  if (declared !== "text") return declared;

  const present = cells.filter((cell) => !isNullCell(cell) && cell !== "");
  if (present.length === 0) return "text";
  const decoded = present.map(jsonTextOf);
  if (decoded.every(isNumberText)) return decimalKindOf(decoded);
  if (decoded.some(isNumberText)) return "text";
  if (decoded.every(isDocumentText)) return "nested";
  return "text";
}

const isNumberText = (text: string): boolean =>
  text.trim() !== "" && Number.isFinite(Number(text));

const decimalKindOf = (cells: readonly string[]): CellKind =>
  cells.every((cell) => Number.isInteger(Number(cell))) ? "integer" : "decimal";

const isDocumentText = (text: string): boolean => {
  const lead = text.trim()[0];
  return lead === "{" || lead === "[";
};

const jsonKindOf = (cells: readonly string[]): CellKind => {
  const kind = kindOfColumn("VARCHAR", cells);
  return kind === "text" ? "json" : kind;
};

export const NULL_TEXT = "NULL";

export const isNullCell = (text: string): boolean => text === NULL_TEXT;

export function jsonTextOf(value: string): string {
  const text = value.trim();
  if (text === "") return value;

  const lead = text[0];
  if (lead === undefined) return value;

  if (lead === '"' || lead === "{" || lead === "[") {
    try {
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed === "string") return parsed;
      if (typeof parsed === "number" || typeof parsed === "boolean")
        return String(parsed);
      if (parsed === null) return "null";
      return JSON.stringify(parsed);
    } catch {
      return value;
    }
  }

  return text;
}
