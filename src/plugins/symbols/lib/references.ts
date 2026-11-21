import type { Node } from "web-tree-sitter";

import { countNoteOf } from "../../core/lib/utils/counts";
import { readSource } from "../../core/lib/languages/source";
import { parseWithinBudget, parserFor } from "../../core/lib/languages/runtime";
import { INDEX_PARSE_BUDGET_MS, MAX_REFERENCE_CANDIDATES } from "../constants";
import { DEFINITIONS, DERIVED, NAME_LEAVES, definitionNameOf } from "./grammar";
import { mentionCount, mentions } from "./grep";
import type {
  FileRecord,
  ReferenceRow,
  ReferenceSite,
  SiteRole,
  SymbolDef,
  SymbolIndex,
} from "../types";

const IMPORT_TYPES: ReadonlySet<string> = new Set([
  "import_statement",
  "import_from_statement",
  "import_declaration",
  "import_specifier",
  "import_clause",
  "import_spec",
  "named_imports",
  "namespace_import",
  "aliased_import",
  "use_declaration",
  "use_list",
  "use_as_clause",
  "using_directive",
  "namespace_use_declaration",
  "namespace_use_clause",
  "preproc_include",
  "include_expression",
  "scoped_identifier",
]);

const MEMBER_TYPES: ReadonlySet<string> = new Set([
  "member_expression",
  "selector_expression",
  "attribute",
  "property_access_expression",
  "field_access",
  "navigation_expression",
]);

const TYPE_TYPES: ReadonlySet<string> = new Set([
  "type_annotation",
  "type",
  "union_type",
  "intersection_type",
  "generic_type",
  "array_type",
  "type_reference",
  "object_type",
  "named_type",
  "qualified_type",
  "predefined_type",
  "type_identifier",
  "extends_clause",
  "implements_clause",
  "class_heritage",
  "base_clause",
  "superclass",
  "interface_types",
  "trait",
]);

const ROLE_ORDER: readonly SiteRole[] = [
  "call",
  "read",
  "type",
  "write",
  "member",
  "import",
  "declaration",
];

export interface Declaration {
  path: string;
  symbol: SymbolDef;
}

export interface ReferenceRead {
  declared: Declaration | null;

  others: Declaration[];

  rows: ReferenceRow[];
  sites: number;
  files: number;

  candidates: number;

  truncated: boolean;
}

export async function readReferences(
  index: SymbolIndex,
  name: string,
  file = "",
  scope = "",
): Promise<ReferenceRead> {
  const wanted = name.trim();
  const declared: Declaration | null = findDeclaration(index, wanted, file);
  const others = index.files
    .filter((entry) => entry.path !== declared?.path)
    .flatMap((entry) =>
      entry.symbols
        .filter((symbol) => symbol.name === wanted)
        .map((symbol) => ({ path: entry.path, symbol })),
    );

  const scopePrefix = scope.trim() === "" ? "" : ensureSlash(scope.trim());
  const inScope = index.files.filter(
    (entry) => scopePrefix === "" || entry.path.startsWith(scopePrefix),
  );

  const candidates: { path: string; mentions: number }[] = [];
  for (const entry of inScope) {
    const read = readSource(index.root + "/" + entry.path);
    if (!read.ok) continue;
    if (!mentions(read.text, wanted)) continue;
    candidates.push({
      path: entry.path,
      mentions: mentionCount(read.text, wanted),
    });
  }
  candidates.sort(
    (left, right) =>
      right.mentions - left.mentions || left.path.localeCompare(right.path),
  );
  const truncated = candidates.length > MAX_REFERENCE_CANDIDATES;
  const chosen = candidates.slice(0, MAX_REFERENCE_CANDIDATES);

  const rows: ReferenceRow[] = [];
  let sites = 0;
  for (const candidate of chosen) {
    const found = await sitesOf(index, candidate.path, wanted);
    if (found === null) continue;
    if (found.length === 0) continue;
    sites += found.length;
    rows.push(rowOf(candidate.path, found));
  }
  rows.sort(
    (left, right) =>
      right.sites - left.sites || left.file.localeCompare(right.file),
  );

  return {
    declared,
    others,
    rows,
    sites,
    files: rows.length,
    candidates: candidates.length,
    truncated,
  };
}

function ensureSlash(path: string): string {
  return path.endsWith("/") ? path : `${path}/`;
}

export function findDeclaration(
  index: SymbolIndex,
  name: string,
  file = "",
): Declaration | null {
  const asked = file.trim();
  if (asked !== "") {
    const entry = entryOf(index, asked);
    const symbol = entry?.symbols.find((candidate) => candidate.name === name);
    if (entry !== undefined && symbol !== undefined)
      return { path: entry.path, symbol };
  }
  const found = index.symbols
    .filter((hit) => hit.symbol.name === name)
    .sort(
      (left, right) =>
        right.files_touching - left.files_touching ||
        left.path.localeCompare(right.path),
    )[0];
  return found === undefined
    ? null
    : { path: found.path, symbol: found.symbol };
}

export function entryOf(
  index: SymbolIndex,
  path: string,
): FileRecord | undefined {
  const clean = path.trim().replace(/^\.\//u, "");
  const direct = index.byPath.get(clean);
  if (direct !== undefined) return direct;
  const base = clean.split("/").pop() ?? "";
  return [...index.byPath.values()].find(
    (entry) => entry.path === clean || entry.path.endsWith(`/${base}`),
  );
}

async function sitesOf(
  index: SymbolIndex,
  path: string,
  name: string,
): Promise<ReferenceSite[] | null> {
  const entry = index.byPath.get(path);
  if (entry === undefined) return null;
  const parser = await parserFor(entry.language);
  if (parser === null) return null;
  const read = readSource(`${index.root}/${path}`);
  if (!read.ok) return null;

  const { tree } = parseWithinBudget(parser, read.text, INDEX_PARSE_BUDGET_MS);
  if (tree === null) return null;

  const sites = nameSites(tree.rootNode, name, path);
  tree.delete();
  return sites;
}

function nameSites(root: Node, name: string, path: string): ReferenceSite[] {
  const sites: ReferenceSite[] = [];
  let visited = 0;

  const visit = (node: Node): void => {
    if (visited++ > 120_000) return;
    if (node.childCount === 0) {
      if (NAME_LEAVES.has(node.type) && node.text.trim() === name)
        sites.push(siteOf(node, name, path));
      return;
    }
    for (const child of node.children) visit(child);
  };

  visit(root);
  return sites;
}

function siteOf(node: Node, name: string, path: string): ReferenceSite {
  const role = roleOf(node, name);
  const member = isMemberName(node);
  return {
    path,
    line: node.startPosition.row + 1,
    role,
    through: member ? "member" : role === "import" ? "import" : "bare",
  };
}

const CALLER_FIELD: Record<string, string> = {
  call_expression: "function",
  call: "method",
  method_invocation: "name",
  new_expression: "constructor",
};

const WRITE_FIELD: Record<string, string> = {
  assignment_expression: "left",
  assignment: "left",
};

function roleOf(node: Node, name: string): SiteRole {
  if (node.parent === null) return "read";
  if (definesName(node, name)) return "declaration";
  if (isImportUse(node)) return "import";
  if (isCallee(node)) return "call";
  if (isAssignmentTarget(node)) return "write";
  if (isTypeUse(node)) return "type";
  if (isMemberName(node)) return "member";
  return "read";
}

function definesName(node: Node, name: string): boolean {
  const owner = definitionOwner(node);
  return owner !== null && definitionNameOf(owner) === name;
}

function isCallee(node: Node): boolean {
  const parent = node.parent;
  if (parent === null) return false;

  const field = CALLER_FIELD[parent.type];
  if (field !== undefined && fieldOf(parent, field, node)) return true;

  if (parent.type === "command")
    return parent
      .descendantsOfType("command_name")
      .some((inner) => inner.id === node.id);

  return isMemberName(node) && isCalledMember(parent);
}

function isAssignmentTarget(node: Node): boolean {
  const parent = node.parent;
  if (parent === null) return false;
  const field = WRITE_FIELD[parent.type];
  return field !== undefined && fieldOf(parent, field, node);
}

function definitionOwner(node: Node): Node | null {
  let ancestor = node.parent;
  for (let hops = 0; ancestor !== null && hops < 3; hops++) {
    if (
      DEFINITIONS[ancestor.type] !== undefined ||
      DERIVED[ancestor.type] !== undefined
    )
      return ancestor;
    ancestor = ancestor.parent;
  }
  return null;
}

function isImportUse(node: Node): boolean {
  let ancestor: Node | null = node.parent;
  for (let hops = 0; ancestor !== null && hops < 8; hops++) {
    if (IMPORT_TYPES.has(ancestor.type)) return true;
    ancestor = ancestor.parent;
  }
  return false;
}

function isTypeUse(node: Node): boolean {
  if (node.type === "type_identifier") return true;
  let ancestor: Node | null = node.parent;
  for (let hops = 0; ancestor !== null && hops < 4; hops++) {
    if (TYPE_TYPES.has(ancestor.type)) return true;
    ancestor = ancestor.parent;
  }
  return false;
}

function isMemberName(node: Node): boolean {
  const parent = node.parent;
  if (parent === null || !MEMBER_TYPES.has(parent.type)) return false;

  return !fieldOf(parent, "object", node) && !fieldOf(parent, "operand", node);
}

function isCalledMember(parent: Node): boolean {
  const holder = parent.parent;
  if (holder === null) return false;
  if (holder.type === "call_expression")
    return fieldOf(holder, "function", parent);
  return holder.type === "call" || holder.type === "method_invocation";
}

function fieldOf(parent: Node, field: string, node: Node): boolean {
  return parent.childForFieldName(field)?.id === node.id;
}

function rowOf(path: string, sites: readonly ReferenceSite[]): ReferenceRow {
  const counts = new Map<SiteRole, number>();
  const through = new Map<string, number>();
  let first = Number.MAX_SAFE_INTEGER;
  for (const site of sites) {
    counts.set(site.role, (counts.get(site.role) ?? 0) + 1);
    through.set(site.through, (through.get(site.through) ?? 0) + 1);
    if (site.line < first) first = site.line;
  }
  const roles = countNoteOf(counts, ROLE_ORDER);
  const reached = [...through.entries()].sort(
    (left, right) => right[1] - left[1],
  )[0]?.[0];

  return {
    file: path,
    sites: sites.length,
    first,
    roles,
    through: reached ?? "bare",
  };
}
