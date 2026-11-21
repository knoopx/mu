import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../../../core/lib/lenses/command";
import { lensOf } from "../../../core/lib/testing/providers";
import { jsTestProviders } from "./runs";
import type { LensInput, LensTestBlock } from "../../../core/lib/lenses/types";

const jsRunLens = lensOf(() => jsTestProviders);

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const blockOf = (command: string, text: string): LensTestBlock => {
  const block = jsRunLens.read(input(command, text))?.blocks[0];
  if (block === undefined || block.kind !== "tests")
    throw new Error("expected a tests block");
  return block;
};

const SUMMARY = [
  " Test Files  18 failed | 7 passed (25)",
  "      Tests  64 failed | 144 passed (208)",
  "   Start at  11:53:54",
  "   Duration  2.66s (transform 9.11s, setup 0ms, import 6.34s, tests 394ms)",
].join("\n");

const RUN = [
  " RUN  v4.1.11 /home/knoopx/checkout",
  "",
  " \u2713 src/cart.test.ts (3 tests) 12ms",
  " \u276f src/payment.test.ts (2 tests | 1 failed) 548ms",
  "     \u00d7 retries a declined card 547ms",
  "",
  "\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af Failed Tests 1 \u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af",
  "",
  " FAIL  src/payment.test.ts \u203a charge \u203a retries a declined card",
  "Error: Expected 2 charge attempts, received 1",
  "",
  "  at Object.<anonymous> (src/payment.test.ts:58:22)",
  "",
  "\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af[1/1]\u23af",
  "",
  " Test Files  1 failed | 1 passed (2)",
  "      Tests  1 failed | 4 passed (5)",
  "   Duration  1.05s",
].join("\n");

const BUN = [
  " 35 pass",
  " 0 fail",
  " 157 expect() calls",
  "Ran 35 tests across 4 files. [45.00ms]",
].join("\n");

const JEST = [
  "PASS  src/cart.test.ts",
  "FAIL  src/payment.test.ts",
  "  \u25cf payment \u203a retries a declined card",
  "",
  "    expect(received).toBe(expected) // Object.is equality",
  "",
  "    Expected: 3",
  "    Received: 2",
  "",
  "      at Object.<anonymous> (src/payment.test.ts:19:22)",
  "",
  "Test Suites: 1 failed, 1 passed, 2 total",
  "Tests:       1 failed, 3 passed, 4 total",
  "Time:        1.234 s",
].join("\n");

describe("a JavaScript test run", () => {
  test("vitest's figures are its own, not its columns added up", () => {
    const read = jsRunLens.read(
      input("bun vitest run 2>&1 | tail -4", SUMMARY),
    );

    expect(read?.caption).toContain("208 tests");
    expect(read?.caption).toContain("64 failed");
    expect(read?.caption).toContain("25 files");
    expect(read?.caption).toContain("2.66s");
    expect(read?.caption).not.toContain("82 failed");
  });

  test("a run that printed no names is the tally alone, with nothing to open", () => {
    const read = jsRunLens.read(
      input("bun vitest run 2>&1 | tail -4", SUMMARY),
    );
    expect(read?.blocks).toHaveLength(0);
    expect(read?.tone).toBe("bad");
  });

  test("a run that printed its files opens them, and the failure keeps its text", () => {
    const block = blockOf("bun vitest run", RUN);

    expect(block.suites.map((suite) => suite.name)).toEqual([
      "src/cart.test.ts",
      "src/payment.test.ts",
    ]);

    const broken = block.suites[1];

    expect(broken.total).toBe(2);
    expect(broken.tests).toHaveLength(1);
    expect(broken.tests[0]?.name).toBe("retries a declined card");
    expect(broken.tests[0]?.error).toContain(
      "Expected 2 charge attempts, received 1",
    );
    expect(broken.tests[0]?.error).toContain("src/payment.test.ts:58:22");
  });

  test("a failing file is not pulled in front of one that passed", () => {
    const block = blockOf("bun vitest run", RUN);
    expect(block.suites[0]?.name).toBe("src/cart.test.ts");
    expect(block.suites[1]?.failed).toBe(1);
  });

  test("jest's block names its test and its `N total` is the figure", () => {
    const read = jsRunLens.read(input("jest", JEST));
    expect(read?.caption).toContain("4 tests");
    expect(read?.caption).toContain("1 failed");
    expect(read?.caption).toContain("2 files");
    expect(jsRunLens.read(input("jest", JEST))?.tone).toBe("bad");

    const broken = blockOf("jest", JEST).suites[1];
    expect(broken.tests[0]?.name).toBe(
      "payment \u203a retries a declined card",
    );
    expect(broken.tests[0]?.error).toContain("Expected: 3");
  });

  test("Bun's tally reads the same way, and a clean one says so", () => {
    const read = jsRunLens.read(input("bun tests", BUN));
    expect(read?.caption).toContain("35 tests");
    expect(read?.tone).toBe("ok");
    expect(read?.caption).toContain("all passed");
  });

  test("a run that left tests unruned states them, and says nothing about them passing", () => {
    const read = jsRunLens.read(
      input(
        "vitest run",
        [
          " Test Files  1 passed (1)",
          "      Tests  2 passed | 2 skipped (4)",
          "   Duration  1.02s",
        ].join("\n"),
      ),
    );

    expect(read?.caption).toBe("4 tests · 2 skipped · 1 file · 1.02s");
    expect(read?.caption).not.toContain("all passed");
  });

  test("a file that failed without naming a test still reads as a bad run", () => {
    const read = jsRunLens.read(
      input(
        "bun vitest run",
        [
          " \u276f src/broken.test.ts (0 test)",
          " FAIL  src/broken.test.ts [ src/broken.test.ts ]",
          'Error: Failed to resolve import "./gone"',
          " Test Files  1 failed (1)",
          "      Tests  no tests",
          "   Duration  412ms",
        ].join("\n"),
      ),
    );
    expect(read?.tone).toBe("bad");
    expect(read?.caption).toContain("1 file failed");
  });

  test("a run wider than the row lists every file, in the order the run ran them", () => {
    const files = Array.from(
      { length: 16 },
      (_, at) => ` \u2713 src/file${String(at)}.test.ts (2 tests) 4ms`,
    ).join("\n");
    const wide = [
      files,
      " \u276f src/broken.test.ts (2 tests | 1 failed) 9ms",
      "     \u00d7 the one that broke 8ms",
      " Test Files  1 failed | 16 passed (17)",
      "      Tests  1 failed | 33 passed (34)",
      "   Duration  3.10s",
    ].join("\n");
    const block = blockOf("bun vitest run", wide);

    expect(block.suites).toHaveLength(17);
    expect(block.suites[0]?.name).toBe("src/file0.test.ts");
    expect(block.suites[16]?.name).toBe("src/broken.test.ts");

    const read = jsRunLens.read(input("bun vitest run", wide));
    expect(read?.caption).toContain("34 tests · 1 failed · 17 files · 3.10s");
    expect(read?.caption).not.toContain("not listed");
  });

  test("a run whose summary was cut away opens its names and states no figures", () => {
    const cut = [
      '256 |     expect(screen.says("table · 3 rows · 11 columns")).toBe(true);',
      "                                                             ^",
      "error: expect(received).toBe(expected)",
      "",
      "Expected: true",
      "Received: false",
      "",
      "      at <anonymous> (/home/knoopx/Projects/gpuix-apps/mu/test/ui/lensRows.test.tsx:260:56)",
      "(fail) a call a lens read > a table keeps its columns aligned [80.13ms]",
      "--",
      "311 |     expect(",
      '312 |       screen.says("ps aux · table · 40 rows · 6 columns"),',
      "313 |     ).toBe(true);",
      "            ^",
      "error: expect(received).toBe(expected)",
      "",
      "Expected: true",
      "Received: false",
      "      at <anonymous> (/home/knoopx/Projects/gpuix-apps/mu/test/ui/lensRows.test.tsx:313:7)",
      "(fail) a call a lens read > a table longer than the grid says how much fell off [119.52ms]",
    ].join("\n");

    const command =
      'bun test test/ui/lensRows.test.tsx 2>&1 | grep -B12 "^(fail)"';
    const read = jsRunLens.read(input(command, cut));
    expect(read?.caption).toBe("");
    expect(read?.tone).toBe("bad");
    const block = blockOf(command, cut);
    expect(block.suites[0]?.tests.map((test) => test.name)).toEqual([
      "a call a lens read > a table keeps its columns aligned",
      "a call a lens read > a table longer than the grid says how much fell off",
    ]);
  });

  test("the engine's offset scan finds the tally below a page of test names", () => {
    const text = `${Array.from({ length: 8 }, (_, at) => `\u00b7 test number ${String(at)}`).join("\n")}\n\n${SUMMARY}`;
    expect(jsRunLens.match(input("bun vitest run", text))).toBeGreaterThan(0.5);
  });

  test("an answer this lens does not own is left as text", () => {
    const pytest = [
      "test_cart.py::t0 PASSED   [ 50%]",
      "test_cart.py::t1 FAILED   [ 50%]",
      "========================= 1 failed, 1 passed in 0.20s =========================",
    ].join("\n");
    expect(jsRunLens.match(input("pytest", pytest))).toBe(0);

    expect(
      jsRunLens.match(
        input(
          "tail engine.log",
          "basalt serve: prompt 39600 tokens\nbasalt serve: decode",
        ),
      ),
    ).toBe(0);
    expect(jsRunLens.match(input("ls", "src\npackage.json\nREADME.md"))).toBe(
      0,
    );
  });
});
