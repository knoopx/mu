import { describe, expect, test } from "bun:test";

import type { DesktopDelivery } from "./desktop";
import {
  notifyStartedSteps,
  startedNoteOf,
  startedStepsOf,
  stepNoticeOf,
} from "./notice";
import type { PlanStep } from "../types";

const step = (
  at: number,
  content: string,
  status: PlanStep["status"],
): PlanStep => ({
  at,
  content,
  status,
});

const SENT: DesktopDelivery = { state: "sent", note: "" };
const REFUSED: DesktopDelivery = {
  state: "failed",
  note: "notify-send is not on the road",
};
const NO_SESSION: DesktopDelivery = {
  state: "skipped",
  note: "no desktop session to reach",
};

describe("which steps a write-down started", () => {
  test("the first plan names the step it puts in progress", () => {
    const plan = [
      step(1, "read the lane", "completed"),
      step(2, "fold the clock", "in_progress"),
      step(3, "draw the pane", "pending"),
    ];

    expect(startedStepsOf(null, plan).map((s) => s.content)).toEqual([
      "fold the clock",
    ]);
  });

  test("a write-down that repeats a running step starts nothing", () => {
    const before = [step(1, "fold the clock", "in_progress")];
    const after = [
      step(1, "fold the clock", "in_progress"),
      step(2, "draw the pane", "pending"),
    ];

    expect(startedStepsOf(before, after)).toHaveLength(0);
  });

  test("a step that was finished and is picked up again starts once more", () => {
    const before = [step(1, "fold the clock", "completed")];
    const after = [step(1, "fold the clock", "in_progress")];

    expect(startedStepsOf(before, after).map((s) => s.content)).toEqual([
      "fold the clock",
    ]);
  });

  test("a reworded step is a new thing being done, so it is announced", () => {
    const before = [
      step(1, "fold the clock out of the write-downs", "in_progress"),
    ];
    const after = [step(1, "measure each step's run", "in_progress")];

    expect(startedStepsOf(before, after).map((s) => s.content)).toEqual([
      "measure each step's run",
    ]);
  });

  test("work that really runs in parallel is announced for each step", () => {
    const before = [step(1, "read the grammar", "in_progress")];
    const after = [
      step(1, "read the grammar", "in_progress"),
      step(2, "write the table", "in_progress"),
      step(3, "hold the line", "in_progress"),
    ];

    expect(startedStepsOf(before, after).map((s) => s.at)).toEqual([2, 3]);
  });
});

describe("what one notice says", () => {
  test("the step's place comes before its words", () => {
    expect(
      stepNoticeOf(
        step(2, "fold the clock out of the write-downs", "in_progress"),
        7,
      ),
    ).toBe("step 2 of 7 · fold the clock out of the write-downs");
  });
});

describe("sending the notices", () => {
  test("each started step is sent once, with its place in the plan", async () => {
    const asked: string[] = [];
    const notices = await notifyStartedSteps(
      [
        step(2, "fold the clock", "in_progress"),
        step(3, "draw the pane", "in_progress"),
      ],
      5,
      async (message) => {
        asked.push(message);
        return SENT;
      },
    );

    expect(asked).toEqual([
      "step 2 of 5 · fold the clock",
      "step 3 of 5 · draw the pane",
    ]);
    expect(notices).toHaveLength(2);
    expect(notices[0]?.step.at).toBe(2);
  });

  test("a sender that refuses does not lose the other notices", async () => {
    const notices = await notifyStartedSteps(
      [
        step(1, "fold the clock", "in_progress"),
        step(2, "draw the pane", "in_progress"),
      ],
      2,
      async (message) => (message.includes("draw") ? REFUSED : SENT),
    );

    expect(notices.map((notice) => notice.delivery.state)).toEqual([
      "sent",
      "failed",
    ]);
  });
});

describe("what the plan answer says about them", () => {
  test("a step that started and was said needs no line", async () => {
    const notices = await notifyStartedSteps(
      [step(1, "fold the clock", "in_progress")],
      1,
      async () => SENT,
    );

    expect(startedNoteOf(notices)).toBe("");
  });

  test("a window with no desktop to reach says nothing of it", async () => {
    const notices = await notifyStartedSteps(
      [step(1, "fold the clock", "in_progress")],
      1,
      async () => NO_SESSION,
    );

    expect(startedNoteOf(notices)).toBe("");
  });

  test("a notification program that refused is said, in its own words", async () => {
    const notices = await notifyStartedSteps(
      [step(1, "fold the clock", "in_progress")],
      1,
      async () => REFUSED,
    );

    expect(startedNoteOf(notices)).toContain(REFUSED.note);

    expect(startedNoteOf(notices)).toContain("say in your reply");
  });

  test("a partial delivery states how much landed", async () => {
    const notices = [
      { step: step(1, "fold the clock", "in_progress"), delivery: SENT },
      { step: step(2, "draw the pane", "in_progress"), delivery: REFUSED },
    ];

    expect(startedNoteOf(notices)).toContain(
      "1 of 2 notices reached the desktop",
    );
  });

  test("a write-down that started nothing adds nothing", () => {
    expect(startedNoteOf([])).toBe("");
  });
});
