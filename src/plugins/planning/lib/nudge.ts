import { truncateToWidth } from "../../../utils/truncate";
import {
  NUDGE_AFTER_CALLS,
  NUDGE_AFTER_MS,
  NUDGE_MAX_CALLS,
  NUDGE_MAX_AGE_STEPS,
  NUDGE_MESSAGE_TYPE,
  NUDGE_STEP_CHARS,
  PLAN_TOOL,
} from "../constants";
import type { CustomContextMessage, PlanStep } from "../types";
import { durationLabel } from "./clock";
import { countsOf } from "./steps";

interface MessageLike {
  role?: unknown;
  content?: unknown;
  customType?: unknown;
}

interface PartLike {
  type?: unknown;
  name?: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export interface NudgePlan {
  steps: PlanStep[];

  updatedAt: number;
}

export interface NudgeScan {
  sinceCalls: number | null;

  atDecision: boolean;
}

function callsPlan(message: MessageLike): boolean {
  const parts = Array.isArray(message.content)
    ? (message.content as PartLike[])
    : [];
  return parts.some(
    (part) =>
      isRecord(part) && part.type === "toolCall" && part.name === PLAN_TOOL,
  );
}

function isNudge(message: MessageLike): boolean {
  return message.role === "custom" && message.customType === NUDGE_MESSAGE_TYPE;
}

export function scanContext(messages: readonly unknown[]): NudgeScan {
  const last = messages[messages.length - 1];
  const lastIsNudge = isRecord(last) && isNudge(last);
  const lastIsResult =
    !lastIsNudge && isRecord(last) && last.role === "toolResult";

  let sinceCalls: number | null = null;
  let results = 0;

  for (let at = messages.length - 1; at >= 0; at -= 1) {
    const message = messages[at];
    if (!isRecord(message)) continue;

    if (message.role === "toolResult") {
      results += 1;
      continue;
    }
    if (message.role === "assistant" && callsPlan(message)) {
      sinceCalls = results;
      break;
    }
  }

  return { sinceCalls, atDecision: lastIsResult };
}

function statusesLine(plan: NudgePlan): string {
  const counts = countsOf(plan.steps);
  return `${String(counts.completed)} completed, ${String(counts.inProgress)} in_progress, ${String(counts.pending)} pending`;
}

function statusLine(plan: NudgePlan): string {
  const started = plan.steps.find((step) => step.status === "in_progress");
  if (started !== undefined) {
    return `The plan says the work is on: "${truncateToWidth(started.content, NUDGE_STEP_CHARS)}".`;
  }

  const next = plan.steps.find((step) => step.status === "pending");
  if (next === undefined) return "";
  return `The plan says nothing has started; the next step it lists is "${truncateToWidth(next.content, NUDGE_STEP_CHARS)}".`;
}

const CORRECTION =
  "If the work has moved, re-send the whole list now with each step's status as it now stands; if the plan no longer describes the work, send an empty list to clear it.";

export function nudgeGapOf(nudges: number): number {
  let distance = 0;
  for (let n = 0; n <= Math.max(0, nudges); n += 1) {
    distance += Math.min(NUDGE_MAX_CALLS, NUDGE_AFTER_CALLS * 2 ** n);
  }
  return distance;
}

const nudgeAgeMsOf = (nudges: number): number =>
  NUDGE_AFTER_MS *
  Math.min(NUDGE_MAX_AGE_STEPS, Math.max(1, 2 ** Math.max(0, nudges)));

export function nudgeTextOf(input: {
  plan: NudgePlan | null;
  scan: NudgeScan;
  now: number;
  nudges?: number;
}): string {
  const { plan, scan, now, nudges = 0 } = input;

  if (plan === null || plan.steps.length === 0) return "";
  if (!scan.atDecision) return "";
  if (countsOf(plan.steps).completed === plan.steps.length) return "";

  const gap = nudgeGapOf(nudges);

  if (scan.sinceCalls !== null) {
    if (scan.sinceCalls < gap) return "";
    return [
      `[mu] The plan the run wrote down has stood unchanged for ${String(scan.sinceCalls)} tool calls: ${statusesLine(plan)}. The log row and the plan pane still show that list as the current one.`,
      statusLine(plan),
      CORRECTION,
    ].join("\n");
  }

  const ageMs = plan.updatedAt === 0 ? 0 : now - plan.updatedAt;
  if (ageMs < nudgeAgeMsOf(nudges)) return "";

  return [
    `[mu] The written plan is no longer in the model's context and has not been re-sent for ${durationLabel(ageMs)}: ${statusesLine(plan)}. The plan pane still draws that list as the current one.`,
    statusLine(plan),
    CORRECTION,
  ].join("\n");
}

export function nudgeMessageOf(text: string, at: number): CustomContextMessage {
  return {
    role: "custom",
    customType: NUDGE_MESSAGE_TYPE,
    content: [{ type: "text", text }],
    display: false,
    timestamp: at,
  };
}
