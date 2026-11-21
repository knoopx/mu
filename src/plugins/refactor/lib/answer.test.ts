import { describe, expect, test } from "bun:test";

import {
  dropImportsAnswerOf,
  extractAnswerOf,
  fixImportsAnswerOf,
  renameAnswerOf,
} from "./answer";
import type {
  DropImportsDetails,
  ExtractDetails,
  FixImportsDetails,
  RefactorFigures,
  RenameDetails,
} from "../types";

const figures = (over: Partial<RefactorFigures> = {}): RefactorFigures => ({
  status: "written",
  error: "",

  paths: ["src/a.ts", "src/b.ts"],
  files: 2,
  sites: 5,

  rows: [
    { file: "src/a.ts", sites: 3, note: "the definition and two reads" },
    { file: "src/b.ts", sites: 2, note: "imports the name" },
  ],
  notes: [{ file: "src/c.ts", at: 4, why: "declares its own `build`" }],
  skipped: [
    { file: "tools/build.py", why: "no grammar for this language yet" },
  ],

  scanned: 12,
  omitted: 0,
  truncated: false,

  elapsed_ms: 30,

  ...over,
});

const renamed = (over: Partial<RenameDetails> = {}): RenameDetails => ({
  ...figures(),
  name: "build",
  to: "assemble",
  declared_in: "src/a.ts",
  declared_at: 3,
  declared_kind: "function",
  scope: "",
  members: false,
  preview: false,
  ...over,
});

describe("the answer a rewrite gives", () => {
  test("a rename names the new name, the files, and what was left alone", () => {
    const text = renameAnswerOf(renamed());

    expect(text).toContain("`build` is `assemble` now, in 2 files");
    expect(text).toContain("- src/a.ts — the definition and two reads (3)");
    expect(text).toContain("left alone, and why:");
    expect(text).toContain("src/c.ts:4 — declares its own `build`");
    expect(text).toContain("files this call could not read:");
    expect(text).toContain("tools/build.py");
  });

  test("a rename that named its scope says where it stopped", () => {
    expect(renameAnswerOf(renamed({ scope: "src/lib" }))).toContain(
      "— src/lib",
    );
  });

  test("a preview promises the rewrite instead of reporting it", () => {
    const text = renameAnswerOf(renamed({ status: "preview", preview: true }));

    expect(text).toContain("`build` would become `assemble` in 2 files");
    expect(text).toContain("Nothing was written: this was a look-ahead");
  });

  test("members say what had no type check behind them", () => {
    expect(renameAnswerOf(renamed({ members: true }))).toContain(
      "no type check behind them",
    );
  });

  test("a rename that held every spelling back says so", () => {
    const text = renameAnswerOf(
      renamed({ status: "nothing", files: 0, sites: 0, rows: [], paths: [] }),
    );

    expect(text).toContain("every spelling was held back");
    expect(text).toContain("left alone, and why:");
  });

  test("a refusal is the reason, and the places that made it a refusal", () => {
    const text = renameAnswerOf(
      renamed({
        status: "refused",
        error: "`build` is declared 2 times",
        files: 0,
        sites: 0,
        rows: [],
        paths: [],
      }),
    );

    expect(text.startsWith("Not done: `build` is declared 2 times")).toBe(true);
    expect(text).toContain("where it stands:");
  });

  test("an extract names the file it made and what came with the definition", () => {
    const figure: ExtractDetails = {
      ...figures({ rows: [{ file: "src/lib/build.ts", sites: 1, note: "" }] }),
      name: "build",
      declared_in: "src/lib/tool.ts",
      declared_at: 5,
      declared_kind: "function",
      into: "src/lib/build.ts",
      carries: ["helper", "join"],
      members: false,
      preview: false,
    };

    const text = extractAnswerOf(figure);

    expect(text).toContain(
      "`build` moved out of src/lib/tool.ts into src/lib/build.ts",
    );
    expect(text).toContain("`helper`, `join` came with it");
  });

  test("a sweep with nothing to drop says what it checked", () => {
    const figure: DropImportsDetails = {
      ...figures({
        files: 0,
        sites: 0,
        rows: [],
        paths: [],
        notes: [],
        skipped: [],
      }),
      scope: "",
      bindings: 0,
      preview: false,
    };

    const text = dropImportsAnswerOf(figure);

    expect(text).toContain("spelled again in its own file");
    expect(text).toContain("never touched");
  });

  test("a sweep of imports counts the paths it pointed", () => {
    const figure: FixImportsDetails = {
      ...figures(),
      scope: "",
      specifiers: 2,
      preview: false,
    };

    const text = fixImportsAnswerOf(figure);

    expect(text).toContain(
      "2 paths now point at the file that carries the name",
    );
    expect(text).toContain("left alone, and why:");
  });
});
