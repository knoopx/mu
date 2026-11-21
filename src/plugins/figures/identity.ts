import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { FIGURES_ICON } from "./constants";

export const FIGURES_IDENTITY: PluginIdentity = {
  title: "Figures",
  summary: "Draws a chart in the log, and states its numbers in words.",
  icon: FIGURES_ICON,
  category: "surface",
};
