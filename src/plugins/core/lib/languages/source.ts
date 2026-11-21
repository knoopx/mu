import { extname } from "node:path";
import { readFileSync, statSync } from "node:fs";

import type { SourceLanguage } from "./languages";

export const EXTENSION_LANGUAGES: Record<string, SourceLanguage> = {
  ".nu": "nu",
  ".sh": "bash",
  ".bash": "bash",
  ".zsh": "bash",
  ".py": "python",
  ".pyi": "python",
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".ts": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".tsx": "tsx",
  ".rs": "rust",
  ".go": "go",
  ".rb": "ruby",
  ".java": "java",
  ".php": "php",
  ".css": "css",
  ".regex": "regex",
  ".ini": "ini",
  ".cfg": "ini",
  ".conf": "ini",
  ".ps1": "powershell",
  ".psm1": "powershell",
  ".c": "cpp",
  ".h": "cpp",
  ".cc": "cpp",
  ".cpp": "cpp",
  ".cxx": "cpp",
  ".hpp": "cpp",
  ".cs": "csharp",
};

export function languageOfPath(path: string): SourceLanguage | null {
  const extension = extname(path.trim()).toLowerCase();
  return EXTENSION_LANGUAGES[extension] ?? null;
}

export const MAX_SOURCE_BYTES = 512 * 1024;

export type SourceRead =
  | { ok: true; text: string; bytes: number }
  | { ok: false; reason: "too-large" | "binary" | "gone"; bytes: number };

export function readSource(path: string): SourceRead {
  let size = 0;
  try {
    size = statSync(path).size;
  } catch {
    return { ok: false, reason: "gone", bytes: 0 };
  }
  if (size > MAX_SOURCE_BYTES)
    return { ok: false, reason: "too-large", bytes: size };
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return { ok: false, reason: "gone", bytes: size };
  }
  if (text.slice(0, 1024).includes("\u0000"))
    return { ok: false, reason: "binary", bytes: size };
  return { ok: true, text, bytes: size };
}

const NAMED_LANGUAGES: ReadonlySet<string> = new Set<string>(
  Object.values(EXTENSION_LANGUAGES),
);

/**
 * A language spelled as a word — the word a run carries in its answer — or
 * null when the word is not one this app has a grammar for.
 */
export function languageNamed(word: string): SourceLanguage | null {
  const named = word.trim().toLowerCase();
  return NAMED_LANGUAGES.has(named) ? (named as SourceLanguage) : null;
}
