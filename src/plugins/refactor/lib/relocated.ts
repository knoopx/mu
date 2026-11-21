import { basename, extname } from "node:path";

import { MAX_SUGGESTED } from "../constants";
import { planOf, type FilePlan } from "./apply";
import { edit, type TextEdit } from "./edits";
import { everyFile } from "./files";
import { turn } from "../../core/lib/files/projectWalk";
import {
  importsOf,
  isRelative,
  keepsExtensions,
  relativeSpecifier,
  resolveModule,
  type ImportEntry,
} from "./imports";
import { collectFrom, SKIP_WORDS, sweepFile } from "./parse";
import { scopedFiles } from "./scope";
import type { SourceFile } from "./parse";
import type { RefactorNoteRow, RefactorSkippedRow } from "../types";

export interface FixAsking {
  scope: string;
  limit: number;
}

export interface FixPlan {
  error: string;

  plans: FilePlan[];
  notes: RefactorNoteRow[];
  skipped: RefactorSkippedRow[];

  specifiers: number;
  scanned: number;
  truncated: boolean;
}

export async function planFixImports(
  root: string,
  asking: FixAsking,
): Promise<FixPlan> {
  const plan: FixPlan = {
    error: "",
    plans: [],
    notes: [],
    skipped: [],
    specifiers: 0,
    scanned: 0,
    truncated: false,
  };

  const listed = scopedFiles(root, asking.scope);
  const everywhere = everyFile(root);
  const paths = listed.paths.slice(0, Math.max(1, asking.limit));
  plan.truncated = listed.truncated || paths.length < listed.paths.length;

  for (const path of paths) {
    const file = sweepFile(root, path, plan);
    if (file === null) continue;

    const found = await collectFrom(file, (node) => importsOf(node));
    if (!found.ok) {
      plan.skipped.push({ file: path, why: SKIP_WORDS[found.reason] });
      continue;
    }

    const one = repairsOf(file, found.value, root, everywhere.paths);
    if (one.plan !== null) {
      plan.plans.push(one.plan);
      plan.specifiers += one.count;
    }
    plan.notes.push(...one.notes);

    await turn();
  }

  return plan;
}

function repairsOf(
  file: SourceFile,
  imports: readonly ImportEntry[],
  root: string,
  every: readonly string[],
): { plan: FilePlan | null; count: number; notes: RefactorNoteRow[] } {
  const notes: RefactorNoteRow[] = [];
  const edits: TextEdit[] = [];
  let count = 0;

  const keeps = keepsExtensions(imports.map((entry) => entry.source));

  for (const entry of imports) {
    if (entry.sourceStart === 0 || !isRelative(entry.source)) continue;
    if (resolveModule(file.absolute, entry.source) !== "") continue;

    const candidates = candidatesFor(entry.source, file.path, every);

    if (candidates.length === 1) {
      const reached = candidates[0] as string;
      edits.push(
        edit(
          entry.sourceStart,
          entry.sourceEnd,
          relativeSpecifier(file.absolute, `${root}/${reached}`, keeps),
          `${entry.source} now reaches ${reached}`,
        ),
      );
      count += 1;
      continue;
    }

    notes.push({
      file: file.path,
      at: entry.line,
      why:
        candidates.length === 0
          ? `\`${entry.source}\` leads nowhere and nothing in the project carries that name`
          : `\`${entry.source}\` leads nowhere and ${String(candidates.length)} files could be it: ${candidates
              .slice(0, MAX_SUGGESTED)
              .join(", ")}`,
    });
  }

  return {
    plan:
      edits.length === 0
        ? null
        : planOf(
            file,
            edits,
            count,
            `${String(count)} ${count === 1 ? "path" : "paths"} point again`,
          ),
    count,
    notes,
  };
}

// A moved file keeps its name, so a broken path is traced by the name it
// asked for: the whole tail of the specifier, folder and all, and when that
// stands nowhere, its last segment alone — a file taken to another folder keeps
// its name. An extension is not part of the name: `./x.ts` and `./x` ask for the
// same file. A tail that fits more than one file is left for a person to settle.
export function candidatesFor(
  spec: string,
  fromPath: string,
  every: readonly string[],
): string[] {
  const segments = spec
    .split("/")
    .filter((segment) => segment !== "" && segment !== "." && segment !== "..");
  if (segments.length === 0) return [];

  const asked = withoutExtension(segments.join("/"));

  const whole = every.filter((path) => {
    if (path === fromPath) return false;
    const here = withoutExtension(path);
    return here === asked || here.endsWith(`/${asked}`);
  });
  if (whole.length > 0) return whole;

  const last = asked.slice(asked.lastIndexOf("/") + 1);
  if (last === "") return [];

  return every.filter(
    (path) => path !== fromPath && nameOf(path) === nameOf(last),
  );
}

const withoutExtension = (path: string): string =>
  path.replace(/\.(?:js|jsx|mjs|cjs|ts|tsx)$/u, "");

const nameOf = (path: string): string => basename(path, extname(path));
