import type { Node } from "web-tree-sitter";

import { languageOfPath, readSource } from "../../core/lib/languages/source";
import { parseWithinBudget, parserFor } from "../../core/lib/languages/runtime";
import type { SourceLanguage } from "../../core/lib/languages/languages";
import { EDIT_LANGUAGES, PARSE_BUDGET_MS } from "../constants";
import type { RefactorSkippedRow } from "../types";

export type SkipReason =
  | "unsupported"
  | "too-large"
  | "binary"
  | "gone"
  | "parse-failed"
  | "over-budget";

export const SKIP_WORDS: Record<SkipReason, string> = {
  unsupported: "the plugin does not rewrite this language",
  "too-large": "the file is larger than a rewrite reads",
  binary: "the file is not text",
  gone: "the file is not there",
  "parse-failed": "the file did not parse",
  "over-budget": "the file took too long to parse",
};

export interface SourceFile {
  path: string;
  absolute: string;
  language: SourceLanguage;
  text: string;
  bytes: number;
}

export type Read =
  | { ok: true; file: SourceFile }
  | { ok: false; reason: SkipReason };

export function readProjectFile(root: string, path: string): Read {
  const absolute = `${root}/${path}`;
  const language = languageOfPath(absolute);
  if (language === null || !EDIT_LANGUAGES.includes(language))
    return { ok: false, reason: "unsupported" };

  const read = readSource(absolute);
  if (!read.ok) return { ok: false, reason: read.reason };
  return {
    ok: true,
    file: {
      path,
      absolute,
      language,
      text: read.text,
      bytes: read.bytes,
    },
  };
}

// A file with no `import` or `export` word in it brings nothing in: no binding
// to cut, no path to repoint, and weighing its text is far cheaper than parsing it.
const BRINGS_IN = /\b(?:import|export)\b/u;

// The step every sweep takes per path: open the file, name in the answer the
// ones a rewrite cannot touch, and count only the files it read. A file the
// sweep skips costs no parse, and never counts as scanned.
export interface SweepTally {
  skipped: RefactorSkippedRow[];
  scanned: number;
}

export function sweepFile(
  root: string,
  path: string,
  tally: SweepTally,
): SourceFile | null {
  const opened = readProjectFile(root, path);
  if (!opened.ok) {
    tally.skipped.push({ file: path, why: SKIP_WORDS[opened.reason] });
    return null;
  }

  if (!BRINGS_IN.test(opened.file.text)) return null;

  tally.scanned += 1;
  return opened.file;
}

// The tree lives only while `work` runs: a rewrite collects byte ranges from
// hundreds of files, and one grammar parse at a time keeps the WASM parser's
// own state from being reused under a live tree.
export async function collectFrom<T>(
  file: SourceFile,
  work: (root: Node, file: SourceFile) => T,
): Promise<{ ok: true; value: T } | { ok: false; reason: SkipReason }> {
  const parser = await parserFor(file.language);
  if (parser === null) return { ok: false, reason: "unsupported" };

  const { tree, timedOut } = parseWithinBudget(
    parser,
    file.text,
    PARSE_BUDGET_MS,
  );
  if (tree === null) return { ok: false, reason: "parse-failed" };
  if (timedOut) {
    tree.delete();
    return { ok: false, reason: "over-budget" };
  }

  try {
    return { ok: true, value: work(tree.rootNode, file) };
  } finally {
    tree.delete();
  }
}

const parseProblemsOf = (root: Node): number =>
  root.descendantsOfType("ERROR").length +
  root.descendantsOfType("MISSING").length;

// The proof a rewrite asks for before it writes: the new text must parse as
// cleanly as the text it came from. A file already holding a syntax error
// cannot be held to a cleaner standard, so its own count is the bar.
export async function stillParses(
  language: SourceLanguage,
  before: string,
  after: string,
): Promise<boolean> {
  if (before === after) return true;
  const parser = await parserFor(language);
  if (parser === null) return false;

  const asked = parseWithinBudget(parser, before, PARSE_BUDGET_MS);
  if (asked.tree === null) return false;
  const wanted = parseProblemsOf(asked.tree.rootNode);
  asked.tree.delete();

  const made = parseWithinBudget(parser, after, PARSE_BUDGET_MS);
  if (made.tree === null) return false;
  const got = parseProblemsOf(made.tree.rootNode);
  made.tree.delete();

  return got <= wanted;
}
