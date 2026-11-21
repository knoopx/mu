const PREFIX = /^(region|arxiv|base_model|dataset|license|deploy|model-index):/;

const WORDS = new Set([
  "endpoints_compatible",
  "endpoints_compatible:region:us",
]);

export const isHouseholdTag = (tag: string): boolean =>
  PREFIX.test(tag) || WORDS.has(tag);

export function keptTags(tags: unknown, limit: number): string[] {
  if (!Array.isArray(tags)) return [];
  return tags
    .filter(
      (tag): tag is string =>
        typeof tag === "string" && tag !== "" && !isHouseholdTag(tag),
    )
    .slice(0, limit);
}

export function tagValues(tags: unknown, prefix: string): string[] {
  if (!Array.isArray(tags)) return [];
  return tags
    .filter(
      (tag): tag is string => typeof tag === "string" && tag.startsWith(prefix),
    )
    .map((tag) => tag.slice(prefix.length))
    .filter((value) => value !== "");
}
