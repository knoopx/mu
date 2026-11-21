export type FigureStatus = "ok" | "empty" | "invalid";

export const PLOT_KINDS = ["bar", "line"] as const;

export type PlotKind = (typeof PLOT_KINDS)[number];

export const PLOT_TONES = [
  "accent",
  "ink",
  "muted",
  "info",
  "success",
  "warning",
  "danger",
] as const;

export type PlotTone = (typeof PLOT_TONES)[number];

export interface PlotPoint {
  label: string;
  values: number[];
}

export interface PlotBadValue {
  at: number;
  label: string;

  value: string;
}

export interface PlotMeasure {
  min: number;
  max: number;
  total: number;
  mean: number;

  peak: string;
  peakValue: number;

  first: string;
  last: string;
}

export interface ChartFigure {
  status: FigureStatus;

  kind: PlotKind;
  tone: PlotTone | null;

  height: number;
  width: number;

  grid: boolean;
  markers: boolean;
  fill: boolean;
  labels: boolean;
  dash: number | null;
  emphasis: number | null;

  unit: string;

  caption: string;

  series: string[];

  points: PlotPoint[];
  plotted: number;
  omitted: number;

  measure: PlotMeasure | null;

  bad: PlotBadValue[];

  error: string;
}

export interface ChartPlotParams {
  points: readonly unknown[];
  series?: readonly unknown[];
  kind?: string;
  tone?: string;
  unit?: string;
  caption?: string;
  height?: number;
  width?: number;
  grid?: boolean;
  markers?: boolean;
  fill?: boolean;
  labels?: boolean;
  dash?: number | null;
  emphasis?: number | null;
}
