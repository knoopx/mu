import { expect } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { parseWithinBudget, parserFor } from "../../core/lib/languages/runtime";
import type { SourceLanguage } from "../../core/lib/languages/languages";
import type { Node } from "web-tree-sitter";

export const scratch = (prefix = "mu-refactor-"): string =>
  mkdtempSync(join(tmpdir(), prefix));

// A rewrite reads files off disk, so a test project is a folder of files and
// nothing else.
export function project(files: Record<string, string>): string {
  const root = scratch();

  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), text, "utf8");
  }

  return root;
}

export const read = (root: string, path: string): string =>
  readFileSync(join(root, path), "utf8");

export const spelled = (root: string, path: string, word: string): boolean =>
  read(root, path).includes(word);

export async function rootOf(
  source: string,
  language: SourceLanguage = "typescript",
): Promise<Node> {
  const parser = await parserFor(language);
  expect(parser, `${language}: no grammar loaded`).not.toBeNull();
  const { tree, timedOut } = parseWithinBudget(parser!, source, 5_000);
  expect(timedOut, `${language}: the parse ran out of budget`).toBe(false);
  expect(tree, `${language}: the parse produced no tree`).not.toBeNull();
  return tree!.rootNode;
}
