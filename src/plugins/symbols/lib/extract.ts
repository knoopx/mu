import type { Node } from "web-tree-sitter";

import type { SourceLanguage } from "../../core/lib/languages/languages";
import type { DefinitionRule } from "./grammar";
import { MAX_SYMBOLS_PER_FILE } from "../constants";
import {
  cleanName,
  DEFINITIONS,
  DERIVED,
  definitionNameOf,
  definitionNamesOf,
  leafNameOf,
  exportedByCapital,
  functionOrMethod,
  holdsMembers,
  isNameLeaf,
  shapeKind,
} from "./grammar";
import type { ImportClause, SymbolDef, SymbolKind } from "../types";

const MAX_NODES = 120_000;

export interface Extracted {
  symbols: SymbolDef[];
  imports: ImportClause[];

  partial: boolean;
}

const NAME_IS_CONSTANT = /^[A-Z][A-Z0-9_]*$/u;

const CALLABLE_VALUES = new Set([
  "arrow_function",
  "function",
  "function_expression",
  "generator_function",
  "function_literal",
  "lambda",
  "method_definition",
]);

const IMPORT_NODES: Record<string, readonly string[]> = {
  typescript: ["import_statement", "export_statement", "call_expression"],
  tsx: ["import_statement", "export_statement", "call_expression"],
  javascript: ["import_statement", "export_statement", "call_expression"],
  python: ["import_statement", "import_from_statement", "call"],
  go: ["import_declaration"],
  rust: ["use_declaration"],
  java: ["import_declaration"],
  ruby: ["call"],
  php: ["namespace_use_declaration", "include_expression"],
  csharp: ["using_directive"],
  cpp: ["preproc_include"],
  bash: ["command"],
};

const BUILTIN_PREFIX = /^(node:|npm:|jsr:|file:|std::|core::|alloc::)/u;

export function extract(
  root: Node,
  text: string,
  language: SourceLanguage,
): Extracted {
  const symbols: SymbolDef[] = [];
  let visited = 0;
  let partial = false;

  const signatureAt = signatureReader(text);

  const walk = (node: Node, parent: string, inBody: boolean): void => {
    if (visited++ > MAX_NODES || symbols.length >= MAX_SYMBOLS_PER_FILE) {
      partial = true;
      return;
    }

    const declared = declarationOf(node, language, parent, inBody);
    if (declared === null) {
      for (const child of node.children) walk(child, parent, inBody);
      return;
    }

    let nextParent = parent;
    let nextBody = inBody;
    for (const entry of declared.entries) {
      symbols.push(symbolOf(node, entry, parent, language, signatureAt));
      if (holdsMembers(declared.rule, entry.kind)) nextParent = entry.name;
    }
    if (declared.scopesBody) nextBody = true;

    for (const child of node.children) {
      if (declared.skipDerived && DERIVED[child.type] !== undefined) continue;
      walk(child, nextParent, nextBody);
    }
  };

  walk(root, "", false);
  return {
    symbols: oncePerName(symbols),
    imports: importsOf(root, language),
    partial,
  };
}

interface OutlineEntry {
  kind: SymbolKind;
  name: string;
}

interface Declaration {
  entries: OutlineEntry[];

  rule: DefinitionRule | undefined;

  scopesBody: boolean;

  skipDerived: boolean;
}

function declarationOf(
  node: Node,
  language: SourceLanguage,
  parent: string,
  inBody: boolean,
): Declaration | null {
  const rule = DEFINITIONS[node.type];
  const derived = DERIVED[node.type];
  const local = derived === "declaration" && inBody;
  if (rule === undefined && (derived === undefined || local)) return null;

  const entries =
    rule === undefined ? derivedEntries(node, parent) : ruleEntries(node, rule);

  return {
    entries: entries.map((entry) => ({
      kind: shapeKind(entry.kind, entry.name, parent),
      name: entry.name,
    })),
    rule,
    scopesBody: rule?.callable === true,
    skipDerived: entries.length > 0 && derived !== undefined,
  };
}

function ruleEntries(node: Node, rule: DefinitionRule): OutlineEntry[] {
  const name = definitionNameOf(node);
  return name === "" ? [] : [{ kind: rule.kind, name }];
}

function derivedEntries(node: Node, parent: string): OutlineEntry[] {
  const kind = derivedKind(node, parent);
  return derivedNames(node).map((name) => ({ kind, name }));
}

function symbolOf(
  node: Node,
  entry: OutlineEntry,
  parent: string,
  language: SourceLanguage,
  signatureAt: (node: Node) => string,
): SymbolDef {
  return {
    kind: entry.kind,
    name: entry.name,
    line: node.startPosition.row + 1,
    endLine: node.endPosition.row + 1,
    parent,
    exported: isExported(node, entry.name, language),
    signature: signatureAt(node),
  };
}

const signatureReader =
  (text: string): ((node: Node) => string) =>
  (node: Node): string => {
    const from = Math.max(0, text.lastIndexOf("\n", node.startIndex) + 1);
    const to = text.indexOf("\n", node.startIndex);
    return text.slice(from, to < 0 ? text.length : to).trim();
  };

function oncePerName(symbols: SymbolDef[]): SymbolDef[] {
  const seen = new Set<string>();
  return symbols.filter((symbol) => {
    const key = `${symbol.name}:${String(symbol.line)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function derivedNames(node: Node): string[] {
  if (DERIVED[node.type] === "member") return memberNames(node);

  const left = node.childForFieldName("left");
  if (
    (node.type === "assignment" || node.type === "variable_assignment") &&
    left !== null &&
    !isNameLeaf(left)
  )
    return [];

  const declarators = node.namedChildren.filter(
    (child) => child.type === "variable_declarator",
  );
  if (declarators.length > 1)
    return declarators.map((child) => definitionNameOf(child)).filter(onName);

  const names = definitionNamesOf(node);
  return names;
}

function memberNames(node: Node): string[] {
  const declarators = node.namedChildren.filter(
    (child) => child.type === "variable_declarator",
  );
  if (declarators.length > 0)
    return declarators.map((child) => definitionNameOf(child)).filter(onName);
  const named =
    node.childForFieldName("name") ?? node.childForFieldName("declarator");
  if (named !== null && isNameLeaf(named))
    return [cleanName(named.type, named.text)];
  const one = leafNameOf(node);
  return one === "" ? [] : [one];
}

const GO_SHAPE: Record<string, SymbolKind> = {
  struct_type: "struct",
  interface_type: "interface",
  enum_type: "enum",
  union_type: "type",
};

const CLASS_VALUE_TYPES = new Set(["class", "class_definition"]);

const CONSTANT_NODES = new Set(["const_spec", "const_element"]);

const ASSIGNMENT_NODES = new Set(["assignment", "variable_assignment"]);

function derivedKind(node: Node, parent: string): SymbolKind {
  return (
    kindOfNode(node, parent) ??
    kindOfValue(
      node.childForFieldName("value") ?? node.childForFieldName("right"),
      parent,
    ) ??
    kindOfBinding(node, parent)
  );
}

function kindOfNode(node: Node, parent: string): SymbolKind | null {
  switch (DERIVED[node.type]) {
    case "go_type":
      return GO_SHAPE[node.childForFieldName("type")?.type ?? ""] ?? "type";
    case "member":
      return parent === "" ? "variable" : "field";
    default:
      return null;
  }
}

function kindOfValue(value: Node | null, parent: string): SymbolKind | null {
  const type = value?.type ?? "";
  if (CALLABLE_VALUES.has(type)) return functionOrMethod("function", parent);
  if (CLASS_VALUE_TYPES.has(type)) return "class";
  return null;
}

function kindOfBinding(node: Node, parent: string): SymbolKind {
  if (CONSTANT_NODES.has(node.type)) return "constant";
  if (ASSIGNMENT_NODES.has(node.type)) {
    if (parent !== "") return "field";
    return NAME_IS_CONSTANT.test(node.childForFieldName("left")?.text ?? "")
      ? "constant"
      : "variable";
  }

  return node.parent?.children[0]?.text === "const" ? "constant" : "variable";
}

function isExported(
  node: Node,
  name: string,
  language: SourceLanguage,
): boolean {
  if (exportedByCapital(language)) return /^[A-Z]/u.test(name);
  for (const child of node.children) {
    const type = child.type;
    if (!/modifier|visibility|accessibility/u.test(type)) continue;
    if (/\b(pub|public|internal|protected)\b/u.test(child.text)) return true;
  }

  let ancestor = node.parent;
  for (let hops = 0; ancestor !== null && hops < 6; hops++) {
    if (DEFINITIONS[ancestor.type] !== undefined) break;
    if (ancestor.type.startsWith("export_")) return true;
    ancestor = ancestor.parent;
  }
  const statement = node.parent;
  if (statement !== null && statement.children[0]?.text === "declare")
    return true;
  return false;
}

function importsOf(root: Node, language: SourceLanguage): ImportClause[] {
  const clauses: ImportClause[] = [];
  const push = (clause: ImportClause | null): void => {
    if (clause === null) return;
    const specifier = clause.specifier.trim();
    if (specifier === "") return;
    clauses.push({ ...clause, specifier });
  };

  for (const type of IMPORT_NODES[language] ?? []) {
    for (const node of root.descendantsOfType(type)) {
      for (const clause of clausesOf(node, language)) push(clause);
    }
  }
  return clauses;
}

function clausesOf(node: Node, language: SourceLanguage): ImportClause[] {
  switch (node.type) {
    case "import_statement":
      return language === "python"
        ? [pythonImport(node)]
        : [moduleImport(node, language)];
    case "import_from_statement":
      return [pythonFromImport(node)];
    case "export_statement": {
      const source = node.childForFieldName("source");
      if (source === null) return [];
      return [
        {
          specifier: stringOf(source),
          names: importedNames(node),
          type_only: false,
          line: node.startPosition.row + 1,
        },
      ];
    }
    case "call_expression":
      return requireOf(node);
    case "call":
      return rubyRequireOf(node);
    case "command":
      return shellSourceOf(node);
    case "import_declaration":
      return goOrJavaImports(node);
    case "use_declaration":
      return rustUseOf(node);
    case "namespace_use_declaration":
      return phpUseOf(node);
    case "include_expression":
      return phpIncludeOf(node);
    case "using_directive":
      return [
        {
          specifier: dottedOf(node),
          names: [],
          type_only: false,
          line: node.startPosition.row + 1,
        },
      ];
    case "preproc_include": {
      const path = node.childForFieldName("path");
      if (path === null) return [];
      return [
        {
          specifier: stringOf(path),
          names: [],
          type_only: false,
          line: node.startPosition.row + 1,
        },
      ];
    }
    default:
      return [];
  }
}

const lineOf = (node: Node): number => node.startPosition.row + 1;

function stringOf(node: Node): string {
  const inner = node.namedChildren.find((child) =>
    /string_fragment|interpreted_string_literal_content|string_content/u.test(
      child.type,
    ),
  );
  const text = inner?.text ?? node.text;
  return text.replace(/^["'`<]|["'`>]$/gu, "").trim();
}

function moduleImport(node: Node, language: SourceLanguage): ImportClause {
  const source = node.childForFieldName("source");
  return {
    specifier: source === null ? "" : stringOf(source),
    names: importedNames(node),
    type_only:
      /^import\s+type\s/u.test(node.text) ||
      /^export\s+type\s/u.test(node.text) ||
      (language === "tsx" && /^import\s/u.test(node.text) && false),
    line: lineOf(node),
  };
}

function importedNames(node: Node): string[] {
  const names: string[] = [];
  const add = (name: string): void => {
    const clean = name.trim();
    if (clean !== "" && !names.includes(clean)) names.push(clean);
  };
  for (const spec of node.descendantsOfType("import_specifier")) {
    const alias = spec.childForFieldName("alias");
    const name = spec.childForFieldName("name");
    add(alias?.text ?? name?.text ?? "");
  }
  for (const spec of node.descendantsOfType("namespace_import"))
    add(spec.descendantsOfType("identifier")[0]?.text ?? "*");
  const clause = node.childForFieldName("import_clause");
  if (clause !== null)
    add(
      clause.namedChildren.find((child) => child.type === "identifier")?.text ??
        "",
    );
  for (const spec of node.descendantsOfType("scoped_import_clause")) {
    for (const use of spec.descendantsOfType("use_as_clause")) {
      add(use.childForFieldName("alias")?.text ?? "");
    }
  }
  return names;
}

function requireOf(node: Node): ImportClause[] {
  if (node.childForFieldName("function")?.text !== "require") return [];
  const args = node.childForFieldName("arguments");
  const literal = args?.namedChildren.find((child) =>
    /string/u.test(child.type),
  );
  if (!literal) return [];
  const bound = node.parent;
  const names: string[] = [];
  if (bound !== null) {
    const declarator = bound.childForFieldName("name");
    if (declarator !== null) {
      if (declarator.type === "object_pattern" || declarator.type === "array")
        for (const spec of declarator.descendantsOfType(
          "shorthand_property_identifier_pattern",
        ))
          names.push(spec.text);
      else names.push(declarator.text);
    }
  }
  return [
    {
      specifier: stringOf(literal),
      names,
      type_only: false,
      line: lineOf(node),
    },
  ];
}

function pythonImport(node: Node): ImportClause {
  const name = node.childForFieldName("name");
  return {
    specifier: name?.text ?? "",
    names: [name?.text.split(".").pop() ?? ""],
    type_only: false,
    line: lineOf(node),
  };
}

function pythonFromImport(node: Node): ImportClause {
  const module = node.childForFieldName("module_name");
  const names: string[] = [];
  for (const child of node.children) {
    if (child.type === "aliased_import") {
      names.push(
        child.childForFieldName("alias")?.text ??
          child.childForFieldName("name")?.text ??
          "",
      );
    } else if (child.type === "dotted_name" || child.type === "identifier")
      names.push(child.text);
  }
  return {
    specifier: module?.text ?? "",
    names: names.filter(onName),
    type_only: false,
    line: lineOf(node),
  };
}

function goOrJavaImports(node: Node): ImportClause[] {
  const out: ImportClause[] = [];
  for (const spec of node.descendantsOfType("import_spec")) {
    const path = spec.childForFieldName("path");
    if (path === null) continue;
    const specifier = stringOf(path);
    const alias = spec.childForFieldName("name")?.text ?? "";
    out.push({
      specifier,
      names: [alias !== "" ? alias : (specifier.split("/").pop() ?? "")],
      type_only: false,
      line: lineOf(spec),
    });
  }
  for (const scoped of node.descendantsOfType("scoped_identifier")) {
    const name = scoped.childForFieldName("name")?.text ?? "";
    if (name === "") continue;
    out.push({
      specifier: scoped.text.replace(/\.\*$/u, ""),
      names: [name],
      type_only: false,
      line: lineOf(node),
    });
  }
  return out;
}

function rustUseOf(node: Node): ImportClause[] {
  const argument = node.childForFieldName("argument");
  if (argument === null) return [];
  const path = argument.text;
  const group = argument.descendantsOfType("use_list")[0];
  if (group === undefined)
    return [
      {
        specifier: path,
        names: [path.split("::").pop() ?? path],
        type_only: false,
        line: lineOf(node),
      },
    ];
  const names = group.namedChildren
    .map((child) =>
      child.type === "use_as_clause"
        ? (child.childForFieldName("alias")?.text ?? "")
        : child.text,
    )
    .filter(onName);
  const prefix = path.slice(0, path.indexOf("::{"));
  return [
    {
      specifier: prefix,
      names,
      type_only: false,
      line: lineOf(node),
    },
  ];
}

function phpUseOf(node: Node): ImportClause[] {
  return node.descendantsOfType("namespace_use_clause").map((clause) => {
    const name = clause.namedChildren[0]?.text ?? "";
    return {
      specifier: name,
      names: [name.split("\\").pop() ?? name],
      type_only: false,
      line: lineOf(clause),
    };
  });
}

function phpIncludeOf(node: Node): ImportClause[] {
  const path = node.childForFieldName("path");
  if (path === null) return [];
  return [
    {
      specifier: stringOf(path),
      names: [],
      type_only: false,
      line: lineOf(node),
    },
  ];
}

const RUBY_REQUIRES = new Set([
  "require",
  "require_relative",
  "load",
  "require_managed",
  "gem",
]);

function rubyRequireOf(node: Node): ImportClause[] {
  const method = node.childForFieldName("method")?.text ?? "";
  if (!RUBY_REQUIRES.has(method)) return [];
  const first = node.childForFieldName("arguments")?.namedChildren[0];
  if (first === undefined) return [];
  return [
    {
      specifier: stringOf(first),
      names: [],
      type_only: false,
      line: lineOf(node),
    },
  ];
}

function shellSourceOf(node: Node): ImportClause[] {
  const name = node.childForFieldName("command_name")?.text ?? "";
  if (name !== "source" && name !== ".") return [];
  const word = node.childForFieldName("argument");
  if (word === null) return [];
  return [
    {
      specifier: word.text.replace(/^["']|["']$/gu, ""),
      names: [],
      type_only: false,
      line: lineOf(node),
    },
  ];
}

function dottedOf(node: Node): string {
  for (const type of ["qualified_name", "identifier", "name"]) {
    const found = node.descendantsOfType(type)[0];
    if (found !== undefined) return found.text;
  }
  return "";
}

const onName = (name: string): boolean => name.trim() !== "";

export function isRelativeSpecifier(specifier: string): boolean {
  return (
    specifier.startsWith("./") ||
    specifier.startsWith("../") ||
    specifier.startsWith("/")
  );
}

export function isBuiltinSpecifier(specifier: string): boolean {
  return BUILTIN_PREFIX.test(specifier);
}
