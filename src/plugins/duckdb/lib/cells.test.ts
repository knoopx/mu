import { describe, expect, test } from "bun:test";

import {
  cellKindOf,
  isFigure,
  isJsonText,
  isMono,
  isNullCell,
  jsonTextOf,
  kindOfColumn,
  kindOfType,
  NULL_TEXT,
} from "./cells";

describe("a type read as the kind it draws", () => {
  test("the engine's word decides a typed column, with no reading of its rows", () => {
    expect(kindOfType("BIGINT")).toBe("integer");
    expect(kindOfType("UTINYINT")).toBe("integer");
    expect(kindOfType("DOUBLE")).toBe("decimal");
    expect(kindOfType("DECIMAL(18,4)")).toBe("decimal");
    expect(kindOfType("BOOLEAN")).toBe("bool");
    expect(kindOfType("DATE")).toBe("date");
    expect(kindOfType("TIMESTAMP WITH TIME ZONE")).toBe("datetime");
    expect(kindOfType("TIME")).toBe("time");
    expect(kindOfType("INTERVAL")).toBe("interval");
    expect(kindOfType("JSON")).toBe("json");
    expect(kindOfType("BLOB")).toBe("bytes");
    expect(kindOfType("VARCHAR")).toBe("text");
    expect(kindOfType("List<INT32>")).toBe("nested");
  });

  test("a figure right-aligns and a word does not", () => {
    expect(isFigure("integer")).toBe(true);
    expect(isFigure("decimal")).toBe(true);

    expect(isFigure("date")).toBe(false);
    expect(isFigure("text")).toBe(false);
    expect(isFigure("json")).toBe(false);
  });

  test("a reading keeps the mono family and a sentence does not", () => {
    for (const kind of [
      "integer",
      "decimal",
      "date",
      "datetime",
      "interval",
      "json",
      "nested",
      "bytes",
    ] as const)
      expect(isMono(kind)).toBe(true);
    expect(isMono("text")).toBe(false);
  });

  test("a figure a caller did not state is read off the type", () => {
    expect(cellKindOf({ name: "n", type: "BIGINT" })).toBe("integer");
    expect(cellKindOf({ name: "n", type: "VARCHAR" })).toBe("text");

    expect(
      cellKindOf({ name: "rating", type: "VARCHAR", kind: "decimal" }),
    ).toBe("decimal");
  });
});

describe("a JSON cell read as the value it holds", () => {
  test("a quoted string is printed as the string, not the quoting", () => {
    expect(jsonTextOf('"Wat Pho"')).toBe("Wat Pho");
    expect(jsonTextOf('"Masaya"')).toBe("Masaya");
  });

  test("a number and a boolean in a document are themselves", () => {
    expect(jsonTextOf("4.7")).toBe("4.7");
    expect(jsonTextOf("-34.6174")).toBe("-34.6174");
    expect(jsonTextOf("true")).toBe("true");
    expect(jsonTextOf("null")).toBe("null");
  });

  test("a document is kept, compact", () => {
    expect(jsonTextOf('{ "a" : 1 }')).toBe('{"a":1}');
    expect(jsonTextOf('["a","b"]')).toBe('["a","b"]');
  });

  test("a word that is not JSON comes back untouched", () => {
    expect(jsonTextOf("plain")).toBe("plain");
    expect(jsonTextOf("Northwind")).toBe("Northwind");

    expect(jsonTextOf('{"a":')).toBe('{"a":');
    expect(jsonTextOf("")).toBe("");
  });

  test("the shape test sees a document and a quoted string, and never a word", () => {
    expect(isJsonText('"Wat Pho"')).toBe(true);
    expect(isJsonText('{"a":1}')).toBe(true);
    expect(isJsonText("  [1,2]")).toBe(true);
    expect(isJsonText("plain")).toBe(false);
    expect(isJsonText("4.7")).toBe(false);
  });

  test("NULL is said, and only that word means absence", () => {
    expect(isNullCell(NULL_TEXT)).toBe(true);
    expect(isNullCell("0")).toBe(false);
    expect(isNullCell("")).toBe(false);

    expect(isNullCell("null")).toBe(false);
  });
});

describe("a column read as the kind its own cells are", () => {
  test("a VARCHAR column of numbers is a column of figures", () => {
    expect(kindOfColumn("VARCHAR", ["4.7", "4.9", "4.5"])).toBe("decimal");
    expect(kindOfColumn("VARCHAR", ["96", "102", "149"])).toBe("integer");
  });

  test("a VARCHAR column of words stays words", () => {
    expect(kindOfColumn("VARCHAR", ["Wat Pho", "Masaya"])).toBe("text");
    expect(kindOfColumn("VARCHAR", ['"Wat Pho"', "Masaya"])).toBe("text");
  });

  test("a column that mixes figures and words is words, and says so by being ragged", () => {
    expect(kindOfColumn("VARCHAR", ["4.7", "later", "4.5"])).toBe("text");
  });

  test("absences do not decide a column's kind", () => {
    expect(kindOfColumn("VARCHAR", ["4.7", NULL_TEXT, "4.5"])).toBe("decimal");
    expect(kindOfColumn("VARCHAR", [NULL_TEXT, ""])).toBe("text");
  });

  test("a column of documents is a column of shapes", () => {
    expect(kindOfColumn("VARCHAR", ['{"a":1}', "[1,2]"])).toBe("nested");
  });

  test("a typed column is not second-guessed by its cells", () => {
    expect(kindOfColumn("BIGINT", ["x", "y"])).toBe("integer");
    expect(kindOfColumn("DATE", ["2024-01-02"])).toBe("date");
    expect(kindOfColumn("JSON", ['"Wat Pho"'])).toBe("json");
    expect(kindOfColumn("JSON", ["4.7", "4.9"])).toBe("decimal");
  });
});
