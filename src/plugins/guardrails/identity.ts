import type { PluginIdentity } from "../core/lib/plugin/manifest";

export const GUARDRAILS_IDENTITY: PluginIdentity = {
  title: "Guardrails",
  summary: "Stops a tool call before it runs, by the rules you arm.",
  icon: "shield",
  category: "safety",
};
