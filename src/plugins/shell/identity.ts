import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { SHELL_ICON, SHELL_LABEL } from "./constants";

export const SHELL_IDENTITY: PluginIdentity = {
  title: SHELL_LABEL,
  summary:
    "Runs command lines and streams each answer into the conversation log.",
  icon: SHELL_ICON,
  category: "session",
};
