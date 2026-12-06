// The set commands, run as snippets. Every expected answer here is one Nushell
// states itself: the cases are the `test()` blocks in `difference.rs`,
// `intersect.rs` and `union.rs`, read off those files and written here.
import { describe, expect, test } from "vitest";
import { SET_COMMANDS } from "./sets";
import { answered, refusedWith } from "../test/snippets";

const here = [...SET_COMMANDS];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("difference keeps what only the input holds", () => {
  test("the rows the other list does not have", async () => {
    expect(await ran("[1 2 3 4] | difference [3 4 5 6]")).toEqual([1, 2]);
  });

  test("a row the input holds twice is kept once", async () => {
    expect(await ran("[1 1 2 3] | difference [2 3]")).toEqual([1]);
    expect(await ran("[1 1 2 3] | difference [2]")).toEqual([1, 3]);
  });

  test("nothing in common keeps every row", async () => {
    expect(await ran("[1 2 3] | difference [4 5 6]")).toEqual([1, 2, 3]);
    expect(await ran("[1 2 3] | difference [1 2 3]")).toEqual([]);
  });

  test("the input's own order is the answer's order", async () => {
    expect(await ran("[c a b d] | difference [a d]")).toEqual(["c", "b"]);
  });

  test("a table is rows of records", async () => {
    expect(await ran("[{a: 1} {a: 2} {a: 3}] | difference [{a: 2} {a: 4}]")).toEqual([
      { a: 1 },
      { a: 3 },
    ]);
  });

  test("the other argument must be a list", async () => {
    await expect(refused("[1 2] | difference 42")).resolves.toContain("list");
  });
});

describe("intersect keeps the rows both hold", () => {
  test("the rows in common", async () => {
    expect(await ran("[1 2 3 4] | intersect [3 4 5 6]")).toEqual([3, 4]);
  });

  test("nothing in common keeps nothing", async () => {
    expect(await ran("[1 2 3] | intersect [4 5 6]")).toEqual([]);
    expect(await ran("[1 2 3] | intersect []")).toEqual([]);
  });

  test("a row the input holds twice is kept once", async () => {
    expect(await ran("[1 1 2 3] | intersect [1 2 2 3]")).toEqual([1, 2, 3]);
  });

  test("the input's own order is the answer's order", async () => {
    expect(await ran("[c a b d] | intersect [a d]")).toEqual(["a", "d"]);
  });

  test("a table is rows of records", async () => {
    expect(
      await ran("[{a: 1} {a: 2} {a: 3}] | intersect [{a: 2} {a: 3} {a: 4}]"),
    ).toEqual([{ a: 2 }, { a: 3 }]);
  });

  test("the other argument must be a list", async () => {
    await expect(refused("[1 2] | intersect 42")).resolves.toContain("list");
  });
});

describe("union keeps every row once", () => {
  test("both lists, each row once", async () => {
    expect(await ran("[1 2 3 4] | union [3 4 5 6]")).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test("a row held twice in either list is kept once", async () => {
    expect(await ran("[1 1 2 3] | union [2 3 4]")).toEqual([1, 2, 3, 4]);
    expect(await ran("[1 2 2 3] | union [2 3 3 4]")).toEqual([1, 2, 3, 4]);
  });

  test("the input's rows come before the other list's", async () => {
    expect(await ran("[1 2 3] | union [1 2 3 4 5]")).toEqual([1, 2, 3, 4, 5]);
    expect(await ran("[c a b] | union [d e f]")).toEqual(["c", "a", "b", "d", "e", "f"]);
  });

  test("a table is rows of records", async () => {
    expect(await ran("[{a: 1} {a: 2}] | union [{a: 2} {a: 3}]")).toEqual([
      { a: 1 },
      { a: 2 },
      { a: 3 },
    ]);
  });

  test("a record's columns are sorted before the row is keyed", async () => {
    // `value_to_key` sorts a record's attributes first, so these are one row.
    expect(await ran("[{a: 1, b: 2}] | union [{b: 2, a: 1}]")).toEqual([{ a: 1, b: 2 }]);
  });

  test("a number and the words for it are different rows", async () => {
    expect(await ran('[1 "1" true] | union ["1" true 1]')).toEqual([1, "1", true]);
  });

  test("the other argument must be a list", async () => {
    await expect(refused("[1 2] | union 42")).resolves.toContain("list");
  });
});