import { languageOfPath } from "../../core/lib/languages/source";
import { turn, walkProject } from "../../core/lib/files/projectWalk";
import {
  INDEX_CHUNK_FILES,
  MAX_INDEX_FILES,
  SYMBOL_LANGUAGES,
} from "../constants";
import { edgesOf, hitsOf } from "./graph";
import { readFile, skipped } from "./trees";
import type { FileRecord, SkippedFile, SymbolIndex } from "../types";

const store = new Map<string, SymbolIndex>();

export interface IndexOptions {
  onProgress?(partial: SymbolIndex): void;
}

export function cachedIndex(root: string): SymbolIndex | null {
  return store.get(root) ?? null;
}

export async function buildIndex(
  root: string,
  options: IndexOptions = {},
): Promise<SymbolIndex> {
  const started = performance.now();

  const listed = walk(root);
  const files: FileRecord[] = [];
  const skippedFiles: SkippedFile[] = [];
  let reparsed = 0;

  for (let at = 0; at < listed.length; at += INDEX_CHUNK_FILES) {
    const chunk = listed.slice(at, at + INDEX_CHUNK_FILES);
    for (const path of chunk) {
      const read = await readFile(root, path);
      if (read.ok) {
        files.push(read.file);
        if (!read.fromCache) reparsed += 1;
      } else skippedFiles.push(skipped(path, read.reason));
    }

    if (at + INDEX_CHUNK_FILES < listed.length) {
      await turn();
      options.onProgress?.(
        finish(
          root,
          files,
          skippedFiles,
          listed.length > MAX_INDEX_FILES,
          reparsed,
          started,
        ),
      );
    }
  }

  const index = finish(
    root,
    files,
    skippedFiles,
    listed.length > MAX_INDEX_FILES,
    reparsed,
    started,
  );
  store.set(root, index);
  return index;
}

export function emptyIndex(root: string): SymbolIndex {
  return {
    root,
    files: [],
    byPath: new Map(),
    edges: [],
    symbols: [],
    languages: [],
    skipped: [],
    truncated: false,
    reparsed: 0,
    ms: 0,
  };
}

function finish(
  root: string,
  files: FileRecord[],
  skippedFiles: SkippedFile[],
  truncated: boolean,
  reparsed: number,
  started: number,
): SymbolIndex {
  const edges = edgesOf(files);
  return {
    root,
    files,
    byPath: new Map(files.map((file) => [file.path, file])),
    edges,
    symbols: hitsOf(files, edges),
    languages: [...new Set(files.map((file) => file.language))].sort(),
    skipped: skippedFiles,
    truncated,
    reparsed,
    ms: Math.round(performance.now() - started),
  };
}

const readableFile = (name: string): boolean => {
  if (name.startsWith(".")) return false;
  const language = languageOfPath(name);
  return language !== null && SYMBOL_LANGUAGES.includes(language);
};

const walk = (root: string): string[] =>
  walkProject(root, MAX_INDEX_FILES, readableFile).paths;
