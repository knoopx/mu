// The walking filters: rows taken by their place, and rows taken by a rule that
// stops at the first row which does not hold. They are run as snippets because the
// two-word names — `drop column`, `take while` — are the business of the
// interpreter, not of the command body.
import { describe, expect, test } from "vitest";

import { MATH_COMMANDS } from "./math";
import { ROW_COMMANDS } from "./rows";
import { SHAPING_COMMANDS, WALK_COMMANDS } from "./shaping";
import { answered, refusedWith } from "../test/snippets";

const here = [
  ...WALK_COMMANDS,
  ...SHAPING_COMMANDS,
  ...ROW_COMMANDS,
  ...MATH_COMMANDS,
];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("rows taken by their place", () => {
  test("drop counts from the end, which is what skip is not for", async () => {
    expect(await ran("[0 1 2 3] | drop")).toEqual([0, 1, 2]);
    expect(await ran("[0 1 2 3] | drop 2")).toEqual([0, 1]);
    expect(await ran("[0 1 2 3] | drop 0")).toEqual([0, 1, 2, 3]);
  });
  test("drop column cuts the right-hand end of each row", async () => {
    expect(await ran("[[a, b, c]; [1, 2, 3]] | drop column")).toEqual([
      { a: 1, b: 2 },
    ]);
    expect(await ran("[[a, b]; [1, 2]] | drop column 1 | columns")).toEqual([
      "a",
    ]);
  });
  test("every steps, and --skip turns the answer round", async () => {
    expect(await ran("[1 2 3 4 5] | every 2")).toEqual([1, 3, 5]);
    expect(await ran("[1 2 3 4 5] | every 2 --skip")).toEqual([2, 4]);
    expect(await refused("[1 2] | every 0")).toContain("steps whole rows");
  });
  test("window slides, and its two words change what is left", async () => {
    expect(await ran("[1 2 3 4] | window 2 | length")).toBe(3);
    expect(await ran("[1 2 3 4] | window 2 | last | first")).toBe(3);
    // Five rows taken three at a time leave three places to stand: 1 2 3, 2 3 4,
    // 3 4 5.
    expect(await ran("[1 2 3 4 5] | window 3 | length")).toBe(3);
    expect(
      await ran("[1 2 3 4 5] | window 3 --stride 3 --remainder | length"),
    ).toBe(2);
  });
});

describe("rows taken by a rule", () => {
  test("chunk-by keeps runs, which is not what group-by answers", async () => {
    expect(await ran("[a b b c c c] | chunk-by {|row| $row} | length")).toBe(3);
    expect(
      await ran("[1 3 -2 -2 0 1] | chunk-by {|row| $row >= 0} | first"),
    ).toEqual([1, 3]);
  });
  test("the four rules stop at the first row that answers the wrong way", async () => {
    expect(await ran("[1 2 3 1 2] | take while {|row| $row < 3}")).toEqual([1, 2]);
    expect(await ran("[1 2 3 1 2] | take until {|row| $row > 2}")).toEqual([1, 2]);
    expect(await ran("[1 2 3 1 2] | skip while {|row| $row < 3}")).toEqual([
      3, 1, 2,
    ]);
    expect(await ran("[1 2 3 1 2] | skip until {|row| $row > 2}")).toEqual([
      3, 1, 2,
    ]);
  });
  test("a rule every row holds takes them all, and leaves none to skip", async () => {
    expect(await ran("[1 2] | take while {|row| $row < 9}")).toEqual([1, 2]);
    expect(await ran("[1 2] | skip while {|row| $row < 9}")).toEqual([]);
  });
  test("par-each answers what each answers, in the same order", async () => {
    expect(await ran("[1 2 3] | par-each {|row| $row * 2}")).toEqual([2, 4, 6]);
  });
});
