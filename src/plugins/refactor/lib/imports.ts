import { statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import type { Node } from "web-tree-sitter";

import { edit, type TextEdit } from "./edits";
import { isNameLeaf } from "./terms";

export type BindingKind = "named" | "default" | "namespace" | "star";

export interface BoundSpec {
  kind: BindingKind;

  // The name the module on the other side spells.
  imported: string;

  // The name this file sees, which an `as` can set apart from the first.
  local: string;

  typeOnly: boolean;

  // The node holding this binding, so a rewrite can cut it out.
  start: number;
  end: number;
}

export interface ImportEntry {
  start: number;
  end: number;

  line: number;

  source: string;

  // The text between the quotes, which is what a rewrite replaces.
  sourceStart: number;
  sourceEnd: number;

  bindings: BoundSpec[];

  reexport: boolean;

  // `import "./style.css"` brings a file in for what it does, not by name.
  sideEffect: boolean;
}

const isTypeKeyword = (node: Node): boolean =>
  node.type === "type" && node.text === "type";

// The text inside the quotes of `from "./x"`, so the quotes are never touched.
function sourceRange(statement: Node): {
  source: string;
  start: number;
  end: number;
} {
  const holder = statement.childForFieldName("source");
  if (holder === null) return { source: "", start: 0, end: 0 };

  const fragment = holder.children.find(
    (child) => child.type === "string_fragment",
  );
  if (fragment !== undefined)
    return {
      source: fragment.text,
      start: fragment.startIndex,
      end: fragment.endIndex,
    };

  const text = holder.text;
  const inner = text.replace(/^['"`]|['"`]$/gu, "");
  return {
    source: inner,
    start: holder.startIndex + (text.length - inner.length) / 2,
    end: holder.endIndex - (text.length - inner.length) / 2,
  };
}

function specifiersOf(
  clause: Node,
  kindWhenAliased: "named",
  typeOnly: boolean,
): BoundSpec[] {
  const specs: BoundSpec[] = [];

  for (const specifier of clause.children) {
    if (
      specifier.type !== "import_specifier" &&
      specifier.type !== "export_specifier"
    )
      continue;

    const parts = specifier.children.filter((child) => isNameLeaf(child));
    const first = parts[0];
    if (first === undefined) continue;

    const aliased = parts[1];
    specs.push({
      kind: kindWhenAliased,
      imported: first.text,
      local: aliased?.text ?? first.text,
      typeOnly: typeOnly || childrenOf(specifier).some(isTypeKeyword),
      start: specifier.startIndex,
      end: specifier.endIndex,
    });
  }

  return specs;
}

const childrenOf = (node: Node): Node[] => node.children;

function clauseBindings(clause: Node, typeOnly: boolean): BoundSpec[] {
  const bindings: BoundSpec[] = [];

  for (const child of clause.children) {
    if (child.type === "named_imports") {
      bindings.push(...specifiersOf(child, "named", typeOnly));
      continue;
    }

    if (child.type === "namespace_import") {
      const named = child.children.filter((one) => isNameLeaf(one))[0];
      bindings.push({
        kind: "namespace",
        imported: "*",
        local: named?.text ?? "*",
        typeOnly,
        start: child.startIndex,
        end: child.endIndex,
      });
      continue;
    }

    if (isNameLeaf(child)) {
      bindings.push({
        kind: "default",
        imported: "default",
        local: child.text,
        typeOnly,
        start: child.startIndex,
        end: child.endIndex,
      });
    }
  }

  return bindings;
}

export function importsOf(root: Node): ImportEntry[] {
  const entries: ImportEntry[] = [];

  for (const statement of root.children) {
    const imported = statement.type === "import_statement";
    const exported = statement.type === "export_statement";
    if (!imported && !exported) continue;

    const holder = statement.childForFieldName("source");
    if (holder === null) continue;

    const clause = statement.children.find(
      (child) =>
        child.type === "import_clause" || child.type === "export_clause",
    );
    const typeOnly = statement.children.some(isTypeKeyword);
    const star = statement.children.some((child) => child.type === "*");

    const bindings =
      clause === undefined
        ? []
        : clause.type === "export_clause"
          ? specifiersOf(clause, "named", typeOnly)
          : clauseBindings(clause, typeOnly);

    if (star)
      bindings.push({
        kind: "star",
        imported: "*",
        local: "*",
        typeOnly,
        start: statement.startIndex,
        end: statement.endIndex,
      });

    const place = sourceRange(statement);

    entries.push({
      start: statement.startIndex,
      end: statement.endIndex,
      line: statement.startPosition.row + 1,
      source: place.source,
      sourceStart: place.start,
      sourceEnd: place.end,
      bindings,
      reexport: exported,
      sideEffect: bindings.length === 0,
    });
  }

  return entries;
}

const SOURCE_EXTENSIONS: readonly string[] = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".d.ts",
];

export const RESOLVABLE_EXTENSIONS: readonly string[] = [
  ...SOURCE_EXTENSIONS,
  ".json",
  ".css",
  ".svg",
  ".png",
];

export const isRelative = (spec: string): boolean =>
  spec.startsWith("./") ||
  spec.startsWith("../") ||
  spec === "." ||
  spec === "..";

const present = (path: string): boolean => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

const candidatesFor = (base: string): string[] => {
  const found = [base];
  for (const extension of RESOLVABLE_EXTENSIONS) found.push(base + extension);
  for (const extension of SOURCE_EXTENSIONS)
    found.push(join(base, `index${extension}`));
  return found;
};

// A relative import the project can find. A specifier already carrying an
// extension is tried with each source extension too, the way a bundler reads
// `./x.js` for a `x.ts` that stands there.
export function resolveModule(fromFile: string, spec: string): string {
  const base = resolve(dirname(fromFile), spec);

  for (const candidate of candidatesFor(base))
    if (present(candidate)) return candidate;

  const without = base.replace(/\.(?:js|jsx|mjs|cjs|tsx|ts)$/u, "");
  if (without !== base)
    for (const candidate of candidatesFor(without))
      if (present(candidate)) return candidate;

  return "";
}

export const keepsExtensions = (specifiers: readonly string[]): boolean =>
  specifiers.some(
    (spec) =>
      isRelative(spec) &&
      SOURCE_EXTENSIONS.some((extension) => spec.endsWith(extension)),
  );

// The specifier a file should write to reach another file, in the style the
// file already writes in. Both ends are absolute paths.
export function relativeSpecifier(
  fromAbsolute: string,
  toAbsolute: string,
  keepExtension: boolean,
): string {
  const fromDir = dirname(fromAbsolute);
  let spec = relative(fromDir, toAbsolute).split(sep).join("/");
  if (keepExtension === false)
    spec = spec.replace(/\.(?:ts|tsx|js|jsx|mjs|cjs)$/u, "");
  if (!spec.startsWith(".")) spec = `./${spec}`;
  return spec;
}

// Taking names out of a list of them takes their commas too. A run of names
// standing together leaves with the separator joining it to the neighbour the
// file keeps: what follows the run when another name stands after it, and what
// precedes it when the run closes the list. No cut then stands on another cut,
// and no dangling separator is left behind.
export function clauseCuts(
  text: string,
  clause: ImportEntry,
  cut: readonly string[],
): TextEdit[] {
  const wanted = new Set(cut);
  const bounds = clause.bindings
    .slice()
    .sort((left, right) => left.start - right.start);
  if (bounds.some((one) => wanted.has(one.local)) === false) return [];
  if (bounds.every((one) => wanted.has(one.local))) return [];

  const runs: BoundSpec[][] = [];
  for (const [index, one] of bounds.entries()) {
    if (wanted.has(one.local) === false) continue;
    const before = bounds[index - 1];
    const tail = runs[runs.length - 1];
    if (
      tail !== undefined &&
      before !== undefined &&
      tail[tail.length - 1] === before
    )
      tail.push(one);
    else runs.push([one]);
  }

  const cuts: TextEdit[] = [];
  for (const run of runs) {
    const first = run[0] as BoundSpec;
    const last = run[run.length - 1] as BoundSpec;
    const names = run.map((one) => `\`${one.local}\``).join(", ");
    const next = bounds[bounds.indexOf(last) + 1];
    if (next !== undefined) {
      cuts.push(edit(first.start, next.start, "", `take out ${names}`));
      continue;
    }
    const previous = bounds[bounds.indexOf(first) - 1];
    if (previous !== undefined)
      cuts.push(edit(previous.end, last.end, "", `take out ${names}`));
  }

  return cuts;
}

// The quote style a file writes its specifiers in.
export const quotesFor = (text: string): string =>
  text.includes("'") ? "'" : '"';

// The binding list a file would write for these names: a default first, a
// namespace next, and the rest inside braces, each keeping the alias it chose.
export const bindingListOf = (bindings: readonly BoundSpec[]): string => {
  const single = bindings.find(
    (one) => one.kind === "default" || one.kind === "namespace",
  );
  const named = bindings.filter((one) => one.kind === "named");
  const parts: string[] = [];
  if (single !== undefined)
    parts.push(
      single.kind === "default" ? single.local : `* as ${single.local}`,
    );
  if (named.length > 0)
    parts.push(
      `{ ${named
        .map((one) =>
          one.imported === one.local
            ? one.imported
            : `${one.imported} as ${one.local}`,
        )
        .join(", ")} }`,
    );
  return parts.join(", ");
};

// The line a file would write to bring these names in from that path. Names
// sharing a module share a line, and a line of only type names stays a type
// line.
export function importLineOf(
  bindings: readonly BoundSpec[],
  spec: string,
  quote: string,
  brings: "import" | "export" = "import",
): string {
  const typeOnly = bindings.length > 0 && bindings.every((one) => one.typeOnly);
  return `${brings} ${typeOnly ? "type " : ""}${bindingListOf(bindings)} from ${quote}${spec}${quote};`;
}
