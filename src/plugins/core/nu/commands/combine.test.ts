// The commands that put two shapes together: a column taken from another table, one
// record written over another, two lists read into one.
import { describe, expect, test } from "vitest";

import { MATH_COMMANDS } from "./math";
import { COMBINE_COMMANDS, ROW_COMMANDS } from "./rows";
import { SHAPING_COMMANDS } from "./shaping";
import { answered, refusedWith } from "../test/snippets";

const here = [
  ...COMBINE_COMMANDS,
  ...ROW_COMMANDS,
  ...SHAPING_COMMANDS,
  ...MATH_COMMANDS,
];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("two tables matched on a column", () => {
  test("the shared column is named once, and the rest is added", async () => {
    expect(await ran("[{a: 1, b: 2}] | join [{a: 1, c: 3}] a")).toEqual([
      { a: 1, b: 2, c: 3 },
    ]);
  });
  test("a row with no match is left out, until a word asks for it", async () => {
    const left = "[{id: 1, x: 10} {id: 2, x: 9}]";
    expect(await ran(`${left} | join [{id: 1}] id`)).toEqual([{ id: 1, x: 10 }]);
    expect(await ran(`${left} | join --anti [{id: 1}] id`)).toEqual([
      { id: 2, x: 9 },
    ]);
    expect(await ran(`${left} | join --left [{id: 1}] id | last | get x`)).toBe(9);
  });
  test("--suffix keeps a column that stands on both sides", async () => {
    expect(
      await ran("[{id: 1, x: 10}] | join --suffix _b [{id: 1, x: 20}] id"),
    ).toEqual([{ id: 1, x: 10, x_b: 20 }]);
  });
  test("a column no row carries is refused, and names the ones there are", async () => {
    expect(await refused("[{a: 1}] | join [{b: 2}] b")).toContain(
      "no row of the input table",
    );
  });
  test("a number does not match a word that reads the same way", async () => {
    expect(await ran("[{id: 1}] | join [{id: \"1\"}] id")).toEqual([]);
  });
});

describe("two shapes written over each other", () => {
  test("one record is written over every row", async () => {
    expect(await ran("[[name]; [a] [b]] | merge {seen: true}")).toEqual([
      { name: "a", seen: true },
      { name: "b", seen: true },
    ]);
  });
  test("two tables are walked side by side", async () => {
    expect(await ran("[{a: 1} {a: 2}] | merge [{b: 10} {b: 20}]")).toEqual([
      { a: 1, b: 10 },
      { a: 2, b: 20 },
    ]);
    expect(await refused("[{a: 1}] | merge [{b: 1} {c: 2}]")).toContain(
      "same length",
    );
  });
  test("two records answer one record", async () => {
    expect(await ran("{a: 1, b: 2} | merge {c: 3}")).toEqual({
      a: 1,
      b: 2,
      c: 3,
    });
  });
  test("interleave takes one row from each side in turn", async () => {
    expect(await ran("[1 2 3] | interleave [4 5]")).toEqual([1, 4, 2, 5, 3]);
    expect(await ran("[1 2] | interleave { [3 4] }")).toEqual([1, 3, 2, 4]);
  });
  test("is-not-empty is the pair of is-empty", async () => {
    expect(await ran("[] | is-not-empty")).toBe(false);
    expect(await ran("[1] | is-not-empty")).toBe(true);
  });
});
