import { PI_REFUSED_TOOL_NAMES, PI_TOOL_NAMES } from "./builtInTools";

export interface ToolSelection {
  tools: string[];

  excludeTools: string[];
}

// Nothing of pi's own, then the one name this app declares. Every other
// capability of this app is a command inside that declared name, so it is named by
// nothing here, and a session reaches it by running it.
export function coreToolNames(declared: readonly string[]): string[] {
  return [...PI_TOOL_NAMES, ...declared];
}

export function sessionToolSelection(
  declared: readonly string[],
): ToolSelection {
  return {
    tools: coreToolNames(declared).map((name) => `+${name}`),
    excludeTools: [...PI_REFUSED_TOOL_NAMES],
  };
}

/**
 * What one session may have: the declared name, plus any name the session itself
 * asked for and the app can actually run.
 */
export function sessionActiveTools(
  declared: readonly string[],
  runnable: readonly string[],
  requested: readonly string[],
): string[] {
  const known = new Set(runnable.map((name) => name.trim().toLowerCase()));
  const wanted = requested
    .map((name) => name.trim().toLowerCase())
    .filter((name) => known.has(name));

  return [...new Set([...coreToolNames(declared), ...wanted])];
}
