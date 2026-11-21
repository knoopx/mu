import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { TODO_ICON, TODO_LABEL } from "./constants";

export const TODO_IDENTITY: PluginIdentity = {
  title: TODO_LABEL,
  summary:
    "Holds the run's todos in one file, and writes a line on a keystroke.",
  icon: TODO_ICON,
  category: "project",
};
