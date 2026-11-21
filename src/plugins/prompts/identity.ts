import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { PROMPTS_ICON } from "./constants";

export const PROMPTS_IDENTITY: PluginIdentity = {
  title: "Prompts",
  summary: "Turns the folder's prompt files into commands and banner pills.",
  icon: PROMPTS_ICON,
  category: "project",
};
