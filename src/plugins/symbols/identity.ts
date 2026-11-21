import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { PANEL_MARK } from "./constants";

export const SYMBOLS_IDENTITY: PluginIdentity = {
  title: "Symbols",
  summary: "Finds every definition in the project and everywhere it is used.",
  icon: PANEL_MARK,
  category: "project",
};
