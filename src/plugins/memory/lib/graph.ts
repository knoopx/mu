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

export const linkTargetsOf = (concept: Concept): string[] =>
  concept.links.map((link) =>
    link.rel === "" ? link.to : `${link.rel} → ${link.to}`,
  );
