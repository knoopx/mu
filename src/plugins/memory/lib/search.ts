import { ftsExpressionOf, ftsTokensOf } from "../../core/lib/utils/fts";
import { FILTER_TOKEN_MIN_LENGTH, SEARCH_TERM_LIMIT } from "../constants";
import { titleOf } from "./kinds";
import type { Concept, ConceptHit } from "../types";

export const queryTokensOf = (query: string): string[] => ftsTokensOf(query);

export const filterTokensOf = (query: string): string[] =>
  ftsTokensOf(query, FILTER_TOKEN_MIN_LENGTH);

export function searchExpressionOf(query: string): string {
  return ftsExpressionOf(query, SEARCH_TERM_LIMIT);
}

function fieldsOf(concept: Concept): { text: string; weight: number }[] {
  return [
    { text: concept.name, weight: 8 },
    { text: titleOf(concept.name), weight: 6 },
    { text: concept.kind, weight: 3 },
    { text: concept.tags.join(" "), weight: 5 },
    {
      text: concept.attributes
        .map((entry) => `${entry.label} ${entry.value}`)
        .join(" "),
      weight: 4,
    },
    { text: concept.summary, weight: 4 },
    { text: concept.details, weight: 1 },
  ];
}

export function scoreConcept(
  concept: Concept,
  tokens: readonly string[],
): { score: number; matched: string[] } {
  if (tokens.length === 0) return { score: 0, matched: [] };
  const fields = fieldsOf(concept);
  let score = 0;
  const matched: string[] = [];

  let missed = 0;
  for (const token of tokens) {
    let best = 0;
    for (const field of fields) {
      if (!field.text.toLowerCase().includes(token)) continue;
      if (field.weight > best) best = field.weight;
    }

    if (best === 0) {
      missed += 1;
      continue;
    }
    matched.push(token);
    score += best;
  }

  if (missed > 0 || matched.length === 0) return { score: 0, matched: [] };

  score += matched.length * 2;
  score += concept.importance / 50;
  return { score, matched };
}

export function sortConcepts(concepts: readonly Concept[]): Concept[] {
  return [...concepts].sort((left, right) => {
    if (left.scope !== right.scope) return left.scope === "project" ? -1 : 1;
    if (left.importance !== right.importance)
      return right.importance - left.importance;
    if (left.accessedAt !== right.accessedAt)
      return right.accessedAt - left.accessedAt;
    if (left.updatedAt !== right.updatedAt)
      return right.updatedAt - left.updatedAt;
    return left.name.localeCompare(right.name);
  });
}

export function filterConcepts(
  concepts: readonly Concept[],
  query: string,
): { hits: ConceptHit[]; total: number } {
  const tokens = filterTokensOf(query);
  if (tokens.length === 0)
    return {
      hits: sortConcepts(concepts).map((concept) => ({
        concept,
        score: 0,
        matched: [],
      })),
      total: concepts.length,
    };

  const scored: ConceptHit[] = [];
  for (const concept of concepts) {
    const { score, matched } = scoreConcept(concept, tokens);
    if (score <= 0) continue;
    scored.push({ concept, score, matched });
  }

  scored.sort((left, right) => {
    if (right.score !== left.score) return right.score - left.score;
    return sortConcepts([left.concept, right.concept])[0]?.name ===
      left.concept.name
      ? -1
      : 1;
  });

  return { hits: scored, total: scored.length };
}
