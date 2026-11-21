export interface RunMessage {
  role: string;
}

export interface StoppedRun {
  waiting: string | null;
  queued: number;
}

const SYSTEM_ROLE = "system";

const ASSISTANT_ROLE = "assistant";

export function stoppedRunOf(
  messages: readonly RunMessage[],
  queued: number,
): StoppedRun {
  for (let i = messages.length - 1; i >= 0; --i) {
    const role = messages[i]?.role;
    if (role !== undefined && role !== SYSTEM_ROLE)
      return { waiting: role, queued };
  }
  return { waiting: null, queued };
}

export type ResumeDoor = "continue" | "nudge" | "none";

export function resumeDoorOf(run: StoppedRun): ResumeDoor {
  if (run.queued > 0) return "continue";
  if (run.waiting === null) return "none";
  return run.waiting === ASSISTANT_ROLE ? "nudge" : "continue";
}
