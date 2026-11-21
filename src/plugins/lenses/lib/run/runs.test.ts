import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../../../core/lib/lenses/command";
import { lensOf } from "../../../core/lib/testing/providers";
import { unownedTestProviders } from "./runs";
import type { LensInput, LensTestBlock } from "../../../core/lib/lenses/types";

const runLens = lensOf(() => unownedTestProviders);

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const blockOf = (command: string, text: string): LensTestBlock => {
  const block = runLens.read(input(command, text))?.blocks[0];
  if (block === undefined || block.kind !== "tests")
    throw new Error("expected a tests block");
  return block;
};

const CARGO = [
  "test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s",
  "test result: FAILED. 7 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 11.01s",
  "test weather::parse ... ok",
  "test weather::broken ... FAILED",
].join("\n");

const GO = [
  "ok  \texample/cart\t0.412s",
  "=== RUN   TestCharge",
  "    charge_test.go:44: expected 3 tokens, got 2",
  "--- FAIL: TestCharge (0.02s)",
  "FAIL\texample/pay\t0.021s",
  "FAIL",
].join("\n");

const PYTEST = [
  "test_cart.py::t0 PASSED   [ 50%]",
  "test_cart.py::t1 FAILED   [ 50%]",
  "========================= 1 failed, 1 passed in 0.20s =========================",
].join("\n");

describe("a test run in a runner nobody owns", () => {
  test("cargo's figures are its own, and its binaries are its files", () => {
    const cargo = runLens.read(input("cargo nextest", CARGO));
    expect(cargo?.caption).toContain("8 tests");
    expect(cargo?.caption).toContain("1 failed");
    expect(cargo?.caption).toContain("2 files");
    expect(cargo?.tone).toBe("bad");

    const block = blockOf("cargo nextest", CARGO);
    expect(
      block.suites[0]?.tests.find((test) => test.status === "failed")?.name,
    ).toBe("broken");
  });

  test("go's packages are files, and a failure keeps the text under it", () => {
    const read = runLens.read(input("go test ./...", GO));

    expect(read?.caption).toContain("1 test");
    expect(read?.caption).toContain("1 failed");
    expect(read?.caption).toContain("2 files");
    expect(read?.tone).toBe("bad");

    const broken = blockOf("go test ./...", GO).suites.find(
      (suite) => suite.failed > 0,
    );
    expect(broken?.tests[0]?.name).toBe("TestCharge");
    expect(broken?.tests[0]?.error).toContain("expected 3 tokens, got 2");
  });

  test("a file keeps every name it printed, in the order it printed them", () => {
    const names = Array.from(
      { length: 20 },
      (_, at) =>
        `test_cart.py::t${String(at).padStart(2, "0")} ${at === 3 ? "FAILED" : "PASSED"}   [ 20%]`,
    ).join("\n");
    const block = blockOf(
      "pytest -v",
      [
        names,
        "========================= 1 failed, 19 passed in 0.20s =========================",
      ].join("\n"),
    );

    expect(block.suites[0]?.tests).toHaveLength(20);
    expect(block.suites[0]?.tests[0]?.status).toBe("passed");
    expect(block.suites[0]?.tests[3]?.status).toBe("failed");
    expect(
      block.suites[0]?.tests.filter((test) => test.status === "failed"),
    ).toHaveLength(1);
  });

  test("a run that stated its totals says how long they took", () => {
    const read = runLens.read(input("pytest -v", PYTEST));
    expect(read?.caption).toContain("2 tests");
    expect(read?.caption).toContain("1 failed");
  });

  test("the engine's offset scan finds the tally below a page of test names", () => {
    const names = Array.from(
      { length: 30 },
      (_, at) =>
        `test_cart.py::t${String(at).padStart(2, "0")} PASSED   [ 20%]`,
    ).join("\n");
    const text = `${names}\n\n========================== 30 passed in 1.20s ==========================`;
    expect(runLens.match(input("pytest -v", text))).toBeGreaterThan(0.5);
  });

  test("an answer this lens does not own is left as text", () => {
    const vitest = [
      " Test Files  1 failed | 1 passed (2)",
      "      Tests  1 failed | 4 passed (5)",
      "   Duration  1.05s",
    ].join("\n");
    expect(runLens.match(input("vitest run", vitest))).toBe(0);

    expect(
      runLens.match(
        input(
          "tail engine.log",
          "basalt serve: prompt 39600 tokens\nbasalt serve: decode",
        ),
      ),
    ).toBe(0);
    expect(runLens.match(input("ls", "src\npackage.json\nREADME.md"))).toBe(0);
  });
});
