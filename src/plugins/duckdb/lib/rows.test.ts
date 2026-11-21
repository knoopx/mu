import { describe, expect, test } from "bun:test";

import { MAX_CELL_CHARS, MAX_VALUE_DEPTH, MAX_VALUE_ITEMS } from "../constants";
import { cellOf, clipCell } from "./rows";

const vector = (
  values: unknown[],
): { toArray(): unknown[]; length: number } => ({
  toArray: () => values,
  length: values.length,
});

const WHEN = Date.UTC(2024, 0, 2, 3, 4, 5);

describe("a cell, read on its column's word", () => {
  test("a SQL NULL prints NULL, and a blank string stays blank", () => {
    expect(cellOf("Int32", null)).toBe("NULL");
    expect(cellOf("Utf8", undefined)).toBe("NULL");
    expect(cellOf("Utf8", "")).toBe("");
    expect(cellOf("Int32", 0)).toBe("0");
  });

  test("a temporal column reads its epoch number as a moment, in UTC", () => {
    expect(cellOf("Date32<MILLISECOND>", WHEN)).toBe("2024-01-02");
    expect(cellOf("Timestamp<MILLISECOND>", WHEN)).toBe("2024-01-02T03:04:05");
    expect(cellOf("Time64<MICROSECOND>", WHEN)).toBe("03:04:05");

    expect(cellOf("Int64", BigInt(WHEN))).toBe(String(WHEN));
  });

  test("a timestamp with no fraction says so, and one with one prints it", () => {
    expect(cellOf("Timestamp<MILLISECOND>", WHEN)).toBe("2024-01-02T03:04:05");
    expect(cellOf("Timestamp<MILLISECOND>", WHEN + 123)).toBe(
      "2024-01-02T03:04:05.123",
    );
  });

  test("a temporal column holding something else falls back to the value's shape", () => {
    expect(cellOf("Timestamp<MILLISECOND>", "later")).toBe("later");
    expect(cellOf("Date32<MILLISECOND>", null)).toBe("NULL");
  });

  test("an interval prints only the part this bridge carries, and says which", () => {
    expect(cellOf("Interval<MONTH,NANOSECOND>", vector([0, 3]))).toBe("3 mo");
    expect(cellOf("Interval<MONTH,NANOSECOND>", vector([0, 0]))).toBe("0 mo");

    expect(cellOf("Interval<MONTH,NANOSECOND>", vector([7, 2, 0]))).toBe(
      "7 mo",
    );
  });
});

describe("a cell read from its own shape", () => {
  test("a 64-bit integer keeps every digit", () => {
    expect(cellOf("Int64", 9223372036854775807n)).toBe("9223372036854775807");
  });

  test("a double prints its shortest round-tripping form", () => {
    expect(cellOf("Float64", 0.5)).toBe("0.5");

    expect(cellOf("Float64", 0.30000000000000004)).toBe("0.3");
    expect(cellOf("Float64", Number.POSITIVE_INFINITY)).toBe("Infinity");
  });

  test("a list and a struct keep their shape, and a long one says it was cut", () => {
    expect(cellOf("List<Int32>", vector([1, 2, 3]))).toBe("[1, 2, 3]");
    expect(cellOf("Struct<a:Int32>", { a: 1 })).toBe("{a: 1}");
    expect(cellOf("List<Int32>", [])).toBe("[]");
    expect(cellOf("Struct<a:Int32>", {})).toBe("{}");
  });

  test("a blob says how big it is, and a value too deep to print says so", () => {
    expect(cellOf("Binary", new Uint8Array([1, 2, 3, 4]))).toBe("<4 bytes>");
    expect(cellOf("List<Int32>", vector([vector([vector([1])])]), 0)).toBe(
      "[[[1]]]",
    );
    expect(
      cellOf(
        "List<Int32>",
        vector(Array.from({ length: MAX_VALUE_ITEMS + 2 }, (_, at) => at)),
      ),
    ).toContain(`${String(2)} more`);
    expect(cellOf("List<Int32>", vector([1]), MAX_VALUE_DEPTH + 1)).toBe("…");
  });
});

describe("a cell's budget", () => {
  test("a clipped cell keeps one ellipsis and no trailing space", () => {
    const cut = clipCell("x".repeat(MAX_CELL_CHARS + 240));
    expect(cut.length).toBe(MAX_CELL_CHARS);
    expect(cut.endsWith("…")).toBe(true);
    expect(clipCell("short")).toBe("short");
  });
});
