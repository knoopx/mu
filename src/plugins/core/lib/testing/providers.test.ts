import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../lenses/command";
import { lensOf } from "./providers";
import type { LensInput } from "../lenses/types";
import type { RunTally, TestProvider, TestRun } from "./types";

const tallyOf = (over: Partial<RunTally> = {}): RunTally => ({
  passed: 0,
  failed: 0,
  skipped: 0,
  suites: 0,
  duration: "",
  suitesFailed: 0,
  declared: null,
  ...over,
});

const ALPHA = (over: Partial<TestRun> = {}): TestRun => ({
  id: "alpha",
  tally: tallyOf({ passed: 3, failed: 1, suites: 1, duration: "0.40s" }),
  suites: [
    {
      name: "checkout.test.ts",
      total: 4,
      failed: 1,
      tests: [
        { name: "charges the card", status: "failed", error: "expected 2" },
      ],
    },
  ],
  consumed: 4,
  stated: true,
  ...over,
});

const alpha: TestProvider = {
  id: "alpha",
  tell: /^ALPHA RESULT/,
  evidence: ["alpha"],
  read: (lines) =>
    lines.some((line) => alpha.tell.test(line)) ? ALPHA() : null,
};

const beta: TestProvider = {
  id: "beta",
  tell: /^BETA RUN/,
  evidence: ["beta", "bt"],
  read: (lines) =>
    lines.some((line) => beta.tell.test(line))
      ? {
          ...ALPHA({ id: "beta" }),
          tally: tallyOf({ passed: 2, suites: 1, declared: 2 }),
          suites: [],
        }
      : null,
};

const lens = lensOf(() => [alpha, beta]);

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const ALPHA_RUN = [
  "ALPHA RESULT",
  "checkout.test.ts 4 1",
  "charges the card",
  "done",
].join("\n");

describe("which reading the table uses", () => {
  test("the line only one runner writes picks it", async () => {
    const read = await lens.read(input("alpha run", ALPHA_RUN));

    expect(read?.caption).toContain("4 tests");
  });

  test("the other runner's line picks the other reading", async () => {
    const read = await lens.read(input("beta run", "BETA RUN\nbeta said 2\n"));

    expect(read?.caption).toContain("2 tests");
  });

  test("an answer no runner writes is left as text", async () => {
    expect(lens.match(input("cat notes.txt", "notes for the meeting"))).toBe(0);
    expect(lens.match(input("alpha run", "no runner spoke here"))).toBe(0);
    expect(await lens.read(input("cat notes.txt", "notes"))).toBeNull();
  });

  test("a run that covers a small part of a long answer is not claimed", () => {
    const padding = Array.from(
      { length: 36 },
      (_, index) => `line ${String(index)}`,
    ).join("\n");

    expect(lens.match(input("alpha run", `${padding}\n${ALPHA_RUN}`))).toBe(0);
  });
});

describe("how sure the reading is", () => {
  test("a command that names the runner is read more surely", () => {
    const named = lens.match(input("alpha run", ALPHA_RUN));
    const unwrapped = lens.match(input("cat result.txt", ALPHA_RUN));

    expect(named).toBeGreaterThan(unwrapped);
    expect(named).toBeGreaterThan(0.7);
  });

  test("a wrapped command is still read", () => {
    expect(lens.match(input("pnpm test", ALPHA_RUN))).toBeGreaterThan(0);
  });
});

describe("what the row states", () => {
  test("the runner's figures, in its own words", async () => {
    const read = await lens.read(input("alpha run", ALPHA_RUN));

    expect(read?.caption).toContain("4 tests");
    expect(read?.caption).toContain("1 failed");
    expect(read?.caption).toContain("1 file");
    expect(read?.caption).toContain("0.40s");
  });

  test("a run that named tests without stating totals states no figures", async () => {
    const nameOnly = lensOf(() => [
      {
        ...alpha,
        read: () => ALPHA({ stated: false, tally: tallyOf() }),
      },
    ]);

    const read = await nameOnly.read(input("alpha run", ALPHA_RUN));

    expect(read?.caption).toBe("");
    expect(read?.blocks).toHaveLength(1);
  });

  test("the run's tone is the run's state", async () => {
    const failed = await lens.read(input("alpha run", ALPHA_RUN));
    const clean = lensOf(() => [
      {
        ...alpha,
        read: () =>
          ALPHA({
            tally: tallyOf({ passed: 4, suites: 1, duration: "0.40s" }),
            suites: [
              {
                name: "checkout.test.ts",
                total: 4,
                failed: 0,
                tests: [
                  { name: "charges the card", status: "passed", error: "" },
                ],
              },
            ],
          }),
      },
    ]);
    const passed = await clean.read(input("alpha run", ALPHA_RUN));

    expect(failed?.tone).toBe("bad");
    expect(passed?.tone).toBe("ok");
  });

  test("a run whose only failure is a file that broke states a failed run", async () => {
    const broken = lensOf(() => [
      {
        ...alpha,
        read: () =>
          ALPHA({
            tally: tallyOf({
              passed: 2,
              suites: 2,
              suitesFailed: 1,
              duration: "1.00s",
            }),
            suites: [],
          }),
      },
    ]);

    const read = await broken.read(input("alpha run", ALPHA_RUN));

    expect(read?.caption).toContain("1 file failed");
    expect(read?.tone).toBe("bad");
  });
});
