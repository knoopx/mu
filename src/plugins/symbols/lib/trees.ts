import { statSync } from "node:fs";
import { resolve } from "node:path";

import { languageOfPath, readSource } from "../../core/lib/languages/source";
import type { SourceLanguage } from "../../core/lib/languages/languages";
import { parseWithinBudget, parserFor } from "../../core/lib/languages/runtime";
import { INDEX_PARSE_BUDGET_MS } from "../constants";
import { extract } from "./extract";
import type {
  FileRecord,
  ImportClause,
  SkippedFile,
  SkipReason,
  SymbolDef,
} from "../types";

interface CachedFile {
  mtimeMs: number;
  bytes: number;

  absolute: string;
  language: SourceLanguage;
  lines: number;

  symbols: SymbolDef[];
  imports: ImportClause[];
  partial: boolean;
}

const cache = new Map<string, CachedFile>();

export type FileRead =
  | { ok: true; file: FileRecord; fromCache: boolean }
  | { ok: false; reason: SkipReason };

export async function readFile(root: string, path: string): Promise<FileRead> {
  const absolute = resolve(root, path);
  const language = languageOfPath(absolute);
  if (language === null) return { ok: false, reason: "no-grammar" };

  let stamp: { mtimeMs: number; size: number };
  try {
    const stat = statSync(absolute);
    stamp = { mtimeMs: stat.mtimeMs, size: stat.size };
  } catch {
    return { ok: false, reason: "gone" };
  }

  const cached = cache.get(absolute);
  if (
    cached !== undefined &&
    cached.mtimeMs === stamp.mtimeMs &&
    cached.bytes === stamp.size
  )
    return { ok: true, file: recordOf(path, cached), fromCache: true };

  const read = readSource(absolute);
  if (!read.ok) return { ok: false, reason: read.reason };

  const parser = await parserFor(language);
  if (parser === null) return { ok: false, reason: "no-grammar" };

  const { tree, timedOut } = parseWithinBudget(
    parser,
    read.text,
    INDEX_PARSE_BUDGET_MS,
  );
  if (tree === null) return { ok: false, reason: "parse-failed" };

  const found = extract(tree.rootNode, read.text, language);
  tree.delete();

  const filled: CachedFile = {
    mtimeMs: stamp.mtimeMs,
    bytes: read.bytes,
    absolute,
    language,
    lines: countLines(read.text),
    symbols: found.symbols,
    imports: found.imports,

    partial: found.partial || timedOut,
  };
  cache.set(absolute, filled);
  return { ok: true, file: recordOf(path, filled), fromCache: false };
}

function recordOf(path: string, cached: CachedFile): FileRecord {
  return {
    path,
    language: cached.language,
    bytes: cached.bytes,
    lines: cached.lines,
    symbols: cached.symbols,
    imports: cached.imports,
    partial: cached.partial,
  };
}

function countLines(text: string): number {
  let lines = 1;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) lines++;
  return lines;
}

export function skipped(path: string, reason: SkipReason): SkippedFile {
  return { path, reason };
}
