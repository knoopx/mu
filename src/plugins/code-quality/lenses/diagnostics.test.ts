import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../../core/lib/lenses/command";
import { diagnosticsLens } from "./diagnostics";
import type { LensInput } from "../../core/lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const TSC = [
  "components/symbols/overlay.ts(16,8): error TS7006: Parameter 'tui' implicitly has an 'any' type.",
  "components/symbols/overlay.ts(16,13): error TS7006: Parameter 'theme' implicitly has an 'any' type.",
  "components/symbols/types.ts(2,48): error TS2307: Cannot find module '../symbol-references/types' or its corresponding type declarations.",
].join("\n");

const LINT = [
  "src/a.py:1:1: F401 `os` imported but unused",
  "src/b.py:12:5: E501 line too long (102 > 88 characters)",
].join("\n");

const RUSTC = [
  "error[E0308]: mismatched types",
  "   --> src/weather.rs:680:53",
  "    |",
  '680 |         assert_eq!(civil_epoch("2026-11-11T23:15"), 1763046900.0);',
  "    |                                                     ^^^^^^^^^^^^ expected `Option<f64>`, found floating-point number",
  "    |",
  "    = note: expected enum `Option<f64>`",
  "               found type `{float}`",
  "help: try wrapping the expression in `Some`",
  "    |",
  '680 |         assert_eq!(civil_epoch("2026-11-11T23:15"), Some(1763046900.0));',
].join("\n");

describe("findings", () => {
  test("a TypeScript error states its sentence, its place and its severity", () => {
    const read = diagnosticsLens.read(input("bunx tsc --noEmit", TSC));
    const block = read?.blocks[0];

    expect(block?.kind).toBe("rows");
    if (block?.kind !== "rows") return;
    expect(block.rows).toHaveLength(3);

    expect(block.rows[0]?.id).toBeUndefined();
    expect(block.rows[0]?.primary).toBe(
      "Parameter 'tui' implicitly has an 'any' type.",
    );
    expect(block.rows[0]?.secondary).toBe("components/symbols/overlay.ts:16:8");
    expect(block.rows[0]?.badge).toBe("error");
    expect(read?.consumed).toBe(3);
  });

  test("the caption counts by severity, which is the figure a check is asked for", () => {
    expect(diagnosticsLens.read(input("tsc", TSC))?.caption).toBe(
      "3 errors · 2 files",
    );
  });

  test("a finding whose checker wrote no severity wears no badge and no ink", () => {
    const read = diagnosticsLens.read(input("ruff check src", LINT));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.id).toBeUndefined();
    expect(block.rows[0]?.badge).toBe("");
    expect(block.rows[0]?.tone).toBeUndefined();
    expect(read?.caption).toBe("2 findings · 2 files");
    expect(read?.tone).toBeUndefined();
  });

  test("a checker that named its severities has them counted, each in its own words", () => {
    const read = diagnosticsLens.read(input("bunx tsc --noEmit", TSC));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.badge).toBe("error");
    expect(block.rows[0]?.tone).toBe("bad");
    expect(read?.tone).toBe("bad");
  });

  test("a Rust block keeps its finding and its help, and says what it folded", () => {
    const read = diagnosticsLens.read(input("cargo tests", RUSTC));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows).toHaveLength(1);
    expect(block.rows[0]?.id).toBeUndefined();
    expect(block.rows[0]?.secondary).toBe("src/weather.rs:680:53");
    expect(block.rows[0]?.members).toEqual([
      "help: try wrapping the expression in `Some`",
    ]);

    expect(read?.folded).toBeGreaterThan(5);
    expect(read?.caption).toContain("folded");
    expect(read?.consumed).toBe(11);
  });

  test("a finding carries the file it points at, in every dialect that names one", () => {
    const ts = diagnosticsLens.read(input("bunx tsc --noEmit", TSC));
    const tsBlock = ts?.blocks[0];
    if (tsBlock?.kind !== "rows") throw new Error("expected rows");
    expect(tsBlock.rows[0]?.file).toEqual({
      path: "components/symbols/overlay.ts",
      line: 16,
    });

    const rust = diagnosticsLens.read(input("cargo tests", RUSTC));
    const rustBlock = rust?.blocks[0];
    if (rustBlock?.kind !== "rows") throw new Error("expected rows");
    expect(rustBlock.rows[0]?.file).toEqual({
      path: "src/weather.rs",
      line: 680,
    });
  });

  test("a block that never printed a place names no file", () => {
    const orphan = [
      "error: could not compile due to 1 previous error",
      "    |",
      "help: no source file was named for this one",
    ].join("\n");
    const read = diagnosticsLens.read(input("rustc src/main.rs", orphan));
    const block = read?.blocks[0];
    if (block === undefined || block.kind !== "rows")
      throw new Error("expected rows");

    expect(block.rows[0]?.file).toEqual({ path: "", line: 0 });
  });

  test("a compiler that was named is believed more than a file that merely has colons", () => {
    const sure = diagnosticsLens.match(input("bunx tsc --noEmit", TSC));
    const bare = diagnosticsLens.match(input("cat build.log", TSC));
    expect(sure).toBeGreaterThan(bare);
    expect(bare).toBeLessThan(0.9);
  });

  test("prose with colons in it is not a finding", () => {
    expect(
      diagnosticsLens.match(
        input("cat notes.txt", "note: remember to buy milk\nand bread"),
      ),
    ).toBe(0);
  });
});
