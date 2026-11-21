import type { Lens, LensInput } from "../../../core/lib/lenses/types";
import { counted, partsLine } from "../../../core/lib/agent/toolText";
import { MAX_COLUMNS, MAX_GRID_ROWS } from "../../../core/lib/lenses/budgets";
import { commandWordsOf } from "../../../core/lib/lenses/command";

interface Table {
  head: string[];
  rows: string[][];

  consumed: number;

  /** Whether the first line names the columns the rows actually have: one header
   *  word per column, none merged, none empty. A header that says so is the
   *  printing program telling us the answer is a table, which is surer than any
   *  shape the rows happen to line up into. */
  named: boolean;
}

const HEADER_WORD = /^[%#A-Za-z][\w%#./()[\]-]*$/;

const TABLE_PROGRAMS: readonly string[] = [
  "ps",
  "df",
  "docker",
  "kubectl",
  "nvidia-smi",
  "ss",
  "ip",
  "lsof",
  "mount",
  "findmnt",
  "free",
  "env",
  "printenv",
  "crane",
  "restic",
  "sqlite3",
  "psql",
  "trivy",
  "docker-compose",
];

function csvTable(lines: readonly string[]): Table | null {
  const head = lines[0] ?? "";
  if (!head.includes(",") || head.includes("\t")) return null;
  const cells = head.split(",").map((cell) => cell.trim());
  if (cells.length < 2 || cells.length > MAX_COLUMNS) return null;
  if (!cells.every((cell) => cell !== "" && HEADER_WORD.test(cell)))
    return null;

  const rows: string[][] = [];
  let consumed = 1;
  for (const line of lines.slice(1)) {
    if (line.trim() === "") {
      consumed += 1;
      continue;
    }
    const parts = line.split(",").map((cell) => cell.trim());
    if (parts.length !== cells.length) break;
    rows.push(parts);
    consumed += 1;
  }
  if (rows.length < 2) return null;
  return { head: cells, rows, consumed, named: true };
}

const HIT_LINE = /^[^\s:][^:\n]*?[-:]\d+[-:]/;

const SPILL = 6;

const runsThrough = (line: string, at: number): boolean => {
  if (at <= 0 || at >= line.length) return false;
  if ((line[at - 1] ?? "").trim() === "" || (line[at] ?? "").trim() === "")
    return false;

  let start = at;
  while (start > 0 && (line[start - 1] ?? "").trim() !== "") start -= 1;
  return at - start > SPILL;
};

function headerCellsOf(
  line: string,
): { cells: string[]; offsets: number[] } | null {
  const cells: string[] = [];
  const offsets: number[] = [];
  for (const match of line.matchAll(/\S+/g)) {
    const word = match[0] ?? "";
    const at = match.index ?? 0;
    if (!HEADER_WORD.test(word)) return null;
    cells.push(word);
    offsets.push(at);
  }

  if (cells.length < 3 || cells.length > MAX_COLUMNS) return null;

  const padded = offsets.some(
    (at, index) =>
      index > 0 &&
      at - ((offsets[index - 1] ?? 0) + (cells[index - 1] ?? "").length) >= 2,
  );
  if (!padded) return null;
  return { cells, offsets };
}

function fixedTable(lines: readonly string[]): Table | null {
  const header = lines[0] ?? "";
  const looked = headerCellsOf(header);
  if (looked === null) return null;

  const nonBlank = lines.filter((line) => line.trim() !== "");
  if (
    nonBlank.filter((line) => HIT_LINE.test(line)).length * 2 >
    nonBlank.length
  )
    return null;
  const { cells, offsets } = looked;

  const bodies: string[] = [];
  let consumed = 1;
  for (const line of lines.slice(1)) {
    if (line.trim() === "") {
      consumed += 1;
      continue;
    }
    if (line.length < (offsets[0] ?? 0)) break;
    bodies.push(line);
    consumed += 1;
  }
  const rowsIn = bodies.length;
  if (rowsIn < 3) return null;

  const starts = offsets.map(
    (at, index) =>
      index === 0 ||
      bodies.filter((line) => runsThrough(line, at)).length * 2 <= rowsIn,
  );

  const groups: { label: string; at: number }[] = [];
  cells.forEach((cell, index) => {
    const last = groups[groups.length - 1];
    if (last !== undefined && !starts[index])
      last.label = `${last.label} ${cell}`;
    else groups.push({ label: cell, at: offsets[index] ?? 0 });
  });
  if (groups.length < 2) return null;

  const head = groups.map((group) => group.label);
  const bounds = groups.map((group) => group.at);

  const cut = bodies.map((line) => cellsOf(line, groups.length, bounds));
  if (cut.every((row) => row.every((cell) => cell === ""))) return null;

  const filled = head.map((_, index) =>
    cut.some((row) => (row[index] ?? "") !== ""),
  );
  const named = head.length === cells.length && filled.every((yes) => yes);
  if (named) return { head, rows: cut, consumed, named };
  return {
    head: head.filter((_, index) => filled[index] ?? false),
    rows: cut.map((row) => row.filter((_, index) => filled[index] ?? false)),
    consumed,
    named: false,
  };
}

/** The cells of one row of a fixed-width table: the header's words when the row
 *  holds one word per column, the header's offsets otherwise.
 *
 *  A column of figures is printed right-aligned, so its values end under the
 *  header's last letter and begin wherever their length puts them. Cutting such a
 *  row at the header's offsets splits one value across two cells: set as text the
 *  split hid in the padding, and drawn as a grid it shows as two cells that each
 *  hold part of a number. Where the row holds exactly one word for every column,
 *  those words are its cells, however far they stand from the header. A cell that
 *  holds more than one word — a commit message, a mount point — is the one case
 *  the offsets still cut best. */
function cellsOf(
  line: string,
  columns: number,
  bounds: readonly number[],
): string[] {
  const words = [...line.matchAll(/\S+/g)];
  if (words.length === columns) return words.map((word) => word[0] ?? "");

  return bounds.map((from, index) => {
    const to = bounds[index + 1];
    return (to === undefined ? line.slice(from) : line.slice(from, to)).trim();
  });
}

const tableOf = (lines: readonly string[]): Table | null =>
  csvTable(lines) ?? fixedTable(lines);

const tabling = (input: LensInput): boolean =>
  commandWordsOf(input.shape).some((word) => TABLE_PROGRAMS.includes(word));

export const columnsLens: Lens = {
  id: "columns",
  name: "table",

  rank: 130,

  match(input) {
    const table = tableOf(input.lines);
    if (table === null) return 0;
    const ragged = table.rows.filter(
      (row) => row.length !== table.head.length,
    ).length;
    if (ragged > table.rows.length / 3) return 0;

    // A header naming one word per column is the printing program itself saying
    // the answer is a table, so it stands ahead of the readings that make one row
    // of a line — a name with its verdict, a change with its description — and
    // keep only the last word of a row that has several columns.
    const base = (table.named ? 0.8 : 0.6) + (ragged === 0 ? 0.1 : 0);
    const csv = (input.lines[0] ?? "").includes(",") ? 0.1 : 0;
    return Math.min(0.92, base + csv + (tabling(input) ? 0.2 : 0));
  },

  read(input) {
    const table = tableOf(input.lines);
    if (table === null) return null;

    const hidden = Math.max(0, table.rows.length - MAX_GRID_ROWS);
    return {
      caption: partsLine(
        counted(table.rows.length, "row"),
        counted(table.head.length, "column"),
      ),

      blocks: [
        {
          kind: "grid",
          head: table.head,
          rows: table.rows.slice(0, MAX_GRID_ROWS),
          hidden,
        },
      ],
      consumed: table.consumed,
    };
  },
};
