// The row and record commands: the ones that build a shape rather than take a
// piece out of it.
//
// `shaping.ts` answers what a value already holds — `get`, `select`, `where`. These
// answer what it can become: a row added, a column written, rows grouped under a
// key, a record walked with its keys beside its values. They sit beside the
// shaping ones rather than in them because they are the ones a snippet reaches for
// when a command's answer is almost the shape it wanted.
import { NuError, type NuCommand } from "./api";
import { asked, on, one, stated } from "./define";
import {
  columnsOf,
  fieldOf,
  isClosure,
  isList,
  isRecord,
  listOf,
  recordOf,
  rowsOf,
  typeOf,
  type NuClosure,
  type NuList,
  type NuRecord,
  type NuValue,
} from "../lib/values";

/** The rows, as a list, whatever arrived. */
const asList = (value: NuValue): NuList =>
  isList(value) ? value : listOf(rowsOf(value));

/** Nothing, an empty list, an empty record or an empty string. */
function isEmpty(value: NuValue): boolean {
  if (value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (isList(value)) return value.items.length === 0;
  if (isRecord(value)) return value.entries.length === 0;
  return false;
}

/** A row that is not a record, refused by what it is. */
function needRecord(value: NuValue, name: string): NuRecord {
  if (!isRecord(value))
    throw new NuError(
      `${name} reads a record`,
      `the input is ${typeOf(value)}: ${name} { |key, value| … } on a record`,
    );
  return value;
}

/** The key a row is grouped or deduplicated under, as a word. */
async function keyOf(
  row: NuValue,
  by: NuValue,
  index: number,
): Promise<string> {
  if (isClosure(by)) {
    const answer = await (by as NuClosure).call([row, index]);
    return answer === null ? "" : String(answer);
  }
  const column = String(by);
  if (isRecord(row)) {
    const value = fieldOf(row, column);
    if (value === undefined)
      throw new NuError(
        `no row has a ${JSON.stringify(column)} column`,
        `the columns are: ${columnsOf(row).join(", ")}`,
      );
    return value === null ? "" : String(value);
  }
  return row === null ? "" : String(row);
}

/** A value asked for as a word, or a closure run over the row it writes. */
async function written(
  by: NuValue,
  row: NuValue,
  index: number,
): Promise<NuValue> {
  return isClosure(by) ? await (by as NuClosure).call([row, index]) : by;
}

/** Sets one column of a record, keeping the order it already has. */
function setField(row: NuRecord, column: string, value: NuValue): NuRecord {
  const at = row.entries.findIndex(([key]) => key === column);
  if (at < 0) return recordOf([...row.entries, [column, value]]);
  const entries = [...row.entries];
  entries[at] = [column, value];
  return recordOf(entries);
}

export const ROW_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "append",
    family: "filters",
    summary: "add a value to the end of the rows",
    params: [one("rows", "any", true, "the value to add, as one row")],
    run: (call) =>
      listOf([...asList(call.input).items, call.at(0, "a value to append")]),
  }),

  stated({
    name: "prepend",
    family: "filters",
    summary: "add a value to the start of the rows",
    params: [one("rows", "any", true, "the value to add, as one row")],
    run: (call) =>
      listOf([call.at(0, "a value to prepend"), ...asList(call.input).items]),
  }),

  stated({
    name: "all",
    family: "filters",
    summary: "whether every row a closure keeps is kept",
    params: [one("closure", "closure", true, "asked of every row")],
    run: async (call) => {
      const closure = call.closure();
      if (!isClosure(closure)) throw new NuError("all wants a closure");
      for (const [index, row] of rowsOf(call.input).entries())
        if (!Boolean(await (closure as NuClosure).call([row, index])))
          return false;
      return true;
    },
  }),

  stated({
    name: "any",
    family: "filters",
    summary: "whether a closure keeps at least one row",
    params: [one("closure", "closure", true, "asked of every row")],
    run: async (call) => {
      const closure = call.closure();
      if (!isClosure(closure)) throw new NuError("any wants a closure");
      for (const [index, row] of rowsOf(call.input).entries())
        if (Boolean(await (closure as NuClosure).call([row, index])))
          return true;
      return false;
    },
  }),

  stated({
    name: "compact",
    family: "filters",
    summary: "the rows that are not nothing",
    params: [
      on("empty", "also drop the empty strings, lists and records", "e"),
    ],
    run: (call) => {
      const dropEmpty = call.flag("empty") === true || call.flag("e") === true;
      if (isRecord(call.input))
        return recordOf(
          call.input.entries.filter(([, value]) =>
            dropEmpty ? !isEmpty(value) : value !== null,
          ),
        );
      return listOf(
        rowsOf(call.input).filter((row) =>
          dropEmpty ? !isEmpty(row) : row !== null,
        ),
      );
    },
  }),

  stated({
    name: "is-empty",
    family: "filters",
    summary: "whether the value holds no rows, no columns or no words",
    run: (call) => isEmpty(call.input),
  }),

  stated({
    name: "enumerate",
    family: "filters",
    summary: "each row beside its row number",
    run: (call) =>
      listOf(
        rowsOf(call.input).map((row, index) =>
          recordOf([
            ["index", index],
            ["item", row],
          ]),
        ),
      ),
  }),

  stated({
    name: "reduce",
    family: "filters",
    summary: "fold the rows into one value",
    params: [
      one(
        "closure",
        "closure",
        true,
        "the closure takes the row, then the value folded so far",
      ),
      one("fold", "any", false, "the value to start the fold with"),
    ],
    // Nushell's reduce closure takes the row first and the accumulator second, and
    // `--fold` starts it with a value instead of the first row.
    run: async (call) => {
      const closure = call.closure();
      if (!isClosure(closure)) throw new NuError("reduce wants a closure");
      const rows = rowsOf(call.input);
      const fold = call.flag("fold");
      if (rows.length === 0 && fold === undefined)
        throw new NuError(
          "reduce has no rows to fold",
          "reduce --fold <value> starts the fold with one",
        );
      let answer: NuValue = fold !== undefined ? fold : (rows[0] ?? null);
      const from = fold !== undefined ? 0 : 1;
      for (const [index, row] of rows.slice(from).entries())
        answer = await (closure as NuClosure).call([row, answer, index]);
      return answer;
    },
  }),

  stated({
    name: "uniq-by",
    family: "filters",
    summary: "the rows without a repeated key",
    params: [
      one(
        "key",
        "cell-path | closure",
        true,
        "the column, or a closure over the row, that names each row",
      ),
    ],
    run: async (call) => {
      const by = call.at(0, "a column name or a closure");
      const seen = new Set<string>();
      const kept: NuValue[] = [];
      for (const [index, row] of rowsOf(call.input).entries()) {
        const key = await keyOf(row, by, index);
        if (seen.has(key)) continue;
        seen.add(key);
        kept.push(row);
      }
      return listOf(kept);
    },
  }),

  stated({
    name: "group-by",
    family: "filters",
    summary: "the rows under the value of a column",
    params: [
      one(
        "key",
        "cell-path | closure",
        true,
        "the column, or a closure over the row, that names each group",
      ),
    ],
    run: async (call) => {
      const by = call.at(0, "a column name or a closure");
      const groups = new Map<string, NuValue[]>();
      for (const [index, row] of rowsOf(call.input).entries()) {
        const key = await keyOf(row, by, index);
        groups.set(key, [...(groups.get(key) ?? []), row]);
      }
      return recordOf([...groups].map(([key, rows]) => [key, listOf(rows)]));
    },
  }),

  stated({
    name: "zip",
    family: "filters",
    summary: "these rows beside another list's, two cells to a row",
    params: [one("other", "list", true, "the list to pair with")],
    run: (call) => {
      const other = rowsOf(call.at(0, "a list to zip with"));
      // Nushell pairs each row with its match as a two-cell row, so the pair is read
      // on with `get 0` and `get 1`, and the shorter list decides where it stops.
      return listOf(
        rowsOf(call.input)
          .slice(0, other.length)
          .map((row, index) => listOf([row, other[index] ?? null])),
      );
    },
  }),

  stated({
    name: "wrap",
    family: "filters",
    summary: "put each row in a record under one column name",
    params: [one("column", "string", true, "the column to wrap each row in")],
    run: (call) => {
      const column = String(call.at(0, "a column name"));
      return listOf(rowsOf(call.input).map((row) => recordOf([[column, row]])));
    },
  }),

  stated({
    name: "unwrap",
    family: "filters",
    summary: "the value, refusing nothing",
    params: [one("default", "any", false, "what to answer instead of nothing")],
    run: (call) => {
      const fallback = call.flag("default");
      const had = call.flags.has("default");
      const fill = (value: NuValue): NuValue => {
        if (value !== null) return value;
        if (had) return fallback ?? null;
        throw new NuError(
          "unwrap found a row that is nothing",
          "unwrap --default <value> answers for it",
        );
      };
      if (isList(call.input)) return listOf(call.input.items.map(fill));
      return fill(call.input);
    },
  }),

  stated({
    name: "default",
    family: "filters",
    summary: "the value, with nothing answered by a word of yours",
    params: [
      one("default value", "any", true, "what to answer instead of nothing"),
    ],
    run: (call) => {
      const fallback = call.at(0, "a value");
      const fill = (value: NuValue): NuValue =>
        value === null ? fallback : value;
      if (isList(call.input)) return listOf(call.input.items.map(fill));
      return fill(call.input);
    },
  }),

  stated({
    name: "items",
    family: "filters",
    summary: "walk a record: one answer per column, its key beside its value",
    params: [
      one(
        "closure",
        "closure",
        true,
        "the closure takes the key, then the value",
      ),
    ],
    run: async (call) => {
      const closure = call.closure();
      if (!isClosure(closure)) throw new NuError("items wants a closure");
      const record =
        call.input === null ? recordOf([]) : needRecord(call.input, "items");
      const answers: NuValue[] = [];
      for (const [key, value] of record.entries)
        answers.push(await (closure as NuClosure).call([key, value]));
      return listOf(answers);
    },
  }),

  stated({
    name: "transpose",
    family: "filters",
    summary: "the rows as columns, and the columns as rows",
    params: [
      on("header-row", "take the first row as the new column names"),
      one(
        "new columns",
        "string",
        false,
        "the name of each new column, in order",
      ),
    ],
    run: (call) => {
      // `transpose key value` and `transpose x y` say what the new columns are
      // called; a column past the words given keeps Nushell's own numbering.
      const said = call.positional.filter(
        (value) => typeof value === "string",
      ) as string[];
      const at = (index: number) => said[index] ?? `column${String(index)}`;
      if (isRecord(call.input))
        return listOf(
          call.input.entries.map(([key, value]) =>
            recordOf([
              [at(0), key],
              [at(1), value],
            ]),
          ),
        );
      const rows = rowsOf(call.input);
      if (rows.length === 0) return listOf([]);
      if (!rows.every(isRecord))
        // A list with no columns to turn: one row whose columns are the row
        // numbers, which is what the value has to offer.
        return listOf([recordOf(rows.map((row, index) => [at(index), row]))]);
      const columns = columnsOf(rows[0] as NuRecord);
      // Nushell's default: every column becomes a row, and the row names itself in
      // its first cell — the column that was `size` reads as `size, 10, 4`.
      if (call.flag("header-row") !== true)
        return listOf(
          columns.map((column) =>
            recordOf([
              [at(0), column],
              ...rows.map(
                (row, rowAt) =>
                  [at(rowAt + 1), fieldOf(row as NuRecord, column) ?? null] as [
                    string,
                    NuValue,
                  ],
              ),
            ]),
          ),
        );
      // `--header-row`: the first column's values name the new columns, and that
      // column is spent naming them.
      const names = rows.map((row) =>
        String(fieldOf(row as NuRecord, columns[0]) ?? ""),
      );
      return listOf(
        columns
          .slice(1)
          .map((column) =>
            recordOf(
              rows.map(
                (row, index) =>
                  [names[index], fieldOf(row as NuRecord, column) ?? null] as [
                    string,
                    NuValue,
                  ],
              ),
            ),
          ),
      );
    },
  }),

  stated({
    name: "insert",
    family: "filters",
    summary: "add a column, keeping the rows",
    params: [
      one("columns", "cell-path", true, "the column to add"),
      one(
        "replacement",
        "any | closure",
        true,
        "the value, or a closure over the row",
      ),
    ],
    run: async (call) => {
      const column = String(call.at(0, "a column name"));
      const by = call.at(1, "a value or a closure");
      const put = async (row: NuValue, index: number): Promise<NuValue> =>
        isRecord(row)
          ? setField(row, column, await written(by, row, index))
          : row;
      if (isRecord(call.input)) return await put(call.input, 0);
      return listOf(
        await Promise.all(rowsOf(call.input).map((row, i) => put(row, i))),
      );
    },
  }),

  stated({
    name: "update",
    family: "filters",
    summary: "change one column of the rows that hold it",
    params: [
      one("columns", "cell-path", true, "the column to change"),
      one(
        "replacement",
        "any | closure",
        true,
        "the value, or a closure over the row",
      ),
    ],
    run: async (call) => {
      const column = String(call.at(0, "a column name"));
      const by = call.at(1, "a value or a closure");
      const change = async (row: NuValue, index: number): Promise<NuValue> =>
        isRecord(row) && fieldOf(row, column) !== undefined
          ? setField(row, column, await written(by, row, index))
          : row;
      if (isRecord(call.input)) {
        const made = await change(call.input, 0);
        if (made === call.input)
          throw new NuError(
            `no record column named ${JSON.stringify(column)} to update`,
            `the columns are: ${columnsOf(call.input).join(", ")}`,
          );
        return made;
      }
      return listOf(
        await Promise.all(rowsOf(call.input).map((row, i) => change(row, i))),
      );
    },
  }),

  stated({
    name: "upsert",
    family: "filters",
    summary: "update a column, or add it where the row has none",
    params: [
      one("columns", "cell-path", true, "the column to write"),
      one(
        "replacement",
        "any | closure",
        true,
        "the value, or a closure over the row",
      ),
    ],
    run: async (call) => {
      const column = String(call.at(0, "a column name"));
      const by = call.at(1, "a value or a closure");
      const write = async (row: NuValue, index: number): Promise<NuValue> =>
        isRecord(row)
          ? setField(row, column, await written(by, row, index))
          : row;
      if (isRecord(call.input)) return await write(call.input, 0);
      return listOf(
        await Promise.all(rowsOf(call.input).map((row, i) => write(row, i))),
      );
    },
  }),
];

// The commands that put two shapes together: a column taken from another table, one
// record written over another, two lists read into one. `rows.ts` builds shapes
// already, and these build them out of two at once — which is why `join` stands here
// rather than in `shaping.ts`, where the filters take a piece out of one value.
//
// `join` matches rows on a column they share and keeps the shape of the input: the
// input columns first, the new ones after, and the shared column named once.
/** The row with another record written over it, keeping the order it had. */
const merged = (row: NuRecord, other: NuValue): NuRecord =>
  isRecord(other)
    ? other.entries.reduce(
        (built, [key, value]) => setField(built, key, value),
        row,
      )
    : row;

export const COMBINE_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "is-not-empty",
    family: "filters",
    summary: "whether the value holds rows, columns or words",
    // The pair of `is-empty` above, asked the other way round, so a snippet that
    // wants the rows which say something does not have to wrap itself in `reject`.
    run: (call) => !isEmpty(call.input),
  }),
  stated({
    name: "merge",
    family: "filters",
    summary: "the rows with another record or table written over them",
    params: [one("value", "record", true, "the record or rows to merge in")],
    // Two tables are walked side by side, which is what Nushell does. One record
    // against a table is written over every row, which is what a snippet means when
    // it writes it, and is one stage shorter than `each { merge … }`.
    run: (call) => {
      const other = call.at(0, "the record or rows to merge in");
      if (isRecord(call.input)) {
        if (!isRecord(other))
          throw new NuError(
            "merge writes a record over a record",
            `the words it was given are ${typeOf(other)}`,
          );
        return merged(call.input, other);
      }
      const rows = rowsOf(call.input);
      const given = isRecord(other) ? [other] : rowsOf(other);
      if (given.length !== 1 && given.length !== rows.length)
        throw new NuError(
          "merge walks two tables of the same length",
          `the input has ${String(rows.length)} rows and the words it was given have ${String(given.length)}`,
        );
      return listOf(
        rows.map((row, index) =>
          isRecord(row)
            ? merged(row, given[given.length === 1 ? 0 : index] ?? null)
            : row,
        ),
      );
    },
  }),

  stated({
    name: "join",
    family: "filters",
    summary: "the rows with another table added, by a column they share",
    params: [
      one("right-table", "table", true, "the table to join in"),
      one("left-on", "cell-path", true, "the column of the input to match on"),
      one(
        "right-on",
        "cell-path",
        false,
        "the column of the other table; the same name when left out",
      ),
      on("left", "keep an input row the other table has no match for", "l"),
      on("outer", "keep the rows of both tables, matched or not", "o"),
      on("anti", "keep only the input rows the other table has none for", "a"),
      one("prefix", "string", false, "write this in front of the added columns"),
      one("suffix", "string", false, "write this behind the added columns"),
    ],
    // A row is matched on what its key reads as, with its type in front, so a table
    // of 1 does not match a table of "1": those are different rows here, and a join
    // that mixed them would answer a row neither table holds.
    run: (call) => {
      const right = rowsOf(call.at(0, "the table to join in"));
      const left = rowsOf(call.input);
      const onLeft = String(call.at(1, "a column to match on"));
      const onRight =
        call.positional[2] === undefined ? onLeft : String(call.positional[2]);
      const prefix = String(call.flag("prefix") ?? "");
      const suffix = String(call.flag("suffix") ?? "");
      const carries = (
        side: string,
        rows: readonly NuValue[],
        column: string,
      ): void => {
        if (rows.length === 0) return;
        if (
          rows.some((row) => isRecord(row) && fieldOf(row, column) !== undefined)
        )
          return;
        throw new NuError(
          `no row of the ${side} table has a ${JSON.stringify(column)} column`,
          `the columns are: ${columnsOf(listOf([...rows])).join(", ")} — add it first with default null ${column}`,
        );
      };
      carries("input", left, onLeft);
      carries("other", right, onRight);
      const added = (source: NuValue): [string, NuValue][] =>
        isRecord(source)
          ? source.entries
              .filter(([name]) => name !== onRight)
              .map(
                ([name, value]) =>
                  [`${prefix}${name}${suffix}`, value] as [string, NuValue],
              )
          : [];
      const wide: string[] = [];
      for (const [name] of added(right.find(isRecord) ?? null))
        if (!wide.includes(name)) wide.push(name);
      const key = (value: NuValue | undefined): string =>
        `${typeof value}:${value === undefined || value === null ? "" : String(value)}`;
      const by = new Map<string, number[]>();
      for (const [at, row] of right.entries()) {
        const word = key(isRecord(row) ? fieldOf(row, onRight) : null);
        by.set(word, [...(by.get(word) ?? []), at]);
      }

      const filled = (row: NuValue, source: NuValue | null): NuValue => {
        const held = isRecord(row) ? [...row.entries] : [];
        for (const [name, value] of source === null
          ? wide.map((blank) => [blank, null] as [string, NuValue])
          : added(source)) {
          const at = held.findIndex(([carried]) => carried === name);
          if (at < 0) held.push([name, value]);
          else held[at] = [name, value];
        }
        return recordOf(held);
      };
      const made: NuValue[] = [];
      const matched = new Set<number>();
      for (const row of left) {
        const hits =
          by.get(key(isRecord(row) ? fieldOf(row, onLeft) : null)) ?? [];
        if (hits.length === 0) {
          if (asked(call, "anti", "a")) made.push(row);
          else if (asked(call, "left", "l") || asked(call, "outer", "o"))
            made.push(filled(row, null));
          continue;
        }
        for (const at of hits) {
          matched.add(at);
          // `--anti` answers only the rows the other table has none for, so a row
          // that did match stands out of the answer even though it was walked.
          if (!asked(call, "anti", "a")) made.push(filled(row, right[at]));
        }
      }
      if (asked(call, "outer", "o"))
        for (const [at, row] of right.entries())
          if (!matched.has(at))
            made.push(
              recordOf([
                [onLeft, isRecord(row) ? (fieldOf(row, onRight) ?? null) : null],
                ...added(row),
              ]),
            );
      return listOf(made);
    },
  }),
  stated({
    name: "interleave",
    family: "filters",
    summary: "the rows and another list, one from each in turn",
    params: [
      one(
        "...rest",
        "closure",
        true,
        "a closure answering the rows to mix in, or the rows themselves",
      ),
    ],
    // Nushell reads several streams at once and promises nothing about their order. A
    // closure here is asked once, up front, so the mix is round robin and comes out
    // the same way every time — which is what a snippet wants from a value it prints.
    run: async (call) => {
      const sides: NuValue[][] = [rowsOf(call.input)];
      for (const word of call.positional)
        sides.push(rowsOf(isClosure(word) ? await word.call([null]) : word));
      const deepest = Math.max(0, ...sides.map((side) => side.length));
      const made: NuValue[] = [];
      for (let round = 0; round < deepest; round += 1)
        for (const side of sides)
          if (side[round] !== undefined) made.push(side[round]);
      return listOf(made);
    },
  }),
];
