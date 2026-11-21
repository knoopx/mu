import { describe, expect, test } from "bun:test";

import { vitestProvider } from "./vitest";

const RUN = [
  " RUN  v4.1.11 /home/knoopx/.pi/agent/extensions/ide",
  "",
  " ✓ src/lib/gpuix-libs.test.ts (11 tests) 33ms",
  " ❯ test/pi-theme.test.ts (2 tests | 1 failed) 548ms",
  "     × builds the custom shiki theme from the active pi theme json 547ms",
  "",
  "⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯",
  "",
  " FAIL  test/pi-theme.test.ts > pi shiki theme > builds the custom shiki theme from the active pi theme json",
  "Error: Expected 2 charge attempts, received 1",
  "",
  "  at Object.<anonymous> (src/payment.test.ts:58:22)",
  "",
  "⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯",
  "",
  " Test Files  1 failed | 25 passed (26)",
  "      Tests  1 failed | 469 passed (470)",
  "   Start at  13:28:06",
  "   Duration  2.06s (transform 10.97s, setup 0ms, import 20.15s, tests 6.53s)",
  "",
  'error: "vitest" exited with code 1',
].join("\n");

const SUMMARY_ONLY = [
  " Test Files  2 failed | 23 passed (25)",
  "      Tests  9 failed | 199 passed (208)",
  "   Start at  07:41:02",
  "   Duration  18.4s (transform 41.2s, setup 0ms, import 62.9s, tests 9.1s)",
].join("\n");

const lines = (text: string): string[] => text.split("\n");

describe("vitest's run", () => {
  test("the file lines open the files, and the failing one names its test", () => {
    const read = vitestProvider.read(lines(RUN));
    expect(read).not.toBeNull();
    expect(read?.suites).toHaveLength(2);

    const broken = read?.suites[1];
    expect(broken?.name).toBe("test/pi-theme.test.ts");

    expect(broken?.total).toBe(2);
    expect(broken?.failed).toBe(1);
    expect(broken?.tests).toHaveLength(1);
    expect(broken?.tests[0]?.name).toBe(
      "builds the custom shiki theme from the active pi theme json",
    );
    expect(broken?.tests[0]?.status).toBe("failed");
  });

  test("the failure section puts its text back on the test that failed", () => {
    const test0 = vitestProvider.read(lines(RUN))?.suites[1]?.tests[0];
    expect(test0?.error).toContain("Expected 2 charge attempts, received 1");
    expect(test0?.error).toContain("src/payment.test.ts:58:22");
  });

  test("the tally is vitest's own, not the columns added up", () => {
    const read = vitestProvider.read(lines(RUN));
    expect(read?.tally.declared).toBe(470);
    expect(read?.tally.failed).toBe(1);
    expect(read?.tally.passed).toBe(469);
    expect(read?.tally.suites).toBe(26);
    expect(read?.tally.suitesFailed).toBe(1);
    expect(read?.tally.duration).toBe("2.06s");
  });

  test("the reading stops at the summary and leaves the shell's own line out", () => {
    const read = vitestProvider.read(lines(RUN));
    const all = lines(RUN);
    expect(all[(read?.consumed ?? 0) - 1]).toContain("Duration");

    expect(all.slice(read?.consumed ?? 0).join("\n")).toContain(
      "exited with code 1",
    );
  });

  test("a run cut to its summary still reads, with no files to open", () => {
    const read = vitestProvider.read(lines(SUMMARY_ONLY));
    expect(read?.suites).toHaveLength(0);
    expect(read?.tally.declared).toBe(208);
    expect(read?.tally.suites).toBe(25);
    expect(read?.consumed).toBe(lines(SUMMARY_ONLY).length);
  });

  test("a file that failed to load is a failed file, not a clean run", () => {
    const read = vitestProvider.read(
      lines(
        [
          " ❯ src/broken.test.ts (0 test)",
          "",
          "⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯",
          "",
          " FAIL  src/broken.test.ts [ src/broken.test.ts ]",
          'Error: Failed to resolve import "./gone"',
          "",
          " Test Files  1 failed (1)",
          "      Tests  no tests",
          "   Duration  412ms",
        ].join("\n"),
      ),
    );
    expect(read?.tally.suitesFailed).toBe(1);
    expect(read?.suites[0]?.name).toBe("src/broken.test.ts");
  });

  test("a run of text that is not vitest is not read as one", () => {
    expect(
      vitestProvider.read(lines("Tests  are in the src folder")),
    ).toBeNull();
    expect(vitestProvider.read(lines("hello\nworld"))).toBeNull();
  });
});
