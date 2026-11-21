// The math commands: the ones that answer a number for a list of them.
//
// These are what a snippet writes instead of a `reduce`: a command answered forty
// rows and the question was always "how many, how big, what is the mean". Reading the
// rows is shared here, so the refusal is the same for every one of them and names
// the row that is not a number.
import { NuError, type NuCommand } from "./api";
import { asked, on, one, stated } from "./define";
import { listOf, rowsOf, typeOf, type NuValue } from "../lib/values";

/** The rows as numbers, refusing a row that is not one by its place. */
function numbersOf(value: NuValue, name: string): number[] {
  const rows = rowsOf(value);
  return rows.map((row, index) => {
    if (typeof row !== "number" || !Number.isFinite(row))
      throw new NuError(
        `math ${name} counts numbers`,
        `row ${String(index)} is ${typeOf(row)}: ${name} after get <column>`,
      );
    return row;
  });
}

const needRows = (name: string, values: readonly number[]): number[] => {
  if (values.length === 0)
    throw new NuError(
      `math ${name} has no rows to count`,
      "the input answered nothing: check the stage before it",
    );
  return [...values];
};

export const MATH_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "math sum",
    family: "math",
    summary: "the rows added together",
    run: (call) =>
      needRows("sum", numbersOf(call.input, "sum")).reduce((a, b) => a + b, 0),
  }),

  stated({
    name: "math product",
    family: "math",
    summary: "the rows multiplied together",
    run: (call) =>
      needRows("product", numbersOf(call.input, "product")).reduce(
        (a, b) => a * b,
        1,
      ),
  }),

  stated({
    name: "math avg",
    family: "math",
    summary: "the mean of the rows",
    run: (call) => {
      const values = needRows("avg", numbersOf(call.input, "avg"));
      return values.reduce((a, b) => a + b, 0) / values.length;
    },
  }),

  stated({
    name: "math median",
    family: "math",
    summary: "the middle row",
    run: (call) => {
      const values = needRows("median", numbersOf(call.input, "median")).sort(
        (a, b) => a - b,
      );
      const middle = Math.floor(values.length / 2);
      return values.length % 2 === 1
        ? values[middle]
        : (values[middle - 1] + values[middle]) / 2;
    },
  }),

  stated({
    name: "math min",
    family: "math",
    summary: "the smallest row",
    run: (call) => Math.min(...needRows("min", numbersOf(call.input, "min"))),
  }),

  stated({
    name: "math max",
    family: "math",
    summary: "the biggest row",
    run: (call) => Math.max(...needRows("max", numbersOf(call.input, "max"))),
  }),

  stated({
    name: "math abs",
    family: "math",
    summary: "how far each row is from zero",
    run: (call) => {
      if (typeof call.input === "number") return Math.abs(call.input);
      return listOf(numbersOf(call.input, "abs").map(Math.abs));
    },
  }),

  stated({
    name: "math round",
    family: "math",
    summary: "each row to its nearest whole, or to a number of places",
    params: [one("precision", "int", false, "how many decimal places to keep")],
    run: (call) => {
      const places = Number(call.positional[0] ?? 0);
      const scale = 10 ** (Number.isFinite(places) ? places : 0);
      const near = (value: number): number => Math.round(value * scale) / scale;
      if (typeof call.input === "number") return near(call.input);
      return listOf(numbersOf(call.input, "round").map(near));
    },
  }),
];

// The rest of the family: the functions that write each row over with one function,
// and the three that say how spread the rows are. They are a second array in this
// file because `math.ts` is the family rather than the array: `register.tsx` reads
// both, and `help commands` shows the same rows whichever array a command was stated
// in.
//
// `math sqrt` and `math ln` refuse a row they have no real answer for, rather than
// answering `NaN` — which would read as a number all the way down the pipeline and
// land in a chart as a hole nobody can name.
/** One function over the rows: a number answers a number, rows answer rows. */
const eachNumber = (
  call: Parameters<NuCommand["run"]>[0],
  name: string,
  turn: (value: number) => number,
): NuValue => {
  if (typeof call.input === "number") return turn(call.input);
  return listOf(numbersOf(call.input, name).map(turn));
};

/** How far the rows stand from their own mean. `--sample` divides by one row fewer,
 *  which is the difference between these rows and a wider set they were drawn from. */
function spread(
  name: string,
  values: readonly number[],
  sample: boolean,
): number {
  const rows = needRows(name, values);
  const divisor = sample ? rows.length - 1 : rows.length;
  if (divisor <= 0)
    throw new NuError(
      `math ${name} --sample counts two rows or more`,
      "one row has no spread to count",
    );
  const mean = rows.reduce((total, value) => total + value, 0) / rows.length;
  return rows.reduce((total, value) => total + (value - mean) ** 2, 0) / divisor;
}

export const ROW_MATH_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "math ceil",
    family: "math",
    summary: "each row up to the next whole",
    run: (call) => eachNumber(call, "ceil", Math.ceil),
  }),
  stated({
    name: "math floor",
    family: "math",
    summary: "each row down to the next whole",
    run: (call) => eachNumber(call, "floor", Math.floor),
  }),
  stated({
    name: "math cbrt",
    family: "math",
    summary: "the cube root of each row",
    run: (call) => eachNumber(call, "cbrt", Math.cbrt),
  }),
  stated({
    name: "math exp",
    family: "math",
    summary: "e raised to each row",
    run: (call) => eachNumber(call, "exp", Math.exp),
  }),
  stated({
    name: "math sqrt",
    family: "math",
    summary: "the square root of each row",
    run: (call) =>
      eachNumber(call, "sqrt", (value) => {
        if (value < 0)
          throw new NuError(
            `math sqrt has no answer for ${String(value)}`,
            "it is below zero, and no real number squares to it",
          );
        return Math.sqrt(value);
      }),
  }),
  stated({
    name: "math ln",
    family: "math",
    summary: "the natural logarithm of each row",
    run: (call) =>
      eachNumber(call, "ln", (value) => {
        if (value <= 0)
          throw new NuError(
            `math ln has no answer for ${String(value)}`,
            "it counts rows above zero",
          );
        return Math.log(value);
      }),
  }),
  stated({
    name: "math log",
    family: "math",
    summary: "the logarithm of each row, in the base you name",
    params: [one("base", "int", true, "the base to count in")],
    run: (call) => {
      const base = Number(call.at(0, "a base to count in"));
      if (!Number.isFinite(base) || base <= 0 || base === 1)
        throw new NuError(
          `math log counts in a base above zero that is not 1, not ${String(base)}`,
          "math log 2 counts doublings",
        );
      return eachNumber(call, "log", (value) => {
        if (value <= 0)
          throw new NuError(
            `math log has no answer for ${String(value)}`,
            "it counts rows above zero",
          );
        return Math.log(value) / Math.log(base);
      });
    },
  }),

  stated({
    name: "math variance",
    family: "math",
    summary: "how far the rows spread from their mean, squared",
    params: [
      on("sample", "count a sample, dividing by one row fewer", "s"),
    ],
    run: (call) =>
      spread(
        "variance",
        numbersOf(call.input, "variance"),
        asked(call, "sample", "s"),
      ),
  }),
  stated({
    name: "math stddev",
    family: "math",
    summary: "how far the rows spread from their mean",
    params: [
      on("sample", "count a sample, dividing by one row fewer", "s"),
    ],
    run: (call) =>
      Math.sqrt(
        spread(
          "stddev",
          numbersOf(call.input, "stddev"),
          asked(call, "sample", "s"),
        ),
      ),
  }),
  stated({
    name: "math mode",
    family: "math",
    summary: "the rows that come up most often",
    // More than one row can come up the most often, so the answer is a list even
    // when it holds one row — a chart that asks what is usual gets a row for each.
    run: (call) => {
      const values = needRows("mode", numbersOf(call.input, "mode"));
      const counts = new Map<number, number>();
      for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
      let top = 0;
      for (const count of counts.values()) top = Math.max(top, count);
      return listOf(
        [...counts.entries()]
          .filter(([, count]) => count === top)
          .map(([value]) => value)
          .sort((left, right) => left - right),
      );
    },
  }),
];
