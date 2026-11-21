import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import { CHART_RENDER_TOOL, CHART_TOOL_LABEL, MAX_SERIES } from "../constants";
import {
  chartAnswerOf,
  chartEmptyAnswer,
  chartInvalidAnswer,
} from "../lib/answer";
import { chartPlotOf } from "../lib/plot";

import { PLOT_KINDS, PLOT_TONES } from "../types";
import type { ChartFigure } from "../types";
import { FIGURES_TOOLSET } from "../constants";

const CellSchema = Type.Union([
  Type.Number({ description: "a value" }),
  Type.String({ maxLength: 48, description: "an axis label" }),
]);

const PointSchema = Type.Array(CellSchema, {
  minItems: 1,
  maxItems: MAX_SERIES + 1,
  description:
    "One point: `[label, value]`, or `[label, v1, v2, …]` for one value per series — the first cell is the axis label, the rest are numbers.",
});

const RenderParametersSchema = Type.Object({
  points: Type.Array(PointSchema, {
    minItems: 0,
    maxItems: 400,
    description:
      'The points to plot, in the order they stand on the axis: `[["Jan", 120], ["Feb", 98], ["Mar", 412]]`. A value is a bare number — `412`, not `"412 ms"`.',
  }),
  series: Type.Optional(
    Type.Array(Type.String({ maxLength: 32 }), {
      maxItems: MAX_SERIES,
      description:
        'Names for the series, in the order their values sit in each point — `["builds", "tests"]` plots two values per point and labels them. Omit it for one value per point.',
    }),
  ),
  kind: Type.Optional(
    Type.Union(
      PLOT_KINDS.map((kind) => Type.Literal(kind)),
      {
        description:
          "`bar` across a category axis (the default); `line` for a series that runs across an interval.",
      },
    ),
  ),
  unit: Type.Optional(
    Type.String({
      maxLength: 16,
      description:
        "The unit the figures are in (`ms`, `tokens`, `MB`). It appears in the answer's readings; the plot itself draws no unit.",
    }),
  ),
  tone: Type.Optional(
    Type.Union(
      PLOT_TONES.map((tone) => Type.Literal(tone)),
      {
        description:
          "The plot's colour word, resolved against the theme the window is wearing (default `accent`).",
      },
    ),
  ),
  caption: Type.Optional(
    Type.String({
      maxLength: 120,
      description: "One line under the plot, for the reader of the log.",
    }),
  ),
  height: Type.Optional(
    Type.Number({
      minimum: 72,
      maximum: 360,
      description: "The plot box's height in px (default 168).",
    }),
  ),
  grid: Type.Optional(
    Type.Boolean({
      description: "Draw the grid lines behind the plot (default false).",
    }),
  ),
  markers: Type.Optional(
    Type.Boolean({
      description:
        "Draw a marker per point on a line. Default: only on a run of 12 points or fewer, or one with an `emphasis` point — a longer run of dots is a second series over the first.",
    }),
  ),
  fill: Type.Optional(
    Type.Boolean({
      description: "Fill under a line, to its baseline (default false).",
    }),
  ),
  labels: Type.Optional(
    Type.Boolean({
      description: "Draw the axis labels under the plot (default true).",
    }),
  ),
  dash: Type.Optional(
    Type.Number({
      minimum: 1,
      description:
        "Break a line into dashes of this many px: a planned run, not a measured one.",
    }),
  ),
  emphasis: Type.Optional(
    Type.Number({
      minimum: 0,
      description:
        "Which point to mark. Write now, the end, or the selected row. Its marker is drawn bigger, and naming one draws markers on a long run too.",
    }),
  ),
});

function answerOf(figure: ChartFigure): string {
  if (figure.status === "invalid") return chartInvalidAnswer(figure);
  if (figure.status === "empty") return chartEmptyAnswer(figure);
  return chartAnswerOf(figure);
}

export const chartRenderTool: PluginTool<
  typeof RenderParametersSchema,
  ChartFigure
> = {
  name: CHART_RENDER_TOOL,
  toolsets: [FIGURES_TOOLSET],
  icon: "barChart",
  label: CHART_TOOL_LABEL,
  description:
    "Plots numbers as a chart in the log and on the Figures pane: bars across a category axis, or a line with markers and an " +
    "optional fill, with one or several series. The human sees the picture, and the pane's bar carries its reading — the kind, " +
    "the points, the axis span, the peak. The answer states the number of points plotted, the axis span, the range, total, " +
    "mean and peak, and lists the points as numbers, so you can check the plot without seeing it. A value that is not a number " +
    "is refused, and the answer names the point and the cell.",
  promptSnippet:
    "Plot numbers as a chart in the transcript; the answer reads the plot back",
  promptGuidelines: [
    "Use chart-render when the answer is a set of numbers and their shape: counts per bucket, a series over time, several series on one axis.",
    "Points are `[label, value, …]`: the first cell is the axis label, every cell after it is a value — one per series, in the order `series` names them.",
    'A value is a bare number: `412`, not `"412 ms"`. The unit goes in `unit` and in the label, never in a value\'s cell.',
    "You cannot see the plot — read the axis, range, total, mean and peak the answer gives you. A peak in the wrong bucket means the points went in the wrong order.",
    "Each call opens the plot on the Figures pane, replacing the one that stood there, with its reading on the bar — check the pane for the picture, not the log row.",
    "More than 64 points is a texture, not a picture: group the values (by day, by week, the top N) and send those.",
    "A value that is not a number refuses the whole call rather than drawing a short bar: fix the named cell and re-send.",
  ],

  executionMode: "sequential",
  parameters: RenderParametersSchema,

  async execute(_toolCallId, params) {
    const figure = chartPlotOf({
      points: params.points,
      series: params.series ?? [],
      kind: params.kind,
      tone: params.tone,
      unit: params.unit,
      caption: params.caption,
      height: params.height,
      grid: params.grid,
      markers: params.markers,
      fill: params.fill,
      labels: params.labels,
      dash: params.dash ?? null,
      emphasis: params.emphasis ?? null,
    });

    // The answer carries the whole plot it drew. The pane reads it off the log
    // and raises itself, so this call never touches the pane.
    return toolResult(answerOf(figure), figure);
  },
};
