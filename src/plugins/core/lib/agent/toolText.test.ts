import { describe, expect, test } from "bun:test";

import { blocks, counted, missing, statusTable, tableOf } from "./toolText";

describe("statusTable", () => {
  test("the figures a call resolved stand as a table of their own", () => {
    expect(statusTable({ source: "stocks", market: "yahoo" })).toBe(
      "source  market\nstocks  yahoo",
    );
  });

  test("a figure a call did not resolve is absent, not an empty column", () => {
    const table = statusTable({
      source: "stocks",
      kind: "",
      id: "   ",
      asked: "AAPL",
    });
    expect(table).toBe("source  asked\nstocks  AAPL");

    expect(table).not.toContain("kind");
    expect(table).not.toContain("undefined");
  });

  test("a zero is a figure and always stands", () => {
    expect(statusTable({ matched: 0, priced: 3 })).toBe(
      "matched  priced\n0        3",
    );
  });

  test("nothing resolved at all answers nothing rather than an empty table", () => {
    expect(statusTable({ kind: "", id: undefined, asked: null })).toBe("");
  });
});

describe("the rest of the answer's parts", () => {
  test("blocks drop the parts that say nothing and keep one blank line between", () => {
    expect(blocks("one", "", undefined, "  ", "two")).toBe("one\n\ntwo");
  });

  test("a table takes its columns from the first row", () => {
    expect(
      tableOf([
        { "#": 1, name: "a" },
        { "#": 2, name: "bb" },
      ]),
    ).toBe("#  name\n1  a\n2  bb");
    expect(tableOf([])).toBe("");
  });

  test("a count and its noun pluralise the same way everywhere", () => {
    expect(counted(1, "law")).toBe("1 law");
    expect(counted(7, "law")).toBe("7 laws");
  });

  test("a missing parameter is named the same way by every tool", () => {
    expect(missing("term")).toBe("missing required parameter: term");
  });
});
