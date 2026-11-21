// The conversion commands: the ones that change what a row is, not what it holds.
//
// A command answers words more often than it answers numbers — a csv cell, a json
// body, a listing — and the math family refuses a row that is a string, which is
// right: adding text is not arithmetic. So a snippet needs one stage between the
// words and the sum. Nushell names that family `conversions`, and the name is kept
// because it says what these commands do to a row and nothing else.
//
// What is not here, and why: `into datetime`, `into duration` and `into filesize`
// answer values this environment does not hold. A row is a number, a string, a bool,
// nothing, a list or a record, and there is no date value and no unit value to
// answer, so such a command would hand the snippet a shape nothing else in it could
// read. A row that already wears a unit — `2mb`, `3sec` — is a number before any
// stage sees it: the interpreter reads the unit as its scale.
import { NuError, type NuCommand } from "./api";
import { one, stated } from "./define";
import { isList, listOf, typeOf, type NuValue } from "../lib/values";
import { textOf } from "../lib/render";

/** One row turned over; a list of rows answered as a list of rows. */
const eachRow = (
  call: Parameters<NuCommand["run"]>[0],
  name: string,
  turn: (row: NuValue) => NuValue,
): NuValue => {
  if (isList(call.input)) return listOf(call.input.items.map(turn));
  if (call.input === null)
    throw new NuError(
      `${name} has nothing to convert`,
      "the stage before it answered nothing",
    );
  return turn(call.input);
};

/** The bases `into int --radix` reads, and the words for the digits each holds. */
const BASES: Record<number, { digits: RegExp; words: string }> = {
  2: { digits: /^[01]+$/, words: "0 and 1" },
  8: { digits: /^[0-7]+$/, words: "0 through 7" },
  10: { digits: /^[0-9]+$/, words: "0 through 9" },
  16: { digits: /^[0-9a-f]+$/i, words: "0 through 9 and a through f" },
};

/** A whole number from one row. Words are read end to end, never up to the first
 *  character that is not one, so `"12abc"` is refused rather than read as 12. */
function wholeOf(row: NuValue, name: string, base: number): number {
  if (typeof row === "number") return Math.trunc(row);
  if (typeof row === "boolean") return row ? 1 : 0;
  if (typeof row === "string") {
    const text = row.trim();
    const negative = text.startsWith("-");
    const digits = text.replace(/^[+-]/, "");
    if (BASES[base].digits.test(digits))
      return (negative ? -1 : 1) * parseInt(digits, base);
    if (base === 10 && /^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?$/.test(digits))
      throw new NuError(
        `${name} answers a whole number, and ${JSON.stringify(row)} has a point in it`,
        "into float reads that one",
      );
    throw new NuError(
      `${name} reads a whole number, and ${JSON.stringify(row)} is not one`,
      `the digits it takes in base ${String(base)}: ${BASES[base].words}`,
    );
  }
  throw new NuError(
    `${name} converts a number, a bool or words`,
    `the row is ${typeOf(row)}`,
  );
}

/** A number from one row, point and exponent allowed. */
function realOf(row: NuValue, name: string): number {
  if (typeof row === "number") return row;
  if (typeof row === "boolean") return row ? 1 : 0;
  if (typeof row === "string") {
    const text = row.trim();
    if (/^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?$/.test(text))
      return Number(text);
    throw new NuError(
      `${name} reads a number, and ${JSON.stringify(row)} is not one`,
      "words are read end to end: no spaces and no unit",
    );
  }
  throw new NuError(
    `${name} converts a number, a bool or words`,
    `the row is ${typeOf(row)}`,
  );
}

/** A bool from one row: the words are the ones a person writes into a file. */
const TRUE_WORDS = new Set(["true", "yes", "on", "1"]);
const FALSE_WORDS = new Set(["false", "no", "off", "0"]);

function truthOf(row: NuValue, name: string): boolean {
  if (typeof row === "boolean") return row;
  if (typeof row === "number") return row !== 0;
  if (typeof row === "string") {
    const text = row.trim().toLowerCase();
    if (TRUE_WORDS.has(text)) return true;
    if (FALSE_WORDS.has(text)) return false;
    throw new NuError(
      `${name} reads a bool, and ${JSON.stringify(row)} is not one`,
      "true, false, yes, no, on, off, 1 and 0 are the words it takes",
    );
  }
  throw new NuError(
    `${name} converts a bool, a number or words`,
    `the row is ${typeOf(row)}`,
  );
}

export const CONVERSION_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "into int",
    family: "conversions",
    summary: "the row as a whole number",
    params: [one("radix", "int", false, "read words in this base: 2, 8 or 16")],
    run: (call) => {
      const base = call.flag("radix") ?? call.positional[0];
      const radix = base === undefined || base === false ? 10 : Number(base);
      if (BASES[radix] === undefined)
        throw new NuError(
          `into int reads base 2, 8, 10 or 16, not ${String(base)}`,
          "into int --radix 16 ff",
        );
      return eachRow(call, "into int", (row) =>
        wholeOf(row, "into int", radix),
      );
    },
  }),
  stated({
    name: "into float",
    family: "conversions",
    summary: "the row as a number, point allowed",
    run: (call) =>
      eachRow(call, "into float", (row) => realOf(row, "into float")),
  }),
  stated({
    name: "into string",
    family: "conversions",
    summary: "the row as words",
    // A record and a list are turned the way the band draws them, so the words a
    // snippet `save`s are the words the person sees under the snippet.
    run: (call) => eachRow(call, "into string", textOf),
  }),
  stated({
    name: "into bool",
    family: "conversions",
    summary: "the row as true or false",
    run: (call) =>
      eachRow(call, "into bool", (row) => truthOf(row, "into bool")),
  }),
];
