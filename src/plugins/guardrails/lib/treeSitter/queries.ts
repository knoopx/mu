import { Language, Node, Query, Tree } from "web-tree-sitter";

import type { GuardrailRule } from "../../types";
import { grammarEpoch } from "../../../core/lib/languages/runtime";

interface Compiled {
  query: Query | null;
  filters: CompiledFilter[];
  error?: string;
}

interface CompiledFilter {
  regex: RegExp;
  capture: string | null;
  not: boolean;
}

const cache = new Map<string, Compiled>();

const keyOf = (rule: GuardrailRule, epoch: number): string =>
  `${rule.id}@${epoch}`;

function compileFilters(rule: GuardrailRule): CompiledFilter[] {
  const filters: CompiledFilter[] = [];
  for (const filter of rule.filters ?? []) {
    try {
      filters.push({
        regex: new RegExp(filter.regex, filter.flags),
        capture: filter.capture ?? null,
        not: filter.not === true,
      });
    } catch {
      filters.push({
        regex: /(?!)/,
        capture: filter.capture ?? null,
        not: true,
      });
    }
  }
  return filters;
}

export function compiledQuery(
  rule: GuardrailRule,
  language: Language,
): Compiled {
  const key = keyOf(rule, grammarEpoch());
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  try {
    const compiled: Compiled = {
      query: new Query(language, rule.query),
      filters: compileFilters(rule),
    };
    cache.set(key, compiled);
    return compiled;
  } catch (error) {
    const compiled: Compiled = {
      query: null,
      filters: [],
      error: error instanceof Error ? error.message : String(error),
    };
    cache.set(key, compiled);
    return compiled;
  }
}

export function invalidateQueries(): void {
  for (const compiled of cache.values()) compiled.query?.delete();
  cache.clear();
}

export interface RuleMatch {
  start: number;
  end: number;
  text: string;
}

const WHOLE_SOURCE_CAPTURE = "$";

function filterText(
  filter: CompiledFilter,
  captures: Map<string, Node>,
  marked: Node,
  source: string,
): string | null {
  if (filter.capture === null) return marked.text;
  if (filter.capture === WHOLE_SOURCE_CAPTURE) return source;

  return captures.get(filter.capture)?.text ?? null;
}

function filtersPass(
  filters: readonly CompiledFilter[],
  captures: Map<string, Node>,
  marked: Node,
  source: string,
): boolean {
  for (const filter of filters) {
    const text = filterText(filter, captures, marked, source);
    if (text === null) return false;
    const matched = filter.regex.test(text);
    if (matched === filter.not) return false;
  }
  return true;
}

export function matchRule(
  rule: GuardrailRule,
  compiled: Compiled,
  tree: Tree,
  source: string,
): RuleMatch | null {
  const query = compiled.query;
  if (query === null) return null;
  let best: RuleMatch | null = null;
  for (const match of query.matches(tree.rootNode)) {
    const captures = new Map<string, Node>();
    for (const capture of match.captures) {
      if (!captures.has(capture.name)) captures.set(capture.name, capture.node);
    }
    const marked =
      rule.capture === undefined
        ? match.captures[0]?.node
        : captures.get(rule.capture);
    if (marked === undefined) continue;
    if (!filtersPass(compiled.filters, captures, marked, source)) continue;
    const candidate: RuleMatch = {
      start: marked.startIndex,
      end: marked.endIndex,
      text: marked.text,
    };
    if (best === null || candidate.start < best.start) best = candidate;
  }
  return best;
}
