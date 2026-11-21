import { definePlugin } from "../core/lib/plugin/manifest";
import { FIGURES_IDENTITY } from "./identity";
import {
  ChartToolRows,
  chartChipsOf,
  chartToolPreviewOf,
  isChartCommand,
} from "./components/ChartToolRows";
import { FIGURES_PLUGIN } from "./constants";
import { chartRenderCommand } from "./tools/chartRender";

export const figuresPlugin = definePlugin(
  FIGURES_PLUGIN,
  FIGURES_IDENTITY,
  (app) => {
    app.commands.register(chartRenderCommand);

    app.log.rows({
      key: "chart",
      owns: isChartCommand,
      body: (item) => <ChartToolRows item={item} />,
      preview: chartToolPreviewOf,
      chips: chartChipsOf,
    });
  },
);
