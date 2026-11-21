import type { MemoryPage } from "../../core/lib/plugin/host";
import type { Concept, MemoryLink } from "../types";

// A page this build ships is not stored: the plugin's own code keeps it true,
// and the app refuses to overwrite or drop it. It reads as a record with no
// versions of its own, so version 0 is the mark that says so.
export const BUILD_PAGE_VERSION = 0;

export const isBuildPage = (concept: Concept): boolean =>
  concept.version === BUILD_PAGE_VERSION;

export const buildPageNamed = (name: string, sources: readonly MemoryPage[]): boolean =>
  sources.some((source) => source.name === name);

export const refusalOf = (name: string, plugin: string): string =>
  `"${name}" is a page this build ships in ${plugin === "" ? "a plugin" : `the ${plugin} plugin`}'s own code. It is not stored, so this window cannot change or drop it — the code is what keeps it true. Write a new name beside it, or correct the plugin.`;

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

export function buildConceptOf(source: MemoryPage): Concept {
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
    // A shipped page outranks an ordinary record in the index, because the
    // index is how the model finds the instructions it has to follow.
    importance: 60,
    version: BUILD_PAGE_VERSION,
    createdAt: 0,
    updatedAt: 0,
    accessedAt: 0,
    accessCount: 0,
    sessionId: "",
    writeReason: "",
  };
}

export const buildConceptsOf = (
  sources: readonly MemoryPage[],
): Concept[] => sources.map(buildConceptOf);

export const buildOf = (concept: Concept): string =>
  concept.attributes.find((entry) => entry.label === "plugin")?.value ?? "";
