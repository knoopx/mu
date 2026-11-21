import { describe, expect, test } from "bun:test";
import { resumeDoorOf, stoppedRunOf, type RunMessage } from "./runState";

const roles = (...roles: string[]): RunMessage[] =>
  roles.map((role) => ({ role }));

describe("reading a run's tail", () => {
  test("the last row is the one that stands at the end", () => {
    expect(stoppedRunOf(roles("user", "assistant"), 0)).toEqual({
      waiting: "assistant",
      queued: 0,
    });
  });

  test("a tool declaration at the tail is read past, not answered", () => {
    expect(stoppedRunOf(roles("user", "toolResult", "system"), 0)).toEqual({
      waiting: "toolResult",
      queued: 0,
    });
  });

  test("a context of nothing but declarations holds no run", () => {
    expect(stoppedRunOf(roles("system"), 0).waiting).toBeNull();
    expect(stoppedRunOf([], 0).waiting).toBeNull();
  });

  test("the queue rides along with the tail", () => {
    expect(stoppedRunOf(roles("user", "assistant"), 2)).toEqual({
      waiting: "assistant",
      queued: 2,
    });
  });
});

describe("which door a resume goes through", () => {
  test("a run stopped after its tool calls continues on what it left", () => {
    expect(
      resumeDoorOf(stoppedRunOf(roles("assistant", "toolResult"), 0)),
    ).toBe("continue");
  });

  test("a prompt that never got its response is answered at last", () => {
    expect(resumeDoorOf(stoppedRunOf(roles("assistant", "user"), 0))).toBe(
      "continue",
    );
  });

  test("a finished answer is crossed by the door that draws nothing", () => {
    expect(resumeDoorOf(stoppedRunOf(roles("user", "assistant"), 0))).toBe(
      "nudge",
    );
  });

  test("words the run is still holding are continued, not nudged", () => {
    expect(resumeDoorOf(stoppedRunOf(roles("user", "assistant"), 1))).toBe(
      "continue",
    );
  });

  test("a conversation that never ran has no door", () => {
    expect(resumeDoorOf(stoppedRunOf(roles("system"), 0))).toBe("none");
    expect(resumeDoorOf(stoppedRunOf([], 0))).toBe("none");
  });
});
