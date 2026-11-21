import { dirname } from "node:path";

import type { SourceLanguage } from "../../core/lib/languages/languages";
import { isBuiltinSpecifier, isRelativeSpecifier } from "./extract";

export type ResolvedKind = "project" | "package" | "builtin";

export interface Resolved {
  path: string;
  kind: ResolvedKind;
}

const EXTENSIONS: Partial<Record<SourceLanguage, readonly string[]>> = {
  typescript: [".ts", ".tsx", ".d.ts", ".js", ".mjs", ".cjs", ".json"],
  tsx: [".tsx", ".ts", ".d.ts", ".js", ".mjs", ".json"],
  javascript: [".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".json"],
  python: [".py", ".pyi"],
  go: [".go"],
  rust: [".rs"],
  java: [".java"],
  ruby: [".rb"],
  php: [".php"],
  csharp: [".cs"],
  cpp: [".h", ".hpp", ".hh", ".cpp", ".cc", ".cxx", ".c"],
  bash: [".sh", ".bash"],
};

const INDEX_NAMES: readonly string[] = [
  "index.ts",
  "index.tsx",
  "index.js",
  "index.mjs",
  "mod.rs",
  "__init__.py",
];

const PACKAGE_PREFIXES: readonly string[] = [
  "System",
  "Microsoft",
  "Windows",
  "UnityEngine",
  "Java",
  "javax",
  "org.",
  "com.",
  "net.",
];

export function resolveSpecifier(args: {
  from: string;
  specifier: string;
  language: SourceLanguage;
  known: ReadonlySet<string>;
}): Resolved {
  const { from, specifier, language, known } = args;
  const clean = specifier.trim();
  if (clean === "") return { path: "", kind: "package" };

  if (isBuiltinSpecifier(clean)) return { path: "", kind: "builtin" };

  if (language === "rust") {
    const own = rustOwnPath(from, clean, known);
    if (own !== null) return { path: own, kind: "project" };
  }

  if (isRelativeSpecifier(clean))
    return {
      path: candidates(dirname(from), clean, language, known),
      kind: "project",
    };

  if (language === "go") {
    const tail = goTail(clean, known);
    if (tail !== "") return { path: tail, kind: "project" };
  }

  const dotted = clean.replace(/[.\\]/gu, "/");
  if (dotted !== clean) {
    const found = candidates("", dotted, language, known);
    if (found !== "") return { path: found, kind: "project" };
  }

  const fromRoot = candidates("", clean, language, known);
  if (fromRoot !== "") return { path: fromRoot, kind: "project" };

  return {
    path: "",
    kind: PACKAGE_PREFIXES.some((prefix) => clean.startsWith(prefix))
      ? "builtin"
      : "package",
  };
}

function candidates(
  base: string,
  specifier: string,
  language: SourceLanguage,
  known: ReadonlySet<string>,
): string {
  const clean = specifier.replace(/^\.\//u, "").replace(/\/+$/u, "");
  const joined = join(base, clean);

  if (known.has(joined)) return joined;

  for (const extension of EXTENSIONS[language] ?? []) {
    const withExtension = `${joined}${extension}`;
    if (known.has(withExtension)) return withExtension;
  }

  if (language === "typescript" || language === "tsx") {
    const stem = joined.replace(/\.(js|mjs|cjs)$/u, "");
    if (stem !== joined) {
      for (const extension of EXTENSIONS[language] ?? [])
        if (known.has(`${stem}${extension}`)) return `${stem}${extension}`;
    }
  }
  for (const index of INDEX_NAMES)
    if (known.has(`${joined}/${index}`)) return `${joined}/${index}`;

  return "";
}

function join(base: string, specifier: string): string {
  if (base === "" || base === ".") return specifier;
  const parts = `${base}/${specifier}`.split("/");
  const out: string[] = [];
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

function rustOwnPath(
  from: string,
  specifier: string,
  known: ReadonlySet<string>,
): string {
  const own = /^(?:crate|self|super)::(.+)$/u.exec(specifier);
  if (own === null) return "";
  const tail = own[1].replace(/::/gu, "/");
  const base = tail.startsWith("/") ? "" : dirname(from);
  return candidates(base, tail, "rust", known);
}

function goTail(specifier: string, known: ReadonlySet<string>): string {
  const parts = specifier.split("/").filter((part) => part !== "");
  for (let take = Math.min(parts.length, 4); take >= 1; take--) {
    const tail = parts.slice(parts.length - take).join("/");
    if (known.has(`${tail}.go`)) return `${tail}.go`;
    if (known.has(`${tail}/main.go`)) return `${tail}/main.go`;
  }
  return "";
}
