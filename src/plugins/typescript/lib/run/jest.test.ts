import { describe, expect, test } from "bun:test";

import { jestProvider } from "./jest";

const RUN = [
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
  "Snapshots:   0 total",
  "Time:        1.234 s",
  "Ran all test suites.",
].join("\n");

const VERBOSE = [
  "PASS  src/cart.test.ts",
  "  \u2713 cart \u203a applies a coupon (3 ms)",
  "  \u2713 cart \u203a totals (1 ms)",
  "",
  "Test Suites: 1 passed, 1 total",
  "Tests:       2 passed, 2 total",
  "Time:        0.812 s",
].join("\n");

const PENDING = [
  "PASS  src/cart.test.ts",
  "  \u2713 cart \u203a applies a coupon (3 ms)",
  "  \u2610 cart \u203a retries the gateway",
  "  \u2298 cart \u203a totals on a sale",
  "",
  "Test Suites: 1 passed, 1 total",
  "Tests:       1 passed, 2 pending, 3 total",
  "Time:        0.812 s",
].join("\n");

const lines = (text: string): string[] => text.split("\n");

describe("jest's run", () => {
  test("the verdict lines open the files", () => {
    const read = jestProvider.read(lines(RUN));
    expect(read?.suites.map((suite) => suite.name)).toEqual([
      "src/cart.test.ts",
      "src/payment.test.ts",
    ]);
  });

  test("a `●` block names the test it failed and carries its text", () => {
    const broken = jestProvider.read(lines(RUN))?.suites[1];
    expect(broken?.tests).toHaveLength(1);
    expect(broken?.tests[0]?.name).toBe(
      "payment \u203a retries a declined card",
    );
    expect(broken?.tests[0]?.status).toBe("failed");
    expect(broken?.tests[0]?.error).toContain("Expected: 3");
    expect(broken?.tests[0]?.error).toContain("src/payment.test.ts:19:22");
  });

  test("`--verbose` names the passing tests too", () => {
    const read = jestProvider.read(lines(VERBOSE));
    expect(read?.suites[0]?.tests.map((test) => test.status)).toEqual([
      "passed",
      "passed",
    ]);
    expect(read?.suites[0]?.total).toBe(2);
  });

  test("a test the runner never ran is named by no verdict", () => {
    const read = jestProvider.read(lines(PENDING));

    expect(read?.suites[0]?.tests.map((test) => test.name)).toEqual([
      "cart \u203a applies a coupon",
    ]);
    expect(read?.suites[0]?.failed).toBe(0);
  });

  test("the totals are jest's `N total`, not its columns added up", () => {
    const read = jestProvider.read(lines(RUN));
    expect(read?.tally.declared).toBe(4);
    expect(read?.tally.failed).toBe(1);
    expect(read?.tally.passed).toBe(3);
    expect(read?.tally.suites).toBe(2);
    expect(read?.tally.suitesFailed).toBe(1);
    expect(read?.tally.duration).toBe("1.234");
  });

  test("the reading stops at jest's summary", () => {
    const read = jestProvider.read(lines(RUN));
    expect(all(read)).toBe("Time:        1.234 s");
  });

  test("an answer that is not a jest run is not read as one", () => {
    expect(
      jestProvider.read(lines("Tests: are in the folder\nkeep them there")),
    ).toBeNull();
  });
});

function all(read: { consumed: number } | null): string {
  const source = RUN.split("\n");
  return source[((read?.consumed ?? 0) || 1) - 1] ?? "";
}
