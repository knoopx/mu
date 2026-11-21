// What a NuValue looks like when it is drawn, not printed.
//
// mu prints a program's output as a grid: a header row in the face the app names
// its columns in, and the values under it at the caption size, monospaced. A
// Nushell value already has that shape — a list of records is a table, a record
// is a column of pairs, a bare value is a value — so this file only decides
// which of those three the value is, and cuts it to what one band can hold.
import { inlineOf } from "./render";
import { isList, isRecord, type NuValue } from "./values";
import { NU_CELL_CHARS, NU_ROWS_DRAWN, NU_TEXT_CHARS } from "../constants";

export interface NuPaint {
  /** The column words, in the order the rows first show them. */
  head: string[];

  /** The rows under the header, one cell string per column. */
  cells: string[][];

  /** A value with no columns at all: a number, a word, a bool. */
  text: string;

  /** Rows the value carries, and rows drawn here. */
  rows: number;
  shown: number;
}

const NOTHING: NuPaint = {
  head: [],
  cells: [],
  text: "",
  rows: 0,
  shown: 0,
};

export function paintOf(value: NuValue): NuPaint {
  if (value === null) return NOTHING;

  if (isRecord(value)) {
    // A single record is a pair column, which is how Nushell prints it too.
    return {
      head: ["column", "value"],
      cells: value.entries.map(([key, item]) => [key, cellOf(item)]),
      text: "",
      rows: value.entries.length,
      shown: Math.min(value.entries.length, NU_ROWS_DRAWN),
    };
  }

  // A whole answer — the text a wrapped tool sent back — is a document, not a
  // cell: its lines stand, and the cut is the answer's own ceiling, not the 60
  // words an inline value may show.
  if (isTextual(value)) return { ...NOTHING, text: pageOf(value) };
  if (!isList(value)) return { ...NOTHING, text: inlineOf(value) };

  const rows = value.items;
  if (rows.length === 0) return NOTHING;

  const records = rows.every((row) => isRecord(row));
  if (records) {
    // Columns are every name any row carries, first-seen first, so a ragged list
    // still lines up and the missing cells stand empty rather than guessed at.
    const head: string[] = [];
    for (const row of rows)
      for (const [key] of (row as Extract<NuValue, { kind: "record" }>).entries)
        if (!head.includes(key)) head.push(key);
    const cells = rows
      .slice(0, NU_ROWS_DRAWN)
      .map((row) =>
        head.map((column) =>
          cellOf(
            (row as Extract<NuValue, { kind: "record" }>).entries.find(
              ([key]) => key === column,
            )?.[1] ?? null,
          ),
        ),
      );
    return { head, cells, text: "", rows: rows.length, shown: cells.length };
  }

  // A list of plain values is one column, named the way Nushell names it.
  const cells = rows
    .slice(0, NU_ROWS_DRAWN)
    .map((row) => [typeof row === "string" ? clip(row) : inlineOf(row)]);
  return {
    head: ["value"],
    cells,
    text: "",
    rows: rows.length,
    shown: cells.length,
  };
}

function pageOf(text: string): string {
  const whole = text.replace(/\s+$/, "");
  return whole.length <= NU_TEXT_CHARS
    ? whole
    : `${whole.slice(0, NU_TEXT_CHARS - 1)}…`;
}

function cellOf(value: NuValue): string {
  if (value === null) return "";
  if (typeof value === "string") return clip(value);
  return inlineOf(value);
}

function clip(text: string): string {
  const flat = text.includes("\n") ? text.replace(/\s+/g, " ") : text;
  return flat.length <= NU_CELL_CHARS
    ? flat
    : `${flat.slice(0, NU_CELL_CHARS - 1)}…`;
}

/** A string that holds whole lines is a document, not a value: it stands as
 *  text of its own, and a grid of one wide column would cut it. */
function isTextual(value: NuValue): value is string {
  return typeof value === "string";
}
