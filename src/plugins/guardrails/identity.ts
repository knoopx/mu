import type { PluginIdentity } from "../core/lib/plugin/manifest";

export const GUARDRAILS_IDENTITY: PluginIdentity = {
  title: "Guardrails",
  summary: "Asks the person before a pipeline starts a program outside mu.",
  icon: "shield",
  category: "safety",
};
