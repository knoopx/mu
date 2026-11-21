import type { TranscriptItem } from "../../../core/lib/agent/transcriptState";
import { BASH_COMMAND } from "../../../core/lib/lenses/budgets";
import {
  answer,
  ran,
  usage,
  userTurn,
} from "../../../../../test/fixtures/turn";

const TSC_COMMAND = "bunx tsc --noEmit 2>&1 | head -20";

const TSC_OUTPUT = [
  "src/plugins/lenses/lib/engine.ts(188,41): error TS2345: Argument of type 'Lens' is not assignable to parameter of type 'Candidate'.",
  "src/plugins/lenses/lib/engine.ts(190,24): error TS18047: 'best' is possibly 'null'.",
  "src/plugins/lenses/lib/lenses/tests.ts(96,5): error TS2322: Type 'string' is not assignable to type 'LensId'.",
].join("\n");

const TESTS_COMMAND = "bun vitest run 2>&1 | tail -40";

const TESTS_OUTPUT = [
  " RUN  v4.1.11 /home/dana/work/mu",
  "",
  " \u276f src/plugins/lenses/lib/engine.test.ts (14 tests | 2 failed) 412ms",
  "     \u00d7 reads the surest candidate below a page of noise 388ms",
  "     \u00d7 keeps the harness note off the lines a lens reads 12ms",
  " \u2713 src/plugins/lenses/lib/lenses/tests.test.ts (11 tests) 96ms",
  " \u2713 src/plugins/lenses/lib/segment.test.ts (7 tests) 31ms",
  " \u2713 src/plugins/lenses/lib/command.test.ts (5 tests) 18ms",
  "",
  "\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af Failed Tests 2 \u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af\u23af",
  "",
  " FAIL  src/plugins/lenses/lib/engine.test.ts \u203a reads the surest candidate below a page of noise",
  "AssertionError: expected 0 to be 3 // Object.is equality",
  "",
  "- Expected  3",
  "+ Received  0",
  "",
  " \u276f bestReading src/plugins/lenses/lib/engine.ts:188:41",
  "    186|   const segment = splitAtMarkers(text);",
  "    187|   for (const candidate of table) {",
  "    188|     const found = bestReading(segment, index, shape, command);",
  "       |                                         ^",
  "",
  " Test Files  1 failed | 3 passed (4)",
  "      Tests  2 failed | 35 passed (37)",
  "   Start at  07:41:02",
  "   Duration  4.21s (transform 1.92s, setup 0ms, import 2.44s, tests 557ms)",
].join("\n");

const HITS_COMMAND = "rg -n 'bestReading' src/plugins/lenses";

const HITS_OUTPUT = [
  "src/plugins/lenses/lib/engine.ts:120: function bestReading(",
  "src/plugins/lenses/lib/engine.ts:188:   const found = bestReading(segment, index, shape, command);",
  "src/plugins/lenses/lib/engine.ts:214:   const found = bestReading(segment, index, shape, command);",
].join("\n");

const LOG_COMMAND = "jj log -r 'ancestors(@, 4)'";

const LOG_OUTPUT = [
  "@  4fa9c1de dana@example.com 2026-11-15 07:38:12 7f3c2a91",
  "│  fix(lenses): keep the harness note off the lines a lens reads",
  "○  3b71f0aa dana@example.com 2026-11-15 07:11:44 a2c9d104",
  "│  feat(lenses): read a command's answer into rows",
  "○  3c84698a dana@example.com 2026-11-15 06:02:19 xsxlrnrq",
  "│  feat: add board pane views, calendar plugin and duckdb pane",
].join("\n");

const DIST_COMMAND = "ls -la dist/";

const DIST_OUTPUT = [
  "total 28",
  "drwxr-xr-x 1 dana users    22 nov 15 07:39 .",
  "drwxr-xr-x 1 dana users    34 nov 15 07:39 ..",
  "-rwxr-xr-x 1 dana users 18464 nov 15 07:39 mu",
  "-rw-r--r-- 1 dana users  9216 nov 15 07:39 mu.debug",
].join("\n");

export const COMMAND_LENSES_ITEMS: TranscriptItem[] = [
  userTurn(
    "u-red-release",
    "the release build has been red since this morning — what is actually broken, and how much of it is ours?",
    0,
  ),
  ran("call-lens-tsc", BASH_COMMAND, { command: TSC_COMMAND }, TSC_OUTPUT, 60_000),
  ran(
    "call-lens-tests",
    BASH_COMMAND,
    { command: TESTS_COMMAND },
    TESTS_OUTPUT,
    120_000,
  ),
  ran(
    "call-lens-hits",
    BASH_COMMAND,
    { command: HITS_COMMAND },
    HITS_OUTPUT,
    180_000,
  ),
  {
    ...answer(
      "a-red-release",
      [
        "Three findings, all in the new lenses plugin, and they are ours: an argument passed where the candidate type was wanted, a nullable read without a guard, and a lens id typed as a bare string.",
        "",
        "Two tests fail out of 37 over 4 files — both in the engine's own suite, which is a small enough blast radius to fix before anything else, and the run took four seconds, so it is worth running again after.",
      ].join("\n"),
      {
        reasoning:
          "The compiler's output is four lines per finding; the run says which files it opened and what broke in one of them. Neither needs scrolling past to answer 'how much is broken', which is the only thing the question asks.",
      },
    ),
    usage: usage(21_400, 1_180, 0.04, 3, 5),
  },
  userTurn(
    "u-what-moved",
    "what moved under it, then — and is the built binary actually there?",
    6,
  ),
  ran(
    "call-lens-log",
    BASH_COMMAND,
    { command: LOG_COMMAND },
    LOG_OUTPUT,
    420_000,
  ),
  ran(
    "call-lens-dist",
    BASH_COMMAND,
    { command: DIST_COMMAND },
    DIST_OUTPUT,
    480_000,
  ),
  {
    ...answer(
      "a-what-moved",
      [
        "Three changes since the pane work landed, the newest two mine, so the break came with the plugin rather than with the window.",
        "",
        "And yes — `dist/mu` is there, 18 KB of it, from 07:39, which is after the first of those two changes: the build did run, it only reported the type errors.",
      ].join("\n"),
      {
        reasoning:
          "A history graph is not a table, and pretending it is one would lose the shape that says which change is the working copy. The listing is the opposite case: nine columns of mode and owner, where only the name, the size and the date are the answer.",
      },
    ),
    usage: usage(24_900, 940, 0.03, 8, 9),
  },
];
