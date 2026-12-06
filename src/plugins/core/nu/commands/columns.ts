// The column commands: the ones that name a table's columns rather than pick
// its rows out.
//
// Nushell keeps these in `crates/nu-command/src/filters/` as `rename.rs`,
// `headers.rs` and `move_.rs`, and each one is read off its own file here. The
// three that are *not* read off it are named in the comment beside them, so a
// reader can tell what matches and what does not.
//
// All three keep the shape they were given: a record answers a record and a
// table answers a table. `rowsOf` would flatten a record into one row, so each
// run asks `isRecord` first and answers the shape it read.
import { NuError, type NuCommand } from "./api";
import { asked, on, one, stated } from "./define";
import { isRecord, listOf, recordOf, pathText, rowsOf, type NuValue } from "../lib/values";

/** A record's cells, or a refusal naming what stood in its place. */
function cellsOf(row: NuValue, command: string): [string, NuValue][] {
  if (!isRecord(row))
    throw new NuError(
      `${command} reads a record or a table, and this row is not a record`,
    );
  return row.entries;
}

/** The rows to walk, and whether the answer goes back as one record. */
function shapeOf(input: NuValue): { rows: NuValue[]; single: boolean } {
  return { rows: rowsOf(input), single: isRecord(input) };
}

/** Put the answer back in the shape it was read from. */
function answerOf(shape: { rows: NuValue[]; single: boolean }, rows: NuValue[]): NuValue {
  return shape.single ? (rows[0] ?? null) : listOf(rows);
}

export const COLUMN_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "rename",
    family: "filters",
    summary: "the record or table with its columns renamed",
    params: [
      one("...rest", "string", false, "the new names for the columns, in order"),
      one("column", "record", false, "the columns to change, as a record of old: new"),
    ],
    // Nushell's `rename` also takes `--block`, a closure asked of every column
    // name. It is not read here: mu's `call.closure()` answers the first
    // *positional* closure, so a closure written after `--block` would not
    // reach it, and stating a flag that quietly does nothing is worse than
    // leaving the flag out.
    run: (call) => {
      const words = call.positional.map(pathText);
      const specified = call.flag("column");
      const changes = new Map<string, string>();
      if (specified !== undefined && specified !== false) {
        if (!isRecord(specified))
          throw new NuError(
            "--column wants a record of old name: new name",
            "e.g. rename --column {a: ham}",
          );
        for (const [from, to] of specified.entries) {
          if (typeof to !== "string")
            throw new NuError(`the new name for ${JSON.stringify(from)} must be a string`);
          changes.set(from, to);
        }
        if (changes.size === 0) throw new NuError("the column info cannot be empty");
      }

      const renamed = (row: NuValue): NuValue => {
        const entries = cellsOf(row, "rename");
        // Nushell refuses a rename that would leave the record holding one name
        // twice (`ensure_unique_columns`), and one that names a column the row
        // does not have ("cannot rename column").
        const seen = new Set<string>();
        const next = entries.map(([key, cell], index) => {
          let name = key;
          if (changes.size > 0) {
            const found = changes.get(key);
            if (found !== undefined) name = found;
          } else name = words[index] ?? key;
          if (seen.has(name))
            throw new NuError(`two columns would both be named ${JSON.stringify(name)}`);
          seen.add(name);
          return [name, cell] as [string, NuValue];
        });
        for (const from of changes.keys())
          if (!entries.some(([key]) => key === from))
            throw new NuError(
              `cannot rename column ${JSON.stringify(from)}`,
              `the record is missing column ${JSON.stringify(from)}`,
            );
        return recordOf(next);
      };

      const shape = shapeOf(call.input);
      return answerOf(shape, shape.rows.map(renamed));
    },
  }),

  stated({
    name: "headers",
    family: "filters",
    summary: "the rows with the first one taken as the column names",
    run: (call) => {
      const rows = rowsOf(call.input);
      // Nushell's `extract_headers` refuses an empty list by name.
      if (rows.length === 0)
        throw new NuError("there is no row to take the headers from", "found empty list");
      const head = cellsOf(rows[0], "headers");

      // A cell that is not a name is refused, and an empty one becomes
      // `column` and the column's place - `make_header_string` in `headers.rs`.
      const taken = head.map(([key, cell], index) => {
        let text: string;
        if (cell === null || typeof cell === "string" || typeof cell === "boolean")
          text = cell === null ? "" : String(cell);
        else if (typeof cell === "number") text = String(cell);
        else throw new NuError(`the header in ${JSON.stringify(key)} is not a name`);
        return text === "" ? `column${index}` : text;
      });

      // Repeated names would give the record one name twice, so the second and
      // each later one takes a `_N` suffix - `dedupe_headers` in `headers.rs`.
      const counted = new Map<string, number>();
      const names = taken.map((name) => {
        const seen = counted.get(name) ?? 0;
        counted.set(name, seen + 1);
        return seen === 0 ? name : `${name}_${seen}`;
      });

      const old = head.map(([key]) => key);
      // The header row is spent: the answer is the rows after it, with the
      // columns a header named and the cells those columns held.
      const rest = rows.slice(1).map((row) => {
        const cells = cellsOf(row, "headers");
        const kept = cells
          .map(([key, cell]) => [old.indexOf(key), cell] as const)
          .filter(([index]) => index >= 0)
          .map(([index, cell]) => [names[index], cell] as [string, NuValue]);
        return recordOf(kept);
      });
      return listOf(rest);
    },
  }),

  stated({
    name: "move",
    family: "filters",
    summary: "the rows with columns moved beside others, or to the ends",
    params: [
      one("...rest", "string", false, "the columns to move"),
      one("after", "string", false, "the column the moved ones come after"),
      one("before", "string", false, "the column the moved ones come before"),
      on("first", "makes the moved columns the first ones"),
      on("last", "makes the moved columns the last ones"),
    ],
    run: (call) => {
      const columns = call.positional.map(pathText);
      if (columns.length === 0) throw new NuError("move names at least one column");

      // The four places are one place. Nushell refuses none of them and more
      // than one, and says which: "Missing required location flag" and
      // "Use only a single flag".
      const after = call.flag("after");
      const before = call.flag("before");
      const first = asked(call, "first");
      const last = asked(call, "last");
      const places = [
        after !== undefined && after !== false,
        before !== undefined && before !== false,
        first,
        last,
      ].filter((taken) => taken).length;
      if (places === 0)
        throw new NuError(
          "move wants a place for the columns",
          "one of --before, --after, --first or --last",
        );
      if (places > 1) throw new NuError("use only a single flag");

      const moved = (row: NuValue): NuValue => {
        const entries = cellsOf(row, "move");
        const names = entries.map(([key]) => key);
        for (const column of columns)
          if (!names.includes(column))
            throw new NuError(
              `cannot move ${JSON.stringify(column)}: this record has no such column`,
              `the columns are: ${names.join(", ")}`,
            );
        // The moved columns keep the order they were named in, not the order
        // the record holds them in - which is what `move value name --after
        // index` answers with `index value name`.
        const carried = columns.map((column) => entries.find(([key]) => key === column) as [string, NuValue]);
        const rest = entries.filter(([key]) => !columns.includes(key));

        if (first) return recordOf([...carried, ...rest]);
        if (last) return recordOf([...rest, ...carried]);

        // `one` states no short spelling, so `--column` is read by its long
        // name alone; Nushell also answers `-c` for it.
        const pivotValue = after !== undefined && after !== false ? after : before;
        if (pivotValue === undefined || pivotValue === false)
          throw new NuError(
            "move wants a place for the columns",
            "one of --before, --after, --first or --last",
          );
        const pivot = pathText(pivotValue);
        const afterPivot = after !== undefined && after !== false;
        if (columns.includes(pivot))
          throw new NuError(`a column cannot be moved relative to itself`);
        const at = rest.findIndex(([key]) => key === pivot);
        if (at < 0)
          throw new NuError(
            `cannot move columns: this record has no column ${JSON.stringify(pivot)}`,
            `the columns are: ${names.join(", ")}`,
          );
        const join = afterPivot ? at + 1 : at;
        return recordOf([...rest.slice(0, join), ...carried, ...rest.slice(join)]);
      };

      const shape = shapeOf(call.input);
      return answerOf(shape, shape.rows.map(moved));
    },
  }),
];