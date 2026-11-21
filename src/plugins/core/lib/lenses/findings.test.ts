import { describe, expect, test } from "bun:test";

import {
  findingOf,
  findingToneOf,
  findingsOfDetails,
  findingsOfText,
  marksOf,
  severityCountsOf,
  spanOf,
} from "./findings";
import { callPhaseOf } from "./call";
import { EMPTY_SHAPE } from "./command";
import type { CallShape } from "./types";

const call = (over: Partial<CallShape> = {}): CallShape => {
  const base: Omit<CallShape, "phase"> = {
    tool: "edit",
    status: "ok",
    args: { path: "src/a.ts" },
    path: "src/a.ts",
    command: "",
    shape: EMPTY_SHAPE,
    output: "Successfully replaced 1 block(s).",
    details: undefined,
    ...over,
  };
  return { ...base, phase: callPhaseOf(base) };
};

describe("a checker's line", () => {
  test("TypeScript's `(line,column)` form keeps its facts", () => {
    expect(
      findingOf(
        "components/overlay.ts(16,8): error TS7006: Parameter 'tui' implicitly has an 'any' type.",
      ),
    ).toEqual({
      file: "components/overlay.ts",
      line: 16,
      column: 8,
      endColumn: 0,
      place: "components/overlay.ts:16:8",
      code: "TS7006",
      severity: "error",
      message: "Parameter 'tui' implicitly has an 'any' type.",
    });
  });

  test("a rule code is the id, and the severity stays unstated", () => {
    const finding = findingOf("src/a.py:1:1: F401 `os` imported but unused");

    expect(finding).toEqual({
      file: "src/a.py",
      line: 1,
      column: 1,
      endColumn: 0,
      place: "src/a.py:1:1",
      code: "F401",
      severity: "",
      message: "`os` imported but unused",
    });
    expect(findingToneOf(finding?.severity ?? "")).toBeNull();
  });

  test("a checker that wrote its severity word is believed", () => {
    expect(findingOf("a.c:12:5: error: unused variable")?.code).toBe("");
    expect(
      findingToneOf(findingOf("a.c:12:5: error: unused x")?.severity ?? ""),
    ).toBe("bad");
    expect(
      findingToneOf(findingOf("a.py:1:1: warning: unused x")?.severity ?? ""),
    ).toBe("warn");
  });

  test("a line with no column is a finding about the line", () => {
    expect(findingOf("a.py:12: error: Incompatible types")).toEqual({
      file: "a.py",
      line: 12,
      column: 0,
      endColumn: 0,
      place: "a.py:12",
      code: "",
      severity: "error",
      message: "Incompatible types",
    });
  });

  test("prose with colons in it is not a finding", () => {
    expect(findingOf("Found 3 problems in src/a.ts")).toBeNull();
    expect(findingOf("src/a.ts: the config is missing")).toBeNull();
  });

  test("a report's heading and trailing prose are passed over", () => {
    const findings = findingsOfText(
      [
        "tsc --noEmit reported:",
        "src/x.ts(1,14): error TS2304: Cannot find name 'y'.",
        "",
        "  1 error in src/x.ts",
      ].join("\n"),
    );

    expect(findings.map((finding) => finding.place)).toEqual(["src/x.ts:1:14"]);
  });
});

describe("the span a finding points at", () => {
  test("the column widens to the word that starts there", () => {
    expect(spanOf("  const value = compute(index);", 9)).toEqual({
      start: 8,
      length: 5,
    });
  });

  test("a column on punctuation marks that one character", () => {
    expect(spanOf("foo(args, other)", 4)).toEqual({ start: 3, length: 1 });
  });

  test("a checker that stated its end is believed first", () => {
    expect(spanOf("let x = foo(bar);", 5, 10)).toEqual({ start: 4, length: 6 });
  });

  test("no column, or a column past the line, is the whole line", () => {
    expect(spanOf("  let x = 1;", 0)).toEqual({ start: 2, length: 10 });
    expect(spanOf("  let x = 1;", 99)).toEqual({ start: 2, length: 10 });
    expect(spanOf("", 0)).toEqual({ start: 0, length: 1 });
  });
});

describe("the findings a call carries in its details", () => {
  test("a tool's own findings are read in the shape the log draws", () => {
    const [finding] = findingsOfDetails({
      patch: "--- a/src/a.ts",
      diagnostics: [
        {
          file: "src/a.ts",
          line: 3,
          column: 7,
          code: "TS2304",
          severity: "Error",
          message: "Cannot find name 'y'.",
        },
      ],
    });

    expect(finding).toEqual({
      file: "src/a.ts",
      line: 3,
      column: 7,
      endColumn: 0,
      place: "src/a.ts:3:7",
      code: "TS2304",
      severity: "error",
      message: "Cannot find name 'y'.",
    });
  });

  test("a details entry of the wrong kind is read as absent", () => {
    expect(findingsOfDetails({ diagnostics: "nope" })).toEqual([]);
    expect(findingsOfDetails({ diagnostics: [null, 7] })).toEqual([]);
    expect(findingsOfDetails({ diagnostics: [{ message: "" }] })).toEqual([]);
    expect(findingsOfDetails(undefined)).toEqual([]);
  });

  test("a finding whose file can be read stands on its line", () => {
    const marks = marksOf(
      call({
        details: {
          diagnostics: [
            {
              file: "src/a.ts",
              line: 2,
              column: 7,
              severity: "error",
              message: "Cannot find name 'y'.",
            },
          ],
        },
        readFile: () => "export const x = 1;\nconst y = x + y;",
      }),
    );

    expect(marks[0]).toMatchObject({
      source: "const y = x + y;",
      start: 6,
      length: 1,
    });
  });

  test("a finding whose file cannot be read carries no line", () => {
    const marks = marksOf(
      call({
        details: {
          diagnostics: [
            { file: "src/gone.ts", line: 4, column: 14, message: "Gone." },
          ],
        },
        readFile: () => null,
      }),
    );

    expect(marks[0]).toMatchObject({ source: "", start: 0, length: 1 });

    const blind = marksOf(
      call({
        details: { diagnostics: [{ file: "src/a.ts", line: 1, message: "x" }] },
      }),
    );
    expect(blind[0]?.source).toBe("");
  });
});

describe("what a run of findings counts", () => {
  test("each severity is counted from the checker's word, and the unstated apart", () => {
    const counts = severityCountsOf(
      findingsOfText(
        [
          "src/a.ts(1,1): error TS2304: No.",
          "src/a.ts(2,1): warning TS6133: Unused.",
          "src/a.py:1:1: F401 unused",
        ].join("\n"),
      ),
    );

    expect(counts.get("error")).toBe(1);
    expect(counts.get("warning")).toBe(1);
    expect(counts.get("")).toBe(1);
  });
});
