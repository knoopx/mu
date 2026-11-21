import { describe, expect, test } from "bun:test";

import { goProvider } from "./goTest";

const RUN = [
  "=== RUN   TestCharge",
  "    charge_test.go:19: attempts = 1, want 2",
  "--- FAIL: TestCharge (0.00s)",
  "=== RUN   TestCard",
  "--- PASS: TestCard (0.01s)",
  "FAIL",
  "FAIL\texample/pay\t0.412s",
  "ok  \texample/cart\t0.201s",
].join("\n");

const PACKAGES_ONLY = [
  "ok  \texample/cart\t0.201s",
  "FAIL\texample/pay\t0.500s",
  "FAIL",
].join("\n");

const lines = (text: string): string[] => text.split("\n");

describe("go's run", () => {
  test("the package line opens the file, and the tests printed above it belong to it", () => {
    const read = goProvider.read(lines(RUN));
    expect(read?.suites[0]?.name).toBe("example/pay");
    expect(
      read?.suites[0]?.tests.map((test) => [test.name, test.status]),
    ).toEqual([
      ["TestCharge", "failed"],
      ["TestCard", "passed"],
    ]);
  });

  test("the test's own log is the failure's text", () => {
    const broken = goProvider.read(lines(RUN))?.suites[0]?.tests[0];
    expect(broken?.error).toContain("charge_test.go:19: attempts = 1, want 2");
  });

  test("a run without -v states files, and no test failed by name", () => {
    const read = goProvider.read(lines(PACKAGES_ONLY));
    expect(read?.tally.suites).toBe(2);
    expect(read?.tally.suitesFailed).toBe(1);
    expect(read?.suites.flatMap((suite) => suite.tests)).toHaveLength(0);
  });

  test("an answer that is not a go run is not read as one", () => {
    expect(goProvider.read(lines("ok\nI agree\n"))).toBeNull();
  });
});
