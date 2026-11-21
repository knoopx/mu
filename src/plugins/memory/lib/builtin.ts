import type { MemoryPage } from "../../core/lib/plugin/host";
import type { Concept, MemoryLink, MemorySnapshot } from "../types";

// A built-in page is not stored: the plugin's own code keeps it true, and the
// app refuses to overwrite or drop it. It reads as a record with no versions of
// its own, so version 0 is the mark that says so.
export const BUILTIN_PAGE_VERSION = 0;

export const isBuiltinPage = (concept: Concept): boolean =>
  concept.version === BUILTIN_PAGE_VERSION;

export const builtinPageNamed = (
  name: string,
  sources: readonly MemoryPage[],
): boolean => sources.some((source) => source.name === name);

export const pluginWordsOf = (plugin: string): string =>
  plugin === "" ? "a plugin" : `the ${plugin} plugin`;

export const refusalOf = (name: string, plugin: string): string =>
  `"${name}" is a built-in page: ${pluginWordsOf(plugin)}'s own code keeps it true. It is not stored, so this window cannot change or drop it. Write a new name beside it, or correct the plugin.`;

// The one line a pane says about a page it did not read out of the file.
export const builtinLineOf = (plugin: string): string =>
  `built-in, and read-only here: ${pluginWordsOf(plugin)}'s own code keeps it true, so it has no versions and this window cannot change or drop it`;

// A built-in page has no stored version to read a page off, so its snapshot is
// the concept itself: the same words, minus the reading figures a page never has.
export const pageSnapshotOf = (concept: Concept): MemorySnapshot => {
  const { accessedAt: _read, accessCount: _reads, ...held } = concept;
  return held;
};

// A page's `related` names are read-with ties, which is what a memory link is.
const tiesOf = (related: readonly string[]): MemoryLink[] => {
  const seen = new Set<string>();
  const links: MemoryLink[] = [];
  for (const given of related) {
    const to = typeof given === "string" ? given.trim().toLowerCase() : "";
    if (to === "" || seen.has(to)) continue;
    seen.add(to);
    links.push({ to, rel: "read with" });
  }
  return links;
};

export function builtinConceptOf(source: MemoryPage): Concept {
  const name = source.name.trim().toLowerCase();
  return {
    name,
    kind: "skill",
    scope: "global",
    projectId: null,
    summary: source.description,
    details: source.body,
    tags: [],
    attributes:
      source.plugin === "" ? [] : [{ label: "plugin", value: source.plugin }],
    links: tiesOf(source.related),
    // A built-in page outranks an ordinary record in the index, because the
    // index is how the model finds the instructions it has to follow.
    importance: 60,
    version: BUILTIN_PAGE_VERSION,
    createdAt: 0,
    updatedAt: 0,
    accessedAt: 0,
    accessCount: 0,
    sessionId: "",
    writeReason: "",
  };
}

export const builtinConceptsOf = (
  sources: readonly MemoryPage[],
): Concept[] => sources.map(builtinConceptOf);

export const builtinOf = (concept: Concept): string =>
  concept.attributes.find((entry) => entry.label === "plugin")?.value ?? "";
