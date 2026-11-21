import {
  detailFlag,
  detailList,
  detailNumber,
  detailOptionalNumber,
  detailRows,
  detailStrings,
  detailText,
  detailWord,
  detailsAs,
} from "../../core/lib/agent/toolDetails";
import type { ToolRowCell } from "../../core/lib/ui/toolRowPaint";
import { CHART_RENDER_TOOL } from "../constants";
import type {
  ChartFigure,
  FigureStatus,
  PlotBadValue,
  PlotMeasure,
  PlotPoint,
} from "../types";
import { plotFigure, plotKindOf, plotToneOf } from "./plot";

export interface ChartToolView {
  status: FigureStatus;

  figure: ChartFigure;

  cells: ToolRowCell[];

  bad: PlotBadValue[];
}

const EMPTY: ChartFigure = {
  status: "empty",
  kind: "bar",
  tone: null,
  height: 0,
  width: 0,
  grid: false,
  markers: true,
  fill: false,
  labels: true,
  dash: null,
  emphasis: null,
  unit: "",
  caption: "",
  series: [],
  points: [],
  plotted: 0,
  omitted: 0,
  measure: null,
  bad: [],
  error: "",
};

const FIGURE_STATUSES = [
  "ok",
  "empty",
  "invalid",
] as const satisfies readonly FigureStatus[];

function measureOf(value: unknown): PlotMeasure | null {
  const measure = detailsAs<PlotMeasure>(value);
  if (measure === null) return null;
  return {
    min: detailNumber(measure.min),
    max: detailNumber(measure.max),
    total: detailNumber(measure.total),
    mean: detailNumber(measure.mean),
    peak: detailText(measure.peak),
    peakValue: detailNumber(measure.peakValue),
    first: detailText(measure.first),
    last: detailText(measure.last),
  };
}

function figureOf(value: unknown): ChartFigure | null {
  const answer = detailsAs<ChartFigure>(value);
  if (answer === null) return null;
  const status = detailWord(answer.status, FIGURE_STATUSES);
  if (status === null) return null;

  return {
    status,
    kind: plotKindOf(answer.kind),
    tone: plotToneOf(answer.tone),
    height: detailNumber(answer.height),
    width: detailNumber(answer.width),
    grid: detailFlag(answer.grid, false),
    markers: detailFlag(answer.markers, true),
    fill: detailFlag(answer.fill, false),
    labels: detailFlag(answer.labels, true),
    dash: detailOptionalNumber(answer.dash),
    emphasis: detailOptionalNumber(answer.emphasis),
    unit: detailText(answer.unit),
    caption: detailText(answer.caption),
    series: detailStrings(answer.series),
    points: detailRows(answer.points, pointOf),
    plotted: detailNumber(answer.plotted),
    omitted: detailNumber(answer.omitted),
    measure: measureOf(answer.measure),
    bad: detailList<unknown>(answer.bad).map(badOf),
    error: detailText(answer.error),
  };
}

function pointOf(value: unknown): PlotPoint | null {
  const point = detailsAs<PlotPoint>(value);
  if (point === null || !Array.isArray(point.values)) return null;
  return {
    label: detailText(point.label),
    values: detailList<unknown>(point.values).map(detailNumber),
  };
}

function badOf(value: unknown): PlotBadValue {
  const bad = detailsAs<PlotBadValue>(value) ?? { at: 0, label: "", value: "" };
  return {
    at: detailNumber(bad.at),
    label: detailText(bad.label),
    value: detailText(bad.value),
  };
}

export function chartFailureLine(figure: ChartFigure): string {
  const first = figure.bad[0];
  if (first === undefined) return figure.error;
  const where = `point ${String(first.at + 1)}${first.label === "" ? "" : ` (“${first.label}”)`}`;
  const shown = first.value === "" ? "(empty)" : first.value;
  return `${figure.error}: ${where} holds ${shown}`;
}

export function axisCell(figure: ChartFigure): string {
  const measure = figure.measure;
  if (measure === null) return "";
  if (measure.first === measure.last) return measure.first;
  return `${measure.first} → ${measure.last}`;
}

function rangeCell(figure: ChartFigure): string {
  const measure = figure.measure;
  if (measure === null) return "";
  return `${plotFigure(measure.min)} → ${plotFigure(measure.max)}`;
}

export function chartToolViewOf(
  name: string,
  _args: Record<string, unknown> | undefined,
  details: unknown,
  itemStatus: string,
): ChartToolView | null {
  if (name.toLowerCase() !== CHART_RENDER_TOOL) return null;

  const figure = figureOf(details) ?? EMPTY;
  const status: FigureStatus =
    itemStatus === "error" && figure.status === "ok" ? "empty" : figure.status;

  return {
    status,
    figure,
    bad: figure.bad,

    cells: [
      {
        label: "points",
        value: figure.status === "ok" ? String(figure.plotted) : "",
      },
      {
        label: "series",
        value: figure.series.length === 0 ? "" : figure.series.join(", "),
      },
      { label: "range", value: status === "ok" ? rangeCell(figure) : "" },
      {
        label: "peak",
        value:
          figure.measure === null || figure.status !== "ok"
            ? ""
            : `${figure.measure.peak} ${plotFigure(figure.measure.peakValue)}`,
      },

      {
        label: "unit",
        value: figure.status === "ok" ? figure.unit : "",
      },
    ],
  };
}
