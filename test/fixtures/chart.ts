import { CHART_RENDER_TOOL } from "../../src/plugins/figures/constants";
import {
  chartAnswerOf,
  chartInvalidAnswer,
} from "../../src/plugins/figures/lib/answer";
import { chartPlotOf } from "../../src/plugins/figures/lib/plot";
import { toolCallFixture, type ToolFixture } from "./tool";

export const CHART_POINTS: Array<Array<string | number>> = [
  ["Apr", 41],
  ["May", 63],
  ["Jun", 88],
  ["Jul", 52],
  ["Aug", 117],
  ["Sep", 96],
  ["Oct", 134],
  ["Nov", 121],
  ["Dec", 74],
];

const params = {
  points: CHART_POINTS,
  kind: "bar",
  unit: "commits",
  caption:
    "one change per working day, most months — the December drop is the holiday gap",
  grid: true,
  emphasis: 6,
};

const figure = chartPlotOf(params);

export const CHART_ITEM: ToolFixture = toolCallFixture(
  "call-chart",
  CHART_RENDER_TOOL,
  params,
  "ok",
  chartAnswerOf(figure),
  { details: figure },
);

const BROKEN_PARAMS = {
  points: [
    ["Oct", "1,234"],
    ["Nov", 121],
  ] as Array<Array<string | number>>,
  kind: "bar",
  unit: "commits",
};

const broken = chartPlotOf(BROKEN_PARAMS);

export const CHART_BAD_ITEM: ToolFixture = toolCallFixture(
  "call-chart-broken",
  CHART_RENDER_TOOL,
  BROKEN_PARAMS,
  "ok",
  chartInvalidAnswer(broken),
  { details: broken },
);

export const RUN_PARAMS = {
  points: [
    ["Mon", 412, 180],
    ["Tue", 268, 141],
    ["Wed", 903, 402],
    ["Thu", 640, 288],
    ["Fri", 1180, 511],
    ["Sat", 355, 209],
    ["Sun", 190, 96],
  ] as Array<Array<string | number>>,
  series: ["added", "removed"],
  kind: "line",
  unit: "lines",
  caption:
    "the week's diff: every day adds more than it takes back, and Friday is the largest of both",
  grid: true,
  markers: true,
  emphasis: 4,
};

export const RUN_FIGURE = chartPlotOf(RUN_PARAMS);

export const RUN_ITEM: ToolFixture = toolCallFixture(
  "call-chart-week",
  CHART_RENDER_TOOL,
  RUN_PARAMS,
  "ok",
  chartAnswerOf(RUN_FIGURE),
  { details: RUN_FIGURE },
);
