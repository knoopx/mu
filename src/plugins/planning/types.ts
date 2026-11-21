import type { ContextEvent } from "@earendil-works/pi-coding-agent";

import type { TaskBadItem, TaskCounts, TaskItem } from "./lib/tasks/tasks";
import type { PLAN_STATUSES } from "./constants";

export type PlanStatus = (typeof PLAN_STATUSES)[number];

type ContextMessage = ContextEvent["messages"][number];

export type CustomContextMessage = Extract<ContextMessage, { role: "custom" }>;

export type PlanCallStatus = "ok" | "empty" | "failed";

export type PlanStep = TaskItem;

export type PlanCounts = TaskCounts;

export type PlanBadStep = TaskBadItem;

export interface PlanFigure {
  status: PlanCallStatus;

  steps: PlanStep[];

  counts: PlanCounts;

  shown: number;

  notShown: number;

  bad: PlanBadStep[];

  error: string;
}

export interface PlanParams {
  steps: readonly unknown[];
}

export interface WorkWindow {
  first: number;

  last: number;

  notes: number;
}

export interface PlanSnapshot {
  at: number;

  steps: PlanStep[];

  work: WorkWindow;
}

export interface PlanLaneRow {
  key: string;

  at: number;

  content: string;
  status: PlanStatus;

  duration: string;

  startedAt: number | null;
}

export interface StepClock {
  key: string;

  at: number;

  content: string;
  status: PlanStatus;

  firstSeenAt: number;

  startedAt: number | null;
  doneAt: number | null;

  workMs: number;
}
