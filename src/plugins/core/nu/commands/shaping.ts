// The row-shaping commands: the filters a snippet puts between the answer a command
// gave and its own last value.
//
// These are the commands that make one call enough — a declared command answers rows
// once, and `where`, `get`, `sort-by` and the rest shape them, rather than the snippet
// asking again for a narrower thing. They are written here, made built-ins
// by `plugin.tsx`, and each states its own family and words (see `define.ts`), so
// `help commands` reads them off the command and not off a table kept beside it.
//
// The families, and the summaries, are Nushell's own words for the same commands.
import { NuError, type NuCommand } from "./api";
import { asked, on, one, stated } from "./define";
import {
  cellFor,
  columnsOf,
  fieldOf,
  isClosure,
  isList,
  isRecord,
  listOf,
  recordOf,
  rowsOf,
  typeOf,
  pathText,
  type NuValue,
} from "../lib/values";

// A closure body can ask mu for an answer, so a closure comes back on a promise
// and the walk over rows waits for it.
async function mapped(
  call: Parameters<NuCommand["run"]>[0],
  rows: NuValue[],
): Promise<NuValue[]> {
  const closure = call.closure();
  if (!isClosure(closure)) throw new NuError("that is not a closure");
  const answers: NuValue[] = [];
  for (const [index, row] of rows.entries())
    answers.push(await closure.call([row, index]));
  return answers;
}

/** What a row reads as when it is ordered on its own, with no column to read. */
function sortKey(value: NuValue): string {
  if (value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  return JSON.stringify(value) ?? "";
}

/** One row read along a cell path — `name`, or `size.wide` — or nothing. */
function readCell(row: NuValue, path: string): NuValue | undefined {
  if (!isRecord(row)) return undefined;
  try {
    return cellFor(row, path.split("."));
  } catch {
    return undefined;
  }
}

/** The columns the input does have, for a refusal that names them. */
function columnsHint(value: NuValue): string {
  const columns = columnsOf(value);
  return columns.length === 0
    ? "the input has no columns"
    : `the columns it does have: ${columns.join(", ")}`;
}

export const SHAPING_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "length",
    family: "math",
    summary: "how many rows",
    run: (call) => rowsOf(call.input).length,
  }),

  stated({
    name: "first",
    family: "filters",
    summary: "the first row, or the first N rows",
    params: [one("rows", "int", false, "how many rows to keep")],
    run: (call) => {
      const rows = rowsOf(call.input);
      const taken = rows.slice(0, Number(call.positional[0] ?? 1));
      return call.positional[0] === undefined
        ? (taken[0] ?? null)
        : listOf(taken);
    },
  }),

  stated({
    name: "last",
    family: "filters",
    summary: "the last row, or the last N rows",
    params: [one("rows", "int", false, "how many rows to keep")],
    run: (call) => {
      const rows = rowsOf(call.input);
      const taken = rows.slice(
        Math.max(0, rows.length - Number(call.positional[0] ?? 1)),
      );
      return call.positional[0] === undefined
        ? (taken[0] ?? null)
        : listOf(taken);
    },
  }),

  stated({
    name: "skip",
    family: "filters",
    summary: "drop the first rows",
    params: [one("rows", "int", true, "how many rows to drop")],
    run: (call) =>
      listOf(rowsOf(call.input).slice(Number(call.at(0, "a row count")))),
  }),

  stated({
    name: "take",
    family: "filters",
    summary: "keep the first rows",
    params: [one("rows", "int", true, "how many rows to keep")],
    run: (call) =>
      listOf(rowsOf(call.input).slice(0, Number(call.at(0, "a row count")))),
  }),

  stated({
    name: "get",
    family: "filters",
    summary: "one column, by name or row number",
    params: [
      one("cell-path", "cell-path", true, "one column, by name or row number"),
    ],
    run: (call) => {
      const name = pathText(call.at(0, "a column name"));
      if (isRecord(call.input)) return readCell(call.input, name) ?? null;
      const rows = rowsOf(call.input);
      // A cell path is its steps joined by points, and the real shell reads it
      // that way on a table too: `get 0.a` is row 0 and the column a under it.
      // Reading `0.a` as one column name refused it, and read `0.b` as row 0.
      const steps = name.split(".").filter((step) => step !== "");
      if (/^\d+$/.test(steps[0] ?? "")) {
        // `get 0` on a list is that row, which is what the number reads as.
        const row = rows.at(Number(steps[0]));
        if (row === undefined)
          throw new NuError(
            `there is no row ${steps[0]} in this table`,
            `it has ${String(rows.length)} rows`,
          );
        return steps.length === 1
          ? row
          : (readCell(row, steps.slice(1).join(".")) ?? null);
      }
      // A dotted word is a path through the row, so `get size.wide` reads the same
      // way `$row.size.wide` does.
      const found = rows
        .map((row) => readCell(row, name))
        .filter((value) => value !== undefined) as NuValue[];
      if (found.length === 0)
        throw new NuError(
          `no row has a ${JSON.stringify(name)} column`,
          columnsHint(call.input),
        );
      return listOf(found);
    },
  }),

  stated({
    name: "select",
    family: "filters",
    summary: "keep only these columns",
    params: [one("...rest", "cell-path", true, "the columns to keep")],
    run: (call) => {
      const wanted = call.positional.map(String);
      if (wanted.length === 0)
        throw new NuError("select names at least one column");
      const rows = rowsOf(call.input);
      // A word no row carries answers with a column of blanks, which reads as an
      // empty table forty rows deep. Refuse the word and name the ones there are —
      // but only when some row is there to carry one: an empty input has nothing to
      // name, and stays empty.
      const records = rows.filter(isRecord);
      if (records.length > 0) {
        const carried: string[] = [];
        for (const row of records)
          for (const [key] of row.entries)
            if (!carried.includes(key)) carried.push(key);
        const missing = wanted.filter((name) => !carried.includes(name));
        if (missing.length > 0)
          throw new NuError(
            `select named ${missing.join(", ")}, and no row carries ${missing.length === 1 ? "it" : "them"}`,
            `the columns are: ${carried.join(", ")}`,
          );
      }
      return listOf(
        rows.map((row) =>
          recordOf(
            isRecord(row)
              ? row.entries.filter(([key]) => wanted.includes(key))
              : [],
          ),
        ),
      );
    },
  }),

  stated({
    name: "reject",
    family: "filters",
    summary: "drop these columns",
    params: [one("...rest", "cell-path", true, "the columns to drop")],
    run: (call) => {
      const unwanted = call.positional.map(String);
      return listOf(
        rowsOf(call.input).map((row) =>
          recordOf(
            isRecord(row)
              ? row.entries.filter(([key]) => !unwanted.includes(key))
              : [],
          ),
        ),
      );
    },
  }),

  stated({
    name: "columns",
    family: "filters",
    summary: "the column names of the input",
    run: (call) => listOf(columnsOf(call.input)),
  }),

  stated({
    name: "values",
    family: "filters",
    summary: "the values behind the columns",
    run: (call) =>
      listOf(
        rowsOf(call.input).flatMap((row) =>
          isRecord(row) ? row.entries.map(([, value]) => value) : [row],
        ),
      ),
  }),

  stated({
    name: "where",
    family: "filters",
    summary: "keep the rows a closure keeps",
    params: [one("condition", "row-condition", true, "which rows to keep")],
    run: async (call) => {
      const closure = call.closure();
      if (!isClosure(closure)) throw new NuError("that is not a closure");
      const kept: NuValue[] = [];
      for (const row of rowsOf(call.input))
        if (Boolean(await closure.call([row, 0]))) kept.push(row);
      return listOf(kept);
    },
  }),

  stated({
    name: "each",
    family: "filters",
    summary: "run a closure over every row",
    params: [one("closure", "closure", true, "run over every row")],
    run: async (call) => listOf(await mapped(call, rowsOf(call.input))),
  }),

  stated({
    name: "flatten",
    family: "filters",
    summary: "one level of lists away",
    run: (call) =>
      listOf(
        rowsOf(call.input).flatMap((row) => (isList(row) ? row.items : [row])),
      ),
  }),

  stated({
    name: "reverse",
    family: "filters",
    summary: "the rows upside down",
    run: (call) => listOf([...rowsOf(call.input)].reverse()),
  }),

  stated({
    name: "uniq",
    family: "filters",
    summary: "the rows without repeats",
    run: (call) => {
      const seen = new Set<string>();
      return listOf(
        rowsOf(call.input).filter((row) => {
          const key = JSON.stringify(row);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }),
      );
    },
  }),

  stated({
    name: "sort-by",
    family: "filters",
    summary: "order the rows by a column",
    params: [
      one("column", "cell-path", true, "the column to order by"),
      on("reverse", "order the biggest row first"),
    ],
    run: (call) => {
      const name = pathText(call.at(0, "a column name"));
      const descending = call.flag("reverse") === true;
      const sorted = [...rowsOf(call.input)].sort((a, b) => {
        const left = isRecord(a) ? fieldOf(a, name) : undefined;
        const right = isRecord(b) ? fieldOf(b, name) : undefined;
        if (typeof left === "number" && typeof right === "number")
          return left - right;
        return String(left ?? "").localeCompare(String(right ?? ""));
      });
      return listOf(descending ? sorted.reverse() : sorted);
    },
  }),

  stated({
    name: "sort",
    family: "filters",
    summary: "order the rows on their own",
    params: [on("reverse", "order the biggest row first")],
    run: (call) => {
      const descending = call.flag("reverse") === true;
      const sorted = [...rowsOf(call.input)].sort((a, b) => {
        if (typeof a === "number" && typeof b === "number") return a - b;
        return sortKey(a).localeCompare(sortKey(b));
      });
      return listOf(descending ? sorted.reverse() : sorted);
    },
  }),

  stated({
    name: "describe",
    family: "debug",
    summary: "what kind of value this is",
    run: (call) => typeOf(call.input),
  }),
];

// The walking commands: the filters that move along the rows by a rule rather than
// take a named piece out of them. They are a second array in this file because
// `shaping.ts` is the family rather than the array, and a command stated in either
// one reaches the same `help commands` row.
//
// `drop` counts from the end, as Nushell counts it, which is why `skip` is the word
// for the front. `par-each` is here so that a snippet which writes it gets an answer
// rather than a refusal: this environment runs one snippet in one place, so the
// promise it makes is the same rows in the same order, at the speed of `each`.
/** How far a rule holds from the front: the place of the first row it stops holding. */
async function walked(
  call: Parameters<NuCommand["run"]>[0],
  name: string,
  stops: boolean,
): Promise<number> {
  const closure = call.closure();
  if (!isClosure(closure)) throw new NuError(`${name} asks a closure`);
  const rows = rowsOf(call.input);
  let at = 0;
  for (const [index, row] of rows.entries()) {
    if (Boolean(await closure.call([row, index])) === stops) return index;
    at = index + 1;
  }
  return at;
}

export const WALK_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "drop",
    family: "filters",
    summary: "the rows with the last ones taken away",
    params: [
      one("rows", "int", false, "how many rows to take away from the end"),
    ],
    run: (call) => {
      const rows = rowsOf(call.input);
      const cut = Number(call.positional[0] ?? 1);
      if (!Number.isFinite(cut) || cut < 0)
        throw new NuError(
          `drop takes a row count of its own, not ${String(call.positional[0])}`,
          "drop 2 takes the last two rows away",
        );
      return listOf(rows.slice(0, Math.max(0, rows.length - cut)));
    },
  }),
  stated({
    name: "drop column",
    family: "filters",
    summary: "the rows with the last columns taken away",
    params: [
      one("columns", "int", false, "how many columns to take from the right"),
    ],
    // Each row is cut at its own right-hand end, which is what the count means: the
    // rows of an answer from mu do not all carry the same columns.
    run: (call) => {
      const cut = Number(call.positional[0] ?? 1);
      if (!Number.isFinite(cut) || cut < 0)
        throw new NuError(
          `drop column takes a column count of its own, not ${String(call.positional[0])}`,
          "drop column 1 takes the last column away",
        );
      return listOf(
        rowsOf(call.input).map((row) =>
          isRecord(row)
            ? recordOf(
                row.entries.slice(0, Math.max(0, row.entries.length - cut)),
              )
            : row,
        ),
      );
    },
  }),

  stated({
    name: "every",
    family: "filters",
    summary: "one row out of every N, counting from the first",
    params: [
      one("stride", "int", true, "how many rows to step in between"),
      on("skip", "keep the rows that would have been left out", "s"),
    ],
    run: (call) => {
      const stride = Number(call.at(0, "a row count"));
      if (!Number.isInteger(stride) || stride <= 0)
        throw new NuError(
          `every steps whole rows and steps at least one, not ${String(stride)}`,
          "every 2 keeps the first, the third, the fifth",
        );
      const turned = asked(call, "skip", "s");
      return listOf(
        rowsOf(call.input).filter(
          (_row, index) => (index % stride === 0) !== turned,
        ),
      );
    },
  }),
  stated({
    name: "window",
    family: "filters",
    summary: "sliding groups of N rows",
    params: [
      one("window_size", "int", true, "how many rows each group holds"),
      {
        name: "stride",
        type: "int",
        required: false,
        description: "slide this many rows between groups",
        short: "s",
      },
      on("remainder", "keep the last group even when it holds fewer rows", "r"),
    ],
    // A group that comes up short is dropped, which is what a walk over pairs or
    // triples wants; `--remainder` is the word for chunking, where the last few rows
    // still have to be answered for.
    run: (call) => {
      const size = Number(call.at(0, "a window size"));
      const stride = Number(call.flag("stride") ?? 1);
      if (
        !Number.isInteger(size) ||
        size <= 0 ||
        !Number.isInteger(stride) ||
        stride <= 0
      )
        throw new NuError(
          `window slides over whole rows, at least one at a time: size ${String(size)}, stride ${String(stride)}`,
          "window 2 | each { math sum } walks the pairs",
        );
      const rows = rowsOf(call.input);
      const remainder = asked(call, "remainder", "r");
      const made: NuValue[] = [];
      for (let at = 0; at < rows.length; at += stride) {
        const chunk = rows.slice(at, at + size);
        if (chunk.length < size) {
          if (remainder) made.push(listOf(chunk));
          break;
        }
        made.push(listOf(chunk));
      }
      return listOf(made);
    },
  }),

  stated({
    name: "chunk-by",
    family: "filters",
    summary: "runs of rows that answer the same to a closure",
    params: [one("closure", "closure", true, "asked of every row")],
    // Consecutive rows, not every row that shares an answer: that is what makes this
    // different from `group-by`. A log with the same kind of line three times in a row
    // is one chunk, and the same kind two lines later is another one.
    run: async (call) => {
      const closure = call.closure();
      if (!isClosure(closure)) throw new NuError("chunk-by asks a closure");
      const made: NuValue[] = [];
      let chunk: NuValue[] = [];
      let held: string | undefined;
      for (const [index, row] of rowsOf(call.input).entries()) {
        const answer = await closure.call([row, index]);
        const word = answer === null ? "" : String(answer);
        if (held !== word) {
          if (chunk.length > 0) made.push(listOf(chunk));
          chunk = [];
          held = word;
        }
        chunk.push(row);
      }
      if (chunk.length > 0) made.push(listOf(chunk));
      return listOf(made);
    },
  }),
  stated({
    name: "take while",
    family: "filters",
    summary: "the rows from the front, while a closure keeps them",
    params: [one("closure", "closure", true, "asked of every row")],
    run: async (call) =>
      listOf(
        rowsOf(call.input).slice(0, await walked(call, "take while", false)),
      ),
  }),
  stated({
    name: "take until",
    family: "filters",
    summary: "the rows from the front, until a closure keeps one",
    params: [one("closure", "closure", true, "asked of every row")],
    run: async (call) =>
      listOf(
        rowsOf(call.input).slice(0, await walked(call, "take until", true)),
      ),
  }),
  stated({
    name: "skip while",
    family: "filters",
    summary: "the rows after the ones a closure keeps at the front",
    params: [one("closure", "closure", true, "asked of every row")],
    run: async (call) =>
      listOf(rowsOf(call.input).slice(await walked(call, "skip while", false))),
  }),
  stated({
    name: "skip until",
    family: "filters",
    summary: "the rows after the ones a closure leaves out at the front",
    params: [one("closure", "closure", true, "asked of every row")],
    run: async (call) =>
      listOf(rowsOf(call.input).slice(await walked(call, "skip until", true))),
  }),
  stated({
    name: "par-each",
    family: "filters",
    summary: "each row through a closure, one after the other",
    params: [one("closure", "closure", true, "asked of every row")],
    // Nushell hands the rows to several threads. This environment runs one snippet in
    // one place, so the promise is the same rows in the same order, at the speed of
    // `each` — and a snippet that writes the word gets an answer instead of a refusal.
    run: async (call) => listOf(await mapped(call, rowsOf(call.input))),
  }),
];
