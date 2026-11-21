import type { IconName } from "adwaita-gpuix";

export const PLAN_TOOL = "plan";
export const PLAN_TOOL_LABEL = "Plan";

export const PLAN_STATUSES = ["pending", "in_progress", "completed"] as const;

export const MAX_STEPS = 100;

export const MAX_PLAN_ROWS = 20;

export const MAX_STEP_CHARS = 200;

export const PLAN_COMPACT_COMMAND = "plan-compact";

export const PLAN_COMPACT_KEY = "planCompact";

export const PLAN_COMPACT_ICON: IconName = "inbox";

export const MAX_SNAPSHOTS = 120;

export const LIVE_TAIL_CAP_MS = 600_000;

export const UNCHANGED_AFTER_MS = 60_000;

export const NUDGE_MESSAGE_TYPE = "plan-nudge";

export const NUDGE_AFTER_CALLS = 8;

export const NUDGE_MAX_CALLS = 96;

export const NUDGE_MAX_AGE_STEPS = 4;

export const NUDGE_AFTER_MS = 180_000;

export const NUDGE_STEP_CHARS = 80;

export const TIME_ICON = "schedule";
