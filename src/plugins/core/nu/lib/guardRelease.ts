// What the guard hands the program gate: which programs stand cleared, per call.
//
// The guardrails plugin reads the pipeline before the tool runs and decides, with
// the person at the window, whether each program a caret names may start. That
// answer has to reach the half of the interpreter that starts the program, so it
// travels through this file: core names the hole, the guard writes into it, and
// core never imports the guard back. A clearance is spent one program at a time,
// so a call that starts two programs cannot run the second on the first answer.
const MAX_RELEASES = 32;

interface Release {
  readonly toolCallId: string;
  programs: string[];
  readonly at: number;
}

const releases: Release[] = [];

/** The guard cleared these programs for this call. */
export function noteGuardRelease(
  toolCallId: string,
  programs: readonly string[],
): void {
  if (toolCallId.trim() === "" || programs.length === 0) return;
  const existing = releases.find(
    (entry) => entry.toolCallId === toolCallId,
  );
  if (existing === undefined)
    releases.push({ toolCallId, programs: [...programs], at: Date.now() });
  else existing.programs = [...programs];
  if (releases.length > MAX_RELEASES) releases.shift();
}

/** True when this program stands cleared for this call, spent by this start. */
export function takeGuardRelease(
  toolCallId: string,
  program: string,
): boolean {
  const at = releases.findIndex((entry) => entry.toolCallId === toolCallId);
  if (at === -1) return false;
  const release = releases[at];
  if (release === undefined) return false;
  const held = release.programs.indexOf(program);
  if (held === -1) return false;
  release.programs.splice(held, 1);
  if (release.programs.length === 0) releases.splice(at, 1);
  return true;
}

/** Nothing stands cleared, for a session that ended. */
export function clearGuardReleases(): void {
  releases.length = 0;
}
