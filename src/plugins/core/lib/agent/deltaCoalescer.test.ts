import { afterEach, describe, expect, test, vi } from "vitest";
import {
  createDeltaCoalescer,
  DELTA_WINDOW_MS,
  isDeltaAction,
} from "./deltaCoalescer";
import {
  transcriptReducer,
  type TranscriptAction,
  type TranscriptState,
} from "./transcriptState";

/** The actions the coalescer has dispatched, in the order it sent them. */
function collector(): { seen: TranscriptAction[]; dispatch: (action: TranscriptAction) => void } {
  const seen: TranscriptAction[] = [];
  return { seen, dispatch: (action) => { seen.push(action); } };
}

const delta = (id: string, piece: string): TranscriptAction => ({
  type: "assistant_delta",
  id,
  delta: piece,
});

const emptyState = (): TranscriptState => ({
  items: [],
  isStreaming: false,
  queue: { steering: [], followUp: [] },
});

afterEach(() => {
  vi.useRealTimers();
});

describe("isDeltaAction", () => {
  test("names the pieces of an answer still being written", () => {
    expect(isDeltaAction(delta("a", "x"))).toBe(true);
    expect(isDeltaAction({ type: "assistant_thinking", id: "a", delta: "x" })).toBe(true);
    expect(isDeltaAction({ type: "tool_update", toolCallId: "t", delta: "x" })).toBe(true);
    expect(isDeltaAction({ type: "bash_delta", id: "b", delta: "x" })).toBe(true);
    expect(isDeltaAction({ type: "assistant_end", id: "a", stopReason: "stop" })).toBe(false);
    expect(isDeltaAction({ type: "user", text: "x" })).toBe(false);
  });
});

describe("createDeltaCoalescer", () => {
  test("gathers the pieces of a burst and moves the log once when the window closes", () => {
    vi.useFakeTimers();
    const { seen, dispatch } = collector();
    const coalescer = createDeltaCoalescer(dispatch);

    coalescer.push(delta("a", "Hel"));
    coalescer.push(delta("a", "lo "));
    coalescer.push(delta("a", "world"));
    expect(seen).toHaveLength(0);

    vi.advanceTimersByTime(DELTA_WINDOW_MS - 1);
    expect(seen).toHaveLength(0);

    vi.advanceTimersByTime(1);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toEqual(delta("a", "Hello world"));
  });

  test("the window stands from the first piece of the burst, however many arrive beside it", () => {
    vi.useFakeTimers();
    const { seen, dispatch } = collector();
    const coalescer = createDeltaCoalescer(dispatch);

    coalescer.push(delta("a", "one "));
    vi.advanceTimersByTime(30);
    coalescer.push(delta("a", "two "));
    vi.advanceTimersByTime(10);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toEqual(delta("a", "one two "));
  });

  test("keeps pieces of different rows apart", () => {
    vi.useFakeTimers();
    const { seen, dispatch } = collector();
    const coalescer = createDeltaCoalescer(dispatch);

    coalescer.push(delta("a", "first "));
    coalescer.push(delta("b", "second "));
    coalescer.push(delta("a", "again "));
    coalescer.flushNow();
    expect(seen).toEqual([delta("a", "first "), delta("b", "second "), delta("a", "again ")]);
  });

  test("a joined tool update carries the last details the pieces brought", () => {
    vi.useFakeTimers();
    const { seen, dispatch } = collector();
    const coalescer = createDeltaCoalescer(dispatch);

    coalescer.push({ type: "tool_update", toolCallId: "t", delta: "one", details: { step: 1 } });
    coalescer.push({ type: "tool_update", toolCallId: "t", delta: "two" });
    coalescer.push({ type: "tool_update", toolCallId: "t", delta: "three", details: { step: 3 } });
    coalescer.flushNow();
    expect(seen).toEqual([
      { type: "tool_update", toolCallId: "t", delta: "onetwothree", details: { step: 3 } },
    ]);
  });

  test("anything else moves the log now, behind whatever has gathered", () => {
    vi.useFakeTimers();
    const { seen, dispatch } = collector();
    const coalescer = createDeltaCoalescer(dispatch);

    coalescer.push(delta("a", "piece "));
    coalescer.push({ type: "user", text: "a question" });
    expect(seen).toEqual([delta("a", "piece "), { type: "user", text: "a question" }]);

    // The window that would have carried the piece is gone with the flush.
    vi.advanceTimersByTime(DELTA_WINDOW_MS * 2);
    expect(seen).toHaveLength(2);
  });

  test("flushNow moves the log at once and empties the gathering", () => {
    vi.useFakeTimers();
    const { seen, dispatch } = collector();
    const coalescer = createDeltaCoalescer(dispatch);

    coalescer.push(delta("a", "piece "));
    coalescer.flushNow();
    expect(seen).toEqual([delta("a", "piece ")]);

    vi.advanceTimersByTime(DELTA_WINDOW_MS * 2);
    expect(seen).toHaveLength(1);
  });

  test("dispose stops the window and lets the gathered pieces go", () => {
    vi.useFakeTimers();
    const { seen, dispatch } = collector();
    const coalescer = createDeltaCoalescer(dispatch);

    coalescer.push(delta("a", "piece "));
    coalescer.dispose();
    vi.advanceTimersByTime(DELTA_WINDOW_MS * 2);
    expect(seen).toHaveLength(0);

    // The coalescer serves again: a window that stands after it was reused is
    // a window standing over a log the window no longer belongs to.
    coalescer.push(delta("a", "later "));
    coalescer.flushNow();
    expect(seen).toEqual([delta("a", "later ")]);
  });

  test("a gathered burst leaves the log exactly as the pieces would have", () => {
    const pieces: TranscriptAction[] = [
      { type: "assistant_start", id: "a" },
      delta("a", "The "),
      delta("a", "answer "),
      { type: "assistant_thinking", id: "a", delta: "thinking " },
      { type: "bash_start", id: "b", command: "echo hi" },
      { type: "bash_delta", id: "b", delta: "hi\n" },
      { type: "bash_delta", id: "b", delta: "there\n" },
    ];
    const walked = pieces.reduce(transcriptReducer, emptyState());

    const { seen, dispatch } = collector();
    const coalescer = createDeltaCoalescer(dispatch, { windowMs: 1000 });
    for (const piece of pieces) coalescer.push(piece);
    coalescer.flushNow();
    const gathered = seen.reduce(transcriptReducer, emptyState());

    expect(gathered).toEqual(walked);
  });
});