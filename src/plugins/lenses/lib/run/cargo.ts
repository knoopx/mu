import {
  RunWalk,
  failedCountOf,
  markRule,
  lineRule,
  setDuration,
  statedTotalOf,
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

const TARGET = /^\s*(?:Running|Compiling)\s+\S*\s*(?<path>\S+\.(?:rs|toml))/;

const RUNNING = /^running\s+\d+\s+tests?/;

const BUILD =
  /^\s*(?:Compiling|Finished|Downloading|Blocking|Updating|Adding|Removing|Checking|Building|Documenting)\b/;

const TEST_LINE =
  /^test\s+(?<name>[^\s]+)\s*\.\.\.\s(?<verdict>ok|FAILED|ignored|measured)\s*$/;

const BLOCK_HEAD = /^----\s+(?<id>[^\s].*?)\s+(?:stdout|stderr)\s+----\s*$/;

const FAILURES_RULE = /^\s*failures:\s*$/;

const FAILURE_NAME = /^\s{4}(?<name>[^\s]+)$/;

const RESULT = /^test result:\s*(?<word>\w+)\.\s*(?<body>.*)$/;

const FINISHED = /finished in\s+([\d.]+\s?\w+)/;

const VERDICT: Readonly<Record<string, TestVerdict | null>> = {
  ok: "passed",
  FAILED: "failed",
  ignored: null,
  measured: null,
};

const splitName = (name: string): { suite: string; test: string } => {
  const cut = name.lastIndexOf("::");
  return cut < 0
    ? { suite: "", test: name }
    : { suite: name.slice(0, cut), test: name.slice(cut + 2) };
};

const isBlockEnd = (line: string): boolean =>
  BLOCK_HEAD.test(line) || FAILURES_RULE.test(line) || RESULT.test(line);

interface CargoState {
  target: string;
  inList: boolean;
}

const rulesOf = (walk: RunWalk, state: CargoState): readonly LineRule[] => {
  const { tally, book } = walk;

  const groupOf = (name: string): { suite: string; test: string } =>
    state.target === "" ? splitName(name) : { suite: state.target, test: name };

  const blocks: BlockGrammar = {
    head: BLOCK_HEAD,
    ends: isBlockEnd,
    where: (id) => {
      const group = groupOf(id);
      return { find: group.test, suite: group.suite, test: group.test };
    },
  };

  const result = lineRule(RESULT, (found, { index }) => {
    const body = found.groups?.body ?? "";
    tallyPairs(body, tally);

    const parenthesised = statedTotalOf(body);
    if (parenthesised !== null)
      tally.declared = (tally.declared ?? 0) + parenthesised;

    setDuration(tally, FINISHED.exec(body)?.[1] ?? "");
    tally.suites += 1;

    if ((found.groups?.word ?? "") !== "ok" && failedCountOf(body) === 0)
      tally.suitesFailed += 1;

    walk.stated = true;
    return walk.take(index);
  });

  const block: LineRule = ({ lines, index }) => {
    const step = walk.blockAt(lines, index, blocks);
    return step >= 0 ? step : null;
  };

  const test = lineRule(TEST_LINE, (found, { index }) => {
    const status = verdictOf(found.groups?.verdict, VERDICT);
    const name = (found.groups?.name ?? "").trim();
    if (status !== null && name !== "") {
      const group = groupOf(name);
      book.name(book.suite(group.suite), group.test, status);
    }

    return walk.take(index);
  });

  const target = lineRule(TARGET, (found, { index }) => {
    state.target = (found.groups?.path ?? "").trim();
    return walk.take(index);
  });

  const failures = markRule(FAILURES_RULE, ({ index }) => {
    state.inList = true;
    return walk.take(index);
  });

  const listed: LineRule = ({ line, index }) => {
    if (!state.inList) return null;

    const found = FAILURE_NAME.exec(line);
    if (found !== null) {
      const named = book.find(splitName(found.groups?.name ?? "").test);
      if (named !== null && named.status === "passed") named.status = "failed";
      return walk.take(index);
    }

    if (line.trim() === "") return "on";

    state.inList = false;
    return null;
  };

  const beside: LineRule = ({ line, index }) => {
    if (!(RUNNING.test(line) || BUILD.test(line) || line.trim() === ""))
      return null;

    return line.trim() === "" ? "on" : walk.take(index);
  };

  return [result, block, test, target, failures, listed, beside];
};

export const cargoProvider: TestProvider = {
  id: "cargo",

  tell: /^test result:/,

  evidence: ["cargo", "nextest"],

  read(lines) {
    const walk = new RunWalk();
    walkRules(walk, lines, rulesOf(walk, { target: "", inList: false }));
    return walk.finishOf("cargo", "stated", false);
  },
};
