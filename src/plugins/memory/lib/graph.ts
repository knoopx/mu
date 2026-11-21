import { endpointCountsOf } from "../../core/lib/utils/counts";
import type { Concept, ResolvedLink } from "../types";

// A link names the other record by its name, and a name is one record's, so a
// link either stands on a stored record or leads nowhere.
const namesOf = (concepts: readonly Concept[]): Set<string> =>
  new Set(concepts.map((concept) => concept.name));

export function resolvedLinksOf(concepts: readonly Concept[]): ResolvedLink[] {
  const held = namesOf(concepts);
  const out: ResolvedLink[] = [];
  for (const concept of concepts)
    for (const link of concept.links)
      out.push({
        from: concept.name,
        to: link.to,
        rel: link.rel,
        dangling: !held.has(link.to),
      });
  return out;
}

export function linkCountsOf(
  concepts: readonly Concept[],
): Map<string, number> {
  return endpointCountsOf(resolvedLinksOf(concepts));
}

export function linksOfConcept(
  concept: Concept,
  concepts: readonly Concept[],
): ResolvedLink[] {
  const held = namesOf(concepts.filter((other) => other.name !== concept.name));
  return concept.links.map((link) => ({
    from: concept.name,
    to: link.to,
    rel: link.rel,
    dangling: !held.has(link.to),
  }));
}

export function storeFiguresOf(concepts: readonly Concept[]): {
  concepts: number;
  links: number;
  dangling: number;
} {
  const links = resolvedLinksOf(concepts);
  return {
    concepts: concepts.length,
    links: links.length,
    dangling: links.filter((link) => link.dangling).length,
  };
}

// A tie either way: the records this one points at, and the records that
// point back. A tie out is declared by the record itself; a tie in is what
// another record said, and the reader did not choose it.
export interface MemoryNeighbour {
  name: string;

  direction: "out" | "in";

  rel: string;

  resolved: boolean;
}

export function neighboursOf(
  name: string,
  concepts: readonly Concept[],
): MemoryNeighbour[] {
  const asked = name.trim();
  const held = namesOf(concepts);
  const neighbours: MemoryNeighbour[] = [];

  for (const concept of concepts) {
    if (concept.name === asked) {
      for (const link of concept.links)
        neighbours.push({
          name: link.to,
          direction: "out",
          rel: link.rel,
          resolved: held.has(link.to),
        });
      continue;
    }
    for (const link of concept.links)
      if (link.to === asked)
        neighbours.push({
          name: concept.name,
          direction: "in",
          rel: link.rel,
          resolved: true,
        });
  }

  return neighbours.sort((left, right) => {
    if (left.direction !== right.direction)
      return left.direction === "out" ? -1 : 1;
    if (left.resolved !== right.resolved) return left.resolved ? -1 : 1;
    return left.name.localeCompare(right.name);
  });
}

// The names a record points at that no record holds. These are the ones a
// reader would ask for and not find.
export const danglingNamesOf = (concepts: readonly Concept[]): string[] =>
  [...new Set(resolvedLinksOf(concepts).filter((link) => link.dangling).map((link) => link.to))];

export const linkTargetsOf = (concept: Concept): string[] =>
  concept.links.map((link) =>
    link.rel === "" ? link.to : `${link.rel} → ${link.to}`,
  );
