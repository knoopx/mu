export interface ToolsetRef {
  readonly name: string;

  readonly summary: string;
}

export interface ToolsetToolRef {
  readonly name: string;
  readonly summary: string;
}

export function toolLineOf(
  tool: { promptSnippet?: string; description?: string },
  name: string,
): string {
  const snippet = tool.promptSnippet?.trim() ?? "";
  if (snippet !== "") return snippet;
  const sentence =
    (tool.description ?? "").split(/(?<=[.!?])\s/)[0]?.trim() ?? "";
  return sentence === "" ? name : sentence;
}

export interface ToolsetRecord extends ToolsetRef {
  readonly tools: ToolsetToolRef[];

  size: number;
}

export function declarationCharsOf(tool: {
  description?: string;
  promptGuidelines?: readonly string[];
  parameters?: unknown;
}): number {
  const schema =
    tool.parameters === undefined
      ? ""
      : (JSON.stringify(tool.parameters) ?? String(tool.parameters));
  return (
    (tool.description ?? "").length +
    (tool.promptGuidelines ?? []).join("\n").length +
    schema.length
  );
}

export type ToolsetIndex = Map<string, ToolsetRecord>;

export function addToolsets(
  index: ToolsetIndex,
  plugin: string,
  tool: ToolsetToolRef,
  refs: readonly ToolsetRef[] | undefined,
  size = 0,
): void {
  if (refs === undefined || refs.length === 0) return;

  for (const ref of refs) {
    const name = ref?.name?.trim() ?? "";
    const summary = ref?.summary?.trim() ?? "";

    if (name === "")
      throw new Error(
        `plugin ${plugin} declared a toolset with no name on the tool ${JSON.stringify(tool)}`,
      );
    if (summary === "")
      throw new Error(
        `plugin ${plugin} declared the toolset ${JSON.stringify(name)} with no summary: the model reads that line to decide whether to load the group`,
      );

    const found = index.get(name);
    if (found === undefined) {
      index.set(name, { name, summary, tools: [tool], size });
      continue;
    }
    if (found.summary !== summary)
      throw new Error(
        `plugin ${plugin} restated the toolset ${JSON.stringify(name)} as ${JSON.stringify(summary)}; ${JSON.stringify(found.summary)} was already declared by its tool ${found.tools[0]?.name ?? "?"}`,
      );
    if (found.tools.some((member) => member.name === tool.name)) return;
    found.tools.push(tool);
    found.size += size;
  }
}

export function toolsetsOf(index: ToolsetIndex): ToolsetRecord[] {
  return [...index.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function toolsetToolsOf(
  index: ToolsetIndex,
  name: string,
): readonly string[] {
  return (index.get(name.trim().toLowerCase())?.tools ?? []).map(
    (tool) => tool.name,
  );
}
