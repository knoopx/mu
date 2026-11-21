import type { PluginIdentity } from "../core/lib/plugin/manifest";

export const VCS_IDENTITY: PluginIdentity = {
  title: "Change stack",
  summary: "Reads the repository's changes, and makes the writes you ask for.",
  icon: "commit",
  category: "project",
};
