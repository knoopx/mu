import { describe, expect, test } from "bun:test";

import {
  goalOf,
  keptEntryIdOf,
  previousSummaryOf,
  stepCompactionDraft,
  stepSummaryOf,
} from "./stepCompact";
import { planOf } from "./steps";
import { emptyWork } from "./work";
import type { PlanSnapshot, PlanStep } from "../types";

const message = (id: string, role: string, text: string) => ({
  type: "message",
  id,
  message: { role, content: [{ type: "text", text }] },
});

const branch = (older: number) => [
  message("e-goal", "user", "Build the plan lane"),
  ...Array.from({ length: older }, (_, at) =>
    message(`e-old-${String(at)}`, "assistant", "working"),
  ),
  message("e-prompt", "user", "Now draw the lane"),
  {
    type: "message",
    id: "e-turn",
    message: {
      role: "assistant",
      content: [{ type: "toolCall", id: "c1", name: "plan", arguments: {} }],
    },
  },
  {
    type: "message",
    id: "e-result",
    message: { role: "toolResult", toolCallId: "c1", toolName: "plan" },
  },
];

const snapshotOf = (steps: PlanStep[]): PlanSnapshot => ({
  at: 1_700_000_000_000,
  steps,
  work: emptyWork(),
});

const steps = (
  ...rows: Array<{ content: string; status?: string }>
): PlanStep[] =>
  planOf({
    steps: rows.map((row) => ({
      content: row.content,
      ...(row.status === undefined ? {} : { status: row.status }),
    })),
  } as never).steps as PlanStep[];

describe("where a step compaction cuts the context", () => {
  test("the prompt that started the run is kept, so the step keeps its instruction", () => {
    expect(keptEntryIdOf(branch(3), "e-turn")).toBe("e-prompt");
  });

  test("the prompt behind the asked entry answers, and a branch without one falls back to the turn", () => {
    expect(keptEntryIdOf(branch(3), "e-old-1")).toBe("e-goal");
    expect(keptEntryIdOf(branch(3), "e-goal")).toBe("e-goal");
    expect(keptEntryIdOf([branch(3)[3]], "e-turn")).toBe("e-turn");
  });

  test("nothing comes back where the cut leaves no older entry to drop", () => {
    const thin = branch(0).filter((entry) => entry["id"] !== "e-goal");

    expect(
      stepCompactionDraft({
        entries: thin,
        turnEntryId: "e-turn",
        snapshot: snapshotOf(steps({ content: "Draw it" })),
        started: steps({ content: "Draw it", status: "in_progress" }),
      }),
    ).toBeNull();
  });

  test("nothing comes back with no plan, or with no step started", () => {
    const args = {
      entries: branch(3),
      turnEntryId: "e-turn",
      snapshot: null,
      started: steps({ content: "Draw it", status: "in_progress" }),
    };

    expect(stepCompactionDraft(args)).toBeNull();
    expect(
      stepCompactionDraft({
        ...args,
        snapshot: snapshotOf(args.started),
        started: [],
      }),
    ).toBeNull();
  });

  test("the draft is a compaction that keeps the run's own prompt", () => {
    const draft = stepCompactionDraft({
      entries: branch(3),
      turnEntryId: "e-turn",
      snapshot: snapshotOf(
        steps(
          { content: "Read the state", status: "completed" },
          { content: "Draw the lane", status: "in_progress" },
        ),
      ),
      started: steps({ content: "Draw the lane", status: "in_progress" }),
    });

    expect(draft).toMatchObject({
      type: "compaction",
      firstKeptEntryId: "e-prompt",
    });
  });
});

describe("what the compaction says in place of the dropped turns", () => {
  test("the session goal is the first prompt, on one line", () => {
    expect(goalOf(branch(3))).toBe("Build the plan lane");
    expect(goalOf([message("e-goal", "user", "line one\nline two")])).toBe(
      "line one line two",
    );
  });

  test("the goal is cut short when the first prompt runs long", () => {
    const goal = goalOf([message("e-goal", "user", "x".repeat(400))]);

    expect(goal.length).toBe(301);
    expect(goal.endsWith("…")).toBe(true);
  });

  test("the earlier compaction summary is carried, and no earlier one is nothing", () => {
    expect(previousSummaryOf(branch(3))).toBe("");
    expect(
      previousSummaryOf([
        { type: "compaction", id: "c1", summary: "The first cut kept this." },
        ...branch(0),
        { type: "compaction", id: "c2", summary: "The last cut kept this." },
      ]),
    ).toBe("The last cut kept this.");
  });

  test("the summary names the step, the plan, and what left the context", () => {
    const plan = steps(
      { content: "Read the state", status: "completed" },
      { content: "Draw the lane", status: "in_progress" },
      { content: "Test it" },
    );
    const summary = stepSummaryOf({
      plan,
      total: plan.length,
      started: [plan[1]],
      dropped: 4,
      goal: "Build the plan lane",
      previous: "The last cut kept this.",
    });

    expect(summary).toContain(
      "Context compacted when the work moved to a new step.",
    );
    expect(summary).toContain("step 2 of 3: Draw the lane");
    expect(summary).toContain("1. completed — Read the state");
    expect(summary).toContain("3. pending — Test it");
    expect(summary).toContain(
      "4 entries from before this step left the context.",
    );
    expect(summary).toContain("The goal of the session: Build the plan lane");
    expect(summary).toContain("The last cut kept this.");
  });

  test("several steps started at once are named together", () => {
    const plan = steps(
      { content: "Draw the lane", status: "in_progress" },
      { content: "Test it", status: "in_progress" },
    );
    const summary = stepSummaryOf({
      plan,
      total: plan.length,
      started: plan,
      dropped: 2,
      goal: "",
      previous: "",
    });

    expect(summary).toContain(
      "The work started 2 steps: Draw the lane, Test it.",
    );
    expect(summary).not.toContain("The goal of the session");
    expect(summary).not.toContain("earlier compaction");
  });
});
