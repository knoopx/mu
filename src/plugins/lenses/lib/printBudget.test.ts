import { describe, expect, test } from "bun:test";

import { budgetPrintedParts, elidedLine } from "./printBudget";
import type { AnswerPart } from "../../core/lib/lenses/types";

const print = (...lines: string[]): AnswerPart => ({ kind: "print", lines });
const seam = (label: string): AnswerPart => ({ kind: "rule", label });

const printedLines = (parts: readonly AnswerPart[]): number =>
  parts.reduce(
    (n, part) => n + (part.kind === "print" ? part.lines.length : 0),
    0,
  );

describe("the line budget of an answer no lens read", () => {
  test("an answer inside the budget is left exactly as printed", () => {
    const parts = [print("a", "b"), seam("the run"), print("c")];
    expect(budgetPrintedParts(parts, 40)).toEqual(parts);
  });

  test("the tail is kept and what fell off is said once", () => {
    const lines = Array.from({ length: 60 }, (_, at) => `line ${String(at)}`);
    const out = budgetPrintedParts([print(...lines)], 40);

    expect(out).toHaveLength(1);
    if (out[0]?.kind !== "print") throw new Error("the run went missing");
    expect(out[0].lines[0]).toBe(elidedLine(20, 60));
    expect(out[0].lines[0]).toBe("\u2026 20 earlier lines (60 total)");
    expect(out[0].lines[1]).toBe("line 20");
    expect(out[0].lines[out[0].lines.length - 1]).toBe("line 59");
  });

  test("a run the cut swallowed whole leaves no empty block, and the rule still stands", () => {
    const parts = [
      print(...Array.from({ length: 30 }, (_, at) => `first ${String(at)}`)),
      seam("second run"),
      print(...Array.from({ length: 20 }, (_, at) => `second ${String(at)}`)),
    ];
    const out = budgetPrintedParts(parts, 20);

    expect(out.map((part) => part.kind)).toEqual(["rule", "print"]);
    if (out[1]?.kind !== "print")
      throw new Error("the surviving run went missing");
    expect(out[1].lines[0]).toBe("\u2026 30 earlier lines (50 total)");
    expect(out[1].lines[1]).toBe("second 0");

    expect(printedLines(out)).toBe(21);
  });

  test("one dropped line says line, and the count is of the lines the row printed", () => {
    const out = budgetPrintedParts([print("a"), print("b", "c")], 2);
    expect(out).toHaveLength(1);
    if (out[0]?.kind !== "print") throw new Error("the run went missing");
    expect(out[0].lines).toEqual(["\u2026 1 earlier line (3 total)", "b", "c"]);
  });

  test("an answer with no printed lines at all pays nothing", () => {
    const parts = [seam("only a seam")];
    expect(budgetPrintedParts(parts, 1)).toEqual(parts);
  });

  test("the count of what fell off stands once over every run that survives it", () => {
    const out = budgetPrintedParts(
      [
        print("a", "b", "c"),
        seam("first run"),
        print("d", "e", "f", "g"),
        seam("second run"),
        print("h", "i", "j", "k", "l"),
      ],
      8,
    );

    const lines = out.flatMap((part) =>
      part.kind === "print" ? [...part.lines] : [],
    );
    expect(lines).toEqual([
      "\u2026 4 earlier lines (12 total)",
      "e",
      "f",
      "g",
      "h",
      "i",
      "j",
      "k",
      "l",
    ]);
    expect(lines.filter((line) => line.startsWith("\u2026"))).toHaveLength(1);
  });
});
