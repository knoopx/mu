import {
  RunWalk,
  errorTextOf,
  lineRule,
  verdictOf,
  walkRules,
  type LineRule,
} from "../../../core/lib/testing/read";
import type {
  TestProvider,
  TestVerdict,
} from "../../../core/lib/testing/types";
import { MAX_ERROR_LINES } from "../../../core/lib/lenses/budgets";

const PACKAGE =
  /^(?<word>ok|FAIL)\s*\t(?<pkg>[^\t\n]+?)(?:\t(?<duration>[\d.]+)s)?(?:\tcoverage:.*)?\s*$/;

const TEST_LINE =
  /^\s*--- (?<verdict>FAIL|PASS|SKIP):\s+(?<name>[^\s(]+)\s*(?:\((?<duration>[\d.]+)s\))?\s*$/;

const RUN_LINE = /^=== RUN\s+(?<name>\S+)/;

const BARE = /^(FAIL|PASS)\s*$/;

const INDENT = /^\s{4,}\S/;

const VERDICT: Readonly<Record<string, TestVerdict | null>> = {
  FAIL: "failed",
  PASS: "passed",
  SKIP: null,
};

interface GoState {
  pending: { name: string; status: TestVerdict; error: string }[];
  held: string[];
}

const rulesOf = (walk: RunWalk, state: GoState): readonly LineRule[] => {
  const { tally, book } = walk;

  const flush = (pkg: string): void => {
    const suite = book.suite(pkg);
    for (const test of state.pending) {
      book.name(suite, test.name, test.status, test.error);
      if (test.status === "failed") tally.failed += 1;
      else tally.passed += 1;
    }
    state.pending.length = 0;
    state.held = [];
  };

  const pkg = lineRule(PACKAGE, (found, { index }) => {
    const name = (found.groups?.pkg ?? "").trim();
    const failed = (found.groups?.word ?? "") === "FAIL";
    flush(name);

    if (tally.duration === "")
      tally.duration = (found.groups?.duration ?? "").trim();
    tally.suites += 1;

    if (failed && book.suite(name).failed === 0) tally.suitesFailed += 1;
    walk.stated = true;
    return walk.take(index);
  });

  const test = lineRule(TEST_LINE, (found, { index }) => {
    const status = verdictOf(found.groups?.verdict, VERDICT);
    if (status !== null)
      state.pending.push({
        name: (found.groups?.name ?? "").trim(),
        status,
        error:
          status === "failed" ? errorTextOf(state.held, MAX_ERROR_LINES) : "",
      });

    state.held = [];
    return walk.take(index);
  });

  const beside: LineRule = ({ line, index }) => {
    if (!(RUN_LINE.test(line) || BARE.test(line) || line.trim() === ""))
      return null;

    state.held = [];
    return line.trim() === "" ? "on" : walk.take(index);
  };

  const held: LineRule = ({ line }) => {
    if (!INDENT.test(line)) return null;

    state.held.push(line);
    return "on";
  };

  return [pkg, test, beside, held];
};

export const goProvider: TestProvider = {
  id: "go",

  tell: /^(?:ok|FAIL)\s*\t/,

  evidence: ["go"],

  read(lines) {
    const walk = new RunWalk();
    const state: GoState = { pending: [], held: [] };
    walkRules(walk, lines, rulesOf(walk, state));
    return walk.finishOf("go", "stated", false);
  },
};
