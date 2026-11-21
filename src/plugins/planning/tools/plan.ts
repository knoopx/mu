import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import { taskEntrySchema } from "../lib/tasks/taskSchema";
import {
  MAX_STEP_CHARS,
  MAX_STEPS,
  PLAN_TOOL,
  PLAN_TOOL_LABEL,
} from "../constants";
import { planBoard, samePlan } from "../lib/board";
import {
  planAnswerOf,
  planEmptyAnswer,
  planFailedAnswer,
  type PlanTimings,
} from "../lib/answer";
import { elapsedLabelOf, planClockOf, stepTimeOf } from "../lib/clock";
import {
  notifyStartedSteps,
  startedNoteOf,
  startedStepsOf,
  type StepSender,
} from "../lib/notice";
import { planOf } from "../lib/steps";
import type { PlanFigure, PlanParams } from "../types";

const EntrySchema = taskEntrySchema("step", MAX_STEP_CHARS);

const PlanParametersSchema = Type.Object({
  steps: Type.Array(EntrySchema, {
    minItems: 0,
    maxItems: MAX_STEPS,
    description:
      "The whole plan, in the order it will be worked through. This REPLACES the previous list: there are no partial updates, so send every step every call. An empty list clears the plan.",
  }),
});

function timingsOf(now: number): PlanTimings {
  const { snapshots, pending } = planBoard.current;
  const clock = planClockOf(snapshots, pending);

  const runs: Record<string, string> = {};
  for (const step of clock.steps) {
    const label = stepTimeOf(clock, step, now);
    if (label !== "") runs[String(step.at)] = label;
  }

  return { open: elapsedLabelOf(clock, now), runs };
}

export async function executePlan(
  params: PlanParams,

  send?: StepSender,
): Promise<AgentToolResult<PlanFigure>> {
  const plan = planOf(params);

  const now = Date.now();
  const first = planBoard.empty;
  const before = planBoard.latest;

  const unchangedMs =
    plan.status === "ok" &&
    before !== null &&
    before.at > 0 &&
    samePlan(before.steps, plan.steps)
      ? now - before.at
      : 0;

  // The answer the call leaves is the board: the pane reads it off the log row,
  // and raises itself. Nothing here stands the pane up.
  planBoard.record(now, plan);

  if (plan.status === "failed") {
    return toolResult(planFailedAnswer(plan), plan);
  }
  if (plan.status === "empty") {
    return toolResult(planEmptyAnswer(plan), plan);
  }

  const notices = await notifyStartedSteps(
    startedStepsOf(before === null ? null : before.steps, plan.steps),
    plan.counts.total,
    send,
  );

  return toolResult(
    planAnswerOf(plan, timingsOf(now), unchangedMs, startedNoteOf(notices)),
    plan,
  );
}

export const planTool: PluginTool<typeof PlanParametersSchema, PlanFigure> = {
  name: PLAN_TOOL,
  icon: "taskAlt",
  label: PLAN_TOOL_LABEL,
  description:
    "Write down the plan for the work in hand. Every call sends the whole list, and the list replaces the " +
    "previous one. There is no per-step update. Each step is `{content, status}`, and status is `pending`, " +
    "`in_progress` or `completed`. A bare string means a step not started. Use the tool for multi-step work, " +
    "one step per concrete thing you are about to do. Mark a step `in_progress` when you start it, and " +
    "`completed` when it finishes. Work that runs in parallel can have several steps in progress. Re-send the " +
    "list when a status changes, when the plan changes shape, and when the human adds a request. The screen " +
    "keeps showing the last list you wrote. The answer is the plan read back: the counts, then every step with " +
    "its status, and how long each step has taken once the plan has been running. When a call repeats the " +
    "list already on screen, the answer says how long that list has stood unchanged. A step with empty content, " +
    "or a status outside the three, refuses the whole call and names the steps.",
  promptSnippet:
    "Write the current work plan in the log; every call replaces the whole list and answers with it read back",
  promptGuidelines: [
    "Use plan for multi-step work. Write the steps before you start them, one step per concrete thing you are about to do. A single-step job needs no list.",
    "Every call replaces the whole list, so send the entire list each time. Never send a shorter list than the last one unless the plan really shrank.",
    "Mark a step `in_progress` when you start it and `completed` when it finishes. Do not report completions in batches, because a batch makes every timing in that stretch a share of the same stretch.",
    "The answer is the plan read back. Change one status and re-send the list, rather than rebuilding the plan from memory.",
    "Re-send the list when a status changes, and when the plan changes shape. A plan that is not re-sent during a long run of tool calls is a stale figure on screen, not a paused plan.",
    "The clock follows a step by its words. Keep the line and change the status, because a reworded step starts a new clock.",
    "A new request from the human is a change to the plan. When it asks for work the list does not hold, add those steps before the first tool call that does them.",
    "Carry the plan across a request. Keep the steps you have with their statuses, and add only what the request adds.",
    "When the answer says the list has stood unchanged, re-send it with the statuses as they now stand. A finished plan is the list that should stop changing.",
    "A line that starts `[mu]` about your plan, with no human asking anything, is the app's nudge. Re-send the list, and do not explain the plan to the human.",
    "Do not add the final answer or report as a step. It is the output of the work, not a step.",
    "A step is one line, and says what it produces. Past 20 steps the row stops drawing them, so consolidate the steps or split the work.",
    "A step you mark `in_progress` is announced at the desktop, so do not announce it yourself. When the answer says the desktop refused, say the step in your reply.",
  ],

  executionMode: "sequential",
  parameters: PlanParametersSchema,

  async execute(_toolCallId, params) {
    return executePlan({ steps: params.steps });
  },
};
