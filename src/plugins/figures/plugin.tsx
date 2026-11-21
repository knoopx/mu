import { definePlugin } from "../core/lib/plugin/manifest";
import { FIGURES_IDENTITY } from "./identity";
import {
  ChartToolRows,
  chartChipsOf,
  chartToolPreviewOf,
  isChartTool,
} from "./components/ChartToolRows";
import { FIGURES_PLUGIN } from "./constants";
import { chartRenderTool } from "./tools/chartRender";

export const figuresPlugin = definePlugin(
  FIGURES_PLUGIN,
  FIGURES_IDENTITY,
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
