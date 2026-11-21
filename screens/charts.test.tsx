import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { join } from "node:path";
import { T } from "adwaita-gpuix";
import { CHART_ITEM, RUN_ITEM } from "../test/fixtures/chart";
import { answer, ran, usage, userTurn } from "../test/fixtures/turn";

screenTest(
  "charts drawn in the log: a plot, not a picture of a plot",
  async () => {
    const screen = await window({
      items: [
        userTurn(
          "u-chart-months",
          "how many changes has this repository made each month — draw it, do not list it",
          0,
        ),
        ran(
          "c-count-months",
          "bash",
          {
            command:
              "jj log -r 'all()' --no-graph -T 'datetime(week)' | sort | uniq -c",
          },
          [
            "  41 2026-02",
            "  63 2026-03",
            "  88 2026-04",
            "  52 2026-05",
            " 117 2026-06",
            "  96 2026-07",
            " 134 2026-08",
            " 121 2026-09",
            "  74 2026-10",
          ].join("\n"),
          20_000,
        ),
        CHART_ITEM,
        {
          ...answer(
            "a-chart-plot",
            "The bars are the answer: the run from spring to the October peak is a little over three times the slow months, and December is the only fall that is not a holiday.",
          ),
          usage: usage(7_840, 340, 0, 1, 2),
        },
        userTurn(
          "u-chart-week",
          "and the same week by hand: what goes in and what comes back out, per day",
          11_400,
        ),
        RUN_ITEM,
        {
          ...answer(
            "a-chart-week",
            "Two lines this time, each with its own figure at the point: the week adds more than it takes back every day, and Friday is the largest of both. The legend says which line is which, and the caption stands under the plot.",
          ),
          usage: usage(8_120, 290, 0, 1, 2),
        },
      ],
    });

    expect(screen.says("commits")).toBe(true);
    expect(screen.says("41 → 134")).toBe(true);
    expect(screen.says("added")).toBe(true);
    expect(screen.says("lines")).toBe(true);
    await frame("charts", screen, WINDOW);
  },
);
