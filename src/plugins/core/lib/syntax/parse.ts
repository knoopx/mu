import type { Node } from "web-tree-sitter";
import type { DiffToken, DiffTokenKind } from "adwaita-gpuix";

import type { SourceLanguage } from "../languages/languages";
import { parseWithinBudget, parserFor } from "../languages/runtime";
import { leafKindOf, strongKindOf } from "./kinds";

const MAX_DOC_CHARS = 24_000;

const MAX_NODES = 30_000;

const CACHE_LIMIT = 160;

const cache = new Map<string, DiffToken[][]>();

function calledAfter(text: string, at: number): boolean {
  const rest = text.slice(at, at + 8).trimStart();
  return rest.startsWith("(") || rest.startsWith("(<");
}

function kindsOf(text: string, root: Node): (DiffTokenKind | null)[] {
  const kinds: (DiffTokenKind | null)[] = new Array<DiffTokenKind | null>(
    text.length,
  ).fill(null);
  let visited = 0;

  const paint = (from: number, to: number, kind: DiffTokenKind): void => {
    for (let i = from; i < to && i < text.length; i++)
      if (kinds[i] === null) kinds[i] = kind;
  };

  const visit = (node: Node): void => {
    if (visited++ > MAX_NODES) return;

    const strong = strongKindOf(node.type);
    if (strong !== null) {
      paint(node.startIndex, node.endIndex, strong);
      return;
    }

    if (node.childCount === 0) {
      const from = node.startIndex;
      const to = node.endIndex;
      if (to <= from) return;
      const kind = leafKindOf(
        node.type,
        text.slice(from, to),
        calledAfter(text, to),
      );
      if (kind !== "plain") paint(from, to, kind);
      return;
    }

    for (const child of node.children) visit(child);
  };

  visit(root);
  return kinds;
}

function linesOf(text: string, kinds: (DiffTokenKind | null)[]): DiffToken[][] {
  const out: DiffToken[][] = [];
  let start = 0;

  for (;;) {
    const end = text.indexOf("\n", start);
    const stop = end < 0 ? text.length : end;
    const runs: DiffToken[] = [];
    let i = start;
    while (i < stop) {
      const kind = kinds[i] ?? "plain";
      let j = i + 1;
      while (j < stop && (kinds[j] ?? "plain") === kind) j++;
      runs.push({ text: text.slice(i, j), kind });
      i = j;
    }
    out.push(runs);
    if (end < 0) return out;
    start = end + 1;
  }
}

export async function highlightLines(
  text: string,
  language: SourceLanguage,
): Promise<DiffToken[][] | null> {
  if (text === "" || text.length > MAX_DOC_CHARS) return null;

  const key = `${language}:${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;

  const parser = await parserFor(language);
  if (parser === null) return null;

  const parsed = parseWithinBudget(parser, text);
  const tree = parsed.tree;
  if (tree === null) return null;

  const lines = linesOf(text, kindsOf(text, tree.rootNode));
  tree.delete();

  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, lines);
  return lines;
}
