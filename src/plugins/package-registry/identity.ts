import type { PluginIdentity } from "../core/lib/plugin/manifest";

export const PACKAGE_REGISTRY_IDENTITY: PluginIdentity = {
  title: "Package registry",
  summary: "Reads an npm or PyPI package for licence and dependencies.",
  icon: "package",
  category: "project",
};
