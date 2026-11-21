import type { IconName } from "adwaita-gpuix";

import type { ToolsetRef } from "../core/lib/plugin/toolsets";

export const FIGURES_PLUGIN = "figures";

export const CHART_RENDER_TOOL = "chart-render";

export const CHART_TOOL_LABEL = "Chart";

export const FIGURES_ICON: IconName = "insights";

export const MAX_POINTS = 64;

export const MAX_SERIES = 8;

export const MAX_READOUT_POINTS = 24;

export const MAX_LABEL_CHARS = 24;

export const MAX_MARKED_POINTS = 12;

export const MIN_PLOT_HEIGHT = 72;
export const MAX_PLOT_HEIGHT = 360;

export const CHART_HEIGHT = 168;
export const CHART_CANVAS_WIDTH = 560;

export const FIGURES_TOOLSET: ToolsetRef = {
  name: "figures",
  summary: "Draw a chart in the log, and state its numbers in words",
};
