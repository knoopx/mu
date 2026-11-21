import type { Node, Parser } from "web-tree-sitter";

import {
  PARSE_BUDGET_MS,
  parseWithinBudget,
  residentParser,
  warmRuntime,
} from "../languages/runtime";

let warming = false;

export function warmGrammar(): void {
  if (warming) return;
  warming = true;
  void warmRuntime(["bash"]);
}

export function residentBashParser(): Parser | null {
  const parser = residentParser("bash");
  if (parser === null) warmGrammar();
  return parser;
}

export interface ProgramNode {
  name: string;

  args: string[];
}

const ARGUMENT_TYPES: ReadonlySet<string> = new Set([
  "word",
  "string",
  "raw_string",
  "number",
  "simple_expansion",
  "expansion",
  "command_substitution",
  "braced_expansion",
  "concatenation",
  "glob",
  "test_operator",
]);

function collect(node: Node, found: ProgramNode[]): void {
  if (node.type === "command") {
    const named = node.children.find((child) => child.type === "command_name");
    if (named !== undefined) {
      const args: string[] = [];
      for (const child of node.children) {
        if (child.type === "command_name") continue;
        if (ARGUMENT_TYPES.has(child.type)) args.push(child.text);
      }
      found.push({ name: named.text, args });
    }
  }
  for (const child of node.children) collect(child, found);
}

export function programsOf(
  parser: Parser,
  command: string,
): ProgramNode[] | null {
  const parsed = parseWithinBudget(parser, command, PARSE_BUDGET_MS);
  const tree = parsed.tree;
  if (tree === null) return null;
  try {
    const found: ProgramNode[] = [];
    collect(tree.rootNode, found);
    return found;
  } finally {
    tree.delete();
  }
}
