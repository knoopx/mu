import { numOf } from "../../../core/lib/lenses/text";
import {
  RunWalk,
  durationRule,
  filesRule,
  inSummary,
  namePartsOf,
  pairsRule,
  readSummary,
  statedTotalOf,
  testsRule,
  type BlockAddress,
  type BlockGrammar,
  type SummaryRule,
  type TotalOf,
} from "../../../core/lib/testing/read";
import type {
  TestProvider,
  TestVerdict,
} from "../../../core/lib/testing/types";

const SUITE_LINE =
  /^\s*(?<verdict>PASS|FAIL)\s+(?<file>\S.*?\.\w+)(?:\s+\(~?\d+(?:\.\d+)?\s?(?:ms|s|s)\))?\s*$/;

const TEST_LINE =
  /^\s*(?<mark>[✓✕√☐⊘])\s+(?<name>[^\s].*?)(?:\s*\([\d.]+\s?(?:ms|s)\))?\s*$/;

const MARK: Readonly<Record<string, TestVerdict | null>> = {
  "✓": "passed",
  "√": "passed",
  "✕": "failed",
};

const BLOCK_HEAD = /^\s*\u25cf\s+(?<id>[^\s].*)$/;

const CHATTER = /^(Ran \d+ tests|console\.(log|warn|error))/;

const totalOf: TotalOf = (body) => numOf(/(\d+)\s+total/.exec(body)?.[1] ?? "");

const suitesTotalOf: TotalOf = (body) => statedTotalOf(body) ?? totalOf(body);

const SUMMARY: readonly SummaryRule[] = [
  filesRule(/^Test Suites:\s*(?<body>.+)$/, suitesTotalOf),
  testsRule(/^Tests:\s*(?<body>.+)$/, totalOf),
  pairsRule(/^Snapshots:\s*(?<body>.+)$/),
  durationRule(/^Time:\s*(?<body>\S+)/),
];

const isBlockEnd = (line: string): boolean =>
  BLOCK_HEAD.test(line) ||
  SUITE_LINE.test(line) ||
  TEST_LINE.test(line) ||
  inSummary(line, SUMMARY);

const addressOf = (id: string): BlockAddress => {
  const parts = namePartsOf(id, /\s*\u203a\s*/);
  return {
    find: parts.length > 1 ? (parts[parts.length - 1] ?? "") : id,
    suite: null,
    test: parts.join(" › "),
  };
};

const BLOCKS: BlockGrammar = {
  head: BLOCK_HEAD,
  ends: isBlockEnd,
  where: addressOf,
};

export const jestProvider: TestProvider = {
  id: "jest",

  tell: /^(?:Tests:\s+\d|\s*\u25cf\s)/,

  evidence: ["jest"],

  read(lines) {
    const walk = new RunWalk();
    const { tally, book } = walk;

    walk.over(lines, (line, index) => {
      if (inSummary(line, SUMMARY)) {
        readSummary(line, SUMMARY, tally);
        walk.stated = true;
        return walk.take(index);
      }

      const suite = SUITE_LINE.exec(line);
      if (suite !== null) {
        book.suite(suite.groups?.file ?? "");
        return walk.take(index);
      }

      if (walk.nameStep(line, index, TEST_LINE, MARK)) return "on";

      const step = walk.blockAt(lines, index, BLOCKS);
      if (step >= 0) return step;

      if (line.trim() === "" || CHATTER.test(line)) return "on";

      return "stop";
    });

    return walk.finishOf("jest", "stated");
  },
};
