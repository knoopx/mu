// Every refactor call answers with the same figure: what the sweep scanned,
// what it wrote, and where it stopped. A tool adds only the fields its own job
// carries — a name, a specifier count, a scope.

import { DEFAULT_ROW_LIMIT } from "../constants";
import { applyPlans, type FileOutcome, type FilePlan } from "./apply";
import type {
  RefactorFigures,
  RefactorFileRow,
  RefactorNoteRow,
  RefactorSkippedRow,
} from "../types";

// The part of a plan every sweep returns, whether it planned work or refused.
export interface SweepPlan {
  error: string;

  plans: FilePlan[];
  notes: RefactorNoteRow[];
  skipped: RefactorSkippedRow[];

  scanned: number;
  truncated: boolean;
}

// A call that never reached the plan stage: nothing was scanned, nothing written.
export const blankFigures = (error: string): RefactorFigures => ({
  status: "refused",
  error,

  paths: [],
  files: 0,
  sites: 0,

  rows: [],
  notes: [],
  skipped: [],

  scanned: 0,
  omitted: 0,
  truncated: false,

  elapsed_ms: 0,
});

// A refusal still reports the scan that led to it.
export interface SweepScan {
  notes: RefactorNoteRow[];
  skipped: RefactorSkippedRow[];

  scanned: number;
  truncated: boolean;

  elapsed_ms: number;
}

export const scanOf = (plan: SweepPlan, started: number): SweepScan => ({
  notes: plan.notes,
  skipped: plan.skipped,

  scanned: plan.scanned,
  truncated: plan.truncated,

  elapsed_ms: Math.round(performance.now() - started),
});

// The figure a call answers with when it refused: what its own job carries,
// blank, with the scan that led to the refusal standing over it.
export const refusedOf = <D extends RefactorFigures>(
  blanked: D,
  plan: SweepPlan,
  started: number,
): D => ({ ...blanked, ...scanOf(plan, started) });

// The rows the answer lists: the plan while nothing was written, then the files
// that actually changed.
export const rowsOf = (
  plans: readonly FilePlan[],
  written: readonly FileOutcome[],
): RefactorFileRow[] =>
  written.length === 0
    ? plans.map((one) => ({
        file: one.path,
        sites: one.sites,
        note: one.note,
      }))
    : written.map((one) => ({
        file: one.file,
        sites: one.sites,
        note: one.note,
      }));

// One sweep, from plan to figure: the files are written unless the call only
// asked to see them, and a file that no longer parses is named instead of left broken.
export async function figuresOf(
  plan: SweepPlan,
  preview: boolean,
  started: number,
): Promise<RefactorFigures> {
  const applied = preview ? null : await applyPlans(plan.plans);
  const written = applied?.written ?? [];
  const refused = applied?.refused ?? [];
  const rows = rowsOf(plan.plans, written);

  return {
    status: preview ? "preview" : written.length > 0 ? "written" : "nothing",
    error: "",

    paths: written.map((one) => one.file),
    files: rows.length,
    sites: rows.reduce((total, one) => total + one.sites, 0),

    rows: rows.slice(0, DEFAULT_ROW_LIMIT),
    notes: [
      ...plan.notes,
      ...refused.map((one) => ({ file: one.file, at: 0, why: one.error })),
    ],
    skipped: plan.skipped,

    scanned: plan.scanned,
    omitted: Math.max(0, rows.length - DEFAULT_ROW_LIMIT),
    truncated: plan.truncated,

    elapsed_ms: Math.round(performance.now() - started),
  };
}
