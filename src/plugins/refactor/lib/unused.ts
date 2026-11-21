import { planOf, type FilePlan } from "./apply";
import { edit, wholeLine, type TextEdit } from "./edits";
import { turn } from "../../core/lib/files/projectWalk";
import {
  clauseCuts,
  importsOf,
  type BoundSpec,
  type ImportEntry,
} from "./imports";
import { collectFrom, SKIP_WORDS, sweepFile } from "./parse";
import type { SourceFile } from "./parse";
import { everyNameLeaf, type NameLeaf } from "./sites";
import { pickFile, scopedFiles } from "./scope";
import type { RefactorNoteRow, RefactorSkippedRow } from "../types";

export interface DropAsking {
  file: string;
  scope: string;
  limit: number;
}

export interface DropPlan {
  error: string;

  plans: FilePlan[];
  notes: RefactorNoteRow[];
  skipped: RefactorSkippedRow[];

  bindings: number;
  scanned: number;
  truncated: boolean;
}

interface Held {
  entry: ImportEntry;
  bindings: BoundSpec[];
}

export async function planDropImports(
  root: string,
  asking: DropAsking,
): Promise<DropPlan> {
  const plan: DropPlan = {
    error: "",
    plans: [],
    notes: [],
    skipped: [],
    bindings: 0,
    scanned: 0,
    truncated: false,
  };

  const swept = filesToSweep(root, asking);
  if (typeof swept === "string") return { ...plan, error: swept };

  const { paths, truncated } = swept;

  for (const path of paths) {
    const file = sweepFile(root, path, plan);
    if (file === null) continue;

    const found = await sweep(file);
    if (found === null) {
      plan.skipped.push({ file: path, why: SKIP_WORDS["parse-failed"] });
      continue;
    }

    if (found.plans.length > 0) {
      plan.plans.push(...found.plans);
      plan.bindings += found.bindings;
    }
    plan.notes.push(...found.notes);

    await turn();
  }

  return { ...plan, truncated };
}

function filesToSweep(
  root: string,
  asking: DropAsking,
): { paths: string[]; truncated: boolean } | string {
  const listed = scopedFiles(root, asking.scope);

  if (asking.file !== "") {
    const named = pickFile(listed.paths, asking.file);
    if (named === "")
      return `no file this plugin writes matches \`${asking.file}\``;
    return { paths: [named], truncated: false };
  }

  const kept = listed.paths.slice(0, Math.max(1, asking.limit));
  return {
    paths: kept,
    truncated: listed.truncated || kept.length < listed.paths.length,
  };
}

async function sweep(file: SourceFile): Promise<{
  plans: FilePlan[];
  notes: RefactorNoteRow[];
  bindings: number;
} | null> {
  const found = await collectFrom(file, (node) => ({
    imports: importsOf(node),
    leaves: everyNameLeaf(node),
  }));
  if (!found.ok) return null;

  const { imports, leaves } = found.value;
  const unused = imports
    .filter((entry) => !entry.reexport)
    .map((entry) => ({
      entry,
      bindings: entry.bindings.filter(
        (binding) =>
          binding.kind !== "star" &&
          !spelledOutside(leaves, binding.local, entry),
      ),
    }))
    .filter((one) => one.bindings.length > 0);

  const held = imports.filter((entry) => entry.sideEffect || entry.reexport);

  const plans = plansFor(file, imports, unused);
  const bindings = unused.reduce(
    (total, one) => total + one.bindings.length,
    0,
  );

  return {
    plans,
    bindings,
    notes: held.map((entry) => ({
      file: file.path,
      at: entry.line,
      why:
        entry.reexport && entry.bindings.length === 0
          ? "brings a module in for what it does; no name to weigh"
          : "names another module's definitions; none of them is a local of this file",
    })),
  };
}

const spelledOutside = (
  leaves: readonly NameLeaf[],
  name: string,
  entry: ImportEntry,
): boolean =>
  leaves.some(
    (leaf) =>
      leaf.name === name &&
      (leaf.start < entry.start || leaf.start >= entry.end),
  );

function plansFor(
  file: SourceFile,
  imports: readonly ImportEntry[],
  unused: readonly Held[],
): FilePlan[] {
  const whole = new Set(
    unused
      .filter(
        (one) =>
          one.entry.bindings.length === one.bindings.length &&
          one.entry.bindings.every((binding) => binding.kind !== "star"),
      )
      .map((one) => one.entry),
  );

  if (unused.length === 0) return [];

  const edits: TextEdit[] = [];
  let dropped = 0;
  let lines = 0;

  for (const one of unused) {
    if (whole.has(one.entry)) {
      const place = wholeLine(file.text, {
        start: one.entry.start,
        end: one.entry.end,
      });
      edits.push(
        edit(
          place.start,
          place.end,
          "",
          `the whole import of ${one.entry.source}`,
        ),
      );
      dropped += one.bindings.length;
      lines += 1;
      continue;
    }

    const locals = one.bindings.map((binding) => binding.local);
    edits.push(...clauseCuts(file.text, one.entry, locals));
    dropped += one.bindings.length;
  }

  if (edits.length === 0) return [];

  const note = `${String(dropped)} ${dropped === 1 ? "name" : "names"} out${
    lines === 0
      ? ""
      : `, ${String(lines)} ${lines === 1 ? "line" : "lines"} out`
  } of ${String(imports.length)} imports`;

  return [planOf(file, dedupe(edits), dropped, note)];
}

const dedupe = (edits: readonly TextEdit[]): TextEdit[] => {
  const seen = new Map<string, TextEdit>();
  for (const one of edits)
    seen.set(`${String(one.start)}-${String(one.end)}`, one);
  return [...seen.values()];
};
