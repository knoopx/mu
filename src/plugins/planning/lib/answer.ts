import {
  blocks,
  counted,
  partsLine,
  tableOf,
} from "../../core/lib/agent/toolText";
import { taskBadTableOf } from "./tasks/taskRows";
import { MAX_PLAN_ROWS, UNCHANGED_AFTER_MS } from "../constants";
import type { PlanFigure } from "../types";
import { durationLabel } from "./clock";
import { planIsDone } from "./steps";

const PLAN_HINT =
  "a step is `{content, status}`, or a bare string for a step not started — status is one of pending, " +
  "in_progress, completed. The whole list is sent every call: a plan has no partial updates, so re-send " +
  "it with the statuses as they now stand";

export interface PlanTimings {
  open: string;

  runs: Record<string, string>;
}

function stepRowsOf(
  plan: PlanFigure,
  limit: number,
  timings: PlanTimings | null,
) {
  const measured = timings !== null && Object.keys(timings.runs).length > 0;

  return plan.steps.slice(0, limit).map((step) => ({
    "#": String(step.at),
    status: step.status,
    step: step.content,
    ...(measured ? { elapsed: timings.runs[String(step.at)] ?? "" } : {}),
  }));
}

function doneNote(plan: PlanFigure, timings: PlanTimings | null): string {
  if (!planIsDone(plan)) return "";
  return partsLine(
    "the plan is finished",
    ...(timings === null || timings.open === ""
      ? []
      : [`${timings.open} from its first write-down to its last`]),
  );
}

function unchangedNote(plan: PlanFigure, unchangedMs: number): string {
  if (planIsDone(plan) || unchangedMs < UNCHANGED_AFTER_MS) return "";
  return partsLine(
    `the list is unchanged ${durationLabel(unchangedMs)} after the last write-down that moved it`,
    "if the work has moved, re-send it with each step's status as it now stands",
  );
}

export function planAnswerOf(
  plan: PlanFigure,
  timings: PlanTimings | null = null,
  unchangedMs = 0,
  startedNote = "",
): string {
  const rows = stepRowsOf(plan, MAX_PLAN_ROWS, timings);

  const openNote =
    timings === null || timings.open === "" || planIsDone(plan)
      ? ""
      : `the plan has been open ${timings.open} since its first write-down`;

  return blocks(
    rows.length === 0 ? "" : tableOf(rows),
    openNote,
    startedNote,
    unchangedNote(plan, unchangedMs),
    doneNote(plan, timings),
  );
}

export function planFailedAnswer(plan: PlanFigure): string {
  return blocks(
    taskBadTableOf(plan.bad, "step", MAX_PLAN_ROWS),
    plan.error,
    PLAN_HINT,
  );
}

export const planEmptyAnswer = (plan: PlanFigure): string =>
  blocks(plan.error === "" ? "the plan has no steps" : plan.error, PLAN_HINT);
