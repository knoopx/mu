import type { TranscriptItem } from "../../../core/lib/agent/transcriptState";
import {
  answer,
  ran,
  usage,
  userTurn,
} from "../../../../../test/fixtures/turn";

const PATH = "src/plugins/figures/lib/params.ts";

const PATCH = [
  "@@ -1,3 +1,3 @@",
  " export const PLOT_STEPS = 6;",
  "-export const CHART_PAD = 12;",
  "+export const CHART_PAD = 16;",
].join("\n");

export const TYPESCRIPT_ITEMS: TranscriptItem[] = [
  userTurn(
    "u-write-checked",
    "the chart padding is too tight against the axis — widen it and tell me if that breaks anything",
    0,
  ),
  ran(
    "c-write-checked",
    "edit",
    {
      path: PATH,
      edits: [
        {
          oldText: "export const CHART_PAD = 12;",
          newText: "export const CHART_PAD = 16;",
        },
      ],
    },
    `Successfully replaced 1 block(s) in ${PATH}.`,
    40_000,
    {
      details: {
        patch: PATCH,
        diagnostics: [
          {
            file: PATH,
            line: 2,
            column: 14,
            endColumn: 23,
            place: "CHART_PAD",
            code: "TS2305",
            severity: "error",
            message:
              "Module '\"../lib/plot\"' has no exported member 'CHART_PAD'.",
          },
        ],
      },
    },
  ),
  {
    ...answer(
      "a-write-checked",
      "The padding is 16 now. The check flagged one thing: `plot.ts` still imports `CHART_PAD` from `params.ts` by that name, and that file no longer exports it — rename the import where the plot reads it, or keep the old name and add the wide one beside it.",
    ),
    usage: usage(6_940, 420, 0, 1, 2),
  },
];
