import { MAX_SNAPSHOTS } from "../constants";
import { Observable } from "../../core/lib/utils/observer";

import type { PlanFigure, PlanSnapshot, PlanStep, WorkWindow } from "../types";
import { emptyWork, noted } from "./work";

export interface PlanBoardState {
  snapshots: PlanSnapshot[];

  pending: WorkWindow;
}

const EMPTY: PlanBoardState = { snapshots: [], pending: emptyWork() };

export const samePlan = (
  left: readonly PlanStep[],
  right: readonly PlanStep[],
): boolean =>
  left.length === right.length &&
  left.every(
    (step, at) =>
      step.content === right[at].content && step.status === right[at].status,
  );

export class PlanBoard extends Observable<PlanBoardState> {
  constructor() {
    super(EMPTY);
  }

  get current(): PlanBoardState {
    return this.value;
  }

  get empty(): boolean {
    return this.value.snapshots.length === 0;
  }

  get latest(): PlanSnapshot | null {
    return this.value.snapshots[this.value.snapshots.length - 1] ?? null;
  }

  record(at: number, plan: PlanFigure): void {
    if (plan.status === "failed") return;
    if (plan.status === "empty" || plan.steps.length === 0) {
      this.clear();
      return;
    }

    const last = this.latest;
    if (last !== null && samePlan(last.steps, plan.steps)) return;

    const snapshots = [
      ...this.value.snapshots,
      { at, steps: plan.steps, work: this.value.pending },
    ];
    this.swap(snapshots, emptyWork());
  }

  noteWork(at: number): void {
    if (at <= 0) return;

    if (this.value.snapshots.length === 0) return;

    this.swap(this.value.snapshots, noted(this.value.pending, at));
  }

  replay(
    snapshots: readonly PlanSnapshot[],
    pending: WorkWindow = emptyWork(),
  ): void {
    this.swap(bound(snapshots.map((snapshot) => ({ ...snapshot }))), pending);
  }

  clear(): void {
    if (this.value.snapshots.length === 0 && this.value.pending.notes === 0)
      return;
    this.swap(EMPTY.snapshots, EMPTY.pending);
  }

  private swap(snapshots: PlanSnapshot[], pending: WorkWindow): void {
    this.set({ snapshots: bound(snapshots), pending });
  }
}

function bound(snapshots: PlanSnapshot[]): PlanSnapshot[] {
  if (snapshots.length <= MAX_SNAPSHOTS) return snapshots;
  const dropped = snapshots.length - MAX_SNAPSHOTS;
  return [snapshots[0], ...snapshots.slice(dropped + 1)];
}

// The pane no longer reads this store. It is the extension's own bookkeeping of
// the plan — which steps started, when to nudge, what to compact — and the tool
// keeps it in step as it answers.
export const planBoard = new PlanBoard();
