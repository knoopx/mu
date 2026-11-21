import { MAX_PLAN_ROWS } from "../constants";
import { planBoard, samePlan } from "./board";
import { planClockOf, stepKeyOf, stepTimeOf } from "./clock";
import type { PlanFigure, PlanLaneRow } from "../types";

export function laneTimesFor(plan: PlanFigure, now: number): string[] {
  const latest = planBoard.latest;
  if (latest === null || !samePlan(latest.steps, plan.steps)) return [];

  const { snapshots, pending } = planBoard.current;
  const clock = planClockOf(snapshots, pending);
  if (clock.beganAt === 0) return [];

  const byKey = new Map(
    clock.steps.map((step) => [step.key, stepTimeOf(clock, step, now)]),
  );

  const seen = new Map<string, number>();
  return plan.steps.map((step) => {
    const at = seen.get(step.content) ?? 0;
    seen.set(step.content, at + 1);
    return byKey.get(stepKeyOf(step.content, at)) ?? "";
  });
}

export interface PlanLaneRows {
  rows: PlanLaneRow[];

  live: boolean;
}

export function planLaneRowsOf(plan: PlanFigure, now: number): PlanLaneRows {
  const times = laneTimesFor(plan, now);
  const limit =
    plan.shown > 0 ? Math.min(plan.shown, MAX_PLAN_ROWS) : MAX_PLAN_ROWS;

  return {
    rows: plan.steps.slice(0, limit).map((step, at) => ({
      key: `${String(step.at)}:${step.content}`,
      at: step.at,
      content: step.content,
      status: step.status,
      duration: times[at] ?? "",

      startedAt: null,
    })),
    live: times.length > 0,
  };
}
