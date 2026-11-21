import {
  RunWalk,
  durationRule,
  filesRule,
  inSummary,
  isSectionBanner,
  isSectionRule,
  namePartsOf,
  pairsRule,
  readSummary,
  statedTotalOf,
  testsRule,
  type BlockAddress,
  type BlockGrammar,
  type SummaryRule,
} from "../../../core/lib/testing/read";
import type {
  TestProvider,
  TestVerdict,
} from "../../../core/lib/testing/types";

const RUN_HEAD = /^\s{0,4}RUN\s{1,}\S+/;

const FILE_LINE =
  /^\s*(?<mark>[✓✔❯×✕✗↓·])\s+(?<file>\S.*?\.\w+)\s+\((?<count>\d+)\s+tests?(?:\s*\|\s*(?<failed>\d+)\s+failed)?\)/;

const TEST_LINE = /^\s*(?<mark>[✓✔×✕✗])\s+(?<name>[^\s].*)$/;

const QUIET_TEST = /^\s*[↓·]\s+[^\s].*$/;

const FAIL_HEAD = /^\s*(?:FAIL|ERROR)\s{1,2}(?<id>.+?)(?:\s*\[[^\]]*\])?\s*$/;

const SUMMARY: readonly SummaryRule[] = [
  filesRule(/^\s{0,8}Test Files\s{2,}(?<body>.+)$/, statedTotalOf),
  testsRule(/^\s{0,8}Tests\s{2,}(?<body>.+)$/, statedTotalOf),
  pairsRule(/^\s{0,8}Snapshots\s{2,}(?<body>.+)$/),
  durationRule(/^\s{0,8}Duration\s{2,}(?<body>\S+)/),
  { line: /^\s{0,8}Start at\s{2,}\S+/, read: () => {} },
];

const isBlockEnd = (line: string): boolean =>
  FILE_LINE.test(line) ||
  TEST_LINE.test(line) ||
  FAIL_HEAD.test(line) ||
  isSectionBanner(line) ||
  isSectionRule(line) ||
  inSummary(line, SUMMARY);

const isSectionPadding = (line: string): boolean =>
  line.trim() === "" || QUIET_TEST.test(line) || RUN_HEAD.test(line);

const addressOf = (id: string): BlockAddress => {
  const parts = namePartsOf(id, /\s*(?:>|›)\s*/);
  if (parts.length < 2) return { find: id, suite: null, test: "" };
  return {
    find: parts[parts.length - 1] ?? "",
    suite: parts[0] ?? "",
    test: parts.slice(1).join(" › "),
  };
};

const MARK: Readonly<Record<string, TestVerdict | null>> = {
  "✓": "passed",
  "✔": "passed",
  "×": "failed",
  "✕": "failed",
  "✗": "failed",
};

const BLOCKS: BlockGrammar = {
  head: FAIL_HEAD,
  ends: isBlockEnd,
  where: addressOf,
  skips: isSectionPadding,
};

export const vitestProvider: TestProvider = {
  id: "vitest",

  tell: /^\s{0,8}(?:Test Files|Tests)\s{2,}\S/,

  evidence: ["vitest"],

  read(lines) {
    const walk = new RunWalk();
    const { tally, book } = walk;

    walk.over(lines, (line, index) => {
      const file = FILE_LINE.exec(line);
      if (file !== null) {
        const suite = book.suite(file.groups?.file ?? "");

        const total = Number(file.groups?.count ?? "0");
        if (Number.isFinite(total) && total > suite.total) suite.total = total;
        return "on";
      }

      if (walk.nameStep(line, index, TEST_LINE, MARK)) return "on";

      if (isSectionPadding(line)) return "on";

      if (inSummary(line, SUMMARY)) {
        readSummary(line, SUMMARY, tally);
        walk.stated = true;

        const next = inSummary(lines[index + 1] ?? "", SUMMARY) ? "on" : "stop";
        return walk.take(index, next);
      }

      if (isSectionBanner(line) || isSectionRule(line)) return "on";

      const step = walk.blockAt(lines, index, BLOCKS, false);
      if (step >= 0) return step;

      return "stop";
    });

    return walk.finishOf("vitest", "consumed");
  },
};
