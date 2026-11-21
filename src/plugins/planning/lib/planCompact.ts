import { muSetting, writeMuSetting } from "../../core/lib/utils/settings";
import { PLAN_COMPACT_KEY } from "../constants";
import { startedStepsOf } from "./notice";
import type { PlanSnapshot, PlanStep } from "../types";

export const ON_NOTE =
  "step compaction is on — mu compacts the context when the work moves to a new step";

export const OFF_NOTE =
  "step compaction is off — mu compacts the context only near the context limit";

/** The switch as `settings.json` leaves it: off, unless the file says true. */
export function readStepCompactionSetting(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return muSetting(PLAN_COMPACT_KEY, env) === true;
}

/**
 * Whether a new plan step compacts the context. The `plan-compact` command
 * moves it for the running session and saves it to `settings.json`, so the
 * next session starts the same way.
 */
export const stepCompaction = {
  on: false,

  /** Takes the switch from `settings.json` at the start of a session. */
  startFrom(on: boolean): void {
    this.on = on === true;
  },

  toggle(env: NodeJS.ProcessEnv = process.env): string {
    this.on = !this.on;

    try {
      writeMuSetting(PLAN_COMPACT_KEY, this.on, env);
    } catch {}

    return this.on ? ON_NOTE : OFF_NOTE;
  },
};

/**
 * The steps the newest write-down started: it holds a step `in_progress` that
 * the write-down before it did not. A first write-down counts every step it
 * starts.
 */
export function newlyStartedSteps(
  snapshots: readonly PlanSnapshot[],
): PlanStep[] {
  const at = snapshots.length - 1;
  if (at < 0) return [];

  return startedStepsOf(
    at > 0 ? snapshots[at - 1].steps : null,
    snapshots[at].steps,
  );
}
