// Where the keyboard stands is a round trip to the thread that draws, and one
// press weighs several branches that each ask the same question: a chord asks
// whether the window or the band holds it, then whether the panel's row or the
// draft field does, then whether a selection is under the caret. Weighed one
// branch at a time, a single press costs several round trips — and a thread too
// busy to answer makes every one of them wait, which is the press that feels
// slow while the window stands still.
//
// So one press asks at most once. The press begins by letting the figure go, and
// every branch of that press is handed the same answer.

/** Nothing asked yet: the figure a press has not taken from the renderer. */
const NOT_ASKED = Symbol("not asked");

/** A figure asked of the renderer once per press. */
export interface PressAsk<T> {
  /** Begins a press: the next ask goes to the renderer again. */
  begin(): void;
  /** The figure, asked for at most once since the press began. */
  ask(): T;
}

/**
 * Holds one figure for one press.
 *
 * `read` reaches the renderer, and is called only for the first ask of a press —
 * a press that asks nothing never reaches it at all.
 */
export function pressAskOf<T>(read: () => T): PressAsk<T> {
  let held: T | typeof NOT_ASKED = NOT_ASKED;
  return {
    begin(): void {
      held = NOT_ASKED;
    },
    ask(): T {
      if (held === NOT_ASKED) held = read();
      return held;
    },
  };
}
