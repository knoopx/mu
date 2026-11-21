import type {
  BoundaryResult,
  ExtensionAPI,
  ExtensionContext,
  ExtensionFactory,
} from "@earendil-works/pi-coding-agent";

import { planBoard } from "./board";
import { planSnapshotsOfEntries } from "./entries";
import {
  newlyStartedSteps,
  readStepCompactionSetting,
  stepCompaction,
} from "./planCompact";
import { isPlanTool } from "./planCall";
import { stepCompactionDraft } from "./stepCompact";
import type { PlanStep } from "../types";
import {
  nudgeMessageOf,
  nudgeTextOf,
  scanContext,
  type NudgePlan,
} from "./nudge";

function branchOf(ctx: ExtensionContext): readonly unknown[] {
  try {
    return ctx.sessionManager.getBranch();
  } catch {
    return [];
  }
}

function boardPlan(): NudgePlan | null {
  const latest = planBoard.latest;
  return latest === null ? null : { steps: latest.steps, updatedAt: latest.at };
}

export const planExtension: ExtensionFactory = (pi: ExtensionAPI): void => {
  let nudges = 0;
  let revision = 0;
  let armedSteps: PlanStep[] = [];

  pi.on("session_start", (_event, ctx) => {
    const { snapshots, pending } = planSnapshotsOfEntries(branchOf(ctx));
    planBoard.replay(snapshots, pending);
    nudges = 0;
    revision = planBoard.current.snapshots.length;
    armedSteps = [];
    stepCompaction.startFrom(readStepCompactionSetting());
  });

  pi.on("session_shutdown", () => {
    planBoard.clear();
    nudges = 0;
    revision = 0;
    armedSteps = [];
  });

  pi.on("tool_result", (event) => {
    if (!isPlanTool(event.toolName)) return undefined;
    if (event.isError) return undefined;

    const { snapshots } = planBoard.current;
    if (snapshots.length === 0) {
      armedSteps = [];
      return undefined;
    }

    armedSteps = newlyStartedSteps(snapshots);
    return undefined;
  });

  // The step's own write-down ends the turn, so the compaction lands before
  // the next provider request: the new step starts with room.
  pi.on("turn_end", (event, ctx): BoundaryResult | undefined => {
    const started = armedSteps;
    armedSteps = [];

    if (started.length === 0) return undefined;
    if (!stepCompaction.on) return undefined;
    if (event.outcome !== "completed") return undefined;
    if (event.toolResults.length === 0) return undefined;

    const draft = stepCompactionDraft({
      entries: branchOf(ctx),
      turnEntryId: event.messageEntryId,
      snapshot: planBoard.latest,
      started,
    });

    return draft === null ? undefined : { entries: [draft] };
  });

  pi.on("message_end", () => {
    planBoard.noteWork(Date.now());
  });

  pi.on("context", (event) => {
    const written = planBoard.current.snapshots.length;
    if (written !== revision) {
      revision = written;
      nudges = 0;
    }

    const now = Date.now();
    const text = nudgeTextOf({
      plan: boardPlan(),
      scan: scanContext(event.messages),
      now,
      nudges,
    });
    if (text === "") return undefined;

    nudges += 1;
    return { messages: [...event.messages, nudgeMessageOf(text, now)] };
  });
};
