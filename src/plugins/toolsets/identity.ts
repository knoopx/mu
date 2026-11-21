import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { TOOLSET_ICON } from "./constants";

export const TOOLSETS_IDENTITY: PluginIdentity = {
  title: "Toolsets",
  summary: "Lists the app's tools by group, for the model to reach.",
  icon: TOOLSET_ICON,
  category: "agent",
};
