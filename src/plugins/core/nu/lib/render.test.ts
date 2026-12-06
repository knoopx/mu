// The words a cell carries: the rules `table` lays down and jake draws by.
import { describe, expect, test } from "vitest";

import { cellTextOf, cleanCellText, inlineOf } from "./render";
import { listOf, recordOf } from "./values";

describe("a number as Nushell prints it", () => {
  test("a whole number stands as written", () => {
    expect(inlineOf(42)).toBe("42");
    expect(inlineOf(-7)).toBe("-7");
  });

  test("a float stands at two places, the default float_precision", () => {
    expect(inlineOf(1.5)).toBe("1.50");
    expect(inlineOf(1 / 3)).toBe("0.33");
  });
});

describe("a cell's words as table cleans them", () => {
  test("carriage returns drop and tabs widen to a space", () => {
    expect(cleanCellText("ab\rc\r\nd\te")).toBe("abc\nd e");
  });

  test("text with neither comes back untouched", () => {
    expect(cleanCellText("plain text\nover lines")).toBe("plain text\nover lines");
  });
});

describe("a cell of a table", () => {
  test("a nested list stands as its summary", () => {
    expect(cellTextOf(listOf([1, 2, 3]))).toBe("[list 3 items]");
    expect(cellTextOf(listOf([1]))).toBe("[list 1 item]");
    expect(cellTextOf(listOf([]))).toBe("[list 0 items]");
  });

  test("a list of records stands as a table summary", () => {
    expect(
      cellTextOf(
        listOf([
          recordOf([["a", 1]]),
          recordOf([["b", 2]]),
        ]),
      ),
    ).toBe("[table 2 rows]");
    expect(cellTextOf(listOf([recordOf([["a", 1]])]))).toBe("[table 1 row]");
  });

  test("a nested record stands as its summary", () => {
    expect(
      cellTextOf(recordOf([["a", 1], ["b", 2]])),
    ).toBe("{record 2 fields}");
    expect(cellTextOf(recordOf([["a", 1]]))).toBe("{record 1 field}");
  });

  test("a plain value stands as its own text", () => {
    expect(cellTextOf("a word")).toBe("a word");
    expect(cellTextOf(42)).toBe("42");
    expect(cellTextOf(1.5)).toBe("1.50");
    expect(cellTextOf(true)).toBe("true");
    expect(cellTextOf(null)).toBe("");
  });
});