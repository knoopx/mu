import type { Dispatch } from "react";
import type { TranscriptAction } from "./transcriptState";

/**
 * How long the pieces of one burst wait together before the log is allowed to
 * move for them.
 *
 * A stream answers in tokens, and a log that moved for every token walked its
 * whole height once per token: the thread that draws the window was the thread
 * walking the log. Gathered, the pieces of one burst move the log once — the
 * row still grows as the answer is written, in steps the eye reads as one
 * motion — and the thread that draws is left between steps to draw.
 */
export const DELTA_WINDOW_MS = 40;

/** The actions that carry a piece of an answer still being written. */
export type DeltaAction = Extract<
  TranscriptAction,
  { type: "assistant_delta" | "assistant_thinking" | "tool_update" | "bash_delta" }
>;

export function isDeltaAction(action: TranscriptAction): action is DeltaAction {
  return (
    action.type === "assistant_delta" ||
    action.type === "assistant_thinking" ||
    action.type === "tool_update" ||
    action.type === "bash_delta"
  );
}

/** The row a piece feeds. Every piece names it, by id or by tool call. */
function targetOf(action: DeltaAction): string {
  return "toolCallId" in action ? action.toolCallId : action.id;
}

/**
 * Two pieces of one row's answer join into a single piece of the same kind:
 * the log reads the joined piece exactly as it read the two, and the walk over
 * the rows happens once for the pair instead of twice.
 */
function mergeInto(last: DeltaAction, next: DeltaAction): DeltaAction {
  const delta = last.delta + next.delta;
  // A tool update can carry the tool's details beside its text: the joined
  // piece carries the last details the pair brought, as applying both would.
  if (next.type === "tool_update" && next.details !== undefined) return { ...next, delta };
  return { ...last, delta };
}

export interface DeltaCoalescer {
  /**
   * Takes one action. A piece is gathered with the pieces beside it and waits
   * for the window to close; anything else moves the log now, behind whatever
   * has gathered, so the order of the log never changes.
   */
  push(action: TranscriptAction): void;
  /** Moves the log with whatever has gathered, and empties the gathering. */
  flushNow(): void;
  /**
   * Stops the window and lets the gathered pieces go. The gathering is
   * emptied: the log stands on what was already dispatched, and the pieces
   * still gathered are pieces of an answer this window is no longer drawing.
   */
  dispose(): void;
}

export interface DeltaCoalescerOptions {
  /** How long gathered pieces wait. Defaults to `DELTA_WINDOW_MS`. */
  windowMs?: number;
}

export function createDeltaCoalescer(
  dispatch: Dispatch<TranscriptAction>,
  options: DeltaCoalescerOptions = {},
): DeltaCoalescer {
  const windowMs = options.windowMs ?? DELTA_WINDOW_MS;
  let gathered: DeltaAction[] = [];
  let window: ReturnType<typeof setTimeout> | null = null;

  const stopWindow = (): void => {
    if (window !== null) {
      clearTimeout(window);
      window = null;
    }
  };

  const flushNow = (): void => {
    stopWindow();
    if (gathered.length === 0) return;
    const pieces = gathered;
    gathered = [];
    for (const action of pieces) dispatch(action);
  };

  const push = (action: TranscriptAction): void => {
    if (!isDeltaAction(action)) {
      // The log moves now, behind whatever has gathered: a row that opens or
      // closes stands in the order the pieces arrived in.
      flushNow();
      dispatch(action);
      return;
    }
    const last = gathered[gathered.length - 1];
    if (last !== undefined && last.type === action.type && targetOf(last) === targetOf(action)) {
      gathered[gathered.length - 1] = mergeInto(last, action);
      return;
    }
    gathered.push(action);
    // The window stands from the first piece of the burst: pieces arriving
    // beside it ride the window already standing, so a fast stream moves the
    // log once per window however many pieces it sends.
    if (window === null) window = setTimeout(flushNow, windowMs);
  };

  const dispose = (): void => {
    stopWindow();
    gathered = [];
  };

  return { push, flushNow, dispose };
}