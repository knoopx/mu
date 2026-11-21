import { describe, expect, test } from "bun:test";

import { pytestProvider } from "./pytest";

const RUN = [
  "============================= test session starts ==============================",
  "platform linux -- Python 3.14.10, pytest-9.1.1, pluggy-1.7.0 -- /nix/store/python3.14",
  "cachedir: .pytest_cache",
  "rootdir: /tmp/pydemo",
  "plugins: cov-7.1.0",
  "collecting ... collected 4 items",
  "",
  "test_cart.py::test_totals PASSED                                         [ 25%]",
  "test_cart.py::test_coupon PASSED                                         [ 50%]",
  "test_payment.py::test_charge PASSED                                      [ 75%]",
  "test_payment.py::test_retry FAILED                                       [100%]",
  "",
  "=================================== FAILURES ===================================",
  "__________________________________ test_retry __________________________________",
  "",
  "    def test_retry():",
  "        charge()",
  '>       assert attempts == 5, "expected 2 charge attempts"',
  "E       AssertionError: expected 2 charge attempts",
  "E       assert 2 == 5",
  "",
  "test_payment.py:12: AssertionError",
  "=========================== short test summary info ============================",
  "FAILED test_payment.py::test_retry - AssertionError: expected 2 charge attempts",
  "========================= 1 failed, 3 passed in 0.02s ==========================",
].join("\n");

const lines = (text: string): string[] => text.split("\n");

describe("pytest's run", () => {
  test("the `file::test` lines open the files and name the tests", () => {
    const read = pytestProvider.read(lines(RUN));
    expect(read).not.toBeNull();
    expect(read?.suites.map((suite) => suite.name)).toEqual([
      "test_cart.py",
      "test_payment.py",
    ]);
    expect(read?.suites[1]?.tests.map((test) => test.status)).toEqual([
      "passed",
      "failed",
    ]);
  });

  test("the text under the underscore rule is the failure's own", () => {
    const failed = pytestProvider.read(lines(RUN))?.suites[1]?.tests[1];
    expect(failed?.name).toBe("test_retry");
    expect(failed?.error).toContain("assert attempts == 5");
    expect(failed?.error).toContain(
      "AssertionError: expected 2 charge attempts",
    );
    expect(failed?.error).toContain("test_payment.py:12: AssertionError");
  });

  test("the run's sentence gives the figures and the duration", () => {
    const read = pytestProvider.read(lines(RUN));
    expect(read?.tally.failed).toBe(1);
    expect(read?.tally.passed).toBe(3);
    expect(read?.tally.duration).toBe("0.02s");
    expect(read?.tally.suites).toBe(2);
  });

  test("the reading stops at the run's own sentence", () => {
    const read = pytestProvider.read(lines(RUN));
    const all = lines(RUN);
    expect(all.slice(read?.consumed ?? 0).join("\n")).toBe("");
    expect(read?.consumed).toBe(all.length);
  });

  test("a run without -v is still a tally, with nothing to open", () => {
    const read = pytestProvider.read(
      lines(
        [
          "collected 9 items",
          "",
          "test_cart.py ....F                                             [ 55%]",
          "",
          "========================= 1 failed, 8 passed in 0.31s ==========================",
        ].join("\n"),
      ),
    );
    expect(read?.tally.failed).toBe(1);
    expect(read?.suites).toHaveLength(0);
  });
});
