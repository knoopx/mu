// The filters Nushell states and mu had not written: `chunks`, `combinations`,
// `permutations` and `tee`.
//
// Each one is read off its own file in `crates/nu-command/src/filters/`, and the
// comment beside each says which. Where Nushell does something this environment
// cannot do - a thread, a byte stream, a print in the middle of a pipeline - the
// comment says so and says what stands in its place, rather than leaving the
// difference to be discovered.
import { NuError, type NuCommand } from "./api";
import { one, stated } from "./define";
import { isClosure, listOf, rowsOf, typeOf, type NuValue } from "../lib/values";

/** A row count that Nushell would have taken: a whole number above zero. */
function countOf(call: Parameters<NuCommand["run"]>[0], command: string): number {
  const asked = call.positional[0];
  if (asked === undefined)
    throw new NuError(`${command} wants a row count`, `e.g. [1 2 3 4] | ${command} 2`);
  if (typeof asked !== "number" || !Number.isInteger(asked))
    throw new NuError(
      `${command} wants a whole number, but it read ${typeOf(asked)}`,
      "expected an int",
    );
  // `chunks` says which of the two it is: zero is "cannot be zero", and a
  // negative number is `NeedsPositiveValue`.
  if (asked === 0) throw new NuError(`\`${command}_size\` cannot be zero`);
  if (asked < 0)
    throw new NuError(`${command} needs a positive value`, `${asked} is not positive`);
  return asked;
}

export const FILTER_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "chunks",
    family: "filters",
    summary: "the rows divided into runs of the size you name",
    params: [one("chunk-size", "int", true, "how many rows go in each chunk")],
    // `chunks.rs`. The last chunk is whatever is left, which is what its own
    // example states: five rows `chunks 3` answers a triplet and a pair.
    //
    // Nushell also takes a filesize here and chunks a binary by it. mu has no
    // binary and no filesize, so a filesize word is a word this environment
    // cannot read, and `countOf` refuses it by saying what it did read.
    run: (call) => {
      const size = countOf(call, "chunks");
      const rows = rowsOf(call.input);
      const chunks: NuValue[] = [];
      for (let start = 0; start < rows.length; start += size)
        chunks.push(listOf(rows.slice(start, start + size)));
      return listOf(chunks);
    },
  }),

  stated({
    name: "combinations",
    family: "filters",
    summary: "every choice of the size you name, from the rows",
    params: [one("k", "int", true, "the size of each combination")],
    // `combinations.rs`. `k` is required, and `k` of 0 is the one empty
    // combination - C(n, 0) is 1, which is what its `run` returns before it
    // builds an iterator at all.
    run: (call) => {
      const asked = call.positional[0];
      if (asked === undefined)
        throw new NuError("combinations wants the size of each combination", "e.g. [1 2 3] | combinations 2");
      if (typeof asked !== "number" || !Number.isInteger(asked))
        throw new NuError(
          `combinations wants a whole number, but it read ${typeOf(asked)}`,
          "expected an int",
        );
      if (asked < 0)
        throw new NuError("combinations needs a positive value", `${asked} is not positive`);
      if (asked === 0) return listOf([listOf([])]);

      const rows = rowsOf(call.input);
      if (asked > rows.length) return listOf([]);

      // The choices in the order the rows stand: the first row first, and the
      // last row advanced one place at a time.
      const chosen: number[] = [];
      const found: NuValue[] = [];
      const walk = (start: number): void => {
        if (chosen.length === asked) {
          found.push(listOf(chosen.map((index) => rows[index])));
          return;
        }
        for (let index = start; index < rows.length; index += 1) {
          chosen.push(index);
          walk(index + 1);
          chosen.pop();
        }
      };
      walk(0);
      return listOf(found);
    },
  }),

  stated({
    name: "permutations",
    family: "filters",
    summary: "every ordering of the rows",
    run: (call) => {
      // `permutations.rs`, and `PermutationsIter` beside it. An empty list has
      // no orderings, which its `run` answers before it builds an iterator.
      const rows = rowsOf(call.input);
      if (rows.length === 0) return listOf([]);

      // Heap's algorithm, written the way the iterator states it: `c` holds the
      // nested counters, `first` answers the list as it stood, and each swap is
      // with the first row when `i` is even and with `c[i]` when it is odd.
      const values = [...rows];
      const counters = values.map(() => 0);
      const orderings: NuValue[] = [listOf([...values])];
      let i = 0;
      while (i < values.length) {
        if (counters[i] < i) {
          const swapWith = i % 2 === 0 ? 0 : counters[i];
          const held = values[swapWith];
          values[swapWith] = values[i];
          values[i] = held;
          counters[i] += 1;
          i = 0;
          orderings.push(listOf([...values]));
        } else {
          counters[i] = 0;
          i += 1;
        }
      }
      return listOf(orderings);
    },
  }),

  stated({
    name: "tee",
    family: "filters",
    summary: "the value handed to a closure on its way past",
    params: [one("closure", "closure", true, "the command to hand the value to")],
    // `tee.rs`. Nushell spawns a thread that drains the closure while the value
    // carries on down the pipeline, and it takes `--stderr` to copy an external
    // command's error stream. mu runs one snippet in one place and has no byte
    // streams, so the closure is awaited where it stands and the value goes on
    // unchanged - the same value, in the same order, and `--stderr` is not read
    // because there is no external stream to point it at.
    run: async (call) => {
      const closure = call.closure();
      if (!isClosure(closure))
        throw new NuError("tee wants a closure", "e.g. [1 2] | tee { each { $in * 2 } }");
      await closure.call([call.input]);
      return call.input;
    },
  }),
];