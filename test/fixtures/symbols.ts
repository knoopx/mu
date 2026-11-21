import { SYMBOLS_DEPENDENCIES_TOOL } from "../../src/plugins/symbols/constants";
import type {
  DependencyRow,
  SymbolsDependenciesDetails,
} from "../../src/plugins/symbols/types";
import { toolCallFixture, type ToolFixture } from "./tool";

const rows: DependencyRow[] = [
  {
    direction: "in",
    file: "src/plugins/figures/tools/chartRender.ts",
    names: "plotOf measureOf",
    via: "../lib/plot",
    type_only: false,
  },
  {
    direction: "in",
    file: "src/plugins/figures/components/ChartToolRows.tsx",
    names: "measureOf",
    via: "../lib/plot",
    type_only: false,
  },
  {
    direction: "out",
    file: "src/plugins/figures/constants.ts",
    names: "MAX_POINTS MAX_SERIES",
    via: "../constants",
    type_only: false,
  },
  {
    direction: "out",
    file: "src/plugins/figures/types.ts",
    names: "ChartFigure",
    via: "../types",
    type_only: true,
  },
];

const details: SymbolsDependenciesDetails = {
  status: "ok",
  error: "",
  file: "src/plugins/figures/lib/plot.ts",
  direction: "both",
  fan_in: 2,
  fan_out: 2,
  cycle: [],
  files: 4,
  edges: rows.length,
  rows,
  omitted: 0,
  indexed_files: 240,
  truncated: false,
  elapsed_ms: 42,
};

export const DEPENDENCIES_ITEM: ToolFixture = toolCallFixture(
  "call-deps",
  SYMBOLS_DEPENDENCIES_TOOL,
  { path: "src/plugins/figures/lib/plot.ts" },
  "ok",
  [
    "file: src/plugins/figures/lib/plot.ts · fan_in 2 · fan_out 2",
    "dir  file                                             names                 via",
    "in   src/plugins/figures/tools/chartRender.ts         plotOf measureOf      ../lib/plot",
    "in   src/plugins/figures/components/ChartToolRows.tsx  measureOf            ../lib/plot",
    "out  src/plugins/figures/constants.ts                 MAX_POINTS MAX_SERIES  ../constants",
    "out  src/plugins/figures/types.ts                     ChartFigure            ../types",
    "fan-in 2 · fan-out 2 · 4 edges · 240 files · 3 definitions",
  ].join("\n"),
  { details },
);

export const DEPENDENCIES_BARE_ITEM: ToolFixture = toolCallFixture(
  "call-deps-bare",
  SYMBOLS_DEPENDENCIES_TOOL,
  { path: "src/plugins/figures/lib/toolView.ts" },
  "ok",
  "file: src/plugins/figures/lib/toolView.ts · fan_in 0 · fan_out 0\nsrc/plugins/figures/lib/toolView.ts imports nothing in this project and no file of this project imports it.",
  {
    details: {
      ...details,
      status: "empty",
      file: "src/plugins/figures/lib/toolView.ts",
      fan_in: 0,
      fan_out: 0,
      files: 0,
      edges: 0,
      rows: [],
    },
  },
);
