import type { Node } from "web-tree-sitter";

import {
  AMBIGUOUS_LEAVES,
  SCOPING_NODES,
  TYPE_HOSTS,
  bindingKindOf,
  insideHost,
  isMemberName,
  isNameLeaf,
} from "./terms";

export type SiteRole =
  | "declaration"
  | "source"
  | "alias"
  | "type"
  | "member"
  | "held"
  | "use";

export interface NameSite {
  name: string;
  start: number;
  end: number;
  line: number;
  role: SiteRole;
}

export interface Declaration {
  name: string;
  kind: string;

  line: number;
  endLine: number;

  // The statement the module holds the definition in: what an extract lifts.
  statementStart: number;
  statementEnd: number;
  statementType: string;

  exported: boolean;

  // The text a nested definition reaches no further than, when it is nested.
  scopeStart: number;
  scopeEnd: number;
  nested: boolean;
}

const VISIT_LIMIT = 120_000;

export interface NameLeaf {
  name: string;
  start: number;
  end: number;
}

// Every name the file spells, whatever it is: an unused sweep asks about many
// names at once and would otherwise parse the file once per name.
export function everyNameLeaf(root: Node): NameLeaf[] {
  const leaves: NameLeaf[] = [];
  let visited = 0;

  const visit = (node: Node): void => {
    if (visited++ > VISIT_LIMIT) return;
    if (isNameLeaf(node))
      leaves.push({
        name: node.text,
        start: node.startIndex,
        end: node.endIndex,
      });
    for (const child of node.children) visit(child);
  };

  visit(root);
  return leaves;
}

// Every place the file spells the name as a name, with what that spelling is.
export function nameSites(root: Node, name: string): NameSite[] {
  const sites: NameSite[] = [];
  let visited = 0;

  const visit = (node: Node): void => {
    if (visited++ > VISIT_LIMIT) return;
    if (isNameLeaf(node) && node.text === name) sites.push(siteOf(node, name));
    for (const child of node.children) visit(child);
  };

  visit(root);
  return sites;
}

function siteOf(node: Node, name: string): NameSite {
  return {
    name,
    start: node.startIndex,
    end: node.endIndex,
    line: node.startPosition.row + 1,
    role: roleOf(node),
  };
}

function roleOf(node: Node): SiteRole {
  const parent = node.parent;

  if (AMBIGUOUS_LEAVES.has(node.type)) return "held";

  if (parent !== null && SPECIFIER_HOSTS.has(parent.type))
    return specifierSide(parent, node) === "local" ? "alias" : "source";

  if (bindingKindOf(node) !== "") return "declaration";
  if (isMemberName(node)) return "member";
  if (node.type === "type_identifier" || insideHost(node, TYPE_HOSTS))
    return "type";

  return "use";
}

const SPECIFIER_HOSTS: ReadonlySet<string> = new Set([
  "import_specifier",
  "export_specifier",
]);

// `import { name as local }` spells the other module's name first and this
// file's binding second; the same shape stands in `export { name as other }`.
function specifierSide(specifier: Node, node: Node): "source" | "local" {
  const parts = specifier.children.filter((child) => isNameLeaf(child));
  const at = parts.findIndex((part) => part.id === node.id);
  return at > 0 ? "local" : "source";
}

const isScopeOwner = (node: Node): boolean => SCOPING_NODES.has(node.type);

// The definition a nested binding belongs to, when it has one. The first
// definition on the way out is the binding's own, so it is stepped over.
function enclosingDefinition(node: Node): Node | null {
  let current: Node | null = node.parent;

  while (current !== null) {
    if (isScopeOwner(current) && !bindsName(current, node)) return current;
    current = current.parent;
  }

  return null;
}

const bindsName = (owner: Node, node: Node): boolean =>
  owner.childForFieldName("name")?.id === node.id;

function moduleStatementOf(node: Node): Node {
  let current: Node = node;
  while (current.parent !== null && current.parent.type !== "program")
    current = current.parent;
  return current;
}

// The names a file puts back out with a bare `export { ... }`.
export function bareExportNames(root: Node): string[] {
  const names: string[] = [];
  for (const statement of root.children) {
    if (statement.type !== "export_statement") continue;
    if (statement.childForFieldName("source") !== null) continue;
    const clause = statement.children.find(
      (child) => child.type === "export_clause",
    );
    if (clause === undefined) continue;
    for (const specifier of clause.children) {
      if (specifier.type !== "export_specifier") continue;
      const named = specifier.children.filter((child) => isNameLeaf(child))[0];
      if (named !== undefined) names.push(named.text);
    }
  }
  return names;
}

// Every definition the file holds, whatever it is named: an extract asks what
// the moved text leans on, and that question is about the other names.
export function everyDeclaration(root: Node): Declaration[] {
  const bare = new Set(bareExportNames(root));
  const found: Declaration[] = [];
  let visited = 0;

  const visit = (node: Node): void => {
    if (visited++ > VISIT_LIMIT) return;
    if (isNameLeaf(node)) {
      const kind = bindingKindOf(node);
      if (kind !== "") found.push(declarationOf(node, node.text, kind, bare));
    }
    for (const child of node.children) visit(child);
  };

  visit(root);
  return found;
}

export function declarationsOf(root: Node, name: string): Declaration[] {
  const found: Declaration[] = [];
  const bare = new Set(bareExportNames(root));
  let visited = 0;

  const visit = (node: Node): void => {
    if (visited++ > VISIT_LIMIT) return;

    if (isNameLeaf(node) && node.text === name) {
      const kind = bindingKindOf(node);
      if (kind !== "") found.push(declarationOf(node, name, kind, bare));
    }

    for (const child of node.children) visit(child);
  };

  visit(root);
  return found;
}

function declarationOf(
  node: Node,
  name: string,
  kind: string,
  bare: ReadonlySet<string>,
): Declaration {
  const statement = moduleStatementOf(node);
  const owner = enclosingDefinition(node);

  return {
    name,
    kind,
    line: node.startPosition.row + 1,
    endLine: node.endPosition.row + 1,
    statementStart: statement.startIndex,
    statementEnd: statement.endIndex,
    statementType: statement.type,
    exported: statement.type === "export_statement" || bare.has(name),
    scopeStart: owner?.startIndex ?? 0,
    scopeEnd: owner?.endIndex ?? 0,
    nested: owner !== null,
  };
}

// The hosts whose member name is a definition of its own: a class method, a
// field, an interface property, an enum entry. These are the definitions a
// member rename starts from.
const MEMBER_DEFINITIONS: ReadonlySet<string> = new Set([
  "method_definition",
  "method_signature",
  "property_signature",
  "public_field_definition",
  "enum_assignment",
]);

export function memberDeclarationsOf(root: Node, name: string): NameSite[] {
  return nameSites(root, name).filter(
    (site) => site.role === "member" && hostIsDefinition(root, site),
  );
}

// The site carries no node, so the host is found again by its byte offset.
function hostIsDefinition(root: Node, site: NameSite): boolean {
  const node = root.descendantForIndex(site.start);
  return node !== null && MEMBER_DEFINITIONS.has(node.parent?.type ?? "");
}
