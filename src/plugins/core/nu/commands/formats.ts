// The format commands: a value as the text of a file, and the text of a file as a
// value.
//
// These are the two directions every other command has to go through — a command
// answers text and the snippet says `from json`, or the snippet has rows and says
// `save rows.csv`, which writes them as `to csv` would. So the reader is written
// once here, and `open` uses it by extension rather than keeping a parser of its
// own.
//
// The names are Nushell's, and so is the rule that a format is asked for by name:
// text never changes shape because it looked like one.
import { NuError, type NuCommand } from "./api";
import { on, stated } from "./define";
import { textOf } from "../lib/render";
import { asked } from "./define";
import {
  fieldOf,
  isList,
  isRecord,
  listOf,
  nuOf,
  plainOf,
  recordOf,
  rowsOf,
  typeOf,
  type NuValue,
} from "../lib/values";

/** The columns of every row, in the order they first appear. */
function columnsOfRows(rows: readonly NuValue[]): string[] {
  const seen: string[] = [];
  for (const row of rows)
    if (isRecord(row))
      for (const [key] of row.entries) if (!seen.includes(key)) seen.push(key);
  return seen;
}

/** One cell as the words a delimited file holds for it. */
function cellOf(value: NuValue): string {
  if (value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  // A row that carries a list or a record keeps it as JSON inside the cell: the
  // cell stays one cell, and `from csv` hands it back as one string the snippet can
  // read with `from json`. `plainOf` first: the shape a value is held in here is not
  // the shape its JSON has.
  return JSON.stringify(plainOf(value)) ?? "";
}

const needsQuoting = (text: string, separator: string): boolean =>
  text.includes(separator) ||
  text.includes('"') ||
  text.includes("\n") ||
  text.includes("\r");

const quoted = (text: string): string => `"${text.replace(/"/g, '""')}"`;

function delimited(rows: readonly NuValue[], separator: string): string {
  const columns = columnsOfRows(rows);
  // The cells are joined by the separator the format names: writing them out as an
  // array would join them with a comma whatever the format was.
  const line = (cells: readonly string[]) =>
    cells
      .map((cell) => (needsQuoting(cell, separator) ? quoted(cell) : cell))
      .join(separator);
  const body = rows.map((row) =>
    line(
      columns.map((column) =>
        cellOf(isRecord(row) ? (fieldOf(row, column) ?? null) : row),
      ),
    ),
  );
  return [line(columns), ...body].join("\n");
}

/** One delimited line, quotes and all, into its cells. */
function cellsOfLine(line: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let inside = false;
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at];
    if (inside) {
      if (char === '"' && line[at + 1] === '"') {
        cell += '"';
        at += 1;
        continue;
      }
      if (char === '"') {
        inside = false;
        continue;
      }
      cell += char;
      continue;
    }
    if (char === '"') {
      inside = true;
      continue;
    }
    if (char === separator) {
      cells.push(cell);
      cell = "";
      continue;
    }
    cell += char;
  }
  cells.push(cell);
  return cells;
}

function fromDelimited(text: string, separator: string, name: string): NuValue {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => line.trim() !== "");
  if (lines.length === 0) return listOf([]);
  const columns = cellsOfLine(lines[0], separator).map((column) =>
    column.trim(),
  );
  if (columns.some((column) => column === ""))
    throw new NuError(
      `${name} found a header with an empty column`,
      `the first line has to name every column, separated by ${JSON.stringify(separator)}`,
    );
  return listOf(
    lines.slice(1).map((line) => {
      const cells = cellsOfLine(line, separator);
      return recordOf(
        columns.map((column, index) => [column, cellValue(cells[index] ?? "")]),
      );
    }),
  );
}

// A bare Nuon word has to read back as the same string it was written from, so a
// word holding a space, a bracket or a quote is quoted, and so is one that would
// read back as a number, a bool or nothing.
const NUON_UNSAFE = /[\s{}[\]",:|#'`\\]/;
const NUON_NUMBERISH = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/;

/** A cell read back as the value its words say: a number, or the words. */
const NUMBERISH = /^-?(?:\d+|\d*\.\d+)(?:[eE][-+]?\d+)?$/;

function cellValue(cell: string): NuValue {
  const trimmed = cell.trim();
  if (NUMBERISH.test(trimmed) && Number.isFinite(Number(trimmed)))
    return Number(trimmed);
  return cell;
}

/** A value as Nuon: the shape Nushell writes, and reads back. */
function nuonText(value: NuValue): string {
  if (value === null) return "null";
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  if (typeof value === "string") {
    const bare =
      value !== "" &&
      !NUON_UNSAFE.test(value) &&
      !NUON_NUMBERISH.test(value) &&
      value !== "null" &&
      value !== "true" &&
      value !== "false";
    return bare
      ? value
      : `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }
  if (isList(value)) return `[${value.items.map(nuonText).join(", ")}]`;
  if (isRecord(value))
    return `{${value.entries
      .map(([key, item]) => `${nuonText(key)}: ${nuonText(item)}`)
      .join(", ")}}`;
  return '"{closure}"';
}

export const FORMAT_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "to json",
    family: "formats",
    summary: "the value as JSON text",
    params: [on("raw", "one line, with no indentation", "r")],
    run: (call) =>
      JSON.stringify(
        // `plainOf` first: JSON.stringify of the value as it is held here would
        // write the engine's own record shape, with `kind` and `entries` in it.
        plainOf(call.input),
        null,
        asked(call, "raw", "r") ? 0 : 2,
      ),
  }),

  stated({
    name: "to text",
    family: "formats",
    summary: "the value as plain text",
    run: (call) => textOf(call.input),
  }),

  stated({
    name: "to csv",
    family: "formats",
    summary: "the rows as comma-separated text, one header line",
    run: (call) => delimited(rowsOf(call.input), ","),
  }),

  stated({
    name: "to tsv",
    family: "formats",
    summary: "the rows as tab-separated text, one header line",
    run: (call) => delimited(rowsOf(call.input), "\t"),
  }),

  stated({
    name: "to md",
    family: "formats",
    summary: "the rows as a Markdown table",
    run: (call) => {
      const rows = rowsOf(call.input);
      const columns = columnsOfRows(rows);
      if (columns.length === 0)
        // No row carries a column, so there is no table to draw: the value's own
        // words are the answer, which is what a list of scalars reads as.
        return textOf(call.input);
      const cell = (row: NuValue, column: string) =>
        cellOf(isRecord(row) ? (fieldOf(row, column) ?? null) : null).replace(
          /\|/g,
          "\\|",
        );
      const line = (cells: readonly string[]) => `| ${cells.join(" | ")} |`;
      return [
        line(columns),
        line(columns.map(() => "---")),
        ...rows.map((row) => line(columns.map((column) => cell(row, column)))),
      ].join("\n");
    },
  }),

  stated({
    name: "to nuon",
    family: "formats",
    summary: "the value as Nushell object notation",
    run: (call) => nuonText(call.input),
  }),

  stated({
    name: "from json",
    family: "formats",
    summary: "JSON text as a value",
    run: (call) => {
      if (typeof call.input !== "string")
        throw new NuError(
          "from json reads text",
          `the input is ${typeOf(call.input)}`,
        );
      return nuOf(JSON.parse(call.input) as unknown);
    },
  }),

  stated({
    name: "from csv",
    family: "formats",
    summary: "comma-separated text as rows, from its header line",
    run: (call) => {
      if (typeof call.input !== "string")
        throw new NuError(
          "from csv reads text",
          `the input is ${typeOf(call.input)}`,
        );
      return fromDelimited(call.input, ",", "from csv");
    },
  }),

  stated({
    name: "from tsv",
    family: "formats",
    summary: "tab-separated text as rows, from its header line",
    run: (call) => {
      if (typeof call.input !== "string")
        throw new NuError(
          "from tsv reads text",
          `the input is ${typeOf(call.input)}`,
        );
      return fromDelimited(call.input, "\t", "from tsv");
    },
  }),
];

/** Text of the named format, as `open` and `save` need it. Exported for `files.ts`,
 *  so one file holds the reading and writing of each shape. */
export function parsedOf(text: string, format: string): NuValue {
  if (format === "json") return nuOf(JSON.parse(text) as unknown);
  if (format === "ndjson" || format === "jsonl") {
    const lines = text.split("\n").filter((line) => line.trim() !== "");
    return listOf(
      lines.map((line) => {
        try {
          return nuOf(JSON.parse(line) as unknown);
        } catch (cause: unknown) {
          throw new NuError(
            `one line of that file is not JSON: ${cause instanceof Error ? cause.message : String(cause)}`,
            "a .jsonl file is one JSON value per line",
          );
        }
      }),
    );
  }
  if (format === "csv") return fromDelimited(text, ",", "from csv");
  if (format === "tsv") return fromDelimited(text, "\t", "from tsv");
  return text;
}

/** A value as the text of the named format, for `save`. */
export function writtenOf(value: NuValue, format: string): string {
  if (format === "json") return JSON.stringify(plainOf(value), null, 2);
  if (format === "ndjson" || format === "jsonl")
    return rowsOf(value)
      .map((row) => JSON.stringify(plainOf(row)))
      .join("\n");
  if (format === "csv") return delimited(rowsOf(value), ",");
  if (format === "tsv") return delimited(rowsOf(value), "\t");
  return textOf(value);
}
