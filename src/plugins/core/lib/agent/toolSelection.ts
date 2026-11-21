import type { ToolExposure } from "@earendil-works/pi-coding-agent";
import { PI_TOOL_NAMES, PI_UNDRAWN_TOOL_NAMES } from "./builtInTools";

export interface ToolSelection {
  tools: string[];

  excludeTools: string[];
}

export interface SelectableTool {
  name: string;
  exposure?: ToolExposure;
}

function declaredOnRegistration(tool: SelectableTool): boolean {
  return (
    tool.exposure === undefined ||
    tool.exposure === "direct" ||
    tool.exposure === "model-only"
  );
}

export function coreToolNames(appTools: readonly SelectableTool[]): string[] {
  return [
    ...PI_TOOL_NAMES,
    ...appTools.filter(declaredOnRegistration).map((tool) => tool.name),
  ];
}

export function sessionToolSelection(
  appTools: readonly SelectableTool[],
): ToolSelection {
  return {
    tools: coreToolNames(appTools).map((name) => `+${name}`),
    excludeTools: [...PI_UNDRAWN_TOOL_NAMES],
  };
}

export function sessionActiveTools(
  appTools: readonly SelectableTool[],
  requested: readonly string[],
): string[] {
  const known = new Set(appTools.map((tool) => tool.name));
  const wanted = requested
    .map((name) => name.trim().toLowerCase())
    .filter((name) => known.has(name));

  return [...new Set([...coreToolNames(appTools), ...wanted])];
}
