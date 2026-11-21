import {
  RunWalk,
  isSectionBanner,
  lineRule,
  setDuration,
  tallyPairs,
  verdictOf,
  walkRules,
  type BlockGrammar,
  type LineRule,
} from "../../../core/lib/testing/read";
import type {
  TestProvider,
  TestVerdict,
} from "../../../core/lib/testing/types";

const TEST_LINE =
  /^(?<file>\S+?)::(?<test>[^\s:]+(?:::[^\s:]+)?)\s+(?<verdict>PASSED|FAILED|ERROR|SKIPPED|XFAIL|XPASS)\b/;

const PROGRESS =
  /^(?:[.sFEwxs]{3,}|\S+\s+[.sFEwxs]{3,})\s*(?:\[\s*\d+%\])?\s*$/;

const BLOCK_HEAD = /^\s*_{4,}\s+(?<id>.+?)\s+_{4,}\s*$/;

const SESSION =
  /^\s*(platform |cachedir:|rootdir:|plugins:|collected |collecting |test session starts|configfile:|testpaths:|inifile:)/;

const SHORT_FAILURE =
  /^(?<word>FAILED|ERROR)\s+(?<id>\S+?)(?:::\S+)?\s*-\s*(?<message>.*)$/;

const SUMMARY = /^=+\s*(?<body>.*?)\s*=+\s*$/;
const SUMMARY_IN = /\bin\s+(?<duration>[\d.]+m?s)\b/;

const SUMMARY_TOTAL = /(\d+)\s+(?:tests?|passed|failed)/;

const VERDICT: Readonly<Record<string, TestVerdict | null>> = {
  PASSED: "passed",
  FAILED: "failed",
  ERROR: "failed",
  SKIPPED: null,
  XFAIL: null,
  XPASS: "passed",
};

const isRule = (line: string): boolean =>
  /^\s*[=_]{4,}\s*$/.test(line) || isSectionBanner(line);

const isSummary = (line: string): boolean =>
  SUMMARY.test(line) && SUMMARY_IN.test(line);

const isBlockEnd = (line: string): boolean =>
  isRule(line) ||
  BLOCK_HEAD.test(line) ||
  TEST_LINE.test(line) ||
  isSummary(line);

const BLOCKS: BlockGrammar = {
  head: BLOCK_HEAD,
  ends: isBlockEnd,
  where: (id) => ({ find: id, suite: id.split("::")[0] ?? "", test: id }),
};

const rulesOf = (walk: RunWalk): readonly LineRule[] => {
  const { tally, book } = walk;

  const summary: LineRule = ({ line, index }) => {
    const found = SUMMARY.exec(line);
    if (found === null || !SUMMARY_IN.test(line)) return null;

    const body = found.groups?.body ?? "";
    tallyPairs(body, tally);

    const total = Number(SUMMARY_TOTAL.exec(body)?.[1] ?? "");
    if (
      Number.isFinite(total) &&
      total > tally.passed + tally.failed + tally.skipped
    )
      tally.declared = total;

    setDuration(tally, SUMMARY_IN.exec(body)?.groups?.duration ?? "");
    walk.stated = true;
    return walk.take(index, "stop");
  };

  const test = lineRule(TEST_LINE, (found, { index }) => {
    const status = verdictOf(found.groups?.verdict, VERDICT);
    const suite = book.suite(found.groups?.file ?? "");
    if (status !== null)
      book.name(
        suite,
        (found.groups?.test ?? "").replace(/::/g, " › "),
        status,
      );

    tally.suites = Math.max(tally.suites, book.all.length);
    return walk.take(index);
  });

  const block: LineRule = ({ lines, index }) => {
    const step = walk.blockAt(lines, index, BLOCKS);
    return step >= 0 ? step : null;
  };

  const shortFailure = lineRule(SHORT_FAILURE, (found, { index }) => {
    const leaf = (found.groups?.id ?? "").split("::").pop() ?? "";
    const named = book.find(leaf);
    if (named !== null && named.error === "")
      named.error = (found.groups?.message ?? "").trim();

    return walk.take(index);
  });

  const beside: LineRule = ({ line, index }) => {
    if (
      line.trim() !== "" &&
      !(SESSION.test(line) || isRule(line) || PROGRESS.test(line))
    )
      return null;

    return line.trim() === "" ? "on" : walk.take(index);
  };

  return [summary, test, block, shortFailure, beside];
};

export const pytestProvider: TestProvider = {
  id: "pytest",

  tell: /(?:^=+ .+ =+$|\S+::\S+\s+(?:PASSED|FAILED|ERROR))/,

  evidence: ["pytest", "py.test"],

  read(lines) {
    const walk = new RunWalk();
    walkRules(walk, lines, rulesOf(walk));
    return walk.finishOf("pytest", "stated", false);
  },
};
