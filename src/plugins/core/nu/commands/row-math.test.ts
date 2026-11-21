// The math commands that write one number over another, and the three that count how
// spread the rows are. They run as snippets because a base and a `--sample` word are
// the business of the interpreter, not of the command body.
import { describe, expect, test } from "vitest";

import { MATH_COMMANDS, ROW_MATH_COMMANDS } from "./math";
import { SHAPING_COMMANDS } from "./shaping";
import { answered, refusedWith } from "../test/snippets";

const here = [...ROW_MATH_COMMANDS, ...MATH_COMMANDS, ...SHAPING_COMMANDS];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("one number written over another", () => {
  test("ceil and floor go each way, on rows and on one number", async () => {
    expect(await ran("[1.2 1.8] | math ceil")).toEqual([2, 2]);
    expect(await ran("[1.2 1.8] | math floor")).toEqual([1, 1]);
    expect(await ran("2.7 | math ceil")).toBe(3);
  });
  test("the roots and the powers", async () => {
    expect(await ran("[4 9] | math sqrt")).toEqual([2, 3]);
    expect(await ran("8 | math cbrt")).toBe(2);
    expect(await ran("0 | math exp")).toBe(1);
    expect(await ran("2.718281828459045 | math ln")).toBe(1);
  });
  test("a base named by the snippet counts doublings", async () => {
    expect(await ran("[1 2 8] | math log 2 | math round 9")).toEqual([0, 1, 3]);
    expect(await ran("100 | math log 10")).toBeCloseTo(2);
  });
  test("a row with no real answer is refused, and says which row", async () => {
    expect(await refused("[-4] | math sqrt")).toContain("below zero");
    expect(await refused("[0] | math ln")).toContain("above zero");
    expect(await refused("[1] | math log 1")).toContain("not 1");
    expect(await refused("[\"x\"] | math ceil")).toContain("row 0 is string");
  });
});

describe("how spread the rows are", () => {
  test("variance and stddev, counted over the rows themselves", async () => {
    // Mean 5 over eight rows: the squares of the differences add to 32, so the
    // spread counted over the rows themselves is 32/8, and its root 2.
    expect(await ran("[2 4 4 4 5 5 7 9] | math variance")).toBeCloseTo(4);
    expect(await ran("[2 4 4 4 5 5 7 9] | math stddev")).toBeCloseTo(2, 3);
  });
  test("--sample divides by one row fewer", async () => {
    expect(await ran("[1 2 3 4] | math variance")).toBeCloseTo(1.25);
    expect(await ran("[1 2 3 4] | math variance --sample")).toBeCloseTo(1.6667, 3);
  });
  test("one row has no spread to count", async () => {
    expect(await refused("[3] | math stddev --sample")).toContain(
      "two rows or more",
    );
  });
  test("the mode answers every row that comes up the most often", async () => {
    expect(await ran("[1 2 2 3] | math mode")).toEqual([2]);
    expect(await ran("[1 1 2 2] | math mode")).toEqual([1, 2]);
  });
});
