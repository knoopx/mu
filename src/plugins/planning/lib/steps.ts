import {
  activeTaskOf,
  emptyTaskCounts,
  readTaskItem,
  taskBoundsOf,
  taskCountsOf,
  taskIsBad,
  taskListOf,
  taskRefusalOf,
  tasksAreDone,
} from "./tasks/tasks";
import { MAX_PLAN_ROWS, MAX_STEP_CHARS } from "../constants";
import type { PlanCounts, PlanFigure, PlanParams, PlanStep } from "../types";

const STEP_SHAPE = {
  maxChars: MAX_STEP_CHARS,
  contentKeys: ["content", "step", "text", "title", "label", "name"],
} as const;

const STEP_NOUN = "step";

export const emptyCounts = (): PlanCounts => emptyTaskCounts();

export const countsOf = (steps: readonly PlanStep[]): PlanCounts =>
  taskCountsOf(steps);

export function planOf(params: PlanParams): PlanFigure {
  if (params.steps === undefined || params.steps === null) {
    return {
      status: "failed",
      steps: [],
      counts: emptyCounts(),
      shown: 0,
      notShown: 0,
      bad: [],
      error: "missing required parameter: steps",
    };
  }

  const read = taskListOf(params.steps).map((step, at) =>
    readTaskItem(step, at, STEP_SHAPE),
  );
  const bad = read.filter(taskIsBad);

  if (bad.length > 0) {
    return {
      status: "failed",
      steps: [],
      counts: emptyCounts(),
      shown: 0,
      notShown: 0,
      bad,
      error: taskRefusalOf(bad, STEP_NOUN),
    };
  }

  const steps = (read as PlanStep[]).map((step, index) => ({
    ...step,
    at: index + 1,
  }));

  if (steps.length === 0) {
    return {
      status: "empty",
      steps: [],
      counts: emptyCounts(),
      shown: 0,
      notShown: 0,
      bad: [],
      error: "the plan is cleared: every step it held is gone",
    };
  }

  return {
    status: "ok",
    steps,
    counts: countsOf(steps),
    ...taskBoundsOf(steps.length, MAX_PLAN_ROWS),
    bad: [],
    error: "",
  };
}

export const activeStepOf = (plan: PlanFigure): PlanStep | null =>
  activeTaskOf(plan.steps);

export const planIsDone = (plan: PlanFigure): boolean =>
  plan.status === "ok" && tasksAreDone(plan.counts);
