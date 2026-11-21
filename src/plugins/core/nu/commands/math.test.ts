// The math commands, run as snippets: the numbers a tool's rows answer.
import { describe, expect, test } from "vitest";

import { MATH_COMMANDS } from "./math";
import { SHAPING_COMMANDS } from "./shaping";
import { answered, refusedWith } from "../test/snippets";

const here = [...MATH_COMMANDS, ...SHAPING_COMMANDS];

const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("the rows counted", () => {
  test("sum, product, avg and median", async () => {
    expect(await ran("[1 2 3] | math sum")).toBe(6);
    expect(await ran("[2 3] | math product")).toBe(6);
    expect(await ran("[2 3] | math avg")).toBe(2.5);
    expect(await ran("[1 2 3] | math median")).toBe(2);
    expect(await ran("[1 2 3 4] | math median")).toBe(2.5);
  });

  test("min and max", async () => {
    expect(await ran("[3 1 2] | math min")).toBe(1);
    expect(await ran("[3 1 2] | math max")).toBe(3);
  });

  test("a column of a table answers, and the table itself does not", async () => {
    expect(
      await ran("[[name, size]; [a, 10] [b, 4]] | get size | math sum"),
    ).toBe(14);
    expect(
      await refused("[[name, size]; [a, 10] [b, 4]] | math sum"),
    ).toContain("row 0 is record");
  });
});

describe("each row written over", () => {
  test("abs of a list, and of one number", async () => {
    expect(await ran("[-1 2] | math abs")).toEqual([1, 2]);
    expect(await ran("-3 | math abs")).toBe(3);
  });

  test("round, and to places", async () => {
    expect(await ran("[1.4 1.6] | math round")).toEqual([1, 2]);
    expect(await ran("[1.239] | math round 2")).toEqual([1.24]);
    expect(await ran("1.239 | math round 1")).toBe(1.2);
  });
});

describe("what the numbers refuse", () => {
  test("no rows is refused, and says where to look", async () => {
    expect(await refused("[] | math avg")).toContain("math avg has no rows");
  });

  test("a row that is not a number is named by its place", async () => {
    expect(await refused('["a" 2] | math sum')).toContain("row 0 is string");
    expect(await refused("[{a: 1}] | math sum")).toContain(
      "after get <column>",
    );
  });
});
