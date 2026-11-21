import { fuzzyMatch } from "../../../fuzzy";
import type { SymbolHit, SymbolIndex } from "../types";

export interface SymbolQuery {
  name: string;

  kind: string;

  file: string;
}

const EXACT_BONUS = 400;
const PREFIX_BONUS = 120;
const REACH_BONUS = 12;
const EXPORT_BONUS = 30;
const NESTED_COST = 15;
const TEST_FILE_COST = 60;

export const NO_MATCH = Number.NEGATIVE_INFINITY;

export function symbolScore(query: string, hit: SymbolHit): number {
  const name = hit.symbol.name;
  let score = 0;

  if (query !== "") {
    const found = fuzzyMatch(query, name);
    if (!found.matches) return NO_MATCH;
    score = -found.score;
    const lower = name.toLowerCase();
    const needle = query.toLowerCase();
    if (lower === needle) score += EXACT_BONUS;
    else if (lower.startsWith(needle)) score += PREFIX_BONUS;
  }

  score += Math.min(hit.files_touching, 12) * REACH_BONUS;
  if (hit.symbol.exported) score += EXPORT_BONUS;
  if (hit.symbol.parent !== "") score -= NESTED_COST;
  if (/(?:\.test|\.spec|\/test\/|_test)\.[a-z]+$/u.test(hit.path))
    score -= TEST_FILE_COST;
  return score;
}

export function searchSymbols(
  index: SymbolIndex,
  query: SymbolQuery,
  limit: number,
): { hits: SymbolHit[]; kept: number; matched: number } {
  const needle = query.name.trim();
  const kind = query.kind.trim().toLowerCase();
  const file = query.file.trim().toLowerCase();

  const scored: { hit: SymbolHit; score: number }[] = [];
  for (const hit of index.symbols) {
    if (kind !== "" && hit.symbol.kind !== kind) continue;
    if (file !== "" && !hit.path.toLowerCase().includes(file)) continue;
    const score = symbolScore(needle, hit);
    if (score === NO_MATCH) continue;
    scored.push({ hit, score });
  }

  scored.sort(
    (left, right) =>
      right.score - left.score ||
      right.hit.files_touching - left.hit.files_touching ||
      left.hit.path.localeCompare(right.hit.path) ||
      left.hit.symbol.line - right.hit.symbol.line,
  );

  const hits = scored.slice(0, Math.max(0, limit)).map((entry) => entry.hit);
  return {
    hits,
    kept: Math.max(0, scored.length - hits.length),
    matched: scored.length,
  };
}

export function nameCrowd(index: SymbolIndex, name: string): number {
  const needle = name.trim();
  if (needle === "") return 0;
  return index.symbols.reduce(
    (sum, hit) => sum + (hit.symbol.name === needle ? 1 : 0),
    0,
  );
}

export function kindCounts(kinds: readonly string[]): {
  kind: string;
  count: number;
}[] {
  const counts = new Map<string, number>();
  for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort(
      (left, right) =>
        right.count - left.count || left.kind.localeCompare(right.kind),
    );
}
