import { sendDesktopNotice, type DesktopDelivery } from "./desktop";
import { counted } from "../../core/lib/agent/toolText";
import type { PlanStep } from "../types";

export interface StepNotice {
  step: PlanStep;

  delivery: DesktopDelivery;
}

export type StepSender = (message: string) => Promise<DesktopDelivery>;

export type PreviousSteps = readonly PlanStep[] | null;

export function startedStepsOf(
  before: PreviousSteps,
  after: readonly PlanStep[],
): PlanStep[] {
  const running = new Set(
    (before ?? [])
      .filter((step) => step.status === "in_progress")
      .map((step) => step.content),
  );

  return after.filter(
    (step) => step.status === "in_progress" && !running.has(step.content),
  );
}

export const stepNoticeOf = (step: PlanStep, total: number): string =>
  `step ${String(step.at)} of ${String(total)} · ${step.content}`;

export async function notifyStartedSteps(
  steps: readonly PlanStep[],
  total: number,
  send: StepSender = (message) => sendDesktopNotice(message, "progress"),
): Promise<StepNotice[]> {
  return Promise.all(
    steps.map(async (step) => ({
      step,
      delivery: await send(stepNoticeOf(step, total)),
    })),
  );
}

export function startedNoteOf(notices: readonly StepNotice[]): string {
  const failed = notices.filter((notice) => notice.delivery.state === "failed");
  if (failed.length === 0) return "";

  const reason =
    failed
      .map((notice) => notice.delivery.note.trim())
      .find((line) => line !== "") || "the notification program refused it";

  return failed.length === notices.length
    ? `the desktop refused the notice — ${reason}: the step the work is on is yours to say in your reply`
    : `${String(notices.length - failed.length)} of ${counted(notices.length, "notice")} reached the desktop — ${reason}, so say the rest in your reply`;
}
