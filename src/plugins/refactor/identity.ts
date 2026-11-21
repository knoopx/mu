import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { PLUGIN_MARK, REFACTOR_LABEL, REFACTOR_SUMMARY } from "./constants";

export const REFACTOR_IDENTITY: PluginIdentity = {
  title: REFACTOR_LABEL,
  summary: REFACTOR_SUMMARY,
  icon: PLUGIN_MARK,
  category: "project",
};
