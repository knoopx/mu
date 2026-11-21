import { counted, partsLine } from "../agent/toolText";
import { commandWordsOf } from "../lenses/command";
import type { Lens, LensInput } from "../lenses/types";
import type { TestProvider, TestRun } from "./types";

const MIN_TEST_SHARE = 0.6;

export function runOf(
  providers: readonly TestProvider[],
  lines: readonly string[],
): TestRun | null {
  for (const provider of providers) {
    if (!lines.some((line) => provider.tell.test(line))) continue;
    const read = provider.read(lines);
    if (read !== null) return read;
  }
  return null;
}

const evidenceOf = (providers: readonly TestProvider[]): string[] => [
  ...new Set(providers.flatMap((provider) => [...provider.evidence])),
];

const runsTests = (input: LensInput, evidence: readonly string[]): boolean =>
  commandWordsOf(input.shape).some(
    (word) =>
      evidence.includes(word) ||
      evidence.includes((word.split(" ").pop() ?? "").toLowerCase()),
  );

const reportable = (read: TestRun): boolean =>
  read.stated || read.suites.some((suite) => suite.tests.length > 0);

const totalOf = (read: TestRun): number =>
  read.tally.declared ??
  read.tally.passed + read.tally.failed + read.tally.skipped;

const captionOf = (read: TestRun): string => {
  if (!read.stated) return "";

  const { tally } = read;
  const total = totalOf(read);

  const state =
    tally.failed > 0
      ? `${String(tally.failed)} failed`
      : tally.suitesFailed > 0
        ? `${counted(tally.suitesFailed, "file")} failed`
        : total === 0
          ? ""
          : tally.skipped > 0
            ? ""
            : "all passed";

  return partsLine(
    total === 0 ? "" : counted(total, "test"),
    state,

    tally.skipped === 0 ? "" : `${String(tally.skipped)} skipped`,
    tally.suites === 0 ? "" : counted(tally.suites, "file"),
    tally.duration,
  );
};

export const lensOf = (source: () => readonly TestProvider[]): Lens => ({
  id: "tests",
  name: "test run",

  rank: 50,

  match(input) {
    const providers = source();
    const read = runOf(providers, input.lines);
    if (read === null || !reportable(read)) return 0;

    const considered = input.lines.filter((line) => line.trim() !== "").length;
    const share = considered === 0 ? 0 : read.consumed / considered;
    if (share < MIN_TEST_SHARE) return 0;

    const base = 0.55 + Math.min(0.25, share * 0.3);
    return runsTests(input, evidenceOf(providers))
      ? Math.min(0.95, base + 0.2)
      : base;
  },

  read(input) {
    const read = runOf(source(), input.lines);
    if (read === null) return null;

    const total = totalOf(read);
    if (total === 0 && read.suites.length === 0) return null;

    const failed =
      read.tally.failed > 0 ||
      read.tally.suitesFailed > 0 ||
      read.suites.some((suite) =>
        suite.tests.some((test) => test.status === "failed"),
      );

    return {
      caption: captionOf(read),
      blocks:
        read.suites.length === 0
          ? []
          : [{ kind: "tests", suites: read.suites }],
      consumed: read.consumed,
      tone: failed ? "bad" : "ok",
    };
  },
});
