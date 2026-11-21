import type { SymbolKind } from "../types";

export interface DefinitionRule {
  kind: SymbolKind;

  container?: boolean;

  callable?: boolean;
}

export const DEFINITIONS: Record<string, DefinitionRule> = {
  function_declaration: { kind: "function", callable: true },
  generator_function_declaration: { kind: "function", callable: true },
  function_definition: { kind: "function", callable: true },
  function_item: { kind: "function", callable: true },
  function_signature: { kind: "method" },
  function_signature_item: { kind: "method" },

  method_definition: { kind: "method", callable: true },
  method_declaration: { kind: "method", callable: true },
  method_signature: { kind: "method" },
  method_elem: { kind: "method" },

  method: { kind: "method", callable: true },
  singleton_method: { kind: "method", callable: true },
  constructor_declaration: { kind: "constructor", callable: true },

  class_declaration: { kind: "class", container: true },
  abstract_class_declaration: { kind: "class", container: true },
  class: { kind: "class", container: true },
  class_definition: { kind: "class", container: true },
  class_specifier: { kind: "class", container: true },
  record_declaration: { kind: "class", container: true },
  struct_specifier: { kind: "struct", container: true },
  union_specifier: { kind: "struct", container: true },
  interface_declaration: { kind: "interface", container: true },
  trait_declaration: { kind: "trait", container: true },
  trait_item: { kind: "trait", container: true },
  enum_declaration: { kind: "enum", container: true },
  enum_item: { kind: "enum", container: true },
  enum_specifier: { kind: "enum", container: true },
  impl_item: { kind: "impl", container: true },
  struct_item: { kind: "struct", container: true },
  union_item: { kind: "struct", container: true },

  module: { kind: "module", container: true },
  mod_item: { kind: "module", container: true },
  namespace_declaration: { kind: "namespace", container: true },
  namespace_definition: { kind: "namespace", container: true },
  internal_module: { kind: "namespace", container: true },

  type_alias_declaration: { kind: "type" },
  type_item: { kind: "type" },
  alias_declaration: { kind: "type" },

  const_item: { kind: "constant" },
  static_item: { kind: "constant" },

  public_field_definition: { kind: "field" },
  property_signature: { kind: "field" },
  property_declaration: { kind: "property" },
};

export type DerivedRule = "declaration" | "go_type" | "member";

export const DERIVED: Record<string, DerivedRule> = {
  variable_declarator: "declaration",
  variable_assignment: "declaration",
  assignment: "declaration",
  const_spec: "declaration",
  var_spec: "declaration",
  const_element: "declaration",
  type_spec: "go_type",
  field_declaration: "member",
  property_element: "member",
};

export const NAME_LEAVES: ReadonlySet<string> = new Set([
  "identifier",
  "type_identifier",
  "property_identifier",
  "field_identifier",
  "shorthand_property_identifier",
  "shorthand_property_identifier_pattern",
  "rest_pattern",
  "implicit_default_function",
  "name",
  "constant",
  "variable_name",
  "word",
  "namespace_identifier",
  "package_identifier",
  "scoped_identifier",
  "operator_identifier",
  "attribute",
]);

export const NAME_FIELDS: readonly string[] = [
  "name",
  "declarator",
  "definition",
  "type",
  "trait",
  "left",
  "path",
];

export const NAME_HOPS = 3;

export function definitionNameOf(node: {
  childForFieldName(field: string): NameNode | null;
  type: string;
}): string {
  for (const field of NAME_FIELDS) {
    const child = node.childForFieldName(field);
    if (child === null) continue;
    const name = nameThroughField(field, child);
    if (name !== "") return name;
  }
  return "";
}

function nameThroughField(field: string, child: NameNode): string {
  if (field === "type" || field === "trait")
    return isNameLeaf(child) ? cleanName(child.type, child.text) : "";
  return leafNameOf(child);
}

interface NameNode {
  type: string;
  text: string;
  childForFieldName(field: string): NameNode | null;
  namedChildren: NameNode[];
}

export function leafNameOf(node: NameNode, depth = NAME_HOPS): string {
  if (NAME_LEAVES.has(node.type)) return cleanName(node.type, node.text);
  if (depth <= 0) return "";
  for (const field of NAME_FIELDS) {
    const child = node.childForFieldName(field);
    if (child === null) continue;
    const name = leafNameOf(child, depth - 1);
    if (name !== "") return name;
  }
  for (const child of node.namedChildren) {
    const name = leafNameOf(child, depth - 1);
    if (name !== "") return name;
  }
  return "";
}

export function isNameLeaf(node: { type: string }): boolean {
  return NAME_LEAVES.has(node.type);
}

export function definitionNamesOf(node: {
  namedChildren: NameNode[];
  childForFieldName(field: string): NameNode | null;
}): string[] {
  const names: string[] = [];
  const push = (value: string): void => {
    if (value !== "" && !names.includes(value)) names.push(value);
  };
  for (const child of node.namedChildren) {
    if (NAME_LEAVES.has(child.type)) push(cleanName(child.type, child.text));
  }
  for (const field of NAME_FIELDS) {
    const child = node.childForFieldName(field);
    if (child === null) continue;
    push(nameThroughField(field, child));
  }
  return names;
}

export function cleanName(type: string, text: string): string {
  if (type === "rest_pattern") return text.replace(/^\.\.\./u, "");
  if (text.startsWith("$")) return text.slice(1);
  return text.trim();
}

export function functionOrMethod(kind: SymbolKind, parent: string): SymbolKind {
  if (parent === "" || kind !== "function") return kind;
  return "method";
}

export function shapeKind(
  kind: SymbolKind,
  name: string,
  parent: string,
): SymbolKind {
  if (parent !== "" && name === parent)
    return kind === "function" || kind === "method" || kind === "constructor"
      ? "constructor"
      : kind;
  return functionOrMethod(kind, parent);
}

export function holdsMembers(
  rule: DefinitionRule | undefined,
  kind: SymbolKind,
): boolean {
  if (rule !== undefined) return rule.container === true;
  return DERIVED_CONTAINERS.has(kind);
}

const DERIVED_CONTAINERS: ReadonlySet<SymbolKind> = new Set([
  "class",
  "struct",
  "interface",
  "trait",
  "enum",
  "module",
  "namespace",
  "impl",
]);

export function exportedByCapital(language: string): boolean {
  return language === "go";
}
