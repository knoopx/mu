// What a NuValue looks like when it is drawn, not printed.
//
// mu prints a program's output as a grid: a header row in the face the app names
// its columns in, and the values under it at the caption size, monospaced. A
// Nushell value already has that shape — a list of records is a table, a record
// is a column of pairs, a bare value is a value — so this file only decides
// which of those three the value is, and lays it the way jake lays it: the row
// index beside the rows, the header over named columns only, and every cell's
// words as `table` puts them in a cell.
import { cellTextOf } from "./render";
import { isList, isRecord, type NuValue } from "./values";
import { NU_ROWS_DRAWN, NU_TEXT_CHARS } from "../constants";

/** The symbol a record's missing cell stands under: the word Nushell's
 * `missing_value_symbol` carries by default, shown centred in the gap a ragged
 * list leaves. */
const MISSING = "❎";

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
  /** Whether the first column is the row index, the `#` column a table of
   *  rows carries beside its data. */
  index: boolean;
  /** Whether the header band is drawn over the columns: a list of records
   *  wears one; a record or a list of plain values stands without it. */
  header: boolean;
}

const NOTHING: NuPaint = {
  head: [],
  cells: [],
  text: "",
  rows: 0,
  shown: 0,
  index: false,
  header: true,
};

export function paintOf(value: NuValue): NuPaint {
  if (value === null) return NOTHING;

  if (isRecord(value)) {
    // A single record stands as a pair column, the way jake draws one: the
    // keys on the left, the values on the right, and no header over them.
    return {
      head: ["key", "value"],
      cells: value.entries.map(([key, item]) => [key, cellTextOf(item)]),
      text: "",
      rows: value.entries.length,
      shown: Math.min(value.entries.length, NU_ROWS_DRAWN),
      index: false,
      header: false,
    };
  }

  // A whole answer — the text a wrapped tool sent back — is a document, not a
  // cell: its lines stand, and the cut is the answer's own ceiling, not the
  // words an inline value may show.
  if (isTextual(value)) return { ...NOTHING, text: pageOf(value) };
  if (!isList(value)) return { ...NOTHING, text: cellTextOf(value) };

  const rows = value.items;
  if (rows.length === 0) return NOTHING;

  const records = rows.every((row) => isRecord(row));
  if (records) {
    // Columns are every name any row carries, first-seen first, so a ragged
    // list still lines up — and the `index` key never stands as a column: it
    // names the row, the way jake takes it. A record that lacks a column shows
    // the missing symbol rather than a gap.
    const head: string[] = [];
    for (const row of rows)
      for (const [key] of (row as Extract<NuValue, { kind: "record" }>).entries)
        if (key !== "index" && !head.includes(key)) head.push(key);

    const cells = rows
      .slice(0, NU_ROWS_DRAWN)
      .map((row, position) => {
        const record = row as Extract<NuValue, { kind: "record" }>;
        const index = record.entries.find(([key]) => key === "index")?.[1];
        return [
          index === undefined ? String(position) : cellTextOf(index),
          ...head.map((column) => {
            const found = record.entries.find(([key]) => key === column);
            return found === undefined ? MISSING : cellTextOf(found[1]);
          }),
        ];
      });
    return {
      head: ["#", ...head],
      cells,
      text: "",
      rows: rows.length,
      shown: cells.length,
      index: true,
      header: true,
    };
  }

  // A list of plain values is one unnamed column beside the index, and no
  // header stands over them — the way jake draws a bare list.
  const cells = rows
    .slice(0, NU_ROWS_DRAWN)
    .map((row, position) => [String(position), cellTextOf(row)]);
  return {
    head: ["#", ""],
    cells,
    text: "",
    rows: rows.length,
    shown: cells.length,
    index: true,
    header: false,
  };
}

function pageOf(text: string): string {
  const whole = text.replace(/\s+$/, "");
  return whole.length <= NU_TEXT_CHARS
    ? whole
    : `${whole.slice(0, NU_TEXT_CHARS - 1)}…`;
}

/** A string that holds whole lines is a document, not a value: it stands as
 * text of its own, and a grid of one wide column would cut it. */
function isTextual(value: NuValue): value is string {
  return typeof value === "string";
}