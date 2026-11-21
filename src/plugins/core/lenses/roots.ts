import { relative, resolve } from "node:path";

import { scopeLabel } from "../lib/agent/toolText";
import type { CallShape } from "../lib/lenses/types";

const HERE: readonly string[] = ["", ".", "./", ".//"];

export interface AnswerRoot {
  scope: string;

  dir: string | null;
}

export function answerRootOf(
  call: CallShape,
  cwd: string = process.cwd(),
): AnswerRoot {
  const named = call.path.trim();
  if (HERE.includes(named)) return { scope: "(cwd)", dir: "" };

  const target = resolve(cwd, named);
  const rel = relative(cwd, target);
  if (rel === "") return { scope: "(cwd)", dir: "" };
  if (rel.startsWith("..")) return { scope: scopeLabel(named, cwd), dir: null };
  return { scope: rel, dir: rel };
}

export const rootedPathOf = (root: AnswerRoot, printed: string): string => {
  const name = printed.trim().replace(/^\.\/+/, "");
  if (name === "" || root.dir === null) return "";
  if (root.dir === "") return name;
  return `${root.dir.replace(/\/+$/, "")}/${name.replace(/^\/+/, "")}`;
};

export const oneFileOf = (
  root: AnswerRoot,
  call: CallShape,
  printed: readonly string[],
): string | null => {
  if (root.dir === null || root.dir === "" || printed.length === 0) return null;
  const named = (
    call.path.trim().replace(/\/+$/, "").split("/").pop() ?? ""
  ).trim();
  if (named === "") return null;
  return printed.every((path) => path.trim() === named) ? root.dir : null;
};
