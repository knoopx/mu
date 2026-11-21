import {
  detailNumber,
  detailText,
  detailWord,
  detailsAs,
} from "../../core/lib/agent/toolDetails";
import {
  taskBadsOfDetails,
  taskCountsOfDetails,
  taskItemsOfDetails,
} from "./tasks/taskDetails";
import { taskBadRowsOf, taskFailureLine } from "./tasks/taskRows";
import type { ToolPaintRow } from "../../core/lib/ui/toolRowPaint";
import { MAX_PLAN_ROWS, PLAN_TOOL } from "../constants";
import type { PlanCallStatus, PlanFigure } from "../types";
import { emptyCounts } from "./steps";

export interface PlanToolView {
  status: PlanCallStatus;

  plan: PlanFigure;
}

const EMPTY_PLAN: PlanFigure = {
  status: "empty",
  steps: [],
  counts: emptyCounts(),
  shown: 0,
  notShown: 0,
  bad: [],
  error: "",
};

const CALL_STATUSES = [
  "ok",
  "empty",
  "failed",
] as const satisfies readonly PlanCallStatus[];

const STEP_NOUN = "step";

export function planFigureOf(details: unknown): PlanFigure | null {
  const answer = detailsAs<PlanFigure>(details);
  if (answer === null) return null;
  const status = detailWord(answer.status, CALL_STATUSES);
  if (status === null || !Array.isArray(answer.steps)) return null;

  const steps = taskItemsOfDetails(answer.steps);

  return {
    status,
    steps,
    counts: taskCountsOfDetails(answer.counts, steps),
    shown: detailNumber(answer.shown),
    notShown: detailNumber(answer.notShown),
    bad: taskBadsOfDetails(answer.bad),
    error: detailText(answer.error),
  };
}

export function planFailureLine(plan: PlanFigure): string {
  return taskFailureLine(STEP_NOUN, plan.bad, plan.error);
}

export function planBadRowsOf(
  plan: PlanFigure,
  limit = MAX_PLAN_ROWS,
): ToolPaintRow[] {
  return taskBadRowsOf(plan.bad, limit);
}

export function planToolViewOf(
  name: string,
  _args: Record<string, unknown> | undefined,
  details: unknown,
  itemStatus: string,
): PlanToolView | null {
  if (name.toLowerCase() !== PLAN_TOOL) return null;

  const plan = planFigureOf(details) ?? EMPTY_PLAN;

  const status: PlanCallStatus =
    itemStatus === "error" ? "failed" : plan.status;

  return {
    status,
    plan: { ...plan, status },
  };
}
