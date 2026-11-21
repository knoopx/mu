import {
  RunWalk,
  errorTextOf,
  markRule,
  lineRule,
  verdictOf,
  walkRules,
  type LineRule,
} from "../../../core/lib/testing/read";
import type {
  RunTally,
  TestProvider,
  TestVerdict,
} from "../../../core/lib/testing/types";
import { MAX_ERROR_LINES } from "../../../core/lib/lenses/budgets";

const BANNER = /^bun test v\S+/;

const FILE_HEAD = /^(?<file>\S+\.(?:ts|tsx|js|jsx|mjs|cjs)):\s*$/;

const TEST_LINE =
  /^\((?<verdict>pass|fail|error|skipped)\)\s+(?<name>[^\s].*?)\s*(?:\[[\d.]+\s?(?:ms|s)\])?\s*$/;

const TALLY =
  /^\s{1,4}(?<count>\d+)\s+(?<word>pass|fails?|errors?|cancelled|skipped|todo|filtered)\b/;
const EXPECT_CALLS = /^\s{1,4}\d+\s+expect\(\)\s+calls?/;
const RAN =
  /^Ran\s+(?<count>\d+)\s+tests?\s+across\s+(?<files>\d+)\s+files?\.?\s*(?:\[([^\]]*)\])?/;

const SECTION =
  /^\s*\d+\s+(?:(?:tests?|files?)\s+(?:failed|error|todo|skipped|pass|fail)|errors?)\s*:\s*$/;

const CRASH = /^#\s+Unhandled error between tests\s*$/;

const FAILURE_HEAD = /^\s*(?:error:|fail:|→|[A-Z][A-Za-z]*Error\b)/;

const BLOCK =
  /^(?:\s*\d+\s*\||\s*\^+\s*$|\s*(?:error|fail):|\s*→|\s*[A-Z][A-Za-z]*Error\b|\s*(?:Expected|Received)\b|\s*[-+]\s|\s*at\s|\s*\S[^:\n]*?:\d+(?::\d+)?\)?\s*$)/;

const VERDICT: Readonly<Record<string, TestVerdict | null>> = {
  pass: "passed",
  fail: "failed",
  error: "failed",
  skipped: null,
};

const tallyAdd = (tally: RunTally, word: string, count: number): void => {
  if (word.startsWith("fail")) tally.failed += count;
  else if (word === "pass") tally.passed += count;
  else if (word.startsWith("error")) tally.suitesFailed += count;
  else tally.skipped += count;
};

const frameText = (held: readonly string[]): readonly string[] => {
  const at = held.findIndex((line) => FAILURE_HEAD.test(line));
  return at < 0 ? held : held.slice(at);
};

interface BunState {
  held: string[];
  named: number;
  open: boolean;
  inList: boolean;
}

const rulesOf = (walk: RunWalk, state: BunState): readonly LineRule[] => {
  const { tally, book } = walk;

  const file = lineRule(FILE_HEAD, (found, { index }) => {
    book.suite(found.groups?.file ?? "");
    state.held = [];
    state.open = true;
    state.inList = false;
    return walk.take(index);
  });

  const test = lineRule(TEST_LINE, (found, { index }) => {
    const status = verdictOf(found.groups?.verdict, VERDICT);
    const name = (found.groups?.name ?? "").trim();
    const already =
      state.inList && status === "failed" && book.find(name) !== null;

    if (status !== null && name !== "" && !already) {
      book.name(
        book.current(),
        name,
        status,
        status === "failed"
          ? errorTextOf(frameText(state.held), MAX_ERROR_LINES)
          : "",
      );
      state.named += 1;
    }

    state.open = true;
    state.held = [];
    return walk.take(index);
  });

  const figures = lineRule(TALLY, (found, { index }) => {
    const count = Number(found.groups?.count ?? "0");
    if (!Number.isFinite(count)) return "on";

    tallyAdd(tally, found.groups?.word ?? "", count);
    walk.stated = true;
    return walk.take(index);
  });

  const ran: LineRule = ({ line, index }) => {
    const found = RAN.exec(line.trim());
    if (found === null) return null;

    const count = Number(found.groups?.count ?? "0");
    const files = Number(found.groups?.files ?? "0");

    if (Number.isFinite(count) && count > 0) tally.declared = count;
    if (Number.isFinite(files)) tally.suites = files;
    if (tally.duration === "") tally.duration = (found[3] ?? "").trim();

    walk.stated = true;
    return walk.take(index, "stop");
  };

  const calls = markRule(EXPECT_CALLS, ({ index }) => walk.take(index));

  const section = markRule(SECTION, ({ index }) => {
    state.inList = true;
    state.held = [];
    state.open = true;
    return walk.take(index);
  });

  const crash = markRule(CRASH, ({ index }) => {
    state.open = true;
    state.held = [];
    return walk.take(index);
  });

  const banner = markRule(BANNER, () => {
    state.open = true;
    state.held = [];
    return "on";
  });

  const frame: LineRule = ({ line }) => {
    if (!state.open && !BLOCK.test(line)) return null;

    state.open = true;
    state.held.push(line);
    return "on";
  };

  return [file, test, figures, ran, calls, section, crash, banner, frame];
};

export const bunProvider: TestProvider = {
  id: "bun",

  tell: /^(?:Ran \d+ tests? across|\s{1,4}\d+ (?:pass|fail)\b|\((?:pass|fail)\))/,

  evidence: ["bun"],

  read(lines) {
    const walk = new RunWalk();
    const state: BunState = { held: [], named: 0, open: false, inList: false };

    walkRules(walk, lines, rulesOf(walk, state));

    if (!walk.stated && state.named === 0) return null;
    if (state.named === 0 && walk.tally.declared === null) return null;
    return walk.readOf("bun");
  },
};
