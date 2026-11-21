import { readdirSync } from "node:fs";
import type { Dirent } from "node:fs";
import { join } from "node:path";

// A read that walks the project skips the same folders whatever it is looking
// for: build output, dependencies, caches, and anything hidden. Each plugin that
// reads the tree takes its limits and its file test from here, so a folder never
// gets read by one read and skipped by another.
export const IGNORED_PROJECT_DIRS: readonly string[] = [
  ".git",
  ".jj",
  ".sl",
  "node_modules",
  "bower_components",
  "dist",
  "build",
  "out",
  "target",
  "coverage",
  ".next",
  ".nuxt",
  ".cache",
  ".venv",
  "venv",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".dart_tool",
  "vendor",
  "tmp",
  ".terraform",
  ".serverless",
];

export const walkableDir = (name: string): boolean =>
  !IGNORED_PROJECT_DIRS.includes(name) && !name.startsWith(".");

export interface WalkedFiles {
  paths: string[];
  truncated: boolean;
}

const entriesOf = (dir: string): Dirent[] => {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
};

// Project-relative, always with forward slashes: the paths an answer names and
// an import writes are the same string however the disk spells them.
const projectPath = (root: string, absolute: string): string =>
  absolute
    .slice(root.length + 1)
    .split(/[\\/]/u)
    .join("/");

// One walk of the tree, stopped at `limit` files so a huge folder cannot hold a
// tool call open, and sorted so two reads of the same project name the same rows.
// `wanted` weighs each file name: left out, every file counts.
export function walkProject(
  root: string,
  limit: number,
  wanted: (name: string) => boolean = () => true,
): WalkedFiles {
  const found: string[] = [];
  const stack: string[] = [root];

  while (stack.length > 0 && found.length < limit) {
    const dir = stack.pop() as string;
    for (const entry of entriesOf(dir)) {
      const absolute = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (walkableDir(entry.name)) stack.push(absolute);
        continue;
      }
      if (!entry.isFile() || !wanted(entry.name)) continue;
      found.push(projectPath(root, absolute));
      if (found.length >= limit) break;
    }
  }

  return {
    paths: found.sort(),
    truncated: found.length >= limit,
  };
}

// A read walks hundreds of files; the loop yields between chunks so the window
// keeps drawing while it runs.
export const turn = (): Promise<void> =>
  new Promise((done) => {
    setTimeout(done, 0);
  });
