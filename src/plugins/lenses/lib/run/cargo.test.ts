import { describe, expect, test } from "bun:test";

import { cargoProvider } from "./cargo";

const RUN = [
  "   Compiling demo v0.1.0 (/tmp/rustdemo)",
  "    Finished test [unoptimized + debuginfo] target(s) in 0.31s",
  "     Running unittests src/lib.rs (target/debug/deps/demo-9a1c2b)",
  "",
  "running 3 tests",
  "test weather::parse ... ok",
  "test weather::retry ... FAILED",
  "test cart::totals ... ok",
  "",
  "failures:",
  "",
  "---- weather::retry stdout ----",
  "thread 'weather::retry' panicked at src/weather.rs:19:9:",
  "assertion `left == right` failed",
  "  left: 1",
  " right: 2",
  "note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace",
  "",
  "failures:",
  "",
  "    weather::retry",
  "",
  "test result: FAILED. 2 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s",
  "",
  "error: test failed, to rerun pass `--lib`",
].join("\n");

const PER_BINARY = [
  "test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s",
  "test result: FAILED. 7 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 11.01s",
  "test weather::parse ... ok",
  "test weather::broken ... FAILED",
].join("\n");

const lines = (text: string): string[] => text.split("\n");

describe("cargo's run", () => {
  test("the binary being run opens the file, and the test lines name the tests", () => {
    const read = cargoProvider.read(lines(RUN));
    expect(read).not.toBeNull();
    expect(read?.suites[0]?.name).toBe("src/lib.rs");

    expect(read?.suites[0]?.tests.map((test) => test.name)).toEqual([
      "weather::parse",
      "weather::retry",
      "cart::totals",
    ]);
  });

  test("the panic block is the failure's own text", () => {
    const broken = cargoProvider.read(lines(RUN))?.suites[0]?.tests[1];
    expect(broken?.name).toBe("weather::retry");
    expect(broken?.status).toBe("failed");
    expect(broken?.error).toContain("assertion `left == right` failed");
    expect(broken?.error).toContain("src/weather.rs:19:9");
  });

  test("the sentence per binary is the tally", () => {
    const read = cargoProvider.read(lines(RUN));
    expect(read?.tally.passed).toBe(2);
    expect(read?.tally.failed).toBe(1);
    expect(read?.tally.suites).toBe(1);
    expect(read?.tally.duration).toBe("0.00s");
  });

  test("a run whose results come before its names still counts both", () => {
    const read = cargoProvider.read(lines(PER_BINARY));
    expect(read?.tally.passed).toBe(7);
    expect(read?.tally.failed).toBe(1);
    expect(read?.tally.suites).toBe(2);

    expect(read?.suites.map((suite) => suite.name)).toEqual(["weather"]);
    expect(
      read?.suites.flatMap((suite) => suite.tests.map((test) => test.name)),
    ).toEqual(["parse", "broken"]);
  });

  test("a binary that states a failure and names no test is a failed file", () => {
    const read = cargoProvider.read(
      lines(
        [
          "     Running tests/cli.rs (target/debug/deps/cli-1)",
          "running 0 tests",
          "test result: FAILED. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s",
        ].join("\n"),
      ),
    );
    expect(read?.tally.suitesFailed).toBe(1);
  });

  test("the reading stops at cargo's own sentence", () => {
    const read = cargoProvider.read(lines(RUN));
    const all = lines(RUN);
    expect(all.slice(read?.consumed ?? 0).join("\n")).toContain(
      "error: test failed",
    );
  });
});
