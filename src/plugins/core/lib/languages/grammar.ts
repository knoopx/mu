import { createRequire } from "node:module";

import type { SourceLanguage } from "./languages";

// The WebAssembly a parser runs on ships inside its package. Resolving it
// through Node's own resolver gives the same path under the app and under the
// test runner, with no loader running in between.
const asset = createRequire(import.meta.url);

const grammarPath = (name: string): string =>
  asset.resolve(`@vscode/tree-sitter-wasm/wasm/tree-sitter-${name}.wasm`);

export const CORE_WASM_PATH: string = asset.resolve(
  "web-tree-sitter/web-tree-sitter.wasm",
);

export const GRAMMAR_ASSETS: Record<SourceLanguage, string> = {
  bash: grammarPath("bash"),
  cpp: grammarPath("cpp"),
  csharp: grammarPath("c-sharp"),
  css: grammarPath("css"),
  go: grammarPath("go"),
  ini: grammarPath("ini"),
  java: grammarPath("java"),
  javascript: grammarPath("javascript"),
  php: grammarPath("php"),
  powershell: grammarPath("powershell"),
  python: grammarPath("python"),
  regex: grammarPath("regex"),
  ruby: grammarPath("ruby"),
  rust: grammarPath("rust"),
  tsx: grammarPath("tsx"),
  typescript: grammarPath("typescript"),
  // The pipeline grammar is not in the vscode set: it ships in its own package,
  // built by tree-sitter-cli 0.26 and loaded here by web-tree-sitter 0.27 — the
  // pair the interpreter already proves every snippet it parses.
  nu: asset.resolve("@lumis-sh/wasm-nushell/tree-sitter-nushell.wasm"),
};

export function grammarAssetOf(language: SourceLanguage): string | undefined {
  return GRAMMAR_ASSETS[language];
}
