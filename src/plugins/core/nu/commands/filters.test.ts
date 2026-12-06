// The four filters, run as snippets. Every expected answer here is one Nushell
// states itself: the cases are the `Example` blocks in `chunks.rs`,
// `combinations.rs`, `permutations.rs` and `tee.rs`, read off those files.
import { describe, expect, test } from "vitest";
import { SHAPING_COMMANDS } from "./shaping";
import { MATH_COMMANDS } from "./math";
import { FILTER_COMMANDS } from "./filters";
import { answered, refusedWith } from "../test/snippets";

// `tee`'s closure bodies name commands of their own, so the set they run in has
// to hold them: `length` and `each` are mu's shaping commands and `math sum` is
// its math family, not these four.
const here = [...FILTER_COMMANDS, ...SHAPING_COMMANDS, ...MATH_COMMANDS];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("chunks divides the rows into runs", () => {
  test("a list into pairs", async () => {
    expect(await ran("[1 2 3 4] | chunks 2")).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  test("the last chunk is whatever is left", async () => {
    expect(await ran("[[foo bar]; [0 1] [2 3] [4 5] [6 7] [8 9]] | chunks 3")).toEqual([
      [
        { foo: 0, bar: 1 },
        { foo: 2, bar: 3 },
        { foo: 4, bar: 5 },
      ],
      [
        { foo: 6, bar: 7 },
        { foo: 8, bar: 9 },
      ],
    ]);
  });

  test("a chunk size larger than the input is the whole input", async () => {
    expect(await ran("[1 2] | chunks 5")).toEqual([[1, 2]]);
  });

  test("zero is refused by name", async () => {
    await expect(refused("[1 2] | chunks 0")).resolves.toContain("cannot be zero");
  });

  test("a negative size is refused", async () => {
    await expect(refused("[1 2] | chunks -1")).resolves.toContain("positive");
  });

  test("a size that is not a whole number is refused", async () => {
    await expect(refused('[1 2] | chunks "two"')).resolves.toContain("whole number");
  });
});

describe("combinations chooses the size it is given", () => {
  test("two of three", async () => {
    expect(await ran("[1 2 3] | combinations 2")).toEqual([
      [1, 2],
      [1, 3],
      [2, 3],
    ]);
  });

  test("one of three", async () => {
    expect(await ran("[1 2 3] | combinations 1")).toEqual([[1], [2], [3]]);
  });

  test("all of them", async () => {
    expect(await ran("[1 2 3] | combinations 3")).toEqual([[1, 2, 3]]);
  });

  test("zero is the one empty combination", async () => {
    expect(await ran("[1 2 3] | combinations 0")).toEqual([[]]);
  });

  test("a size larger than the list chooses nothing", async () => {
    expect(await ran("[1 2] | combinations 3")).toEqual([]);
  });

  test("the size is required", async () => {
    await expect(refused("[1 2 3] | combinations")).resolves.toContain("size");
  });
});

describe("permutations orders the rows every way", () => {
  test("three rows, in the order Heap's algorithm gives", async () => {
    expect(await ran("[1 2 3] | permutations")).toEqual([
      [1, 2, 3],
      [2, 1, 3],
      [3, 1, 2],
      [1, 3, 2],
      [2, 3, 1],
      [3, 2, 1],
    ]);
  });

  test("two rows", async () => {
    expect(await ran("[1 2] | permutations")).toEqual([
      [1, 2],
      [2, 1],
    ]);
  });

  test("one row has the one ordering", async () => {
    expect(await ran("[1] | permutations")).toEqual([[1]]);
  });

  test("no rows has no orderings", async () => {
    expect(await ran("[] | permutations")).toEqual([]);
  });
});

describe("tee hands the value on unchanged", () => {
  test("the value goes through as it came", async () => {
    expect(await ran("[1 2 3] | tee { length }")).toEqual([1, 2, 3]);
  });

  test("a single value goes through as it came", async () => {
    expect(await ran("100 | tee { $in * 5 }")).toBe(100);
  });

  test("the closure is asked, so what it does is not lost", async () => {
    expect(await ran("[1 2 3] | tee { each { $in * 2 } | math sum }")).toEqual([1, 2, 3]);
  });

  test("a word that is not a closure is refused", async () => {
    await expect(refused("[1 2] | tee 42")).resolves.toContain("closure");
  });
});