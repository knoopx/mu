import {
  blocks,
  counted,
  partsLine,
  statusTable,
  tableOf,
} from "../../core/lib/agent/toolText";
import { MAX_POINTS, MAX_READOUT_POINTS } from "../constants";
import type { ChartFigure, PlotPoint } from "../types";
import { plotFigure } from "./plot";

const withUnit = (value: string, unit: string): string =>
  unit === "" ? value : `${value} ${unit}`;

const figureOf = (value: number, unit: string): string =>
  withUnit(plotFigure(value), unit);

function axisOf(figure: ChartFigure): string {
  const measure = figure.measure;
  if (measure === null) return "";
  return measure.first === measure.last
    ? measure.first
    : `${measure.first} → ${measure.last}`;
}

function peakOf(figure: ChartFigure): string {
  const measure = figure.measure;
  if (measure === null || measure.peak === "") return "";
  return `${measure.peak} at ${figureOf(measure.peakValue, figure.unit)}`;
}

function readoutOf(point: PlotPoint): string {
  const values = point.values.map((value) => plotFigure(value));
  const figures = values.length === 1 ? values[0] : values.join("/");
  return point.label === "" ? figures : `${point.label} ${figures}`;
}

function readoutBlock(figure: ChartFigure): string {
  if (figure.plotted === 0) return "";

  const shown = figure.points.slice(0, MAX_READOUT_POINTS);
  const notRead = figure.plotted - shown.length;

  return shown.map(readoutOf).join(" · ");
}

function capNote(figure: ChartFigure): string {
  if (figure.omitted <= 0) return "";
  return `a plot past ${String(MAX_POINTS)} points is a texture, not a picture — group the values or send the ones that matter`;
}

export function chartAnswerOf(figure: ChartFigure): string {
  return blocks(readoutBlock(figure), capNote(figure));
}

const INVALID_HINT =
  "one number per value — a unit, a currency sign or a thousands separator goes in the label, not in the cell";

export function chartInvalidAnswer(figure: ChartFigure): string {
  const rows = figure.bad.slice(0, MAX_READOUT_POINTS).map((bad) => ({
    at: `point ${String(bad.at + 1)}`,
    label: bad.label === "" ? "(no label)" : bad.label,
    value: bad.value === "" ? "(empty)" : bad.value,
  }));

  return blocks(
    figure.bad.length === 0 ? "" : tableOf(rows),
    figure.error,
    INVALID_HINT,
  );
}

export const chartEmptyAnswer = (figure: ChartFigure): string =>
  blocks(
    figure.error === "" ? "the plot has no points" : figure.error,
    INVALID_HINT,
  );
