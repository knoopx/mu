import type { DiffToken, DiffTokenKind } from "adwaita-gpuix";
import type { Node } from "web-tree-sitter";

import { leafKindOf, strongKindOf } from "./kinds";

const MAX_NODES = 30_000;

/**
 * The kinds a run of source may carry, in one fixed order.
 *
 * A walk of a parsed document answers one kind per character. Held as words, that
 * answer is as many strings as the document has characters; held in this order, it
 * is one byte each, and only the bytes cross the thread to the painter.
 */
export const KIND_ORDER: readonly DiffTokenKind[] = [
  "plain",
  "keyword",
  "type",
  "function",
  "property",
  "constant",
  "number",
  "string",
  "comment",
];

const PLAIN = 0;

const CODE_OF = new Map<DiffTokenKind, number>(
  KIND_ORDER.map((kind, code) => [kind, code]),
);

const kindOfCode = (code: number): DiffTokenKind => KIND_ORDER[code] ?? "plain";

function calledAfter(text: string, at: number): boolean {
  const rest = text.slice(at, at + 8).trimStart();
  return rest.startsWith("(") || rest.startsWith("(<");
}

// Where the walk goes next once a character is painted: the first character at or
// after this one that nothing has claimed yet. A node's span is stepped over in one
// stride rather than felt along one character at a time, and a character is painted
// once however many nodes cover it.
const nextFree = (ahead: Int32Array, at: number): number => {
  let seen = at;
  while (ahead[seen] !== seen) {
    ahead[seen] = ahead[ahead[seen]!]!;
    seen = ahead[seen]!;
  }
  return seen;
};

function paint(
  codes: Uint8Array,
  ahead: Int32Array,
  from: number,
  to: number,
  code: number,
): void {
  let at = nextFree(ahead, Math.max(0, from));
  while (at < to && at < codes.length) {
    codes[at] = code;
    ahead[at] = nextFree(ahead, at + 1);
    at = ahead[at]!;
  }
}

/** One kind per character of the document, read off the tree. */
export function paintCodes(text: string, root: Node): Uint8Array {
  const codes = new Uint8Array(text.length);
  const ahead = new Int32Array(text.length + 1);
  for (let at = 0; at < ahead.length; at += 1) ahead[at] = at;

  let visited = 0;

  const visit = (node: Node): void => {
    if (visited++ > MAX_NODES) return;

    const strong = strongKindOf(node.type);
    if (strong !== null) {
      paint(codes, ahead, node.startIndex, node.endIndex, CODE_OF.get(strong)!);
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
      if (kind !== "plain") paint(codes, ahead, from, to, CODE_OF.get(kind)!);
      return;
    }

    for (const child of node.children) visit(child);
  };

  visit(root);
  return codes;
}

/** The characters of a document cut into runs, one list of runs per line. */
export function linesOf(text: string, codes: Uint8Array): DiffToken[][] {
  const out: DiffToken[][] = [];
  let start = 0;

  for (;;) {
    const end = text.indexOf("\n", start);
    const stop = end < 0 ? text.length : end;
    const runs: DiffToken[] = [];

    let at = start;
    while (at < stop) {
      const code = codes[at] ?? PLAIN;
      let after = at + 1;
      while (after < stop && (codes[after] ?? PLAIN) === code) after += 1;
      runs.push({ text: text.slice(at, after), kind: kindOfCode(code) });
      at = after;
    }

    out.push(runs);
    if (end < 0) return out;
    start = end + 1;
  }
}
