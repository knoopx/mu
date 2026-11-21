// The spelling the JavaScript family uses for a name, and the nodes that bind
// one. The tables are deliberately narrow: they cover the grammars the plugin
// rewrites, and a node type it has never seen is left alone rather than guessed.
import type { Node } from "web-tree-sitter";

export const NAME_LEAVES: ReadonlySet<string> = new Set([
  "identifier",
  "type_identifier",
  "property_identifier",
  "private_property_identifier",
  "shorthand_property_identifier",
  "shorthand_property_identifier_pattern",
  "jsx_identifier",
]);

// A node whose name field binds a project name. The value names the kind the
// answer calls the definition.
export const BOUND: Record<string, string> = {
  function_declaration: "function",
  generator_function_declaration: "function",
  class_declaration: "class",
  abstract_class_declaration: "class",
  interface_declaration: "interface",
  enum_declaration: "enum",
  type_alias_declaration: "type",
  internal_module: "namespace",
  module: "namespace",
};

// A node that binds a name in its name field, but only as part of a wider
// statement: `const a = 1, b = 2` binds twice through variable_declarator.
export const DERIVED: Record<string, string> = {
  variable_declarator: "variable",
};

// Parameters and destructured locals bind a name too, and a name can be a
// parameter of one function and a module's symbol elsewhere.
export const PARAMETER_HOSTS: ReadonlySet<string> = new Set([
  "required_parameter",
  "optional_parameter",
  "formal_parameter",
  "rest_pattern",
  "assignment_pattern",
]);

// A pattern binds its locals as direct children: `const [a, b] = list`.
export const PATTERN_HOSTS: ReadonlySet<string> = new Set([
  "array_pattern",
  "object_pattern",
]);

// A declaration whose body can hold a nested definition of its own.
export const SCOPING_NODES: ReadonlySet<string> = new Set([
  ...Object.keys(BOUND),
  "arrow_function",
  "function_expression",
  "function",
  "method_definition",
  "class_body",
  "statement_block",
  "internal_module",
]);

// The name a member access reaches is not a project name: `row.key` names a
// property, and a rename of a variable called `key` must not touch it.
export const MEMBER_HOSTS: Record<string, string> = {
  pair: "key",
  pair_pattern: "key",
  method_definition: "name",
  method_signature: "name",
  property_signature: "name",
  public_field_definition: "name",
  jsx_attribute: "name",
  enum_assignment: "name",
};

export const TYPE_HOSTS: ReadonlySet<string> = new Set([
  "type_annotation",
  "type_parameter",
  "union_type",
  "intersection_type",
  "generic_type",
  "array_type",
  "tuple_type",
  "function_type",
  "extends_clause",
  "implements_clause",
  "class_heritage",
  "type_alias_declaration",
  "satisfies_expression",
  "as_expression",
]);

// A name that stands for both a property and a local at once: `{ row }` and
// `const { row } = value`. The plugin holds these rather than pick a reading.
export const AMBIGUOUS_LEAVES: ReadonlySet<string> = new Set([
  "shorthand_property_identifier",
  "shorthand_property_identifier_pattern",
]);

export const MEMBER_LEAVES: ReadonlySet<string> = new Set([
  "property_identifier",
  "private_property_identifier",
]);

const NAME_HOPS = 6;

export const isNameLeaf = (node: Node): boolean => NAME_LEAVES.has(node.type);

export function insideHost(node: Node, hosts: ReadonlySet<string>): boolean {
  let ancestor = node.parent;
  for (let hop = 0; ancestor !== null && hop < NAME_HOPS; hop++) {
    if (hosts.has(ancestor.type)) return true;
    ancestor = ancestor.parent;
  }
  return false;
}

export const holdsField = (parent: Node, field: string, node: Node): boolean =>
  parent.childForFieldName(field)?.id === node.id;

// The kind of definition this node names, when it is the name of one. A name
// used anywhere else answers "".
export function bindingKindOf(node: Node): string {
  const parent = node.parent;
  if (parent === null) return "";

  const kind = BOUND[parent.type] ?? DERIVED[parent.type];
  if (kind !== undefined && holdsField(parent, "name", node)) return kind;

  if (PARAMETER_HOSTS.has(parent.type)) return "parameter";
  if (PATTERN_HOSTS.has(parent.type)) return "variable";
  if (parent.type === "pair_pattern" && holdsField(parent, "value", node))
    return "variable";

  return "";
}

// A member name: `obj.row`, `{ row: 1 }`, `class { row() {} }`, `<Tag row />`.
export function isMemberName(node: Node): boolean {
  if (MEMBER_LEAVES.has(node.type)) return true;
  const parent = node.parent;
  if (parent === null) return false;
  const field = MEMBER_HOSTS[parent.type];
  return field !== undefined && holdsField(parent, field, node);
}
