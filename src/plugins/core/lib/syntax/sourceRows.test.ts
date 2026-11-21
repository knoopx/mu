import { describe, expect, test } from "bun:test";

import type { DiffToken } from "adwaita-gpuix";

import {
  MAX_RUN_LINES,
  codeLineOf,
  codeLinesOf,
  sourceRunsOf,
} from "./sourceRows";
import type { ToolPaintRow } from "../ui/toolRowPaint";

const row = (extra: Partial<ToolPaintRow> & { key: string }): ToolPaintRow => ({
  primary: "x",
  secondary: "",
  badge: "",
  ...extra,
});

const token = (text: string, kind: DiffToken["kind"] = "plain"): DiffToken => ({
  text,
  kind,
});

describe("which runs are read", () => {
  test("a row that names its run and its file is read, and the answer is keyed to the row", () => {
    const runs = sourceRunsOf([
      row({
        key: "hit-1",
        file: { path: "src/a.ts", line: 12 },
        source: { lines: ["const a = 1;", "// and a comment"], at: 0 },
      }),
    ]);

    expect(runs).toHaveLength(1);
    expect(runs[0]?.key).toBe("hit-1");
    expect(runs[0]?.path).toBe("src/a.ts");
    expect(runs[0]?.at).toBe(0);
  });

  test("a row with no run, no file, or a file with no grammar is left plain", () => {
    expect(sourceRunsOf([row({ key: "plain" })])).toEqual([]);
    expect(
      sourceRunsOf([
        row({ key: "no-file", source: { lines: ["x"], at: 0 } }),
        row({
          key: "no-grammar",
          file: { path: "notes.txt" },
          source: { lines: ["x"], at: 0 },
        }),
      ]),
    ).toEqual([]);
  });

  test("a run the length of a file is not a row's context", () => {
    const lines = Array.from(
      { length: MAX_RUN_LINES + 1 },
      (_, i) => `line${String(i)}`,
    );
    expect(
      sourceRunsOf([
        row({
          key: "whole-file",
          file: { path: "src/a.ts" },
          source: { lines, at: 0 },
        }),
      ]),
    ).toEqual([]);
  });
});

describe("a line cut for painting", () => {
  test("the indentation is counted off the runs, in characters of the mono", () => {
    const line = codeLineOf([
      token("    "),
      token("color", "property"),
      token("={"),
      token("t", "constant"),
      token("}"),
      token("   "),
    ]);

    expect(line.indent).toBe(4);
    expect(line.runs.map((run) => run.text)).toEqual(["color", "={", "t", "}"]);
  });

  test("a tab costs two characters, and whitespace-only runs fall out", () => {
    const line = codeLineOf([token("\t\t"), token("name", "function")]);
    expect(line.indent).toBe(4);
    expect(line.runs).toEqual([token("name", "function")]);
  });

  test("a line that holds nothing paints nothing, and so does a line that was not read", () => {
    expect(codeLineOf(undefined)).toEqual({ runs: [], indent: 0 });
    expect(codeLineOf([])).toEqual({ runs: [], indent: 0 });
    expect(codeLineOf([token("   ")])).toEqual({ runs: [], indent: 0 });
  });

  test("the run's lead line is the one the row says it is, and the rest hang under it", () => {
    const lines = codeLinesOf(
      [[token("one")], [token("two")], [token("three")]],
      1,
    );

    expect(lines?.lead.runs.map((run) => run.text)).toEqual(["two"]);
    expect(lines?.members.map((member) => member.runs[0]?.text)).toEqual([
      "one",
      "three",
    ]);
  });

  test("nothing is answered for a run that was never read", () => {
    expect(codeLinesOf(undefined, 0)).toBeNull();
    expect(codeLinesOf([], 0)).toBeNull();

    expect(codeLinesOf([[token("only")]], 7)?.lead.runs[0]?.text).toBe("only");
  });
});
