import { isAbsolute, resolve } from "node:path";

import type { WalkedFiles } from "../../core/lib/files/projectWalk";
import { sourceFiles } from "./files";

export function inScope(path: string, scope: string): boolean {
  if (scope === "") return true;
  const clean = scope.replace(/\/+$/u, "");
  return path === clean || path.startsWith(`${clean}/`);
}

// The one file a call names, out of the files the project holds. A bare name
// is matched by its tail, the way a person types `ops.ts`.
export function pickFile(paths: readonly string[], asked: string): string {
  const clean = asked.trim().replace(/^\.\//u, "");
  if (clean === "") return "";

  const exact = paths.find((path) => path === clean);
  if (exact !== undefined) return exact;

  const absolute = isAbsolute(clean) ? clean : resolve(clean);
  const byTail = paths.filter(
    (path) =>
      path === absolute || path.endsWith(`/${clean.split("/").pop() ?? ""}`),
  );
  return byTail.length === 1 ? (byTail[0] as string) : "";
}

// The one file a call named, out of the files it read, and the reason it stops
// when the name it gave opens no file at all. An empty `asked` is no stop: the
// call named none, and every file it read stays in play.
export interface AskedFile {
  file: string;
  error: string;
}

export function askedFileOf(
  paths: readonly string[],
  asked: string,
): AskedFile {
  if (asked === "") return { file: "", error: "" };

  const named = pickFile(paths, asked);
  if (named === "")
    return { file: "", error: `no file this read opens matches \`${asked}\`` };

  return { file: named, error: "" };
}

export function scopedFiles(root: string, scope: string): WalkedFiles {
  const listed = sourceFiles(root);
  if (scope === "") return listed;
  return {
    paths: listed.paths.filter((path) => inScope(path, scope)),
    truncated: listed.truncated,
  };
}
