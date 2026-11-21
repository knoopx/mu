import { definePlugin } from "../core/lib/plugin/manifest";
import {
  ChartToolRows,
  chartChipsOf,
  chartToolPreviewOf,
  isChartTool,
} from "./components/ChartToolRows";
import { CHART_RENDER_TOOL, FIGURES_ICON, FIGURES_PLUGIN } from "./constants";
import type { ChartFigure } from "./types";
import { chartRenderTool } from "./tools/chartRender";

export const figuresPlugin = definePlugin(
  FIGURES_PLUGIN,
  {
    title: "Figures",
    summary: "Draws a chart in the log, and states its numbers in words.",
    icon: FIGURES_ICON,
    category: "surface",
  },
  (app) => {
    app.tools.register(chartRenderTool);

    app.log.rows({
      key: "chart",
      owns: isChartTool,
      body: (item) => <ChartToolRows item={item} />,
      preview: chartToolPreviewOf,
      chips: chartChipsOf,
    });
  },
);
