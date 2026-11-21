import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { MEMORY_ICON, MEMORY_LABEL } from "./constants";

export const MEMORY_IDENTITY: PluginIdentity = {
  title: MEMORY_LABEL,
  summary: "Remembers what the project knows, between sessions.",
  icon: MEMORY_ICON,
  category: "project",
};
