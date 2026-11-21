import {
  emptyTaskCounts,
  taskCountsOf,
  tasksAreDone,
  type TaskStatus,
  type TaskCounts,
} from "./tasks/tasks";
import type { PlanSnapshot, PlanStep, StepClock, WorkWindow } from "../types";
import { emptyWork, liveMsOf, logged, workedMsOf } from "./work";

const SECOND_MS = 1_000;

export const stepKeyOf = (content: string, seen: number): string =>
  seen === 0 ? content : `${content}\u0000${String(seen)}`;

interface Running {
  key: string;
  at: number;
  content: string;
  status: TaskStatus;
  firstSeenAt: number;
  startedAt: number | null;
  doneAt: number | null;
  workMs: number;
}

function stated(steps: readonly PlanStep[]): { key: string; step: PlanStep }[] {
  const seen = new Map<string, number>();

  return steps.map((step) => {
    const times = seen.get(step.content) ?? 0;
    seen.set(step.content, times + 1);
    return { key: stepKeyOf(step.content, times), step };
  });
}

function rowsFor(
  snapshot: PlanSnapshot,
  before: ReadonlyMap<string, Running>,
): Map<string, Running> {
  const rows = new Map<string, Running>();

  for (const { key, step } of stated(snapshot.steps)) {
    const carried = before.get(key);
    rows.set(
      key,
      carried === undefined
        ? {
            key,
            at: step.at,
            content: step.content,
            status: "pending",
            firstSeenAt: snapshot.at,
            startedAt: null,
            doneAt: null,
            workMs: 0,
          }
        : { ...carried, at: step.at, content: step.content },
    );
  }

  return rows;
}

function claimantsOf(
  stood: ReadonlyMap<string, Running>,
  next: readonly { key: string; status: TaskStatus }[],
): { credited: string[]; finished: string[] } {
  const credited: string[] = [];
  const finished: string[] = [];

  for (const [key, row] of stood) {
    if (row.status === "in_progress" && next.some((step) => step.key === key)) {
      credited.push(key);
    }
  }

  for (const { key, status } of next) {
    if (status !== "completed" || stood.get(key)?.status === "completed")
      continue;
    if (!credited.includes(key)) credited.push(key);
    finished.push(key);
  }

  return { credited, finished };
}

function credit(
  stood: ReadonlyMap<string, Running>,
  rows: Map<string, Running>,
  previous: PlanSnapshot,
  snapshot: PlanSnapshot,
): void {
  const span = workedMsOf(previous.at, snapshot.at, snapshot.work);
  if (span === 0) return;

  const { credited, finished } = claimantsOf(
    stood,
    stated(snapshot.steps).map(({ key, step }) => ({
      key,
      status: step.status,
    })),
  );
  if (credited.length === 0) return;

  const work = snapshot.work;
  const from = logged(work) ? Math.max(previous.at, work.first) : previous.at;
  const end = logged(work) ? Math.min(snapshot.at, work.last) : snapshot.at;
  const share = span / credited.length;

  for (const key of credited) {
    const row = rows.get(key);
    if (row === undefined) continue;

    row.workMs += share;
    if (row.startedAt === null || from < row.startedAt) row.startedAt = from;
    if (finished.includes(key)) row.doneAt = end;
  }
}

function stand(rows: Map<string, Running>, snapshot: PlanSnapshot): void {
  for (const { key, step } of stated(snapshot.steps)) {
    const row = rows.get(key);
    if (row === undefined) continue;

    if (step.status === "pending" && row.status !== "pending") {
      row.startedAt = null;
      row.doneAt = null;
      row.workMs = 0;
    }

    row.status = step.status;
  }
}

interface Folded {
  beganAt: number;
  updatedAt: number;
  revisions: number;
  steps: StepClock[];
  counts: TaskCounts;
  stood: ReadonlyMap<string, Running>;
}

export function clockOf(
  snapshots: readonly PlanSnapshot[],
  pending: WorkWindow = emptyWork(),
): Folded {
  let stood = new Map<string, Running>();
  let beganAt = 0;
  let updatedAt = 0;
  let revisions = 0;

  for (const [at, snapshot] of snapshots.entries()) {
    revisions += 1;
    if (beganAt === 0 || snapshot.at < beganAt) beganAt = snapshot.at;
    if (snapshot.at > updatedAt) updatedAt = snapshot.at;

    const rows = rowsFor(snapshot, stood);
    if (at > 0) credit(stood, rows, snapshots[at - 1], snapshot);
    stand(rows, snapshot);
    stood = rows;
  }

  openRun(stood, snapshots, pending);

  const steps = [...stood.values()]
    .sort((left, right) => left.at - right.at)
    .map(
      (row): StepClock => ({
        ...row,
        workMs: Math.round(row.workMs),
      }),
    );

  return {
    beganAt,
    updatedAt,
    revisions,
    steps,
    counts: steps.length === 0 ? emptyTaskCounts() : countsOf(steps),
    stood,
  };
}

function openRun(
  stood: Map<string, Running>,
  snapshots: readonly PlanSnapshot[],
  pending: WorkWindow,
): void {
  const last = snapshots[snapshots.length - 1];
  if (last === undefined) return;

  const started = logged(pending) ? Math.max(last.at, pending.first) : last.at;

  for (const row of stood.values()) {
    if (row.status === "in_progress" && row.startedAt === null)
      row.startedAt = started;
  }
}

export interface LiveRun {
  from: number;

  work: WorkWindow;

  claimants: string[];
}

export interface PlanClock {
  beganAt: number;

  updatedAt: number;

  revisions: number;

  steps: StepClock[];
  counts: TaskCounts;

  active: StepClock | null;

  done: boolean;

  live: LiveRun | null;
}

export function planClockOf(
  snapshots: readonly PlanSnapshot[],
  pending: WorkWindow = emptyWork(),
): PlanClock {
  const folded = clockOf(snapshots, pending);
  const last = snapshots[snapshots.length - 1];
  const claimants = [...folded.stood.values()]
    .filter((row) => row.status === "in_progress")
    .map((row) => row.key);

  return {
    beganAt: folded.beganAt,
    updatedAt: folded.updatedAt,
    revisions: folded.revisions,
    steps: folded.steps,
    counts: folded.counts,
    active:
      folded.steps.find((step) => step.status === "in_progress") ??
      folded.steps.find((step) => step.status === "pending") ??
      null,
    done: tasksAreDone(folded.counts),
    live:
      last === undefined || claimants.length === 0
        ? null
        : { from: last.at, work: pending, claimants },
  };
}

const countsOf = (steps: readonly StepClock[]): TaskCounts =>
  taskCountsOf(
    steps.map((step) => ({
      at: step.at,
      content: step.content,
      status: step.status,
    })),
  );

const liveMsOfStep = (
  clock: PlanClock,
  step: StepClock,
  now: number,
): number => {
  const live = clock.live;
  if (live === null || !live.claimants.includes(step.key)) return 0;
  return liveMsOf(live.from, now, live.work) / live.claimants.length;
};

export function runMsOf(
  clock: PlanClock,
  step: StepClock,
  now: number,
): number {
  return step.workMs + liveMsOfStep(clock, step, now);
}

export function axisEndOf(clock: PlanClock, now: number): number {
  if (clock.beganAt === 0) return 0;

  const reported = clock.steps.reduce(
    (end, step) => Math.max(end, step.doneAt ?? 0),
    clock.updatedAt,
  );
  return clock.counts.inProgress > 0 ? Math.max(now, reported) : reported;
}

export const elapsedMsOf = (clock: PlanClock, now: number): number => {
  const end = axisEndOf(clock, now);
  return end === 0 ? 0 : Math.max(0, end - clock.beganAt);
};

export const axisMsOf = (clock: PlanClock, now: number): number =>
  Math.max(1, elapsedMsOf(clock, now));

const pad = (value: number): string =>
  value < 10 ? `0${String(value)}` : String(value);

export function durationLabel(ms: number): string {
  const whole = Math.max(0, Math.round(ms / SECOND_MS));
  if (whole < 60) return `${String(whole)}s`;

  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;

  if (hours > 0) return `${String(hours)}h ${pad(minutes)}m`;
  return seconds === 0
    ? `${String(minutes)}m`
    : `${String(minutes)}m ${pad(seconds)}s`;
}

export function stepTimeOf(
  clock: PlanClock,
  step: StepClock,
  now: number,
): string {
  if (step.status === "pending") return "";
  const ms = runMsOf(clock, step, now);
  return ms < SECOND_MS ? "" : durationLabel(ms);
}

export const elapsedLabelOf = (clock: PlanClock, now: number): string => {
  if (clock.beganAt === 0) return "";
  const ms = elapsedMsOf(clock, now);
  return ms < SECOND_MS ? "" : durationLabel(ms);
};
